import { curriculum, getLesson, LEVELS, type CefrLevel } from "@/data/curriculum";
import type { LearningProgress, LessonResult, LearningSkill } from "@/lib/learning-types";

export const LEARNING_TIMEZONE = "Asia/Qyzylorda";
export const DAILY_XP_GOAL = 40;
export const DAILY_LESSON_GOAL = 1;
export const PASS_ACCURACY = 80;
export const LESSON_SCHEMA_VERSION = 1;

export type LessonSessionRecord = {
  id: string;
  status: string;
  metaJson: string | null;
  metricsJson: string | null;
  createdAt: Date;
  updatedAt: Date;
};
export type LessonMeta = { source: "lesson"; schemaVersion: 1; lessonId: string; contentVersion: string };

function parseObject(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
}

export function parseLessonMeta(value: string | null): LessonMeta | null {
  const meta = parseObject(value);
  if (meta?.source !== "lesson" || meta.schemaVersion !== LESSON_SCHEMA_VERSION || typeof meta.lessonId !== "string" || typeof meta.contentVersion !== "string" || !getLesson(meta.lessonId)) return null;
  return meta as LessonMeta;
}

/** Only records produced by the lesson endpoints are learning evidence. Chat and timer records are excluded. */
export function parseLessonAttempt(session: LessonSessionRecord): { meta: LessonMeta; result: LessonResult | null } | null {
  const meta = parseLessonMeta(session.metaJson);
  if (!meta) return null;
  if (session.status !== "completed") return { meta, result: null };
  const metrics = parseObject(session.metricsJson);
  const lesson = getLesson(meta.lessonId)!;
  if (!metrics || metrics.schemaVersion !== LESSON_SCHEMA_VERSION || metrics.attemptId !== session.id || metrics.lessonId !== meta.lessonId ||
      typeof metrics.completedAt !== "string" || !Number.isFinite(Date.parse(metrics.completedAt)) ||
      typeof metrics.correct !== "number" || !Number.isInteger(metrics.correct) || metrics.correct < 0 || metrics.correct > lesson.exercises.length ||
      metrics.total !== lesson.exercises.length || typeof metrics.accuracy !== "number" ||
      metrics.accuracy !== Math.round((metrics.correct / lesson.exercises.length) * 100) ||
      typeof metrics.passed !== "boolean" || metrics.passed !== (metrics.accuracy >= PASS_ACCURACY) ||
      typeof metrics.xpEarned !== "number" || !Number.isInteger(metrics.xpEarned) || metrics.xpEarned < 0 || metrics.xpEarned > 40 ||
      (!metrics.passed && metrics.xpEarned !== 0) || !Array.isArray(metrics.feedback) || metrics.feedback.length !== lesson.exercises.length) return null;
  if (!metrics.feedback.every((feedback, index) => feedback && typeof feedback === "object" &&
      feedback.exerciseId === lesson.exercises[index].id && typeof feedback.correct === "boolean" &&
      typeof feedback.answer === "string" && typeof feedback.expected === "string" && typeof feedback.explanation === "string" &&
      feedback.skill === lesson.exercises[index].skill)) return null;
  if (metrics.feedback.filter((feedback) => feedback.correct).length !== metrics.correct) return null;
  return { meta, result: {
    attemptId: session.id, lessonId: meta.lessonId, correct: metrics.correct, total: metrics.total as number,
    accuracy: metrics.accuracy, passed: metrics.passed, xpEarned: metrics.xpEarned, completedAt: metrics.completedAt,
    feedback: metrics.feedback as LessonResult["feedback"],
  } };
}

