import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateLearner as authenticate } from '@/lib/requestAuth';
import { getLesson } from '@/data/curriculum';
import { parseLessonAttempt } from '@/lib/learning-progress';
import { buildOfflineTutorReply, chooseTutorLesson, getTutorCapability, parseTutorState, TUTOR_HISTORY_LIMIT, TUTOR_META, tutorSuggestions, validateTutorInput, type TutorContext, type TutorMistake } from '@/lib/tutor';
import { groqFallbackNotice, isGroqTutorEnabled, requestGroqTutorReply } from '@/lib/groq-tutor';
import { decodeTutorMessage, encodeTutorReply, type TutorReply } from '@/lib/tutor-messages';
import type { TutorData, TutorProvider } from '@/lib/tutor-types';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const historySelection = { orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], take: TUTOR_HISTORY_LIMIT, select: { id: true, role: true, content: true, createdAt: true } };
const PENDING_LEASE_MS = 60_000;
type Pending = { id: string; startedAt: number };
type SessionHistory = { id: string; metricsJson: string | null; messages: { id: string; role: string; content: string; createdAt: Date }[] };

function pendingRequest(raw: string | null | undefined): Pending | null {
  try {
    const pending = JSON.parse(raw || 'null')?.pending;
    return pending && typeof pending.id === 'string' && pending.id.length <= 80 && Number.isSafeInteger(pending.startedAt) && pending.startedAt > 0 ? pending : null;
  } catch { return null; }
}
function pendingActive(pending: Pending | null, now = Date.now()) {
  return Boolean(pending && pending.startedAt <= now + 10_000 && now - pending.startedAt < PENDING_LEASE_MS);
}

