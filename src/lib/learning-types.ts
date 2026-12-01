import type { CefrLevel, Exercise } from "@/data/curriculum";

export type LearningSkill = Exercise["skill"];

export type LessonFeedback = {
  exerciseId: string;
  correct: boolean;
  answer: string;
  expected: string;
  explanation: string;
  skill: LearningSkill;
};

export type LessonResult = {
  attemptId: string;
  lessonId: string;
  correct: number;
  total: number;
  accuracy: number;
  passed: boolean;
  xpEarned: number;
  completedAt: string;
  feedback: LessonFeedback[];
};

export type LearningAchievement = {
  id: string;
  title: string;
  description: string;
  icon: "spark" | "flame" | "star" | "crown" | "globe";
  earned: boolean;
  current: number;
  target: number;
};

export type LearningProgress = {
  totalXp: number;
  todayXp: number;
  /** @deprecated Legacy XP target; use dailyLessonGoal/todayPassedLessons for daily practice goals. */
  dailyGoal: number;
  dailyLessonGoal: number;
  todayPassedLessons: number;
  streak: number;
  longestStreak: number;
  timezone: string;
  completedLessonIds: string[];
  unlockedLessonIds: string[];
  totalLessons: number;
  totalAttempts: number;
  totalAnswers: number;
  totalCorrect: number;
  accuracy: number | null;
  todayLessons: number;
  practiceDays: number;
  recommendedLessonId: string | null;
  selectedLevel: CefrLevel;
  levels: { level: CefrLevel; completed: number; total: number }[];
  achievements: LearningAchievement[];
  weeklyActivity: { date: string; label: string; xp: number; lessons: number; answers: number }[];
  skills: { skill: LearningSkill; label: string; correct: number; total: number; accuracy: number | null }[];
  recentAttempts: (Omit<LessonResult, "feedback"> & { title: string; level: CefrLevel })[];
  lessonProgress: { lessonId: string; attemptId: string; completedAt: string; passed: boolean; accuracy: number; lastPassedAt: string | null; attemptCount: number }[];
  review: { lessonId: string; lessonTitle: string; exerciseId: string; prompt: string; answer: string; expected: string; explanation: string; skill: LearningSkill }[];
  diagnostic: { level: string; score: number; total: number; createdAt: string } | null;
};

export type StartLessonResponse = { attemptId: string; lessonId: string; startedAt: string; resumed: boolean };
export type SubmitLessonResponse = { result: LessonResult; alreadySubmitted: boolean; progress: LearningProgress };

export type SavedTutorWord = import('@/lib/tutor-word').TutorWord & { id: string; reviewed: boolean; createdAt: string };
export type VocabularyNotebook = { savedWordIds: number[]; reviewedWordIds: number[]; customWords: SavedTutorWord[]; updatedAt: string | null };
