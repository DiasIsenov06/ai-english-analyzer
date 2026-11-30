import { curriculum, getLesson, LEVELS, type CefrLevel, type Lesson } from "@/data/curriculum";
import type { LearningProgress, LearningSkill } from "@/lib/learning-types";

export const CURRICULUM_PLAN_SOURCE = "curriculum-plan";
export type CurriculumPlanMeta = { source: typeof CURRICULUM_PLAN_SOURCE; schemaVersion: 1; level: CefrLevel; weakFocus: LearningSkill; duration_days: 28; goal: string | null; basedOnDiagnosticId: string | null; replacedPlanId: string | null };
export type CurriculumDayData = { schemaVersion: 1; source: typeof CURRICULUM_PLAN_SOURCE; title: string; level: CefrLevel; focus: LearningSkill; kind: "lesson" | "practice" | "review"; lessonId: string; reviewLessonIds: string[]; estimatedMinutes: number; description: string };
export type SavedPlanDay = { id: string; dayIndex: number; date: string; status: string; dataJson: string };
export type SavedPlan = { id: string; metaJson: string; createdAt: string; days: SavedPlanDay[] };
export const focusLabels: Record<LearningSkill, string> = { grammar: "Грамматика", vocabulary: "Сөздік қор", reading: "Оқылым", listening: "Тыңдалым" };

export function parsePlanMeta(raw: string): Partial<CurriculumPlanMeta> | null {
  try { const value = JSON.parse(raw); return value && typeof value === "object" && !Array.isArray(value) ? value : null; } catch { return null; }
}
export function parseCurriculumDay(raw: string): CurriculumDayData | null {
  try {
    const value = JSON.parse(raw);
    if (value?.source !== CURRICULUM_PLAN_SOURCE || value.schemaVersion !== 1 || !getLesson(value.lessonId) ||
      !["lesson", "practice", "review"].includes(value.kind) || !Array.isArray(value.reviewLessonIds) ||
      !value.reviewLessonIds.length || !value.reviewLessonIds.every((id: unknown) => typeof id === "string" && getLesson(id))) return null;
    return value as CurriculumDayData;
  } catch { return null; }
}
export function learnerLevel(value?: string | null): CefrLevel { return LEVELS.includes(value as CefrLevel) ? value as CefrLevel : "A1"; }

export function diagnosticWeakFocus(result?: { total?: number; grammarScore?: number | null; vocabularyScore?: number | null; correctionScore?: number | null } | null): LearningSkill {
  if (!result) return "grammar";
  const grammar = result.grammarScore == null ? null : result.grammarScore / (result.total === 13 ? 5 : 100);
  const vocabulary = result.vocabularyScore == null ? null : result.vocabularyScore / (result.total === 13 ? 5 : 100);
  const correction = result.correctionScore == null ? null : result.correctionScore / (result.total === 13 ? 3 : 100);
  const candidates = [
    { skill: "grammar" as const, score: grammar }, { skill: "vocabulary" as const, score: vocabulary }, { skill: "grammar" as const, score: correction },
  ].filter((item): item is { skill: "grammar" | "vocabulary"; score: number } => item.score !== null && Number.isFinite(item.score));
  return candidates.sort((a, b) => a.score - b.score)[0]?.skill ?? "grammar";
}

export function buildCurriculumSchedule(level: CefrLevel, weakFocus: LearningSkill, weakLessonIds: string[] = []): CurriculumDayData[] {
  const lessons = curriculum.filter(lesson => lesson.level === level);
  if (!lessons.length) throw new Error("No authored lessons at selected level");
  const prioritized = [...new Set(weakLessonIds)].map(getLesson).filter((lesson): lesson is Lesson => !!lesson && lesson.level === level);
  const reviewOrder = [...prioritized, ...lessons.filter(lesson => !prioritized.some(item => item.id === lesson.id))];
  let learningIndex = 0;
  let practiceIndex = 0;
  return Array.from({ length: 28 }, (_, index) => {
    const dayNumber = index + 1;
    const weekly = dayNumber % 7 === 0;
    const week = Math.floor(index / 7);
    const isNew = !weekly && learningIndex < Math.min(lessons.length, 24);
    const lesson = weekly ? reviewOrder[(week * 3) % reviewOrder.length] : isNew ? lessons[learningIndex++] : reviewOrder[practiceIndex++ % reviewOrder.length];
    const kind = weekly ? "review" : isNew ? "lesson" : "practice";
    const introduced = lessons.slice(0, Math.max(1, learningIndex));
    const weeklyChoices = reviewOrder.filter(item => introduced.some(known => known.id === item.id));
    const reviewLessonIds = weekly ? Array.from({ length: Math.min(3, weeklyChoices.length) }, (_, i) => weeklyChoices[(week * 3 + i) % weeklyChoices.length].id) : [lesson.id];
    const mainLesson = getLesson(reviewLessonIds[0])!;
    return {
      source: CURRICULUM_PLAN_SOURCE, schemaVersion: 1, title: weekly ? `${week + 1}-апта: білімді бекіту` : isNew ? lesson.title : `Қайталау: ${lesson.title}`,
      level, focus: weakFocus, kind, lessonId: mainLesson.id, reviewLessonIds,
      estimatedMinutes: reviewLessonIds.reduce((sum, id) => sum + getLesson(id)!.durationMinutes, 0),
      description: weekly ? `Осы аптадағы сабақтарды қайта орындаңыз. ${focusLabels[weakFocus]} тапсырмаларының түсіндірмесіне назар аударыңыз.` :
        isNew ? lesson.objective : `Бұрынғы қателерді ескеріп, сабақты қайта өтіңіз. Негізгі назар: ${focusLabels[weakFocus].toLocaleLowerCase()}.`,
    };
  });
}

export function planDayCompletion(day: SavedPlanDay, progress: LearningProgress | null) {
  const data = parseCurriculumDay(day.dataJson);
  if (!data || !progress) return { completed: false, completeCount: 0, total: data?.reviewLessonIds.length ?? 0 };
  const completeCount = data.reviewLessonIds.filter(id => {
    const lastPassed = progress.lessonProgress.find(item => item.lessonId === id)?.lastPassedAt;
    if (!lastPassed) return false;
    return data.kind === "lesson" || new Date(lastPassed).getTime() >= new Date(day.date).getTime();
  }).length;
  return { completed: completeCount === data.reviewLessonIds.length, completeCount, total: data.reviewLessonIds.length };
}

export function formatPlanDate(date: string) {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? new Intl.DateTimeFormat("kk-KZ", { day: "numeric", month: "short", timeZone: "Asia/Qyzylorda" }).format(value) : "Күні көрсетілмеген";
}
