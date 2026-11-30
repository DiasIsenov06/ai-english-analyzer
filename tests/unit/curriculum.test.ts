import { describe, expect, it } from 'vitest';
import { curriculum, getLesson, LEVELS, type Exercise, type LearningSkill } from '../../src/data/curriculum';
import { gradeLesson, isCorrectAnswer, normalizeAnswer } from '../../src/lib/lesson-grading';

describe('complete and answerable CEFR curriculum', () => {
  it('covers A1–C2 with twelve ordered lessons and 72 questions per level', () => {
    expect(curriculum).toHaveLength(72);
    for (const level of LEVELS) {
      const lessons = curriculum.filter((item) => item.level === level);
      expect(lessons).toHaveLength(12);
      expect(lessons.map((item) => item.id)).toEqual(Array.from({ length: 12 }, (_, i) => `${level.toLowerCase()}-${String(i + 1).padStart(2, '0')}`));
      expect(lessons.flatMap((item) => item.exercises)).toHaveLength(72);
    }
  });

  it('uses unique stable lesson and exercise IDs with no duplicate lesson titles', () => {
    expect(new Set(curriculum.map((item) => item.id)).size).toBe(curriculum.length);
    expect(new Set(curriculum.map((item) => item.title)).size).toBe(curriculum.length);
    const exercises = curriculum.flatMap((item) => item.exercises);
    expect(new Set(exercises.map((item) => item.id)).size).toBe(exercises.length);
  });

  it.each(curriculum)('$id has explanations, examples, four measured skills and a usable answer key', (lesson) => {
    expect(lesson.explanation.length).toBeGreaterThan(100);
    expect(lesson.objective.length).toBeGreaterThan(25);
    expect(lesson.examples.length).toBeGreaterThanOrEqual(3);
    expect(lesson.exercises).toHaveLength(6);
    expect(new Set(lesson.exercises.map((item) => item.skill))).toEqual(new Set<LearningSkill>(['grammar', 'vocabulary', 'reading', 'listening']));
    for (const exercise of lesson.exercises) {
      expect(exercise.explanation.length).toBeGreaterThan(15);
      expect(exercise.answer.trim()).not.toBe('');
      if (exercise.options) {
        expect(exercise.options).toHaveLength(3);
        expect(new Set(exercise.options).size).toBe(exercise.options.length);
        expect(exercise.options).toContain(exercise.answer);
      }
      if (exercise.type === 'order') {
        expect(exercise.tokens?.length).toBeGreaterThanOrEqual(3);
        expect([...exercise.tokens!].sort()).toEqual(exercise.answer.split(' ').sort());
      }
      if (exercise.type === 'listen') expect(exercise.audioText!.length).toBeGreaterThan(30);
      if (exercise.skill === 'reading') expect(exercise.passage!.length).toBeGreaterThan(30);
    }
    expect(gradeLesson(lesson, lesson.exercises.map((item) => item.answer))).toMatchObject({ correct: 6, total: 6, accuracy: 100 });
  });

  it('does not reuse reading passages or listening scripts across the curriculum', () => {
    const reading = curriculum.flatMap((item) => item.exercises).filter((item) => item.passage).map((item) => item.passage);
    const listening = curriculum.flatMap((item) => item.exercises).filter((item) => item.audioText).map((item) => item.audioText);
    expect(new Set(reading).size).toBe(reading.length);
    expect(new Set(listening).size).toBe(listening.length);
  });

  it('does not favour one multiple-choice answer position across the course', () => {
    const positions = [0, 0, 0];
    for (const exercise of curriculum.flatMap((lesson) => lesson.exercises)) {
      if (exercise.options) positions[exercise.options.indexOf(exercise.answer)]++;
    }
    const total = positions.reduce((sum, count) => sum + count, 0);
    for (const count of positions) {
      expect(count / total).toBeGreaterThan(0.22);
      expect(count / total).toBeLessThan(0.44);
    }
  });

  it('finds known lessons and rejects arbitrary lesson IDs', () => {
    expect(getLesson('c2-12')?.level).toBe('C2');
    expect(getLesson('../../private')).toBeUndefined();
    expect(getLesson('a1-99')).toBeUndefined();
  });
});

describe('authoritative lesson grading', () => {
  const example: Exercise = { id: 'normalisation', type: 'fill', skill: 'grammar', prompt: 'Complete the sentence.', answer: 'She is ready.', alternatives: ["She's ready."], explanation: 'A contracted or full form is acceptable.' };

  it('accepts equivalent typography while keeping meaningful word differences', () => {
    expect(normalizeAnswer('  SHE   IS ready!  ')).toBe('she is ready');
    expect(isCorrectAnswer(example, '  SHE IS READY!')).toBe(true);
    expect(isCorrectAnswer(example, 'She’s ready.')).toBe(true);
    expect(isCorrectAnswer(example, 'She ready')).toBe(false);
    expect(isCorrectAnswer(example, 'She was ready')).toBe(false);
    expect(isCorrectAnswer(example, 'She is not ready')).toBe(false);
  });

  it('does not award marks for missing, blank, fabricated or extra answers', () => {
    const lesson = getLesson('a1-01')!;
    expect(gradeLesson(lesson, []).correct).toBe(0);
    expect(gradeLesson(lesson, Array(6).fill('   ')).accuracy).toBe(0);
    expect(gradeLesson(lesson, Array(6).fill('__invalid__')).correct).toBe(0);
    const correct = lesson.exercises.map((item) => item.answer);
    expect(gradeLesson(lesson, [...correct, 'bonus']).correct).toBe(6);
  });

  it('derives overall and skill scores from answer checks rather than client percentages', () => {
    const lesson = getLesson('a1-01')!;
    const answers = lesson.exercises.map((item) => item.answer);
    answers[0] = 'are';
    answers[5] = 'Student';
    const result = gradeLesson(lesson, answers);
    expect(result).toMatchObject({ correct: 4, total: 6, accuracy: 67 });
    expect(result.skills.grammar).toEqual({ correct: 2, total: 3, accuracy: 67 });
    expect(result.skills.listening).toEqual({ correct: 0, total: 1, accuracy: 0 });
    expect(result.skills.reading).toEqual({ correct: 1, total: 1, accuracy: 100 });
    expect(result.feedback[0]).toMatchObject({ correct: false, expected: 'am', answer: 'are' });
    expect(result.feedback[5].explanation).toContain('teacher');
  });
});