function resultPayload(session: SessionHistory | null, level?: string | null, mode: TutorProvider = isGroqTutorEnabled() ? 'groq' : 'offline'): TutorData {
  const state = parseTutorState(session?.metricsJson);
  const lesson = state.lessonId ? getLesson(state.lessonId) : null;
  return {
    // A fallback answer is offline, but configured Groq still received the request
    // and will be tried on the next turn. Keep that disclosure truthful.
    mode, aiEnabled: mode === 'groq', capability: getTutorCapability(isGroqTutorEnabled()),
    sessionId: session?.id ?? null,
    messages: session ? [...session.messages].reverse().filter(message => message.role === 'user' || message.role === 'assistant').map(decodeTutorMessage) : [],
    activeLesson: lesson ? { id: lesson.id, title: lesson.title, level: lesson.level } : null,
    suggestions: tutorSuggestions(level, state.lessonId),
    pending: pendingActive(pendingRequest(session?.metricsJson)),
  };
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const [session, user] = await Promise.all([
      prisma.trainingSession.findFirst({ where: { userId: auth.userId, metaJson: TUTOR_META, status: 'active' }, orderBy: { createdAt: 'desc' }, include: { messages: historySelection } }),
      prisma.user.findUnique({ where: { id: auth.userId }, select: { level: true } }),
    ]);
    return NextResponse.json(resultPayload(session, user?.level), { headers });
  } catch { return NextResponse.json({ error: 'Көмекші тарихын жүктеу мүмкін болмады. Қайта көріңіз.' }, { status: 500, headers }); }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 12000) return NextResponse.json({ error: 'Хабарлама тым ұзын.' }, { status: 413, headers });
    body = JSON.parse(text);
  } catch { return NextResponse.json({ error: 'Хабарлама пішімі дұрыс емес.' }, { status: 400, headers }); }
  const input = validateTutorInput(body);
  if (!input) return NextResponse.json({ error: '1–2000 таңбалы хабарлама, дұрыс режим және бар сабақ қажет.' }, { status: 400, headers });
  const useGroq = isGroqTutorEnabled();
  try {
    const prepared = await prisma.$transaction(async tx => {
      // Reserve one turn under the same cross-worker lock used by the offline tutor.
      // The remote request runs only AFTER this transaction commits.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`tutor:${auth.userId}`}))`;
      const now = new Date();
      const recentCount = await tx.trainingMessage.count({ where: { role: 'user', createdAt: { gte: new Date(now.getTime() - 60_000) }, session: { userId: auth.userId, metaJson: TUTOR_META } } });
      if (recentCount >= 10) return { rateLimited: true as const, retryAfter: 60 };
      const dailyCount = await tx.trainingMessage.count({ where: { role: 'user', createdAt: { gte: new Date(now.getTime() - 86_400_000) }, session: { userId: auth.userId, metaJson: TUTOR_META } } });
      if (dailyCount >= 200) return { rateLimited: true as const, retryAfter: 3600 };
      let session = await tx.trainingSession.findFirst({ where: { userId: auth.userId, metaJson: TUTOR_META, status: 'active' }, orderBy: { createdAt: 'desc' }, include: { messages: historySelection } });
      const pending = pendingRequest(session?.metricsJson);
      if (pendingActive(pending, now.getTime())) return { busy: true as const };
      const user = await tx.user.findUnique({ where: { id: auth.userId }, select: { level: true, role: true, isSuspended: true } });
      if (!user) return { missingUser: true as const };
      if (user.role === 'admin' || user.isSuspended) return { forbidden: true as const };
      const attempts = await tx.trainingSession.findMany({ where: { userId: auth.userId, status: 'completed', metaJson: { contains: '"source":"lesson"' } }, orderBy: { updatedAt: 'desc' }, take: 30, select: { id: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true } });
      const mistakes: TutorMistake[] = [];
      const seen = new Set<string>();
      let validAttempts = 0;
      for (const attempt of attempts) {
        const parsed = parseLessonAttempt(attempt);
        if (!parsed?.result || seen.has(parsed.meta.lessonId)) continue;
        const { meta, result: metrics } = parsed;
        seen.add(meta.lessonId); validAttempts++;
        for (const feedback of metrics.feedback) if (feedback.correct === false && typeof feedback.exerciseId === 'string') {
          mistakes.push({ lessonId: meta.lessonId, exerciseId: feedback.exerciseId, ...(typeof feedback.answer === 'string' ? { answer: feedback.answer.slice(0, 240) } : {}) });
        }
      }
      const context: TutorContext = { level: user.level, state: parseTutorState(session?.metricsJson), mistakes, hasAttempts: validAttempts > 0 };
      if (!session) session = await tx.trainingSession.create({ data: { userId: auth.userId, status: 'active', metaJson: TUTOR_META }, include: { messages: historySelection } });
      const history = [...(session.messages ?? [])].reverse().filter(message => message.role === 'user' || message.role === 'assistant').map(decodeTutorMessage);
      if (pending) {
        const recovery = 'Алдыңғы жауап аяқталмай қалды. Сол сұрақты қайта жіберуге немесе жаңа сұрақ қоюға болады.';
        await tx.trainingMessage.create({ data: { sessionId: session.id, role: 'assistant', content: encodeTutorReply({ reply: recovery, words: [] }, 'offline'), createdAt: new Date(now.getTime() - 1) } });
        history.push({ id: 'recovered', role: 'assistant', content: recovery, words: [], provider: 'offline', createdAt: now.toISOString() });
      }
      await tx.trainingMessage.create({ data: { sessionId: session.id, role: 'user', content: input.content, createdAt: now } });
      if (!useGroq) {
        const reply = buildOfflineTutorReply(input, context);
        await tx.trainingMessage.create({ data: { sessionId: session.id, role: 'assistant', content: encodeTutorReply(reply, 'offline'), createdAt: new Date(now.getTime() + 1) } });
        const updated = await tx.trainingSession.update({ where: { id: session.id }, data: { metricsJson: JSON.stringify(reply.state) }, include: { messages: historySelection } });
        return { payload: { ...resultPayload(updated, user.level, 'offline'), reply: reply.reply } };
      }
      const reservation: Pending = { id: randomUUID(), startedAt: now.getTime() };
      await tx.trainingSession.update({ where: { id: session.id }, data: { metricsJson: JSON.stringify({ ...context.state, pending: reservation }) } });
      return { reservation, sessionId: session.id, context, history };
    }, { timeout: 15000, maxWait: 10000 });
    if ('rateLimited' in prepared) return NextResponse.json({ error: 'Хабарламалар шегіне жеттіңіз. Кейінірек жалғастырыңыз.' }, { status: 429, headers: { ...headers, 'Retry-After': String(prepared.retryAfter) } });
    if ('busy' in prepared) return NextResponse.json({ error: 'Алдыңғы хабарламаға жауап дайындалып жатыр. Бір сәт күте тұр.' }, { status: 409, headers: { ...headers, 'Retry-After': '2' } });
    if ('missingUser' in prepared) return NextResponse.json({ error: 'Аккаунт табылмады. Қайта кіріңіз.' }, { status: 401, headers });
    if ('forbidden' in prepared) return NextResponse.json({ error: 'Бұл аккаунтқа оқу чаты қолжетімсіз.' }, { status: 403, headers });
    if ('payload' in prepared) return NextResponse.json(prepared.payload, { headers });

    let reply: TutorReply, provider: TutorProvider = 'groq', notice: string | undefined;
    const lesson = chooseTutorLesson(input, prepared.context);
    let nextState = { lessonId: lesson.id as string | null, exerciseId: null as string | null, practiceIndex: 0, lastMode: input.mode };
    try { reply = await requestGroqTutorReply(input, prepared.context, prepared.history); }
    catch (error) {
      const fallback = buildOfflineTutorReply(input, prepared.context);
      provider = 'offline'; notice = groqFallbackNotice(error);
      reply = { reply: notice + '\n\n' + fallback.reply, words: fallback.words };
      nextState = fallback.state;
    }
    const completed = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`tutor:${auth.userId}`}))`;
      const session = await tx.trainingSession.findFirst({ where: { id: prepared.sessionId, userId: auth.userId, metaJson: TUTOR_META, status: 'active' } });
      const current = pendingRequest(session?.metricsJson);
      // A restarted or timed-out turn must never replace the next conversation turn.
      if (!session || current?.id !== prepared.reservation.id || !pendingActive(current)) return null;
      const user = await tx.user.findUnique({ where: { id: auth.userId }, select: { role: true, isSuspended: true } });
      if (!user || user.role === 'admin' || user.isSuspended) return null;
      await tx.trainingMessage.create({ data: { sessionId: session.id, role: 'assistant', content: encodeTutorReply(reply, provider), createdAt: new Date(Math.max(Date.now(), prepared.reservation.startedAt + 1)) } });
      return tx.trainingSession.update({ where: { id: session.id }, data: { metricsJson: JSON.stringify(nextState) }, include: { messages: historySelection } });
    }, { timeout: 15000, maxWait: 10000 });
    if (!completed) return NextResponse.json({ error: 'Бұл жауаптың күту уақыты аяқталды. Чат тарихын жаңартып, қайта байқап көріңіз.' }, { status: 409, headers });
    return NextResponse.json({ ...resultPayload(completed, prepared.context.level, provider), reply: reply.reply, ...(notice ? { notice } : {}) }, { headers });
  } catch {
    return NextResponse.json({ error: 'Чат жауабын аяқтау мүмкін болмады. Тарихты жаңартып, қайта байқап көріңіз.' }, { status: 500, headers });
  }
}
