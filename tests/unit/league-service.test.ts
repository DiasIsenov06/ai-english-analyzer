import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lockUsers: vi.fn(), ensureProfile: vi.fn(), award: vi.fn(),
  db: {
    $transaction: vi.fn(), $executeRaw: vi.fn(),
    leagueMembership: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    leagueGroup: { findUnique: vi.fn(), update: vi.fn() },
    trainingSession: { findMany: vi.fn() },
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
vi.mock('@/lib/community-store', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/community-store')>(),
  lockCommunityUsers: mocks.lockUsers, ensureCommunityProfile: mocks.ensureProfile, awardCrystals: mocks.award,
}));
import { syncLeagueForUser } from '@/lib/league-service';

describe('weekly request boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.db.$transaction.mockImplementation(async (callback: (db: typeof mocks.db) => Promise<unknown>) => callback(mocks.db));
    mocks.lockUsers.mockResolvedValue(undefined);
    mocks.ensureProfile.mockResolvedValue({ userId: 'alice' });
    mocks.db.$executeRaw.mockResolvedValue(1);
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
});
