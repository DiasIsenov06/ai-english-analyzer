import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), verifyToken: vi.fn(),
  sessions: [] as Record<string, any>[],
  db: {
    $queryRaw: vi.fn(), $transaction: vi.fn(),
    trainingSession: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    trainingMessage: { create: vi.fn() }, user: { findUnique: vi.fn() }, testResult: { findFirst: vi.fn() },
  },
}));
vi.mock("@/lib/requestAuth", () => ({ authenticate: mocks.auth }));
vi.mock("@/lib/auth", () => ({ getTokenFromRequest: () => "signed-token", verifyToken: mocks.verifyToken }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.db }));

import { getLesson } from "@/data/curriculum";
import { POST as start } from "@/app/api/learning/start/route";
import { POST as submit } from "@/app/api/learning/submit/route";
import { GET as progress } from "@/app/api/learning/progress/route";
import { POST as legacyComplete } from "@/app/api/training/session/[id]/complete/route";
import { POST as legacyMessage } from "@/app/api/training/session/[id]/message/route";
import { GET as getVocabulary, POST as updateVocabulary } from "@/app/api/vocabulary-progress/route";

function request(path: string, body?: unknown) {
  return new Request(`http://localhost/api/learning/${path}`, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const answers = () => getLesson("a1-01")!.exercises.map((exercise) => exercise.answer);
async function begin() { const response = await start(request("start", { lessonId: "a1-01" })); expect(response.status).toBe(200); return response.json(); }

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sessions.length = 0;
  mocks.auth.mockResolvedValue({ userId: "alice" });
  mocks.verifyToken.mockResolvedValue({ userId: "alice" });
  mocks.db.$queryRaw.mockResolvedValue([{ id: "alice" }]);
  mocks.db.$transaction.mockImplementation(async (callback) => callback(mocks.db));
  mocks.db.user.findUnique.mockResolvedValue({ level: "A1" });
  mocks.db.testResult.findFirst.mockResolvedValue(null);
  mocks.db.trainingSession.findMany.mockImplementation(async ({ where }) => mocks.sessions.filter((session) => session.userId === where.userId && (!where.metaJson || session.metaJson?.includes(where.metaJson.contains))));
  mocks.db.trainingSession.findFirst.mockImplementation(async ({ where }) => [...mocks.sessions].reverse().find((session) =>
    (!where.id || session.id === where.id) && session.userId === where.userId && (!where.status || session.status === where.status) && (!where.metaJson || session.metaJson === where.metaJson)) ?? null);
  mocks.db.trainingSession.findUnique.mockImplementation(async ({ where }) => mocks.sessions.find((session) => session.id === where.id) ?? null);
  mocks.db.trainingSession.create.mockImplementation(async ({ data }) => {
    const session = { id: `session-${mocks.sessions.length + 1}`, metricsJson: null, createdAt: new Date(), updatedAt: new Date(), ...data };
    mocks.sessions.push(session); return session;
  });
  mocks.db.trainingSession.update.mockImplementation(async ({ where, data }) => {
    const session = mocks.sessions.find((item) => item.id === where.id)!;
    Object.assign(session, data, { updatedAt: new Date() }); return session;
  });
});

