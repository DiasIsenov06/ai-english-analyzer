import type { Exercise, LearningSkill, Lesson } from '@/data/curriculum';

/** Compare linguistic content while ignoring typography, not missing words or wrong tense. */
export function normalizeAnswer(value: string): string {
  return value.normalize('NFKC').trim().toLocaleLowerCase('en-US')
    .replace(/[’‘`]/g, "'")
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isCorrectAnswer(exercise: Exercise, answer: string): boolean {
  if (typeof answer !== 'string' || !normalizeAnswer(answer)) return false;
  return [exercise.answer, ...(exercise.alternatives ?? [])].some((expected) => normalizeAnswer(expected) === normalizeAnswer(answer));
}

export type SkillScore = { correct: number; total: number; accuracy: number };
export type LessonGrade = {
  correct: number; total: number; accuracy: number;
  feedback: { exerciseId: string; correct: boolean; answer: string; expected: string; explanation: string; skill: LearningSkill }[];
  skills: Record<LearningSkill, SkillScore>;
};

export function gradeLesson(lesson: Lesson, answers: string[]): LessonGrade {
  const skills: Record<LearningSkill, SkillScore> = {
    grammar: { correct: 0, total: 0, accuracy: 0 },
    vocabulary: { correct: 0, total: 0, accuracy: 0 },
    reading: { correct: 0, total: 0, accuracy: 0 },
    listening: { correct: 0, total: 0, accuracy: 0 },
  };
  const feedback = lesson.exercises.map((exercise, index) => {
    const answer = typeof answers[index] === 'string' ? answers[index] : '';
    const correct = isCorrectAnswer(exercise, answer);
    skills[exercise.skill].total += 1;
    if (correct) skills[exercise.skill].correct += 1;
    return { exerciseId: exercise.id, correct, answer, expected: exercise.answer, explanation: exercise.explanation, skill: exercise.skill };
  });
  for (const skill of Object.values(skills)) skill.accuracy = skill.total ? Math.round(100 * skill.correct / skill.total) : 0;
  const correct = feedback.filter((item) => item.correct).length;
  const total = lesson.exercises.length;
  return { correct, total, accuracy: total ? Math.round(100 * correct / total) : 0, feedback, skills };
}
