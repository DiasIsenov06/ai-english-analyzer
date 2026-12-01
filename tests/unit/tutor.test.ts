import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { curriculum } from "@/data/curriculum";
import { buildOfflineTutorReply, parseTutorState, TUTOR_HISTORY_LIMIT, TUTOR_META, tutorCapability, validateTutorInput } from "@/lib/tutor";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  db: {
    trainingSession: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    trainingMessage: { count: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  },
}));
vi.mock("@/lib/requestAuth", () => ({ authenticate: mocks.auth, authenticateLearner: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.db }));
import { GET, POST } from "@/app/api/tutor/route";

const lesson = () => curriculum[0];
function post(body: unknown) { return POST(new Request("http://localhost/api/tutor", { method: "POST", body: JSON.stringify(body) })); }

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('GROQ_TUTOR_ENABLED', 'false');
  mocks.auth.mockResolvedValue({ userId: "alice" });
  mocks.db.$transaction.mockImplementation(async fn => fn(mocks.db));
  mocks.db.$queryRaw.mockResolvedValue([]);
  mocks.db.trainingMessage.count.mockResolvedValue(0);
  mocks.db.trainingSession.findFirst.mockResolvedValue(null);
  mocks.db.trainingSession.findMany.mockResolvedValue([]);
  mocks.db.trainingSession.create.mockResolvedValue({ id: "alice-tutor", metricsJson: null });
  mocks.db.user.findUnique.mockResolvedValue({ level: "A1" });
  mocks.db.trainingMessage.create.mockResolvedValue({});
  mocks.db.trainingSession.update.mockImplementation(async args => ({ id: "alice-tutor", metricsJson: args.data.metricsJson, messages: [] }));
});
afterEach(() => vi.unstubAllEnvs());

describe("offline curriculum tutor", () => {
  it('translates known words into saveable cards and does not invent unknown translations', () => {
    const known = buildOfflineTutorReply({ content: 'hello сөзін қазақшаға аудар', mode: 'chat' });
    expect(known.words).toHaveLength(1);
    expect(known.words[0]).toMatchObject({ word: 'hello', kz: 'сәлем', level: 'A1' });
    expect(known.state.lastMode).toBe('translate');
    const unknown = buildOfflineTutorReply({ content: 'qxzyxyz', mode: 'translate' });
    expect(unknown.words).toEqual([]);
    expect(unknown.reply).toContain('табылмады');
    const practice = buildOfflineTutorReply({ content: 'Жаттығу бер', mode: 'chat' });
    expect(practice.state.exerciseId).toBeTruthy();
  });
  it('keeps short dictionary words and sentences mentioning practice attached to the active exercise', () => {
    const start = buildOfflineTutorReply({ content: 'Жаттығу бер', mode: 'chat', lessonId: lesson().id });
    for (const content of ['hello', 'I practice every day']) {
      const followup = buildOfflineTutorReply({ content, mode: 'chat' }, { state: start.state });
      const explicitPractice = buildOfflineTutorReply({ content, mode: 'practice' }, { state: start.state });
      expect(followup).toEqual(explicitPractice);
      expect(followup.words).toEqual([]);
      expect(followup.state.exerciseId).not.toBe(start.state.exerciseId);
    }
    const translation = buildOfflineTutorReply({ content: 'hello сөзін аудар', mode: 'chat' }, { state: start.state });
    expect(translation.words[0].word).toBe('hello');
    expect(translation.state.lastMode).toBe('translate');
  });
  it("accepts only known modes, real lessons and bounded text", () => {
    expect(validateTutorInput({ content: "Сәлем", mode: "practice", lessonId: lesson().id })).toBeTruthy();
    for (const value of [null, [], { content: "", mode: "practice" }, { content: "x".repeat(2001), mode: "practice" }, { content: "hi", mode: "admin" }, { content: "hi", mode: "practice", lessonId: "invented" }]) expect(validateTutorInput(value)).toBeNull();
  });

  it("explains actual lesson material and makes offline limits explicit", () => {
    const result = buildOfflineTutorReply({ content: "Түсіндір", mode: "explain", lessonId: lesson().id });
    expect(result.reply).toContain(lesson().explanation);
    expect(result.reply).toContain(lesson().examples[0]);
    expect(tutorCapability.limitations.join(" ")).toContain("AI-сыз");
    expect(tutorCapability.limitations.join(" ")).toContain("XP берілмейді");
  });

  it("checks a reply against the previous specific exercise, then advances", () => {
    const start = buildOfflineTutorReply({ content: "Бастау", mode: "practice", lessonId: lesson().id });
    const exercise = lesson().exercises[0];
    expect(start.state.exerciseId).toBe(exercise.id);
    const answer = buildOfflineTutorReply({ content: exercise.answer, mode: "practice", lessonId: lesson().id }, { state: start.state });
    expect(answer.reply).toContain("Дұрыс жауап!");
    expect(answer.reply).toContain(exercise.explanation);
    expect(answer.state.exerciseId).toBe(lesson().exercises[1].id);
    expect(answer.state).not.toHaveProperty("xp");
  });

  it("accepts numeric choice answers without pretending to score an essay", () => {
    const chosen = curriculum.find(l => l.exercises[0].options?.includes(l.exercises[0].answer))!;
    const start = buildOfflineTutorReply({ content: "Бастау", mode: "practice", lessonId: chosen.id });
    const index = chosen.exercises[0].options!.indexOf(chosen.exercises[0].answer) + 1;
    const answer = buildOfflineTutorReply({ content: String(index), mode: "practice", lessonId: chosen.id }, { state: start.state });
    expect(answer.reply).toContain("Дұрыс жауап!");
    const essay = buildOfflineTutorReply({ content: "This is my essay. ".repeat(30), mode: "practice", lessonId: chosen.id }, { state: start.state });
    expect(essay.reply).toContain("эссені бағаламаймын");
    expect(essay.state.exerciseId).toBe(start.state.exerciseId);
  });

  it("distinguishes no measured history from no errors in measured history", () => {
    expect(buildOfflineTutorReply({ content: "Қателер", mode: "review" }).reply).toContain("сақталған сабақ нәтижесі жоқ");
    expect(buildOfflineTutorReply({ content: "Қателер", mode: "review" }, { hasAttempts: true }).reply).toContain("қайталайтын қате жоқ");
    const result = buildOfflineTutorReply({ content: "Қателер", mode: "review" }, { hasAttempts: true, mistakes: [{ lessonId: lesson().id, exerciseId: lesson().exercises[0].id, answer: "wrong answer" }] });
    expect(result.reply).toContain("wrong answer");
    expect(result.reply).toContain(lesson().exercises[0].explanation);
  });

  it("does not turn unknown saved state into an invented lesson or score", () => {
    expect(parseTutorState("not json").lessonId).toBeNull();
    expect(parseTutorState(JSON.stringify({ lessonId: "fake", exerciseId: "fake", practiceIndex: -2, xp: 5000 }))).toEqual({ lessonId: null, exerciseId: null, practiceIndex: 0, lastMode: "practice" });
  });

  it("does not interpret an answer as navigation to a different lesson", () => {
    const start = buildOfflineTutorReply({ content: "Бастау", mode: "practice", lessonId: lesson().id });
    const reply = buildOfflineTutorReply({ content: curriculum[1].title, mode: "practice" }, { state: start.state });
    expect(reply.state.lessonId).toBe(lesson().id);
    expect(reply.reply).toContain(lesson().exercises[0].explanation);
  });
});

