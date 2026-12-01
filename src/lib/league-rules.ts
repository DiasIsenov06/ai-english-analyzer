import { dateKey, LEARNING_TIMEZONE, parseLessonAttempt, type LessonSessionRecord } from './learning-progress';

export const LEAGUE_CAPACITY = 20;
export const LEAGUE_PRIZES = [{ rank: 1, crystals: 100 }, { rank: 2, crystals: 75 }, { rank: 3, crystals: 50 }] as const;

export function shiftLeagueDay(dayKey: string, days: number): string {
  const date = new Date(dayKey + 'T12:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Convert a local calendar midnight using the app's IANA zone, not the server's zone. */
function zonedMidnight(dayKey: string): Date {
  const target = Date.parse(dayKey + 'T00:00:00.000Z');
  let instant = target;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: LEARNING_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  for (let i = 0; i < 3; i++) {
    const parts = formatter.formatToParts(new Date(instant));
    const value = (type: string) => Number(parts.find(part => part.type === type)?.value);
    const shown = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
    const next = instant + target - shown;
    if (next === instant) break;
    instant = next;
  }
  return new Date(instant);
}

export function leagueWeek(now = new Date()) {
  const today = dateKey(now);
  const day = new Date(today + 'T12:00:00.000Z').getUTCDay();
  const weekStart = shiftLeagueDay(today, -((day + 6) % 7));
  return leagueWindow(weekStart);
}

export function leagueWindow(weekStart: string) {
  const nextWeekStart = shiftLeagueDay(weekStart, 7);
  return { weekStart, nextWeekStart, startsAt: zonedMidnight(weekStart).toISOString(), endsAt: zonedMidnight(nextWeekStart).toISOString() };
}

export type LeagueScore = { totalXp: number; weeklyXp: number; reachedAt: string | null };

/** Normalize first passes over ALL history before selecting the competition week. */
export function summarizeLeagueXp(sessions: LessonSessionRecord[], weekStart: string, now = new Date()): LeagueScore {
  const results = sessions.flatMap(session => {
    const parsed = parseLessonAttempt(session);
    return parsed?.result ? [parsed.result] : [];
  }).filter(result => Date.parse(result.completedAt) <= now.getTime())
    .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt) || a.attemptId.localeCompare(b.attemptId));
  const passed = new Set<string>();
  const nextWeekStart = shiftLeagueDay(weekStart, 7);
  let totalXp = 0;
  let weeklyXp = 0;
  let reachedAt: string | null = null;
  for (const result of results) {
    const xp = result.passed && !passed.has(result.lessonId) ? result.xpEarned : 0;
    if (result.passed) passed.add(result.lessonId);
    totalXp += xp;
    if (xp <= 0) continue;
    const day = dateKey(new Date(result.completedAt));
    if (day >= weekStart && day < nextWeekStart) {
      weeklyXp += xp;
      reachedAt = result.completedAt;
    }
  }
  return { totalXp, weeklyXp, reachedAt };
}

export function leaguePrize(rank: number, weeklyXp: number): number {
  return weeklyXp > 0 ? LEAGUE_PRIZES.find(prize => prize.rank === rank)?.crystals ?? 0 : 0;
}

export function rankLeague<T extends { userId: string; weeklyXp: number; reachedAt: string | null }>(rows: T[]) {
  return [...rows].sort((a, b) => b.weeklyXp - a.weeklyXp ||
    (a.reachedAt ? Date.parse(a.reachedAt) : Infinity) - (b.reachedAt ? Date.parse(b.reachedAt) : Infinity) ||
    a.userId.localeCompare(b.userId))
    .map((row, index) => ({ ...row, rank: index + 1, prize: leaguePrize(index + 1, row.weeklyXp) }));
}

/** Seat gaps can occur after account deletion; reuse a free seat instead of count + 1. */
export function availableLeagueSeat(occupied: number[]): number | null {
  const seats = new Set(occupied);
  for (let seat = 1; seat <= LEAGUE_CAPACITY; seat++) if (!seats.has(seat)) return seat;
  return null;
}
