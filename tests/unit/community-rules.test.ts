import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectiveLoginStreak, nextCheckIn, friendshipStatusFor, calendarDayDistance } from '../../src/lib/community-rules';
const mocks = vi.hoisted(() => ({
  tx: {
    $queryRaw: vi.fn(),
    user: { findUnique: vi.fn() },
    communityProfile: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    crystalTransaction: { findUnique: vi.fn(), create: vi.fn() },
  },
}));
import { awardCrystals, CommunityError, ensureCommunityProfile, lockCommunityUsers } from '../../src/lib/community-store';

const at = (day: string, time = '09:00:00') => new Date(day + 'T' + time + '+05:00');
const state = { lastCheckInDate: '2026-12-01', loginStreak: 4, longestLoginStreak: 8, freezes: 0 };

describe('daily visit rules', () => {
  it('starts at one without awarding crystals', () => {
    expect(nextCheckIn({ lastCheckInDate: null, loginStreak: 0, freezes: 0 }, at('2026-12-01'))).toMatchObject({
      dayKey: '2026-12-01', streakAfter: 1, crystalsAwarded: 0, freezesUsed: 0, streakReset: false,
    });
  });
  it('does not count repeated visits on the same day', () => {
    expect(nextCheckIn(state, at('2026-12-01', '23:59:59'))).toMatchObject({ alreadyCheckedIn: true, streakAfter: 4, crystalsAwarded: 0 });
  });
  it('awards exactly 25 at each fifth actual login', () => {
    expect(nextCheckIn(state, at('2026-12-02'))).toMatchObject({ streakAfter: 5, crystalsAwarded: 25, longestStreakAfter: 8 });
    expect(nextCheckIn({ ...state, loginStreak: 9 }, at('2026-12-02'))).toMatchObject({ streakAfter: 10, crystalsAwarded: 25, longestStreakAfter: 10 });
    expect(nextCheckIn({ ...state, loginStreak: 5 }, at('2026-12-02'))).toMatchObject({ streakAfter: 6, crystalsAwarded: 0 });
  });
  it('uses Kazakhstan midnight rather than UTC midnight', () => {
    expect(nextCheckIn(state, new Date('2026-12-01T18:59:59Z')).alreadyCheckedIn).toBe(true);
    expect(nextCheckIn(state, new Date('2026-12-01T19:00:00Z'))).toMatchObject({ dayKey: '2026-12-02', streakAfter: 5, crystalsAwarded: 25 });
  });
  it('one freeze protects one missed day without counting that day as a visit', () => {
    expect(nextCheckIn({ ...state, freezes: 1 }, at('2026-12-03'))).toMatchObject({ streakAfter: 5, crystalsAwarded: 25, freezesUsed: 1, streakReset: false });
  });
  it('two freezes protect two missed days but grant only one new login', () => {
    expect(nextCheckIn({ ...state, loginStreak: 3, freezes: 2 }, at('2026-12-04'))).toMatchObject({ streakAfter: 4, crystalsAwarded: 0, freezesUsed: 2 });
  });
  it('does not waste an insufficient freeze inventory', () => {
    expect(nextCheckIn({ ...state, freezes: 1 }, at('2026-12-04'))).toMatchObject({ streakAfter: 1, freezesUsed: 0, streakReset: true, crystalsAwarded: 0 });
  });
  it('does not spend a freeze during a normal next-day visit', () => {
    expect(nextCheckIn({ ...state, freezes: 2 }, at('2026-12-02')).freezesUsed).toBe(0);
  });
  it('resets uncovered old streaks but preserves their historical maximum', () => {
    expect(nextCheckIn(state, at('2026-12-03'))).toMatchObject({ streakAfter: 1, longestStreakAfter: 8, streakReset: true });
  });
  it('projects expired or protected public streaks without mutating their source', () => {
    const protectedState = { ...state, freezes: 1 };
    expect(effectiveLoginStreak(state, at('2026-12-02'))).toBe(4);
    expect(effectiveLoginStreak(state, at('2026-12-03'))).toBe(0);
    expect(effectiveLoginStreak(protectedState, at('2026-12-03'))).toBe(4);
    expect(effectiveLoginStreak(protectedState, at('2026-12-04'))).toBe(0);
    expect(protectedState.freezes).toBe(1);
  });
  it('does not invent visits for future stored dates or empty accounts', () => {
    expect(nextCheckIn(state, at('2026-11-30')).alreadyCheckedIn).toBe(true);
    expect(effectiveLoginStreak({ ...state, lastCheckInDate: null }, at('2026-12-02'))).toBe(0);
  });
  it('handles month and year boundaries as calendar days', () => {
    expect(calendarDayDistance('2026-11-30', '2026-12-01')).toBe(1);
    expect(calendarDayDistance('2026-12-31', '2027-01-01')).toBe(1);
    expect(calendarDayDistance('2028-02-28', '2028-03-01')).toBe(2);
  });
});