describe("private tutor API", () => {
  it("requires authentication before accessing any history", async () => {
    mocks.auth.mockResolvedValue({ response: new Response("", { status: 401 }) });
    expect((await GET(new Request("http://localhost/api/tutor"))).status).toBe(401);
    expect((await post({ content: "Бастау", mode: "practice" })).status).toBe(401);
    expect(mocks.db.trainingSession.findFirst).not.toHaveBeenCalled();
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("filters history by signed identity, source and bounded retrieval", async () => {
    const result = await GET(new Request("http://localhost/api/tutor?userId=bob"));
    expect(result.status).toBe(200);
    const query = mocks.db.trainingSession.findFirst.mock.calls[0][0];
    expect(query.where).toEqual({ userId: "alice", metaJson: TUTOR_META, status: "active" });
    expect(query.include.messages.take).toBe(TUTOR_HISTORY_LIMIT);
    expect(await result.json()).toMatchObject({ mode: "offline", aiEnabled: false, messages: [], sessionId: null });
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("rejects malformed or oversized content before starting a transaction", async () => {
    expect((await POST(new Request("http://localhost/api/tutor", { method: "POST", body: "{" }))).status).toBe(400);
    expect((await post({ content: "x".repeat(2001), mode: "practice" })).status).toBe(400);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("atomically stores one owner-scoped pair and no XP/skill metrics", async () => {
    const result = await post({ content: "Бастау", mode: "practice", lessonId: lesson().id, userId: "bob", xp: 5000 });
    expect(result.status).toBe(200);
    expect(mocks.db.$queryRaw).toHaveBeenCalledOnce();
    expect(mocks.db.trainingSession.create.mock.calls[0][0].data).toMatchObject({ userId: "alice", metaJson: TUTOR_META });
    expect(mocks.db.trainingMessage.create).toHaveBeenCalledTimes(2);
    expect(mocks.db.trainingMessage.create.mock.calls.map(call => call[0].data.role)).toEqual(["user", "assistant"]);
    const state = JSON.parse(mocks.db.trainingSession.update.mock.calls[0][0].data.metricsJson);
    expect(state).not.toHaveProperty("xp");
    expect(state).not.toHaveProperty("accuracy");
    expect((await result.json()).mode).toBe("offline");
  });

  it("enforces shared database rate limits before creating a message", async () => {
    mocks.db.trainingMessage.count.mockResolvedValueOnce(10);
    const result = await post({ content: "Бастау", mode: "practice" });
    expect(result.status).toBe(429);
    expect(result.headers.get("Retry-After")).toBe("60");
    expect(mocks.db.trainingMessage.create).not.toHaveBeenCalled();
    expect(mocks.db.trainingSession.create).not.toHaveBeenCalled();
  });

  it("also bounds a user's total messages over the last 24 hours", async () => {
    mocks.db.trainingMessage.count.mockResolvedValueOnce(0).mockResolvedValueOnce(200);
    const result = await post({ content: "Бастау", mode: "practice" });
    expect(result.status).toBe(429);
    expect(result.headers.get("Retry-After")).toBe("3600");
    expect(mocks.db.trainingMessage.create).not.toHaveBeenCalled();
  });

  it("hides database/provider details when storage fails", async () => {
    mocks.db.$transaction.mockRejectedValue(new Error("secret database connection details"));
    const result = await post({ content: "Бастау", mode: "practice" });
    expect(result.status).toBe(500);
    expect(await result.text()).not.toContain("secret");
  });
});
