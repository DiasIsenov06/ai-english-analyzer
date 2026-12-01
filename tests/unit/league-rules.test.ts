import { describe, expect, it } from 'vitest';
import { getLesson } from '@/data/curriculum';
import { gradeLesson } from '@/lib/lesson-grading';
import { deriveLearningProgress, type LessonSessionRecord } from '@/lib/learning-progress';
import { availableLeagueSeat, LEAGUE_CAPACITY, leaguePrize, leagueWeek, leagueWindow, rankLeague, summarizeLeagueXp } from '@/lib/league-rules';

let sequence = 0;
function attempt(lessonId: string, completedAt: string, wrong = 0, xp?: number, attemptId?: string): LessonSessionRecord {
  const lesson = getLesson(lessonId)!;
  const grade = gradeLesson(lesson, lesson.exercises.map((exercise, index) => index < wrong ? 'incorrect' : exercise.answer));
  const passed = grade.accuracy >= 80;
  const id = attemptId ?? 'league-attempt-' + ++sequence;
  return {
    id, status: 'completed', createdAt: new Date(completedAt), updatedAt: new Date(completedAt),
    metaJson: JSON.stringify({ source: 'lesson', schemaVersion: 1, lessonId, contentVersion: 'fixture' }),
    metricsJson: JSON.stringify({ schemaVersion: 1, attemptId: id, lessonId, ...grade, passed,
      xpEarned: xp ?? (passed ? 30 + Math.round(grade.accuracy / 10) : 0), completedAt }),
  };
}

describe('weekly calendar boundaries', () => {
  it('closes the old week exactly at Monday midnight in Kazakhstan, independently of UTC day', () => {
    expect(leagueWeek(new Date('2026-11-29T18:59:59.999Z'))).toEqual({
      weekStart: '2026-11-23', nextWeekStart: '2026-11-30', startsAt: '2026-11-22T19:00:00.000Z', endsAt: '2026-11-29T19:00:00.000Z',
    });
    expect(leagueWeek(new Date('2026-11-29T19:00:00.000Z')).weekStart).toBe('2026-11-30');
  });

  it('keeps a single week across year boundaries', () => {
    expect(leagueWeek(new Date('2027-01-01T12:00:00Z')).weekStart).toBe('2026-12-28');
    expect(leagueWindow('2026-12-28').endsAt).toBe('2027-01-03T19:00:00.000Z');
    expect(leagueWeek(new Date('2027-01-03T19:00:00Z')).weekStart).toBe('2027-01-04');
  });

  it('handles leap-year weeks without elapsed-UTC-day assumptions', () => {
    expect(leagueWeek(new Date('2028-02-29T12:00:00Z')).weekStart).toBe('2028-02-28');
    expect(leagueWindow('2028-02-28').nextWeekStart).toBe('2028-03-06');
  });
});

