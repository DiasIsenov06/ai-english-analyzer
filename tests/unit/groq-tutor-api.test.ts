import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TUTOR_META, parseTutorState } from '@/lib/tutor';
import { encodeTutorReply } from '@/lib/tutor-messages';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), fetch: vi.fn(),
  db: {
    trainingSession: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    trainingMessage: { count: vi.fn(), create: vi.fn() }, user: { findUnique: vi.fn() },
    $queryRaw: vi.fn(), $transaction: vi.fn(),
  },
}));
vi.mock('@/lib/requestAuth', () => ({ authenticateLearner: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
import { GET, POST } from '@/app/api/tutor/route';

type Message = { id: string; sessionId: string; role: string; content: string; createdAt: Date };
type Session = { id: string; userId: string; metaJson: string; status: string; metricsJson: string | null };
let session: Session | null;
let messages: Message[];
let transactionDepth: number;
const word = { word: 'resilience', kz: 'төзімділік', transcription: '', example: 'She showed resilience.', level: 'B2' as const };
const generated = { reply: 'Resilience — төзімділік.', words: [word] };
const response = () => new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(generated) } }] }));
const stored = () => session && { ...session, messages: [...messages].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id)) };
const send = (content = 'resilience сөзін аудар') => POST(new Request('http://localhost/api/tutor', { method: 'POST', body: JSON.stringify({ content, mode: 'chat', userId: 'someone-else' }) }));

