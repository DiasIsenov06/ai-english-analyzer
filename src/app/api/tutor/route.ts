import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/requestAuth";
import { getLesson } from "@/data/curriculum";
import { parseLessonAttempt } from "@/lib/learning-progress";
import { buildOfflineTutorReply, parseTutorState, TUTOR_HISTORY_LIMIT, TUTOR_META, tutorCapability, tutorSuggestions, validateTutorInput, type TutorMistake } from "@/lib/tutor";

export const dynamic = "force-dynamic";
const historySelection = { orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }], take: TUTOR_HISTORY_LIMIT, select: { id: true, role: true, content: true, createdAt: true } };

function resultPayload(session: { id: string; metricsJson: string | null; messages: { id: string; role: string; content: string; createdAt: Date }[] } | null, level?: string | null) {
  const state = parseTutorState(session?.metricsJson);
  const lesson = state.lessonId ? getLesson(state.lessonId) : null;
  return {
    mode: "offline" as const,
    aiEnabled: false,
    capability: tutorCapability,
    sessionId: session?.id ?? null,
    messages: session ? [...session.messages].reverse() : [],
    activeLesson: lesson ? { id: lesson.id, title: lesson.title, level: lesson.level } : null,
    suggestions: tutorSuggestions(level, state.lessonId),
  };
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const [session, user] = await Promise.all([
      prisma.trainingSession.findFirst({ where: { userId: auth.userId, metaJson: TUTOR_META, status: "active" }, orderBy: { createdAt: "desc" }, include: { messages: historySelection } }),
      prisma.user.findUnique({ where: { id: auth.userId }, select: { level: true } }),
    ]);
    return NextResponse.json(resultPayload(session, user?.level), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Көмекші тарихын жүктеу мүмкін болмады. Қайта көріңіз." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 12000) return NextResponse.json({ error: "Хабарлама тым ұзын." }, { status: 413 });
    body = JSON.parse(text);
  } catch { return NextResponse.json({ error: "Хабарлама пішімі дұрыс емес." }, { status: 400 }); }
  const input = validateTutorInput(body);
  if (!input) return NextResponse.json({ error: "1–2000 таңбалы хабарлама, дұрыс режим және бар сабақ қажет." }, { status: 400 });
  try {
    const result = await prisma.$transaction(async tx => {
      // One user has one active conversation. Lock also serializes rate checks and reply order across workers.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`tutor:${auth.userId}`}))`;
      const now = new Date();
      const recentCount = await tx.trainingMessage.count({ where: { role: "user", createdAt: { gte: new Date(now.getTime() - 60_000) }, session: { userId: auth.userId, metaJson: TUTOR_META } } });
      if (recentCount >= 10) return { rateLimited: true as const, retryAfter: 60 };
      const dailyCount = await tx.trainingMessage.count({ where: { role: "user", createdAt: { gte: new Date(now.getTime() - 86_400_000) }, session: { userId: auth.userId, metaJson: TUTOR_META } } });
      if (dailyCount >= 200) return { rateLimited: true as const, retryAfter: 3600 };
      let session = await tx.trainingSession.findFirst({ where: { userId: auth.userId, metaJson: TUTOR_META, status: "active" }, orderBy: { createdAt: "desc" } });
      const user = await tx.user.findUnique({ where: { id: auth.userId }, select: { level: true } });
      if (!user) return { missingUser: true as const };
      const attempts = await tx.trainingSession.findMany({ where: { userId: auth.userId, status: "completed", metaJson: { contains: '"source":"lesson"' } }, orderBy: { updatedAt: "desc" }, take: 30, select: { id: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true } });
      const mistakes: TutorMistake[] = [];
      const seen = new Set<string>();
      let validAttempts = 0;
      for (const attempt of attempts) {
        {
          const parsed = parseLessonAttempt(attempt);
          if (!parsed?.result) continue;
          const { meta, result: metrics } = parsed;
          // Only the most recent saved result per lesson is used; earlier corrected mistakes are not resurrected.
          if (seen.has(meta.lessonId)) continue;
          seen.add(meta.lessonId);
          validAttempts++;
          for (const feedback of metrics.feedback) {
            if (feedback.correct === false && typeof feedback.exerciseId === "string") {
              mistakes.push({ lessonId: meta.lessonId, exerciseId: feedback.exerciseId, ...(typeof feedback.answer === "string" ? { answer: feedback.answer.slice(0, 240) } : {}) });
            }
          }
        }
      }
      const reply = buildOfflineTutorReply(input, { level: user.level, state: parseTutorState(session?.metricsJson), mistakes, hasAttempts: validAttempts > 0 });
      if (!session) session = await tx.trainingSession.create({ data: { userId: auth.userId, status: "active", metaJson: TUTOR_META } });
      await tx.trainingMessage.create({ data: { sessionId: session.id, role: "user", content: input.content, createdAt: now } });
      await tx.trainingMessage.create({ data: { sessionId: session.id, role: "assistant", content: reply.reply, createdAt: new Date(now.getTime() + 1) } });
      const updated = await tx.trainingSession.update({ where: { id: session.id }, data: { metricsJson: JSON.stringify(reply.state) }, include: { messages: historySelection } });
      return { payload: { ...resultPayload(updated, user.level), reply: reply.reply } };
    }, { timeout: 15000 });
    if ("rateLimited" in result) return NextResponse.json({ error: "Хабарламалар шегіне жеттіңіз. Кейінірек жалғастырыңыз." }, { status: 429, headers: { "Retry-After": String(result.retryAfter) } });
    if ("missingUser" in result) return NextResponse.json({ error: "Аккаунт табылмады. Қайта кіріңіз." }, { status: 401 });
    return NextResponse.json(result.payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Хабарламаны сақтау мүмкін болмады. Қайта көріңіз." }, { status: 500 });
  }
}