describe('canonical lesson evidence for a league', () => {
  const weekStart = '2026-11-30';
  const now = new Date('2026-12-04T12:00:00Z');

  it('does not count a prior-week first pass again when imported replay incorrectly carries XP', () => {
    const sessions = [
      attempt('a1-01', '2026-11-28T12:00:00Z', 1),
      attempt('a1-01', '2026-12-01T12:00:00Z', 0, 40),
      attempt('a1-02', '2026-12-02T12:00:00Z'),
    ];
    const score = summarizeLeagueXp(sessions, weekStart, now);
    expect(score).toEqual({ totalXp: 78, weeklyXp: 40, reachedAt: '2026-12-02T12:00:00Z' });
    expect(score.totalXp).toBe(deriveLearningProgress(sessions, { now }).totalXp);
  });

  it('counts only the first passed result, preserving the awarded 38 XP instead of upgrading to 40', () => {
    const first = attempt('a1-01', '2026-12-01T10:00:00Z', 1);
    const replay = attempt('a1-01', '2026-12-01T12:00:00Z', 0, 40);
    expect(summarizeLeagueXp([replay, first], weekStart, now)).toEqual({ totalXp: 38, weeklyXp: 38, reachedAt: '2026-12-01T10:00:00Z' });
  });

  it('normalizes identical completion timestamps using the same attempt-ID ordering as progress', () => {
    const sessions = [
      attempt('a1-01', '2026-12-01T10:00:00Z', 0, 40, 'z-last'),
      attempt('a1-01', '2026-12-01T10:00:00Z', 1, 38, 'a-first'),
    ];
    expect(summarizeLeagueXp(sessions, weekStart, now).weeklyXp).toBe(38);
    expect(summarizeLeagueXp(sessions, weekStart, now).totalXp).toBe(deriveLearningProgress(sessions, { now }).totalXp);
  });

  it('does not invent XP when the first historic pass legitimately recorded zero', () => {
    const sessions = [attempt('a1-01', '2026-11-28T12:00:00Z', 0, 0), attempt('a1-01', '2026-12-01T12:00:00Z', 0, 40)];
    expect(summarizeLeagueXp(sessions, weekStart, now)).toEqual({ totalXp: 0, weeklyXp: 0, reachedAt: null });
  });

  it('allows a failed attempt followed by a first successful pass to earn XP', () => {
    const sessions = [attempt('a1-01', '2026-12-01T10:00:00Z', 2), attempt('a1-01', '2026-12-01T11:00:00Z')];
    expect(summarizeLeagueXp(sessions, weekStart, now).weeklyXp).toBe(40);
  });

  it('uses completedAt at the local week boundary, not creation or update time', () => {
    const old = attempt('a1-01', '2026-11-29T18:59:59.999Z');
    const fresh = { ...attempt('a1-02', '2026-11-29T19:00:00.000Z'), createdAt: new Date('2026-11-28T08:00:00Z') };
    expect(summarizeLeagueXp([old, fresh], weekStart, now)).toEqual({ totalXp: 80, weeklyXp: 40, reachedAt: '2026-11-29T19:00:00.000Z' });
  });

  it('excludes next-week scores from a closed week but keeps legitimate lifetime XP', () => {
    const sessions = [attempt('a1-01', '2026-12-06T18:59:59Z'), attempt('a1-02', '2026-12-06T19:00:00Z')];
    expect(summarizeLeagueXp(sessions, weekStart, new Date('2026-12-07T10:00:00Z'))).toEqual({ totalXp: 80, weeklyXp: 40, reachedAt: '2026-12-06T18:59:59Z' });
  });

  it('ignores future completions and does not let them deduplicate a valid present result', () => {
    const sessions = [attempt('a1-01', '2026-12-05T12:00:00Z'), attempt('a1-02', '2026-12-01T12:00:00Z')];
    expect(summarizeLeagueXp(sessions, weekStart, now)).toEqual({ totalXp: 40, weeklyXp: 40, reachedAt: '2026-12-01T12:00:00Z' });
  });

  it('ignores chat, timers, uncompleted attempts and malformed/client-forged totals', () => {
    const valid = attempt('a1-01', '2026-12-01T12:00:00Z');
    const malformed = { ...JSON.parse(valid.metricsJson!), xpEarned: 10000 };
    const sessions = [
      { ...valid, metaJson: '{"source":"tutor"}' },
      { ...valid, metaJson: '{"source":"training"}', metricsJson: '{"xpEarned":1000}' },
      { ...valid, status: 'active' },
      { ...valid, metricsJson: '{invalid' },
      { ...valid, metricsJson: JSON.stringify(malformed) },
    ];
    expect(summarizeLeagueXp(sessions, weekStart, now)).toEqual({ totalXp: 0, weeklyXp: 0, reachedAt: null });
  });
});

describe('fair rankings and limited group seats', () => {
  it('orders by XP, then the earliest time reaching that XP, then stable user ID', () => {
    const rows = [
      { userId: 'late', weeklyXp: 80, reachedAt: '2026-12-01T12:00:00Z' },
      { userId: 'b-early', weeklyXp: 80, reachedAt: '2026-12-01T10:00:00Z' },
      { userId: 'highest', weeklyXp: 120, reachedAt: '2026-12-02T10:00:00Z' },
      { userId: 'a-early', weeklyXp: 80, reachedAt: '2026-12-01T10:00:00Z' },
    ];
    expect(rankLeague(rows).map(row => [row.userId, row.rank, row.prize])).toEqual([
      ['highest', 1, 100], ['a-early', 2, 75], ['b-early', 3, 50], ['late', 4, 0],
    ]);
    expect(rows[0].userId).toBe('late');
  });

  it('does not reward zero-XP placeholders even when fewer than three learners are active', () => {
    const ranked = rankLeague([
      { userId: 'zero-b', weeklyXp: 0, reachedAt: null },
      { userId: 'active', weeklyXp: 40, reachedAt: '2026-12-01T10:00:00Z' },
      { userId: 'zero-a', weeklyXp: 0, reachedAt: null },
    ]);
    expect(ranked.map(row => [row.userId, row.prize])).toEqual([['active', 100], ['zero-a', 0], ['zero-b', 0]]);
    expect(leaguePrize(0, 80)).toBe(0);
    expect(leaguePrize(4, 80)).toBe(0);
  });

  it('has exactly twenty unique seats and reports a full group instead of seat 21', () => {
    const occupied: number[] = [];
    for (let i = 0; i < LEAGUE_CAPACITY; i++) occupied.push(availableLeagueSeat(occupied)!);
    expect(new Set(occupied).size).toBe(20);
    expect(availableLeagueSeat(occupied)).toBeNull();
  });

  it('reuses a removed member seat without colliding with an existing higher seat', () => {
    expect(availableLeagueSeat([1, 3, 4, 20])).toBe(2);
  });
});
