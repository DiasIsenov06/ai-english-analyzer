import { describe, expect, it } from "vitest";
import { curriculum, getLesson, LEVELS } from "@/data/curriculum";
import { buildCurriculumSchedule, diagnosticWeakFocus, parseCurriculumDay, planDayCompletion, type SavedPlanDay } from "@/lib/plan-curriculum";
import { deriveLearningProgress } from "@/lib/learning-progress";

describe("authored 28-day study plan", () => {
  it("uses only the selected level's real lessons for every level", () => {
    for (const level of LEVELS) {
      const schedule = buildCurriculumSchedule(level, "grammar");
      const expected = curriculum.filter(lesson => lesson.level === level);
      expect(schedule).toHaveLength(28);
      expect(schedule.filter(day => day.kind === "review")).toHaveLength(4);
      expect(schedule.filter(day => day.kind === "lesson").map(day => day.lessonId)).toEqual(expected.map(lesson => lesson.id));
      for (const day of schedule) {
        expect(day.reviewLessonIds.every(id => getLesson(id)?.level === level)).toBe(true);
        expect(day.estimatedMinutes).toBeGreaterThan(0);
        expect(new Set(day.reviewLessonIds).size).toBe(day.reviewLessonIds.length);
      }
    }
  });

  it("prioritizes actual weak lessons for spaced practice while preserving prerequisite order", () => {
    const levelLessons = curriculum.filter(lesson => lesson.level === "B2");
    const weak = levelLessons.at(-1)!;
    const schedule = buildCurriculumSchedule("B2", "reading", [weak.id, "a1-01", "unknown"]);
    expect(schedule[0].lessonId).toBe(levelLessons[0].id);
    expect(schedule.find(day => day.kind === "practice")?.lessonId).toBe(weak.id);
    expect(schedule.every(day => day.focus === "reading")).toBe(true);
    expect(schedule[6].reviewLessonIds.every(id => levelLessons.slice(0, 6).some(lesson => lesson.id === id))).toBe(true);
  });

  it("normalizes historical count-based diagnostic categories before choosing weakness", () => {
    expect(diagnosticWeakFocus({ total: 13, grammarScore: 3, vocabularyScore: 2, correctionScore: 3 })).toBe("vocabulary");
    expect(diagnosticWeakFocus({ total: 13, grammarScore: 5, vocabularyScore: 5, correctionScore: 1 })).toBe("grammar");
    expect(diagnosticWeakFocus(null)).toBe("grammar");
  });

  it("does not turn legacy checkboxes into curriculum completion", () => {
    const day: SavedPlanDay = { id: "old", dayIndex: 1, date: "2026-11-29T00:00:00Z", status: "completed", dataJson: JSON.stringify({ title: "Legacy" }) };
    expect(parseCurriculumDay(day.dataJson)).toBeNull();
    expect(planDayCompletion(day, deriveLearningProgress([])).completed).toBe(false);
  });

  it("requires a new verified pass on or after the review date", () => {
    const schedule = buildCurriculumSchedule("A1", "grammar");
    const data = schedule.find(day => day.kind === "practice")!;
    const day: SavedPlanDay = { id: "review", dayIndex: 15, date: "2026-12-13T00:00:00+05:00", status: "completed", dataJson: JSON.stringify(data) };
    const progress = deriveLearningProgress([]);
    progress.completedLessonIds = [data.lessonId];
    progress.lessonProgress = [{ lessonId: data.lessonId, attemptId: "old", completedAt: "2026-11-29T10:00:00Z", passed: true, accuracy: 100, lastPassedAt: "2026-11-29T10:00:00Z", attemptCount: 1 }];
    expect(planDayCompletion(day, progress).completed).toBe(false);
    progress.lessonProgress[0].lastPassedAt = "2026-12-13T10:00:00Z";
    expect(planDayCompletion(day, progress).completed).toBe(true);
    expect(planDayCompletion(day, null).completed).toBe(false);
  });

  it("requires every scheduled weekly review lesson, not just one checkbox", () => {
    const data = buildCurriculumSchedule("A1", "grammar")[6];
    const day: SavedPlanDay = { id: "week1", dayIndex: 7, date: "2026-12-05T00:00:00+05:00", status: "completed", dataJson: JSON.stringify(data) };
    const progress = deriveLearningProgress([]);
    progress.lessonProgress = [{ lessonId: data.reviewLessonIds[0], attemptId: "pass", completedAt: "2026-12-05T10:00:00Z", passed: true, accuracy: 100, lastPassedAt: "2026-12-05T10:00:00Z", attemptCount: 2 }];
    expect(planDayCompletion(day, progress)).toEqual({ completed: false, completeCount: 1, total: 3 });
  });
});
