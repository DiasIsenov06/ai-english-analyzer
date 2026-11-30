import { describe, expect, it } from "vitest";
import { curriculum, getLesson } from "@/data/curriculum";
import { gradeLesson } from "@/lib/lesson-grading";
import { dateKey, deriveLearningProgress, parseLessonAttempt, streaks, unlockedLessonIds, type LessonSessionRecord } from "@/lib/learning-progress";
import { isManagedLearningSession } from "@/lib/learning-session-guard";

const now = new Date("2026-11-29T13:00:00Z");
let sequence = 0;
function attempt(lessonId = "a1-01", date = "2026-11-29T12:00:00Z", wrong = 0, xp?: number): LessonSessionRecord {
  const lesson = getLesson(lessonId)!;
  const grade = gradeLesson(lesson, lesson.exercises.map((exercise, index) => index < wrong ? "incorrect answer" : exercise.answer));
  const id = `attempt-${++sequence}`;
  const passed = grade.accuracy >= 80;
  return { id, status: "completed", metaJson: JSON.stringify({ source: "lesson", schemaVersion: 1, lessonId, contentVersion: "test-version" }),
    metricsJson: JSON.stringify({ schemaVersion: 1, attemptId: id, lessonId, correct: grade.correct, total: grade.total, accuracy: grade.accuracy, passed, xpEarned: xp ?? (passed ? 30 + Math.round(grade.accuracy / 10) : 0), completedAt: date, feedback: grade.feedback }),
    createdAt: new Date(date), updatedAt: new Date(date) };
}

