import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateLearner as authenticate } from "@/lib/requestAuth";
import { buildCurriculumSchedule, CURRICULUM_PLAN_SOURCE, diagnosticWeakFocus, learnerLevel, parsePlanMeta } from "@/lib/plan-curriculum";
import { dateKey, deriveLearningProgress } from "@/lib/learning-progress";
import { getLesson } from "@/data/curriculum";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.response) return auth.response;
  let replacePlanId: string | undefined;
  try {
    const raw = await request.text();
    if (raw.length > 4096) throw new Error("invalid");
    if (raw) {
      const body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body) || (body.replacePlanId !== undefined && (typeof body.replacePlanId !== "string" || body.replacePlanId.length > 100))) throw new Error("invalid");
      replacePlanId = body.replacePlanId;
    }
  } catch { return NextResponse.json({ error: "Жоспар сұрауының пішімі дұрыс емес." }, { status: 400 }); }
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`plan:${auth.userId}`}))`;
      const user = await tx.user.findUnique({ where: { id: auth.userId } });
      if (!user) return { missingUser: true as const };
      const existingPlan = await tx.studyPlan.findFirst({ where: { userId: auth.userId }, orderBy: { createdAt: "desc" } });
      const existingMeta = existingPlan?.metaJson ? parsePlanMeta(existingPlan.metaJson) : null;
      if (existingPlan && (!replacePlanId || existingMeta?.replacedPlanId === replacePlanId)) return { ok: true, alreadyExists: true, planId: existingPlan.id };
      if (replacePlanId && existingPlan?.id !== replacePlanId) return { changedPlan: true as const };
      if (replacePlanId && existingPlan?.createdAt && Date.now() - existingPlan.createdAt.getTime() < 30000) return { rateLimited: true as const };
      const latestResult = await tx.testResult.findFirst({ where: { userId: auth.userId }, orderBy: { createdAt: "desc" } });
      const level = learnerLevel(latestResult?.level ?? user.level);
      const sessions = await tx.trainingSession.findMany({ where: { userId: auth.userId, status: "completed", metaJson: { contains: '"source":"lesson"' } }, orderBy: { updatedAt: "desc" }, take: 1000 });
      const progress = deriveLearningProgress(sessions, { level });
      const measuredWeakest = progress.skills.filter(skill => skill.total > 0).sort((a, b) => (a.accuracy ?? 100) - (b.accuracy ?? 100))[0];
      const weakFocus = measuredWeakest?.skill ?? diagnosticWeakFocus(latestResult);
      const schedule = buildCurriculumSchedule(level, weakFocus, progress.review.filter(item => item.skill === weakFocus).map(item => item.lessonId));
      const today = dateKey(new Date());
      const start = new Date(`${today}T00:00:00+05:00`);
      const plan = await tx.studyPlan.create({ data: {
        userId: auth.userId,
        metaJson: JSON.stringify({ source: CURRICULUM_PLAN_SOURCE, schemaVersion: 1, level, goal: user.goal ?? null, weakFocus, duration_days: 28, basedOnDiagnosticId: latestResult?.id ?? null, replacedPlanId: existingPlan?.id ?? null }),
        days: { create: schedule.map((day, index) => ({
          dayIndex: index + 1, date: new Date(start.getTime() + index * 86_400_000), dataJson: JSON.stringify(day), status: "pending",
          tasks: { create: [
            { type: "lesson", title: day.kind === "lesson" ? "Ереже мен мысалдарды түсіну" : "Өткен тақырыпты еске түсіру", contentJson: JSON.stringify({ lessonId: day.lessonId, description: getLesson(day.lessonId)!.objective, evidence: "lesson-pass" }), orderIndex: 1, status: "pending" },
            { type: "practice", title: "Сабақ тапсырмаларын орындау", contentJson: JSON.stringify({ lessonIds: day.reviewLessonIds, evidence: "lesson-pass", minimumAccuracy: 80 }), orderIndex: 2, status: "pending" },
            { type: "review", title: "Қате жауаптарды түсініп, бекіту", contentJson: JSON.stringify({ lessonIds: day.reviewLessonIds, focus: weakFocus, evidence: "lesson-pass", minimumAccuracy: 80 }), orderIndex: 3, status: "pending" },
          ] },
        })) },
      } });
      return { ok: true, planId: plan.id, level, weakFocus };
    }, { timeout: 20000 });
    if ("missingUser" in result) return NextResponse.json({ error: "Аккаунт табылмады." }, { status: 404 });
    if ("changedPlan" in result) return NextResponse.json({ error: "Жоспар өзгерген. Бетті жаңартып, қайта көріңіз." }, { status: 409 });
    if ("rateLimited" in result) return NextResponse.json({ error: "Жоспар жаңа ғана құрылды. Жаңарту алдында 30 секунд күтіңіз." }, { status: 429, headers: { "Retry-After": "30" } });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Жоспарды сақтау мүмкін болмады. Қайта көріңіз." }, { status: 500 });
  }
}
