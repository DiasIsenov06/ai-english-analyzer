import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  db: { $transaction: vi.fn(), $queryRaw: vi.fn(), testResult: { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() }, user: { update: vi.fn() } },
}));
vi.mock("@/lib/requestAuth", () => ({ authenticate: mocks.auth, authenticateLearner: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.db }));

import { ALL_QUESTIONS } from "@/data/testQuestions";
import { gradeAssessment } from "@/lib/assessment";
import { GET, POST } from "@/app/api/assessment/route";
import { POST as legacyLatest } from "@/app/api/test-results/route";
import { POST as legacyHistory } from "@/app/api/test/results/route";

function answerCount(count: number) {
  return ALL_QUESTIONS.map((question, index) => index < count ? question.correctIndex! : (question.correctIndex! + 1) % question.options!.length);
}
function request(body: unknown) { return new Request("http://localhost/api/assessment", { method: "POST", body: JSON.stringify(body) }); }

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: "alice" });
  mocks.db.$transaction.mockImplementation(async (fn) => fn(mocks.db));
  mocks.db.$queryRaw.mockResolvedValue([{ id: "alice" }]);
  mocks.db.testResult.create.mockImplementation(async ({ data }) => ({ id: "result-1", createdAt: new Date("2026-11-29T00:00:00Z"), ...data }));
  mocks.db.testResult.findFirst.mockResolvedValue(null);
  mocks.db.user.update.mockImplementation(async ({ data }) => ({ id: "alice", email: "alice@example.invalid", goal: "General English", ...data }));
});

describe("diagnostic scoring", () => {
  it.each([[0, "A1"], [4, "A1"], [5, "A2"], [7, "A2"], [8, "B1"], [10, "B1"], [11, "B2"], [13, "B2"]])("derives %i correct answers as conservative practice level %s", (count, level) => {
    expect(gradeAssessment(answerCount(count as number))).toMatchObject({ score: count, total: 13, level });
  });
  it("stores section results as raw counts, not fabricated percentages", () => {
    expect(gradeAssessment(answerCount(13))).toMatchObject({ grammarScore: 5, vocabularyScore: 5, correctionScore: 3 });
    expect(gradeAssessment(answerCount(6))).toMatchObject({ grammarScore: 5, vocabularyScore: 1, correctionScore: 0 });
    expect(JSON.parse(gradeAssessment(answerCount(6)).weaknesses)).toEqual(["Vocabulary", "Sentence Correction"]);
  });
  it.each([null, {}, [], [0], Array(14).fill(0), Array(13).fill(-1), Array(13).fill(4), Array(13).fill(0.5), Array(13).fill("0")])("rejects missing, partial or out-of-range answers", (answers) => {
    expect(() => gradeAssessment(answers)).toThrow();
  });
  it("keeps every configured option index consistent with its answer text", () => {
    expect(ALL_QUESTIONS).toHaveLength(13);
    for (const question of ALL_QUESTIONS) expect(question.options![question.correctIndex!]).toBe(question.correctAnswer);
  });
});

describe("server-authoritative diagnostic persistence", () => {
  it("requires authentication on current and legacy submission endpoints", async () => {
    mocks.auth.mockResolvedValue({ response: NextResponse.json({ error: "Кіріңіз" }, { status: 401 }) });
    for (const handler of [POST, legacyLatest, legacyHistory]) expect((await handler(request({ answers: answerCount(13) }))).status).toBe(401);
    expect((await GET(new Request("http://localhost/api/assessment"))).status).toBe(401);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it("atomically saves the recomputed result and updates only the signed user's level", async () => {
    const response = await POST(request({ answers: answerCount(9) }));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result).toMatchObject({ userId: "alice", score: 9, total: 13, level: "B1", grammarScore: 5, vocabularyScore: 4, correctionScore: 0 });
    expect(body.user).toMatchObject({ id: "alice", level: "B1", hasCompletedOnboarding: true });
    expect(body.user.password).toBeUndefined();
    expect(mocks.db.user.update.mock.calls[0][0]).toEqual({
      where: { id: "alice" }, data: { level: "B1", hasCompletedOnboarding: true },
      select: { id: true, email: true, level: true, goal: true, hasCompletedOnboarding: true },
    });
    expect(mocks.db.$transaction).toHaveBeenCalledOnce();
    expect(mocks.db.$queryRaw.mock.calls[0][1]).toBe("alice");
  });
  it("rejects forged scores/CEFR/owner at every write URL without any database write", async () => {
    for (const handler of [POST, legacyLatest, legacyHistory]) {
      expect((await handler(request({ score: 13, total: 13, level: "C2" }))).status).toBe(400);
      expect((await handler(request({ answers: answerCount(0), score: 13 }))).status).toBe(400);
      expect((await handler(request({ answers: answerCount(13), userId: "bob" }))).status).toBe(400);
    }
    expect(mocks.db.testResult.create).not.toHaveBeenCalled();
    expect(mocks.db.user.update).not.toHaveBeenCalled();
  });
  it("accepts answers-only submissions on legacy aliases using the same server grading", async () => {
    for (const handler of [legacyLatest, legacyHistory]) {
      const response = await handler(request({ answers: answerCount(4) }));
      expect(response.status).toBe(200);
      expect((await response.json()).result).toMatchObject({ score: 4, total: 13, level: "A1" });
    }
  });
  it("does not create a result for an account that no longer exists", async () => {
    mocks.db.$queryRaw.mockResolvedValue([]);
    expect((await POST(request({ answers: answerCount(13) }))).status).toBe(401);
    expect(mocks.db.testResult.create).not.toHaveBeenCalled();
  });
  it("scopes latest result to the signed account, including empty history", async () => {
    const response = await GET(new Request("http://localhost/api/assessment?userId=bob"));
    expect(await response.json()).toEqual({ result: null });
    expect(mocks.db.testResult.findFirst.mock.calls[0][0].where).toEqual({ userId: "alice" });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("rejects invalid JSON without a server error or write", async () => {
    expect((await POST(new Request("http://localhost/api/assessment", { method: "POST", body: "{bad json" }))).status).toBe(400);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
});
