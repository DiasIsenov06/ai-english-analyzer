import { NextResponse } from "next/server";
import { ALL_QUESTIONS, getLevelFromScore, getStrengthsAndWeaknesses } from "@/data/testQuestions";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { prisma } from "@/lib/prisma";

export class AssessmentError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function gradeAssessment(answers: unknown) {
  if (!Array.isArray(answers) || answers.length !== ALL_QUESTIONS.length || answers.some((answer, index) =>
    typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= (ALL_QUESTIONS[index].options?.length ?? 0))) {
    throw new AssessmentError(400, `Барлық ${ALL_QUESTIONS.length} сұраққа жарамды жауап таңдаңыз.`);
  }
  const correct = ALL_QUESTIONS.filter((question, index) => answers[index] === question.correctIndex);
  const grammarScore = correct.filter((question) => question.type === "grammar").length;
  const vocabularyScore = correct.filter((question) => question.type === "vocabulary").length;
  const correctionScore = correct.filter((question) => question.type === "correction").length;
  const score = correct.length;
  const total = ALL_QUESTIONS.length;
  const { strengths, weaknesses } = getStrengthsAndWeaknesses(grammarScore, vocabularyScore, correctionScore);
  return {
    score, total, level: getLevelFromScore(score, total),
    // Raw correct-answer counts: grammar / 5, vocabulary / 5, correction / 3.
    // Existing stored records and profile consumers use these units.
    grammarScore, vocabularyScore, correctionScore,
    strengths: JSON.stringify(strengths), weaknesses: JSON.stringify(weaknesses),
  };
}

/** Shared by the current endpoint and legacy aliases so client-provided scores cannot bypass grading. */
export async function submitAssessmentRequest(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    if (Number(request.headers.get("content-length") ?? "0") > 4096) throw new AssessmentError(413, "Сұрау тым үлкен.");
    const text = await request.text();
    if (text.length > 4096) throw new AssessmentError(413, "Сұрау тым үлкен.");
    let body: unknown;
    try { body = JSON.parse(text); } catch { throw new AssessmentError(400, "JSON пішімі дұрыс емес."); }
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 1 || !("answers" in body)) {
      throw new AssessmentError(400, "Тек answers массивін жіберіңіз. Баға мен деңгей серверде есептеледі.");
    }
    const grade = gradeAssessment((body as { answers: unknown }).answers);
    const payload = await prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${auth.userId} FOR UPDATE`;
      if (!users.length) throw new AssessmentError(401, "Аккаунт табылмады. Қайта кіріңіз.");
      const result = await tx.testResult.create({ data: { userId: auth.userId, ...grade } });
      const user = await tx.user.update({
        where: { id: auth.userId }, data: { level: grade.level, hasCompletedOnboarding: true },
        select: { id: true, email: true, level: true, goal: true, hasCompletedOnboarding: true },
      });
      return { result, user };
    }, { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 20_000 });
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof AssessmentError ? error.message : "Диагностика нәтижесі сақталмады. Қайта көріңіз." }, { status: error instanceof AssessmentError ? error.status : 500 });
  }
}

export async function latestAssessmentRequest(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  try {
    const result = await prisma.testResult.findFirst({ where: { userId: auth.userId }, orderBy: { createdAt: "desc" } });
    return NextResponse.json({ result }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Диагностика нәтижесі жүктелмеді." }, { status: 500 });
  }
}