export function dateKey(date: Date, timeZone = LEARNING_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDay(key: string, offset: number): string {
  const date = new Date(`${key}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function streaks(dayKeys: string[], today: string): { streak: number; longestStreak: number } {
  const days = [...new Set(dayKeys)].filter((day) => day <= today).sort();
  const daySet = new Set(days);
  let current = daySet.has(today) ? today : shiftDay(today, -1);
  let streak = 0;
  while (daySet.has(current)) { streak++; current = shiftDay(current, -1); }
  let longestStreak = 0;
  let run = 0;
  let previous = "";
  for (const day of days) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }
  return { streak, longestStreak };
}

export function unlockedLessonIds(completed: Iterable<string>): string[] {
  const passed = new Set(completed);
  return curriculum.filter((lesson) => {
    const levelLessons = curriculum.filter((item) => item.level === lesson.level);
    const index = levelLessons.findIndex((item) => item.id === lesson.id);
    return index === 0 || passed.has(levelLessons[index - 1].id);
  }).map((lesson) => lesson.id);
}

type ProgressOptions = {
  now?: Date;
  level?: string | null;
  diagnostic?: { level: string; score: number; total: number; createdAt: Date } | null;
};

export function deriveLearningProgress(sessions: LessonSessionRecord[], options: ProgressOptions = {}): LearningProgress {
  const now = options.now ?? new Date();
  const today = dateKey(now);
  const results = sessions.flatMap((session) => {
    const parsed = parseLessonAttempt(session);
    return parsed?.result ? [parsed.result] : [];
  }).filter((result) => Date.parse(result.completedAt) <= now.getTime())
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt) || a.attemptId.localeCompare(b.attemptId));
  // Deduplicate completed lesson XP even if historic imported records contain duplicates.
  const passed = new Set<string>();
  const normalized = results.map((result) => {
    const xpEarned = result.passed && !passed.has(result.lessonId) ? result.xpEarned : 0;
    if (result.passed) passed.add(result.lessonId);
    return { ...result, xpEarned };
  });
  const byDate = new Map<string, { xp: number; lessons: number; answers: number }>();
  for (const result of normalized) {
    const day = dateKey(new Date(result.completedAt));
    const totals = byDate.get(day) ?? { xp: 0, lessons: 0, answers: 0 };
    totals.xp += result.xpEarned;
    totals.lessons++;
    totals.answers += result.total;
    byDate.set(day, totals);
  }
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(today, index - 6);
    return { date, label: new Intl.DateTimeFormat("kk-KZ", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)), ...(byDate.get(date) ?? { xp: 0, lessons: 0, answers: 0 }) };
  });
  const latestByLesson = new Map<string, LessonResult>();
  for (const result of normalized) latestByLesson.set(result.lessonId, result);
  const latestResults = [...latestByLesson.values()].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
  const skillLabels: Record<LearningSkill, string> = { grammar: "Грамматика", vocabulary: "Сөздік қор", reading: "Оқылым", listening: "Тыңдалым" };
  const skills = (Object.keys(skillLabels) as LearningSkill[]).map((skill) => {
    const feedback = latestResults.flatMap((result) => result.feedback).filter((item) => item.skill === skill);
    const correct = feedback.filter((item) => item.correct).length;
    return { skill, label: skillLabels[skill], correct, total: feedback.length, accuracy: feedback.length ? Math.round(correct / feedback.length * 100) : null };
  });
  const measuredTotal = skills.reduce((sum, skill) => sum + skill.total, 0);
  const measuredCorrect = skills.reduce((sum, skill) => sum + skill.correct, 0);
  const { streak, longestStreak } = streaks([...byDate.keys()], today);
  const selectedLevel = LEVELS.includes(options.diagnostic?.level as CefrLevel) ? options.diagnostic!.level as CefrLevel :
    LEVELS.includes(options.level as CefrLevel) ? options.level as CefrLevel : "A1";
  const levels = LEVELS.map((level) => ({ level, completed: curriculum.filter((lesson) => lesson.level === level && passed.has(lesson.id)).length, total: curriculum.filter((lesson) => lesson.level === level).length }));
  const totalXp = normalized.reduce((sum, result) => sum + result.xpEarned, 0);
  const todayPassedLessons = new Set(normalized.filter((result) => result.passed && dateKey(new Date(result.completedAt)) === today).map((result) => result.lessonId)).size;
  const unlocked = unlockedLessonIds(passed);
  const recommended = curriculum.find((lesson) => lesson.level === selectedLevel && !passed.has(lesson.id) && unlocked.includes(lesson.id)) ??
    curriculum.find((lesson) => !passed.has(lesson.id) && unlocked.includes(lesson.id));
  const perfectCount = new Set(normalized.filter((result) => result.accuracy === 100).map((result) => result.lessonId)).size;
  const fullLevels = levels.filter((level) => level.completed === level.total && level.total > 0).length;
  const achievements: LearningProgress["achievements"] = [
    { id: "first-step", title: "Алғашқы қадам", description: "Бірінші сабақты кемінде 80% нәтижемен аяқтаңыз", icon: "spark", current: passed.size, target: 1, earned: passed.size >= 1 },
    { id: "perfect-five", title: "Дәлдік шебері", description: "5 түрлі сабақты қатесіз аяқтаңыз", icon: "star", current: perfectCount, target: 5, earned: perfectCount >= 5 },
    { id: "three-days", title: "Жалынды бастама", description: "3 күн қатарынан жаттығыңыз", icon: "flame", current: longestStreak, target: 3, earned: longestStreak >= 3 },
    { id: "seven-days", title: "Бір апта бірге", description: "7 күн қатарынан жаттығыңыз", icon: "flame", current: longestStreak, target: 7, earned: longestStreak >= 7 },
    { id: "level-complete", title: "Жаңа белес", description: "Бір деңгейдің барлық сабағын аяқтаңыз", icon: "crown", current: fullLevels, target: 1, earned: fullLevels >= 1 },
    { id: "explorer", title: "Тіл зерттеушісі", description: "6 деңгейдің әрқайсысында бір сабақтан өтіңіз", icon: "globe", current: levels.filter((level) => level.completed > 0).length, target: 6, earned: levels.every((level) => level.completed > 0) },
  ].map((achievement) => ({ ...achievement, current: Math.min(achievement.current, achievement.target) })) as LearningProgress["achievements"];
  return {
    totalXp, todayXp: byDate.get(today)?.xp ?? 0, dailyGoal: DAILY_XP_GOAL,
    dailyLessonGoal: DAILY_LESSON_GOAL, todayPassedLessons, streak, longestStreak,
    timezone: LEARNING_TIMEZONE, completedLessonIds: [...passed], unlockedLessonIds: unlocked,
    totalLessons: curriculum.length, totalAttempts: normalized.length,
    totalAnswers: normalized.reduce((sum, result) => sum + result.total, 0),
    totalCorrect: normalized.reduce((sum, result) => sum + result.correct, 0),
    accuracy: measuredTotal ? Math.round(measuredCorrect / measuredTotal * 100) : null,
    todayLessons: byDate.get(today)?.lessons ?? 0, practiceDays: byDate.size,
    recommendedLessonId: recommended?.id ?? null, selectedLevel, levels, achievements, weeklyActivity, skills,
    lessonProgress: latestResults.map((latest) => {
      const attempts = normalized.filter((result) => result.lessonId === latest.lessonId);
      const lastPassed = attempts.filter((result) => result.passed).at(-1);
      return { lessonId: latest.lessonId, attemptId: latest.attemptId, completedAt: latest.completedAt, passed: latest.passed, accuracy: latest.accuracy, lastPassedAt: lastPassed?.completedAt ?? null, attemptCount: attempts.length };
    }),
    recentAttempts: normalized.slice(-12).reverse().map(({ feedback: _feedback, ...result }) => {
      const lesson = getLesson(result.lessonId)!;
      return { ...result, title: lesson.title, level: lesson.level };
    }),
    review: latestResults.flatMap((result) => result.feedback.filter((feedback) => !feedback.correct).map((feedback) => {
      const lesson = getLesson(result.lessonId)!;
      return { lessonId: lesson.id, lessonTitle: lesson.title, exerciseId: feedback.exerciseId, prompt: lesson.exercises.find((exercise) => exercise.id === feedback.exerciseId)!.prompt, answer: feedback.answer, expected: feedback.expected, explanation: feedback.explanation, skill: feedback.skill };
    })).slice(0, 12),
    diagnostic: options.diagnostic ? { ...options.diagnostic, createdAt: options.diagnostic.createdAt.toISOString() } : null,
  };
}