describe('friend relationship direction', () => {
  it('never mistakes incoming requests for accepted friends', () => {
    expect(friendshipStatusFor('alice', 'alice', null)).toBe('self');
    expect(friendshipStatusFor('alice', 'bob', null)).toBe('none');
    expect(friendshipStatusFor('alice', 'bob', { status: 'pending', requestedById: 'alice' })).toBe('outgoing');
    expect(friendshipStatusFor('alice', 'bob', { status: 'pending', requestedById: 'bob' })).toBe('incoming');
    expect(friendshipStatusFor('alice', 'bob', { status: 'accepted', requestedById: 'bob' })).toBe('friends');
  });
});

describe('shared transaction primitives', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tx.$queryRaw.mockResolvedValue([{ id: 'present' }]);
    mocks.tx.user.findUnique.mockImplementation(async ({ where }) => ({ id: where.id, role: 'user' }));
    mocks.tx.communityProfile.findUnique.mockResolvedValue({ userId: 'alice', crystals: 0 });
    mocks.tx.communityProfile.update.mockResolvedValue({ userId: 'alice', crystals: 25 });
    mocks.tx.crystalTransaction.findUnique.mockResolvedValue(null);
    mocks.tx.crystalTransaction.create.mockImplementation(async ({ data }) => ({ id: 'transaction', ...data }));
  });
  it('deduplicates user locks and always acquires them in stable order', async () => {
    await lockCommunityUsers(mocks.tx as never, ['zoe', 'alice', 'zoe', 'bob']);
    expect(mocks.tx.$queryRaw.mock.calls.map(call => call[1])).toEqual(['alice', 'bob', 'zoe']);
    expect(mocks.tx.$queryRaw.mock.calls[0][0].join('?')).toContain('WHERE id = ? FOR UPDATE');
  });
  it('rejects non-existent users before further work', async () => {
    mocks.tx.$queryRaw.mockResolvedValue([]);
    await expect(lockCommunityUsers(mocks.tx as never, ['missing'])).rejects.toMatchObject({ status: 404 });
  });
  it('creates an anonymous stable handle without touching email', async () => {
    mocks.tx.communityProfile.findUnique.mockResolvedValue(null);
    mocks.tx.communityProfile.create.mockImplementation(async ({ data }) => data);
    const profile = await ensureCommunityProfile(mocks.tx as never, 'synthetic-user', at('2026-12-01'));
    expect(profile.handle).toMatch(/^barys_[a-f0-9]{16}$/);
    expect(profile.displayName).toMatch(/^Үйренуші /);
    expect(profile).not.toHaveProperty('email');
  });
  it('writes a balance change and immutable reward record together', async () => {
    const reward = await awardCrystals(mocks.tx as never, 'alice', 'streak:alice:2026-12-01', 25, 'streak-bonus', at('2026-12-01'));
    expect(mocks.tx.communityProfile.update).toHaveBeenCalledWith({ where: { userId: 'alice' }, data: { crystals: { increment: 25 } } });
    expect(reward).toMatchObject({ amount: 25, balanceAfter: 25, userId: 'alice', reason: 'streak-bonus' });
  });
  it('reuses a prior reward reference without increasing the balance again', async () => {
    const prior = { id: 'already', userId: 'alice', amount: 25, reason: 'streak-bonus', balanceAfter: 25 };
    mocks.tx.crystalTransaction.findUnique.mockResolvedValue(prior);
    expect(await awardCrystals(mocks.tx as never, 'alice', 'streak:alice:2026-12-01', 25, 'streak-bonus')).toEqual(prior);
    expect(mocks.tx.communityProfile.update).not.toHaveBeenCalled();
    expect(mocks.tx.crystalTransaction.create).not.toHaveBeenCalled();
  });
  it('rejects reused references with a different owner or amount', async () => {
    mocks.tx.crystalTransaction.findUnique.mockResolvedValue({ userId: 'bob', amount: 25, reason: 'streak-bonus' });
    await expect(awardCrystals(mocks.tx as never, 'alice', 'same', 25, 'streak-bonus')).rejects.toMatchObject({ status: 409 });
    expect(mocks.tx.communityProfile.update).not.toHaveBeenCalled();
  });
  it.each([0, -25, 1.5, NaN, Infinity])('rejects an invalid reward amount %s', async amount => {
    await expect(awardCrystals(mocks.tx as never, 'alice', 'invalid', amount, 'streak-bonus')).rejects.toBeInstanceOf(CommunityError);
    expect(mocks.tx.communityProfile.update).not.toHaveBeenCalled();
  });
});