describe("authenticated lesson lifecycle", () => {
  it("rejects unauthenticated progress/start/submit without database access", async () => {
    mocks.auth.mockResolvedValue({ response: NextResponse.json({ error: "Кіріңіз" }, { status: 401 }) });
    expect((await progress(request("progress"))).status).toBe(401);
    expect((await start(request("start", { lessonId: "a1-01" }))).status).toBe(401);
    expect((await submit(request("submit", { attemptId: "session", answers: answers() }))).status).toBe(401);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
    expect(mocks.db.trainingSession.findMany).not.toHaveBeenCalled();
  });

  it("uses the signed identity and ignores URL userId when loading progress", async () => {
    const response = await progress(new Request("http://localhost/api/learning/progress?userId=bob"));
    expect(response.status).toBe(200);
    expect(mocks.db.trainingSession.findMany.mock.calls[0][0].where.userId).toBe("alice");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect((await response.json()).totalXp).toBe(0);
  });

  it("resumes an active lesson and locks the learner before making a write", async () => {
    const first = await begin();
    const second = await begin();
    expect(second.attemptId).toBe(first.attemptId);
    expect(first.resumed).toBe(false);
    expect(second.resumed).toBe(true);
    expect(mocks.db.trainingSession.create).toHaveBeenCalledOnce();
    expect(mocks.db.$queryRaw.mock.calls[0][1]).toBe("alice");
    expect(mocks.db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(mocks.db.trainingSession.create.mock.invocationCallOrder[0]);
    expect(mocks.db.$transaction.mock.calls[0][1].isolationLevel).toBe("ReadCommitted");
  });

  it("cannot start a locked or unknown lesson", async () => {
    expect((await start(request("start", { lessonId: "a1-02" }))).status).toBe(403);
    expect((await start(request("start", { lessonId: "unknown-lesson" }))).status).toBe(404);
    expect(mocks.db.trainingSession.create).not.toHaveBeenCalled();
  });

  it("recomputes grades, XP and unlocks from answers on the server", async () => {
    const { attemptId } = await begin();
    const response = await submit(request("submit", { attemptId, answers: answers() }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result).toMatchObject({ correct: 6, total: 6, accuracy: 100, passed: true, xpEarned: 40 });
    expect(body.progress.totalXp).toBe(40);
    expect(body.progress.unlockedLessonIds).toContain("a1-02");
    expect(mocks.db.trainingSession.findFirst.mock.calls.at(-1)![0].where).toEqual({ id: attemptId, userId: "alice" });
  });

  it("persists a failed lesson without granting XP", async () => {
    const { attemptId } = await begin();
    const wrong = answers(); wrong[0] = "wrong"; wrong[1] = "wrong";
    const response = await submit(request("submit", { attemptId, answers: wrong }));
    const body = await response.json();
    expect(body.result).toMatchObject({ accuracy: 67, passed: false, xpEarned: 0 });
    expect(body.progress.review).toHaveLength(2);
    expect(body.progress.completedLessonIds).toEqual([]);
  });

  it("returns the same result on duplicate submission even if answers change", async () => {
    const { attemptId } = await begin();
    const first = await (await submit(request("submit", { attemptId, answers: answers() }))).json();
    const second = await (await submit(request("submit", { attemptId, answers: answers().map(() => "wrong") }))).json();
    expect(second.result).toEqual(first.result);
    expect(second.alreadySubmitted).toBe(true);
    expect(second.progress.totalXp).toBe(40);
    expect(mocks.db.trainingSession.update).toHaveBeenCalledOnce();
  });

  it("cannot farm XP using another attempt ID for an already passed lesson", async () => {
    const first = await begin();
    await submit(request("submit", { attemptId: first.attemptId, answers: answers() }));
    const second = await begin();
    expect(second.attemptId).not.toBe(first.attemptId);
    const body = await (await submit(request("submit", { attemptId: second.attemptId, answers: answers() }))).json();
    expect(body.result.xpEarned).toBe(0);
    expect(body.progress.totalXp).toBe(40);
    expect(body.progress.totalAttempts).toBe(2);
  });

  it("recovers from a post-commit progress read failure without double-awarding XP", async () => {
    const { attemptId } = await begin();
    const findMany = mocks.db.trainingSession.findMany.getMockImplementation()!;
    mocks.db.trainingSession.findMany.mockImplementationOnce(findMany).mockRejectedValueOnce(new Error("database temporarily unavailable"));
    const failedResponse = await submit(request("submit", { attemptId, answers: answers() }));
    expect(failedResponse.status).toBe(500);
    expect(mocks.sessions[0].status).toBe("completed");
    const recovered = await submit(request("submit", { attemptId, answers: answers() }));
    expect(recovered.status).toBe(200);
    const body = await recovered.json();
    expect(body.alreadySubmitted).toBe(true);
    expect(body.progress.totalXp).toBe(40);
    expect(body.progress.totalAttempts).toBe(1);
    expect(mocks.db.trainingSession.update).toHaveBeenCalledOnce();
  });

  it("cannot submit another learner's attempt", async () => {
    const { attemptId } = await begin();
    mocks.sessions[0].userId = "bob";
    expect((await submit(request("submit", { attemptId, answers: answers() }))).status).toBe(404);
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
  });

  it("rejects client XP, client user identity, blank/partial answers and oversized fields", async () => {
    expect((await start(request("start", { lessonId: "a1-01", userId: "bob" }))).status).toBe(400);
    const { attemptId } = await begin();
    expect((await submit(request("submit", { attemptId, answers: answers(), xpEarned: 9000 }))).status).toBe(400);
    expect((await submit(request("submit", { attemptId, answers: [" "] }))).status).toBe(400);
    expect((await submit(request("submit", { attemptId, answers: answers().slice(1) }))).status).toBe(400);
    expect((await submit(request("submit", { attemptId, answers: ["x".repeat(1001)] }))).status).toBe(400);
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
  });

  it("requires a fresh attempt if course content changed while the lesson was open", async () => {
    const { attemptId } = await begin();
    const meta = JSON.parse(mocks.sessions[0].metaJson);
    mocks.sessions[0].metaJson = JSON.stringify({ ...meta, contentVersion: "previous-course-version" });
    expect((await submit(request("submit", { attemptId, answers: answers() }))).status).toBe(409);
    const fresh = await begin();
    expect(fresh.attemptId).not.toBe(attemptId);
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
  });

  it("returns a controlled error for invalid JSON", async () => {
    const response = await start(new Request("http://localhost/api/learning/start", { method: "POST", body: "{bad json" }));
    expect(response.status).toBe(400);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
});

describe("legacy route bypass prevention", () => {
  it("forbids arbitrary metrics from replacing a lesson or tutor result", async () => {
    const { attemptId } = await begin();
    const response = await legacyComplete(request("legacy-complete", { metrics: { xpEarned: 99999 } }), { params: Promise.resolve({ id: attemptId }) });
    expect(response.status).toBe(409);
    mocks.sessions[0].metaJson = JSON.stringify({ source: "tutor", version: 1 });
    expect((await legacyComplete(request("legacy-complete", { metrics: { xpEarned: 99999 } }), { params: Promise.resolve({ id: attemptId }) })).status).toBe(409);
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
  });
  it("forbids injecting legacy messages into managed learning sessions", async () => {
    const { attemptId } = await begin();
    expect((await legacyMessage(request("legacy-message", { content: "hello" }), { params: Promise.resolve({ id: attemptId }) })).status).toBe(409);
    expect(mocks.db.trainingMessage.create).not.toHaveBeenCalled();
  });
});

describe("durable vocabulary notebook", () => {
  it("requires authentication and starts empty without creating a record", async () => {
    const response = await getVocabulary(request("vocabulary"));
    expect(await response.json()).toEqual({ savedWordIds: [], reviewedWordIds: [], updatedAt: null });
    expect(mocks.db.trainingSession.create).not.toHaveBeenCalled();
    mocks.auth.mockResolvedValue({ response: NextResponse.json({ error: "Кіріңіз" }, { status: 401 }) });
    expect((await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }))).status).toBe(401);
  });

  it("persists saved words across independent GET requests, scoped to the owner", async () => {
    expect((await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }))).status).toBe(200);
    const data = await (await getVocabulary(request("vocabulary"))).json();
    expect(data.savedWordIds).toEqual([1]);
    expect(data.reviewedWordIds).toEqual([]);
    expect(typeof data.updatedAt).toBe("string");
    mocks.auth.mockResolvedValue({ userId: "bob" });
    expect((await (await getVocabulary(request("vocabulary"))).json()).savedWordIds).toEqual([]);
  });

  it("saves and reviews idempotently, then removes both flags", async () => {
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }));
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }));
    expect(mocks.db.trainingSession.create).toHaveBeenCalledOnce();
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "review" }));
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "review" }));
    expect(mocks.db.trainingSession.update).toHaveBeenCalledOnce();
    expect((await (await getVocabulary(request("vocabulary"))).json()).reviewedWordIds).toEqual([1]);
    const removed = await (await updateVocabulary(request("vocabulary", { wordId: 1, action: "remove" }))).json();
    expect(removed.savedWordIds).toEqual([]);
    expect(removed.reviewedWordIds).toEqual([]);
  });

  it("merges separate word updates without replacing the existing notebook", async () => {
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }));
    await updateVocabulary(request("vocabulary", { wordId: 2, action: "save" }));
    expect((await (await getVocabulary(request("vocabulary"))).json()).savedWordIds).toEqual([1, 2]);
    expect(mocks.db.$queryRaw).toHaveBeenCalledTimes(2);
    expect(mocks.db.trainingSession.create).toHaveBeenCalledOnce();
  });

  it("requires saving before review and validates the authoritative word IDs", async () => {
    expect((await updateVocabulary(request("vocabulary", { wordId: 1, action: "review" }))).status).toBe(409);
    expect((await updateVocabulary(request("vocabulary", { wordId: 999999, action: "save" }))).status).toBe(400);
    expect((await updateVocabulary(request("vocabulary", { wordId: "1", action: "save" }))).status).toBe(400);
    expect((await updateVocabulary(request("vocabulary", { wordId: 1, action: "mastered" }))).status).toBe(400);
    expect((await updateVocabulary(request("vocabulary", { wordId: 1, action: "save", userId: "bob" }))).status).toBe(400);
    expect(mocks.db.trainingSession.create).not.toHaveBeenCalled();
  });

  it("does not turn self-marked vocabulary into XP or measured skill accuracy", async () => {
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }));
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "review" }));
    const data = await (await progress(request("progress"))).json();
    expect(data.totalXp).toBe(0);
    expect(data.totalAttempts).toBe(0);
    expect(data.accuracy).toBeNull();
    const notebook = mocks.sessions[0];
    expect((await legacyComplete(request("legacy-complete", { metrics: { savedWordIds: [99999] } }), { params: Promise.resolve({ id: notebook.id }) })).status).toBe(409);
  });

  it("reports malformed persisted notebook state rather than silently resetting it", async () => {
    await updateVocabulary(request("vocabulary", { wordId: 1, action: "save" }));
    mocks.sessions[0].metricsJson = '{"schemaVersion":1,"savedWordIds":[99999],"reviewedWordIds":[]}';
    expect((await getVocabulary(request("vocabulary"))).status).toBe(409);
    expect((await updateVocabulary(request("vocabulary", { wordId: 2, action: "save" }))).status).toBe(409);
    expect(mocks.db.trainingSession.update).not.toHaveBeenCalled();
  });
});
