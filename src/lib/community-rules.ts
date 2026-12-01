import { dateKey } from './learning-progress';
import type { FriendshipStatus } from './community-types';

export const STREAK_BONUS_INTERVAL = 5;
export const STREAK_BONUS_CRYSTALS = 25;
export const FREEZE_PRICE = 20;
export const MAX_FREEZES = 2;
export const MAX_FRIENDS = 200;
export const MAX_PENDING_REQUESTS = 30;

type StreakState = { lastCheckInDate: string | null; loginStreak: number; longestLoginStreak?: number; freezes: number };

export function calendarDayDistance(earlier: string, later: string): number {
  return Math.round((Date.parse(later + 'T12:00:00Z') - Date.parse(earlier + 'T12:00:00Z')) / 86_400_000);
}

/** A stored run can remain protected until the user's next visit; profile reads never spend a freeze. */
export function effectiveLoginStreak(profile: Pick<StreakState, 'lastCheckInDate' | 'loginStreak' | 'freezes'>, now = new Date()): number {
  if (!profile.lastCheckInDate || profile.loginStreak < 1) return 0;
  const gap = calendarDayDistance(profile.lastCheckInDate, dateKey(now));
  return gap <= 1 || gap - 1 <= profile.freezes ? profile.loginStreak : 0;
}

export function nextCheckIn(profile: StreakState, now = new Date()) {
  const today = dateKey(now);
  const gap = profile.lastCheckInDate ? calendarDayDistance(profile.lastCheckInDate, today) : 0;
  if (profile.lastCheckInDate && gap <= 0) return {
    dayKey: today, alreadyCheckedIn: true, streakAfter: profile.loginStreak,
    longestStreakAfter: profile.longestLoginStreak ?? profile.loginStreak,
    freezesUsed: 0, crystalsAwarded: 0, streakReset: false,
  };
  const missingDays = Math.max(0, gap - 1);
  const protectedRun = profile.loginStreak > 0 && missingDays <= profile.freezes;
  const streakAfter = profile.lastCheckInDate && protectedRun ? profile.loginStreak + 1 : 1;
  const freezesUsed = protectedRun ? missingDays : 0;
  return {
    dayKey: today, alreadyCheckedIn: false, streakAfter,
    longestStreakAfter: Math.max(profile.longestLoginStreak ?? 0, streakAfter),
    freezesUsed,
    crystalsAwarded: streakAfter % STREAK_BONUS_INTERVAL === 0 ? STREAK_BONUS_CRYSTALS : 0,
    streakReset: Boolean(profile.lastCheckInDate && profile.loginStreak > 0 && !protectedRun),
  };
}

export function friendshipStatusFor(viewerId: string, targetUserId: string, friendship: { status: string; requestedById: string } | null): FriendshipStatus {
  if (viewerId === targetUserId) return 'self';
  if (!friendship) return 'none';
  if (friendship.status === 'accepted') return 'friends';
  return friendship.requestedById === viewerId ? 'outgoing' : 'incoming';
}