describe("evidence-based learning progress", () => {
  it("shows unmeasured skills and zero progress for a new account", () => {
    const progress = deriveLearningProgress([], { now });
    expect(progress.totalXp).toBe(0);
    expect(progress.dailyLessonGoal).toBe(1);
    expect(progress.todayPassedLessons).toBe(0);
    expect(progress.streak).toBe(0);
    expect(progress.accuracy).toBeNull();
    expect(progress.skills.every((skill) => skill.accuracy === null && skill.total === 0)).toBe(true);
    expect(progress.weeklyActivity.every((day) => day.lessons === 0 && day.xp === 0)).toBe(true);
    expect(progress.achievements.every((achievement) => !achievement.earned)).toBe(true);
    expect(progress.unlockedLessonIds).toEqual(["a1-01", "a2-01", "b1-01", "b2-01", "c1-01", "c2-01"]);
    expect(progress.recommendedLessonId).toBe("a1-01");
  });

  it("ignores timer events, tutor conversations, active attempts and malformed results", () => {
    const valid = attempt();
    const sessions = [
      { ...valid, id: "timer", metaJson: '{"source":"training"}', metricsJson: '{"minutes":240,"xpEarned":9999}' },
      { ...valid, id: "tutor", metaJson: '{"source":"tutor","version":1}' },
      { ...valid, status: "active" },
      { ...valid, metricsJson: "{invalid" },
      { ...valid, metaJson: '{"source":"lesson"}' },
    ];
    const progress = deriveLearningProgress(sessions, { now });
    expect(progress.totalAttempts).toBe(0);
    expect(progress.totalXp).toBe(0);
    expect(progress.totalAnswers).toBe(0);
  });

  it("records failure as practice without XP or unlocking the next lesson", () => {
    const progress = deriveLearningProgress([attempt("a1-01", undefined, 2)], { now });
    expect(progress.totalAttempts).toBe(1);
    expect(progress.totalXp).toBe(0);
    expect(progress.completedLessonIds).toEqual([]);
    expect(progress.unlockedLessonIds).not.toContain("a1-02");
    expect(progress.streak).toBe(1);
    expect(progress.accuracy).toBe(67);
    expect(progress.review).toHaveLength(2);
    expect(progress.todayPassedLessons).toBe(0);
  });

  it("counts a successful review toward today's goal without granting XP again", () => {
    const progress = deriveLearningProgress([
      attempt("a1-01", "2026-11-28T12:00:00Z"),
      attempt("a1-01", "2026-11-29T11:00:00Z", 0, 0),
      attempt("a1-01", "2026-11-29T12:00:00Z", 0, 0),
    ], { now });
    expect(progress.totalXp).toBe(40);
    expect(progress.todayXp).toBe(0);
    expect(progress.dailyLessonGoal).toBe(1);
    expect(progress.todayPassedLessons).toBe(1);
    expect(progress.todayLessons).toBe(2);
  });

  it("does not count a failed review toward today's goal, even after an earlier pass", () => {
    const progress = deriveLearningProgress([
      attempt("a1-01", "2026-11-28T12:00:00Z"),
      attempt("a1-01", "2026-11-29T12:00:00Z", 2),
    ], { now });
    expect(progress.totalXp).toBe(40);
    expect(progress.todayXp).toBe(0);
    expect(progress.todayPassedLessons).toBe(0);
    expect(progress.dailyLessonGoal).toBe(1);
  });

  it("unlocks sequential lessons on 5/6 answers and awards first-pass XP once", () => {
    const first = attempt("a1-01", "2026-11-29T10:00:00Z", 1);
    const replay = attempt("a1-01", "2026-11-29T11:00:00Z", 0);
    const progress = deriveLearningProgress([replay, first], { now });
    expect(progress.totalXp).toBe(38);
    expect(progress.totalAttempts).toBe(2);
    expect(progress.completedLessonIds).toEqual(["a1-01"]);
    expect(progress.unlockedLessonIds).toContain("a1-02");
    expect(progress.unlockedLessonIds).not.toContain("a1-03");
    expect(progress.accuracy).toBe(100);
    expect(progress.review).toEqual([]);
    expect(progress.recentAttempts[0].xpEarned).toBe(0);
    expect(progress.achievements.find((achievement) => achievement.id === "first-step")?.earned).toBe(true);
  });

  it("uses the latest exercise evidence and retains passed status after a weaker replay", () => {
    const progress = deriveLearningProgress([
      attempt("a1-01", "2026-11-28T10:00:00Z"),
      attempt("a1-01", "2026-11-29T10:00:00Z", 2),
    ], { now });
    expect(progress.totalXp).toBe(40);
    expect(progress.completedLessonIds).toContain("a1-01");
    expect(progress.accuracy).toBe(67);
    expect(progress.skills.reduce((sum, skill) => sum + skill.total, 0)).toBe(6);
    expect(progress.totalAnswers).toBe(12);
    expect(progress.review).toHaveLength(2);
  });

  it("uses Kazakhstan midnight, includes zero-activity days, and keeps UTC timestamps", () => {
    expect(dateKey(new Date("2026-11-28T18:59:59Z"))).toBe("2026-11-28");
    expect(dateKey(new Date("2026-11-28T19:00:00Z"))).toBe("2026-11-29");
    const progress = deriveLearningProgress([
      attempt("a1-01", "2026-11-28T18:59:59Z"), attempt("a1-02", "2026-11-28T19:00:00Z"),
    ], { now });
    expect(progress.todayXp).toBe(40);
    expect(progress.streak).toBe(2);
    expect(progress.weeklyActivity).toHaveLength(7);
    expect(progress.weeklyActivity.at(-1)).toMatchObject({ date: "2026-11-29", lessons: 1, xp: 40, answers: 6 });
    expect(progress.weeklyActivity.filter((day) => day.lessons === 0)).toHaveLength(5);
    expect(progress.recentAttempts[0].completedAt).toBe("2026-11-28T19:00:00Z");
  });

  it("selects the diagnostic level without pretending that lesson completion certifies CEFR", () => {
    const progress = deriveLearningProgress([], { now, level: "A2", diagnostic: { level: "B1", score: 8, total: 13, createdAt: now } });
    expect(progress.selectedLevel).toBe("B1");
    expect(progress.recommendedLessonId).toBe("b1-01");
    expect(progress.diagnostic).toMatchObject({ level: "B1", score: 8, total: 13 });
    expect(progress.completedLessonIds).toEqual([]);
  });

  it("earns the level achievement only after every lesson in a level is passed", () => {
    const a1 = curriculum.filter((lesson) => lesson.level === "A1");
    const progress = deriveLearningProgress(a1.map((lesson) => attempt(lesson.id)), { now });
    expect(progress.levels[0]).toMatchObject({ completed: a1.length, total: a1.length });
    expect(progress.achievements.find((achievement) => achievement.id === "level-complete")?.earned).toBe(true);
    expect(progress.achievements.find((achievement) => achievement.id === "explorer")?.earned).toBe(false);
  });

  it("rejects malformed evidence instead of showing invented percentages", () => {
    const session = attempt();
    const metrics = JSON.parse(session.metricsJson!);
    expect(parseLessonAttempt({ ...session, metricsJson: JSON.stringify({ ...metrics, xpEarned: 10000 }) })).toBeNull();
    expect(parseLessonAttempt({ ...session, metricsJson: JSON.stringify({ ...metrics, correct: 2 }) })).toBeNull();
    expect(parseLessonAttempt({ ...session, metricsJson: JSON.stringify({ ...metrics, attemptId: "different" }) })).toBeNull();
  });
});

describe("calendar and mutation boundaries", () => {
  it("keeps yesterday's streak alive, breaks on a missed day and tracks longest separately", () => {
    expect(streaks(["2026-11-26", "2026-11-27", "2026-11-28"], "2026-11-29")).toEqual({ streak: 3, longestStreak: 3 });
    expect(streaks(["2026-11-25", "2026-11-26", "2026-11-29"], "2026-11-29")).toEqual({ streak: 1, longestStreak: 2 });
    expect(streaks(["2026-11-25", "2026-11-26"], "2026-11-29")).toEqual({ streak: 0, longestStreak: 2 });
    expect(streaks(["2026-01-30", "2026-01-31", "2026-02-01", "2026-02-01"], "2026-02-01")).toEqual({ streak: 3, longestStreak: 3 });
  });
  it("does not unlock the next level by a forged unknown lesson ID", () => {
    expect(unlockedLessonIds(["not-a-lesson"])).toHaveLength(6);
  });
  it("protects all lesson/tutor session versions from legacy arbitrary metric updates", () => {
    expect(isManagedLearningSession('{"source":"lesson","schemaVersion":1}')).toBe(true);
    expect(isManagedLearningSession('{"source":"tutor","version":1}')).toBe(true);
    expect(isManagedLearningSession('{"source":"adhoc"}')).toBe(false);
    expect(isManagedLearningSession(null)).toBe(false);
  });
});
