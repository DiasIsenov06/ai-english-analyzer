import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLesson } from '@/data/curriculum';
import { gradeLesson } from '@/lib/lesson-grading';

const mocks = vi.hoisted(() => ({
  lockUsers: vi.fn(), ensureProfile: vi.fn(), award: vi.fn(),
  db: {
    $transaction: vi.fn(), $executeRaw: vi.fn(),
    leagueMembership: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    leagueGroup: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    communityProfile: { findMany: vi.fn() },
    friendship: { findMany: vi.fn() },
    trainingSession: { findMany: vi.fn() },
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
vi.mock('@/lib/community-store', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/community-store')>(),
  lockCommunityUsers: mocks.lockUsers, ensureCommunityProfile: mocks.ensureProfile, awardCrystals: mocks.award,
}));
import { getLeagueOverview, settleLeagueIfEnded, syncLeagueForUser } from '@/lib/league-service';

describe('weekly request boundary', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.db.$transaction.mockImplementation(async (callback: (db: typeof mocks.db) => Promise<unknown>) => callback(mocks.db));
    mocks.lockUsers.mockResolvedValue(undefined);
    mocks.ensureProfile.mockResolvedValue({ userId: 'alice' });
    mocks.db.$executeRaw.mockResolvedValue(1);
    mocks.db.user.findUnique.mockResolvedValue({ id: 'alice', role: 'user', isSuspended: false });
    mocks.db.user.findMany.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it('settles the just-ended group in the same request when Monday begins after its initial lookup', async () => {
    vi.setSystemTime(new Date('2026-11-29T18:59:59.999Z'));
    mocks.db.leagueMembership.findMany.mockImplementationOnce(async () => {
      vi.setSystemTime(new Date('2026-11-29T19:00:00.001Z'));
      return [];
    }).mockResolvedValueOnce([{ leagueId: 'ending-group' }]);
    mocks.db.leagueMembership.findUnique.mockResolvedValue({ id: 'new-membership', userId: 'alice', leagueId: 'new-group', weekStart: '2026-11-30' });
    mocks.db.leagueGroup.findUnique
      .mockResolvedValueOnce({ weekStart: '2026-11-23', settledAt: null })
      .mockResolvedValueOnce({ id: 'ending-group', weekStart: '2026-11-23', settledAt: null, memberships: [] });
    mocks.db.trainingSession.findMany.mockResolvedValue([]);
    mocks.db.leagueGroup.update.mockResolvedValue({});

    expect((await syncLeagueForUser('alice')).weekStart).toBe('2026-11-30');
    expect(mocks.db.leagueMembership.findMany.mock.calls.map(call => call[0].where.weekStart.lt)).toEqual(['2026-11-23', '2026-11-30']);
    expect(mocks.db.leagueGroup.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'ending-group' }, data: { settledAt: new Date('2026-11-29T19:00:00.001Z') },
    });
  });

  it('rechecks the current role under the User lock before returning even an existing membership', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    mocks.db.leagueMembership.findMany.mockResolvedValue([]);
    mocks.db.user.findUnique.mockResolvedValue({ id: 'now-admin', role: 'admin', isSuspended: false });
    await expect(syncLeagueForUser('now-admin')).rejects.toMatchObject({ status: 403 });
    expect(mocks.lockUsers).toHaveBeenLastCalledWith(mocks.db, ['now-admin']);
    expect(mocks.db.leagueMembership.findUnique).not.toHaveBeenCalled();
    expect(mocks.db.leagueMembership.create).not.toHaveBeenCalled();
  });

  it('never reuses an occupied hidden admin seat before cleanup releases it', async () => {
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    mocks.db.leagueMembership.findMany.mockResolvedValue([]);
    mocks.db.leagueMembership.findUnique.mockResolvedValue(null);
    mocks.db.leagueGroup.findFirst.mockResolvedValue({ id: 'full-group', ordinal: 1, settledAt: null, memberships: Array.from({ length: 20 }, (_, index) => ({ seat: index + 1 })) });
    mocks.db.leagueGroup.create.mockResolvedValue({ id: 'next-group' });
    mocks.db.leagueMembership.create.mockImplementation(async ({ data }) => data);
    const membership = await syncLeagueForUser('alice');
    expect(membership.leagueId).toBe('next-group');
    expect(membership.seat).toBe(1);
    expect(mocks.db.leagueGroup.findFirst.mock.calls[0][0].include.memberships).toEqual({ select: { seat: true } });
  });

  it('settles a stale mixed group using only learner scores and awards the learner first prize', async () => {
    const now = new Date('2026-12-07T10:00:00Z');
    const group = { id: 'mixed-group', weekStart: '2026-11-30', settledAt: null, memberships: [{ userId: 'admin' }, { userId: 'alice' }] };
    mocks.db.leagueGroup.findUnique.mockResolvedValue(group);
    mocks.db.user.findMany.mockResolvedValue([{ id: 'alice' }]);
    const lesson = getLesson('a1-01')!;
    const grade = gradeLesson(lesson, lesson.exercises.map(exercise => exercise.answer));
    const completedAt = '2026-12-01T10:00:00Z';
    mocks.db.trainingSession.findMany.mockResolvedValue([{ userId: 'alice', id: 'learner-attempt', status: 'completed', createdAt: new Date(completedAt), updatedAt: new Date(completedAt),
      metaJson: JSON.stringify({ source: 'lesson', schemaVersion: 1, lessonId: lesson.id, contentVersion: 'fixture' }),
      metricsJson: JSON.stringify({ schemaVersion: 1, attemptId: 'learner-attempt', lessonId: lesson.id, ...grade, passed: true, xpEarned: 40, completedAt }),
    }]);
    expect(await settleLeagueIfEnded('mixed-group', now)).toBe(true);
    expect(mocks.db.user.findMany).toHaveBeenCalledWith({ where: { id: { in: ['admin', 'alice'] }, role: 'user' }, select: { id: true } });
    expect(mocks.db.trainingSession.findMany.mock.calls[0][0].where.userId.in).toEqual(['alice']);
    expect(mocks.db.leagueMembership.update).toHaveBeenCalledExactlyOnceWith({ where: { userId_weekStart: { userId: 'alice', weekStart: '2026-11-30' } }, data: { finalXp: 40, finalRank: 1, prize: 100 } });
    expect(mocks.award).toHaveBeenCalledExactlyOnceWith(mocks.db, 'alice', 'league:mixed-group:alice', 100, 'league-prize', now);
    expect(mocks.db.user.findMany.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.lockUsers.mock.invocationCallOrder[0]);
  });

  it('returns only learner memberships and excludes admins from historical group counts', async () => {
    const now = new Date('2026-12-01T10:00:00Z');
    mocks.db.leagueMembership.findMany.mockResolvedValue([]);
    mocks.db.leagueMembership.findUnique.mockResolvedValue({ leagueId: 'current-group', weekStart: '2026-11-30' });
    mocks.db.leagueGroup.findUnique.mockResolvedValue({ id: 'current-group', weekStart: '2026-11-30', ordinal: 1, settledAt: null, memberships: [{ userId: 'alice' }] });
    mocks.db.trainingSession.findMany.mockResolvedValue([]);
    mocks.db.communityProfile.findMany.mockResolvedValue([{ userId: 'alice', handle: 'alice-handle', displayName: 'Alice', avatarColor: 'mint', loginStreak: 0, lastCheckInDate: null }]);
    mocks.db.friendship.findMany.mockResolvedValue([]);
    const overview = await getLeagueOverview('alice', now);
    expect(overview.members.map(member => member.userId)).toEqual(['alice']);
    expect(mocks.db.leagueGroup.findUnique.mock.calls[0][0].include.memberships.where).toEqual({ user: { role: 'user' } });
    const historyQuery = mocks.db.leagueMembership.findMany.mock.calls.at(-1)![0];
    expect(historyQuery.include.league.select._count.select.memberships.where).toEqual({ user: { role: 'user' } });
  });
});