beforeEach(() => {
  vi.clearAllMocks(); session = null; messages = []; transactionDepth = 0;
  vi.stubEnv('GROQ_TUTOR_ENABLED', 'true'); vi.stubEnv('GROQ_API_KEY', 'synthetic-key-never-live'); vi.stubEnv('GROQ_MODEL', ''); vi.stubEnv('AI_ENABLED', 'false');
  vi.stubGlobal('fetch', mocks.fetch);
  mocks.auth.mockResolvedValue({ userId: 'alice' });
  mocks.db.$transaction.mockImplementation(async callback => { transactionDepth++; try { return await callback(mocks.db); } finally { transactionDepth--; } });
  mocks.db.$queryRaw.mockResolvedValue([]);
  mocks.db.trainingMessage.count.mockResolvedValue(0);
  mocks.db.user.findUnique.mockResolvedValue({ level: 'B2', role: 'user', isSuspended: false });
  mocks.db.trainingSession.findMany.mockResolvedValue([]);
  mocks.db.trainingSession.findFirst.mockImplementation(async ({ where }) => session && where.userId === session.userId && (!where.id || where.id === session.id) && where.metaJson === TUTOR_META ? stored() : null);
  mocks.db.trainingSession.create.mockImplementation(async ({ data }) => { session = { id: 'alice-tutor', metricsJson: null, ...data }; return stored(); });
  mocks.db.trainingSession.update.mockImplementation(async ({ data }) => { Object.assign(session!, data); return stored(); });
  mocks.db.trainingMessage.create.mockImplementation(async ({ data }) => { const message = { id: 'message-' + (messages.length + 1), ...data }; messages.push(message); return message; });
  mocks.fetch.mockImplementation(async () => { expect(transactionDepth).toBe(0); return response(); });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('owner-scoped Groq tutor turns', () => {
  it('calls Groq outside transactions, persists words and reads them after a fresh GET', async () => {
    const sent = await send();
    expect(sent.status).toBe(200);
    expect(mocks.db.$transaction).toHaveBeenCalledTimes(2);
    expect(mocks.fetch).toHaveBeenCalledOnce();
    const data = await sent.json();
    expect(data).toMatchObject({ mode: 'groq', aiEnabled: true, pending: false });
    expect(data.messages.map((message: { role: string }) => message.role)).toEqual(['user', 'assistant']);
    expect(data.messages[1]).toMatchObject({ content: generated.reply, provider: 'groq', words: [word] });
    expect(session?.userId).toBe('alice');
    expect(JSON.parse(session!.metricsJson!)).not.toHaveProperty('pending');
    expect(JSON.parse(session!.metricsJson!)).not.toHaveProperty('xp');
    const reloaded = await (await GET(new Request('http://localhost/api/tutor?userId=someone-else'))).json();
    expect(reloaded.messages).toEqual(data.messages);
    expect(JSON.stringify(reloaded)).not.toContain('synthetic-key');
    expect(mocks.db.trainingSession.findMany.mock.calls[0][0].where.userId).toBe('alice');
  });
  it('returns a truthful offline answer when Groq fails, keeping the pair and words usable', async () => {
    mocks.fetch.mockResolvedValue(new Response('upstream private key details', { status: 429 }));
    const result = await send('hello сөзін аудар');
    expect(result.status).toBe(200);
    const data = await result.json();
    expect(data.mode).toBe('offline');
    expect(data.aiEnabled).toBe(false);
    expect(data.notice).toContain('шегіне');
    expect(data.capability.limitations.join(' ')).toContain('Groq');
    expect(data.capability.limitations.join(' ')).not.toContain('Қазір сыртқы AI-ға мәтін жіберілмейді');
    expect(data.messages[1]).toMatchObject({ provider: 'offline', words: [expect.objectContaining({ word: 'hello' })] });
    expect(data.messages[1].content).toContain(data.notice);
    expect(JSON.stringify(data)).not.toContain('upstream');
    expect(JSON.parse(session!.metricsJson!)).not.toHaveProperty('pending');
  });
  it('does not send a duplicate parallel turn and exposes pending state to reloads', async () => {
    let finish!: (value: Response) => void;
    mocks.fetch.mockImplementation(() => new Promise<Response>(resolve => { expect(transactionDepth).toBe(0); finish = resolve; }));
    const first = send();
    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce());
    const current = await (await GET(new Request('http://localhost/api/tutor'))).json();
    expect(current.pending).toBe(true);
    expect(current.messages.map((message: { role: string }) => message.role)).toEqual(['user']);
    const duplicate = await send();
    expect(duplicate.status).toBe(409);
    expect(duplicate.headers.get('Retry-After')).toBe('2');
    expect(mocks.fetch).toHaveBeenCalledOnce();
    finish(response());
    expect((await first).status).toBe(200);
    expect(messages).toHaveLength(2);
  });
  it('never lets a delayed provider overwrite a newer reservation', async () => {
    mocks.fetch.mockImplementation(async () => {
      expect(transactionDepth).toBe(0);
      session!.metricsJson = JSON.stringify({ ...parseTutorState(null), pending: { id: 'newer-turn', startedAt: Date.now() } });
      return response();
    });
    const result = await send();
    expect(result.status).toBe(409);
    expect(JSON.parse(session!.metricsJson!).pending.id).toBe('newer-turn');
    expect(messages.map(message => message.role)).toEqual(['user']);
  });
  it('recovers a dead reservation without mixing its unanswered turn with the new answer', async () => {
    session = { id: 'alice-tutor', userId: 'alice', status: 'active', metaJson: TUTOR_META, metricsJson: JSON.stringify({ ...parseTutorState(null), pending: { id: 'dead-turn', startedAt: Date.now() - 61000 } }) };
    messages = [{ id: 'old-user', sessionId: session.id, role: 'user', content: 'An interrupted question', createdAt: new Date(Date.now() - 61000) }];
    const result = await send();
    expect(result.status).toBe(200);
    const data = await result.json();
    expect(data.messages.map((message: { role: string }) => message.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(data.messages[1]).toMatchObject({ provider: 'offline', words: [] });
    expect(data.messages[1].content).toContain('аяқталмай');
    expect(data.messages[3].provider).toBe('groq');
  });
  it('sends decoded conversational text, not storage metadata or client-supplied identity', async () => {
    session = { id: 'alice-tutor', userId: 'alice', status: 'active', metaJson: TUTOR_META, metricsJson: null };
    messages = [{ id: 'old-answer', sessionId: session.id, role: 'assistant', content: encodeTutorReply(generated, 'groq'), createdAt: new Date(Date.now() - 1000) }];
    await send('Маған мысал бер');
    const body = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    expect(body.messages[1].role).toBe('assistant');
    expect(body.messages[1].content).toContain(generated.reply);
    expect(body.messages[1].content).toContain('"word":"resilience"');
    expect(JSON.stringify(body)).not.toContain('someone-else');
    expect(JSON.stringify(body)).not.toContain('alice-tutor');
    expect(JSON.stringify(body)).not.toContain('barys-tutor-message');
  });
  it('rechecks role before persisting a response after an account is restricted', async () => {
    mocks.fetch.mockImplementation(async () => {
      mocks.db.user.findUnique.mockResolvedValue({ role: 'admin', isSuspended: false });
      return response();
    });
    expect((await send()).status).toBe(409);
    expect(messages.map(message => message.role)).toEqual(['user']);
  });
});
