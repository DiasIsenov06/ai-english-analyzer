import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { getLesson, type Lesson } from "@/data/curriculum";
import { gradeLesson } from "@/lib/lesson-grading";
import { prisma } from "@/lib/prisma";
import { deriveLearningProgress, LESSON_SCHEMA_VERSION, parseLessonAttempt, parseLessonMeta, PASS_ACCURACY, type LessonMeta } from "@/lib/learning-progress";
import type { LessonResult, StartLessonResponse, SubmitLessonResponse } from "@/lib/learning-types";

type LearningDb = Pick<Prisma.TransactionClient, "trainingSession" | "user" | "testResult">;

export class LearningError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function lessonContentVersion(lesson: Lesson): string {
  return createHash("sha256").update(JSON.stringify(lesson)).digest("hex").slice(0, 20);
}

export async function loadLearningProgress(userId: string, db: LearningDb = prisma) {
  const [sessions, user, diagnostic] = await Promise.all([
    db.trainingSession.findMany({
      where: { userId, metaJson: { contains: '"source":"lesson"' } },
      select: { id: true, status: true, metaJson: true, metricsJson: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: "asc" },
    }),
    db.user.findUnique({ where: { id: userId }, select: { level: true } }),
    db.testResult.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { level: true, score: true, total: true, createdAt: true } }),
  ]);
  if (!user) throw new LearningError(401, "Аккаунт табылмады. Қайта кіріңіз.");
  return deriveLearningProgress(sessions, { level: user.level, diagnostic });
}

async function lockLearner(tx: Prisma.TransactionClient, userId: string) {
  // A row lock serializes attempts for this learner, including DIFFERENT attempt IDs for the same lesson.
  // Parameterized SQL; no client-controlled identifiers or lock strings are interpolated.
  const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  if (!users.length) throw new LearningError(401, "Аккаунт табылмады. Қайта кіріңіз.");
}

export async function startLesson(userId: string, lessonId: string): Promise<StartLessonResponse> {
  const lesson = getLesson(lessonId);
  if (!lesson) throw new LearningError(404, "Сабақ табылмады.");
  return prisma.$transaction(async (tx) => {
    await lockLearner(tx, userId);
    const progress = await loadLearningProgress(userId, tx);
    if (!progress.unlockedLessonIds.includes(lessonId)) throw new LearningError(403, "Алдымен осы деңгейдегі алдыңғы сабақты 80% нәтижемен аяқтаңыз.");
    const contentVersion = lessonContentVersion(lesson);
    const meta: LessonMeta = { source: "lesson", schemaVersion: LESSON_SCHEMA_VERSION, lessonId, contentVersion };
    const metaJson = JSON.stringify(meta);
    const existing = await tx.trainingSession.findFirst({ where: { userId, status: "active", metaJson }, orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true } });
    if (existing) return { attemptId: existing.id, lessonId, startedAt: existing.createdAt.toISOString(), resumed: true };
    const session = await tx.trainingSession.create({ data: { userId, status: "active", metaJson }, select: { id: true, createdAt: true } });
    return { attemptId: session.id, lessonId, startedAt: session.createdAt.toISOString(), resumed: false };
  }, { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 20_000 });
}

export async function submitLesson(userId: string, attemptId: string, answers: string[]): Promise<SubmitLessonResponse> {
  const submission = await prisma.$transaction(async (tx) => {
    await lockLearner(tx, userId);
    const session = await tx.trainingSession.findFirst({ where: { id: attemptId, userId } });
    if (!session) throw new LearningError(404, "Сабақ әрекеті табылмады.");
    const meta = parseLessonMeta(session.metaJson);
    if (!meta) throw new LearningError(404, "Сабақ әрекеті табылмады.");
    const lesson = getLesson(meta.lessonId)!;
    if (answers.length !== lesson.exercises.length) throw new LearningError(400, "Барлық тапсырмаға жауап беріңіз.");
    if (session.status === "completed") {
      const parsed = parseLessonAttempt(session);
      if (!parsed?.result) throw new LearningError(409, "Бұл нәтиже ескі пішімде сақталған. Сабақты қайта бастаңыз.");
      return { result: parsed.result, alreadySubmitted: true };
    }
    if (session.status !== "active") throw new LearningError(409, "Бұл сабақ әрекеті жабылған. Сабақты қайта бастаңыз.");
    if (meta.contentVersion !== lessonContentVersion(lesson)) throw new LearningError(409, "Сабақ жаңартылды. Жаңа нұсқаны қайта бастаңыз.");
    const progress = await loadLearningProgress(userId, tx);
    if (!progress.unlockedLessonIds.includes(lesson.id)) throw new LearningError(403, "Алдыңғы сабақты аяқтаңыз.");
    const grade = gradeLesson(lesson, answers);
    const passed = grade.accuracy >= PASS_ACCURACY;
    const xpEarned = passed && !progress.completedLessonIds.includes(lesson.id) ? 30 + Math.round(grade.accuracy / 10) : 0;
    const result: LessonResult = {
      attemptId: session.id, lessonId: lesson.id, correct: grade.correct, total: grade.total, accuracy: grade.accuracy,
      passed, xpEarned, completedAt: new Date().toISOString(), feedback: grade.feedback,
    };
    await tx.trainingSession.update({ where: { id: session.id }, data: { status: "completed", metricsJson: JSON.stringify({ schemaVersion: LESSON_SCHEMA_VERSION, ...result }) } });
    return { result, alreadySubmitted: false };
  }, { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 20_000 });
  return { ...submission, progress: await loadLearningProgress(userId) };
}

export async function readLearningBody(request: Request, expectedKeys: string[]) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 16_384) throw new LearningError(413, "Сұрау тым үлкен.");
  let text: string;
  try { text = await request.text(); } catch { throw new LearningError(400, "Сұрау оқылмады."); }
  if (text.length > 16_384) throw new LearningError(413, "Сұрау тым үлкен.");
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw new LearningError(400, "JSON пішімі дұрыс емес."); }
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== expectedKeys.length || Object.keys(body).some((key) => !expectedKeys.includes(key))) {
    throw new LearningError(400, "Сұрау өрістері дұрыс емес.");
  }
  return body as Record<string, unknown>;
}
