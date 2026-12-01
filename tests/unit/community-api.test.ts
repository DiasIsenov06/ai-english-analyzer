import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  auth: vi.fn(), sync: vi.fn(),
  db: {
    $transaction: vi.fn(), $queryRaw: vi.fn(),
    user: { findUnique: vi.fn() },
    communityProfile: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    friendship: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    crystalTransaction: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    dailyCheckIn: { findUnique: vi.fn(), create: vi.fn() },
    trainingSession: { findMany: vi.fn() },
    leagueMembership: { count: vi.fn() },
  },
}));
vi.mock('@/lib/requestAuth', () => ({ authenticate: mocks.auth, authenticateLearner: mocks.auth }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.db }));
vi.mock('@/lib/league-service', () => ({ syncLeagueForUser: mocks.sync }));

import { GET as summary, PATCH as patchProfile } from '../../src/app/api/community/route';
import { POST as checkIn } from '../../src/app/api/community/check-in/route';
import { GET as friends, POST as friendAction } from '../../src/app/api/friends/route';
import { GET as search } from '../../src/app/api/friends/search/route';
import { GET as publicProfile } from '../../src/app/api/profiles/[userId]/route';
import { GET as shop, POST as buy } from '../../src/app/api/shop/route';
import { DEFAULT_AVATAR } from '@/lib/avatar';
import { profileNameKey } from '@/lib/profile-name';
import { awardCrystals } from '@/lib/community-store';

const now = new Date('2026-12-01T10:00:00+05:00');
const profile = (userId = 'alice') => ({
  userId, handle: 'barys_' + userId, displayName: 'Үйренуші ' + userId, avatarColor: 'mint',
  nameKey: profileNameKey('Үйренуші ' + userId), nameChosen: false, avatarConfig: null,
  crystals: 30, freezes: 0, loginStreak: 4, longestLoginStreak: 6, totalCheckInDays: 10,
  lastCheckInDate: '2026-12-01', createdAt: now, updatedAt: now,
});
const request = (body: unknown, method = 'POST', path = '/api/friends') => new Request('http://localhost' + path, { method, body: JSON.stringify(body) });
const pair = (requestedById = 'alice', status = 'pending') => ({
  id: 'pair-alice-bob', userAId: 'alice', userBId: 'bob', requestedById, status, createdAt: now, updatedAt: now,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ userId: 'alice' });
  mocks.sync.mockResolvedValue(undefined);
  mocks.db.$transaction.mockImplementation(async fn => fn(mocks.db));
  mocks.db.$queryRaw.mockResolvedValue([{ id: 'exists' }]);
  mocks.db.user.findUnique.mockImplementation(async ({ where }) => ({ id: where.id, role: 'user' }));
  mocks.db.communityProfile.findUnique.mockImplementation(async ({ where }) => profile(where.userId));
  mocks.db.communityProfile.findMany.mockResolvedValue([]);
  mocks.db.communityProfile.update.mockResolvedValue({ ...profile(), crystals: 10, freezes: 1 });
  mocks.db.communityProfile.create.mockImplementation(async ({ data }) => ({ ...profile(data.userId), ...data }));
  mocks.db.friendship.findUnique.mockResolvedValue(null);
  mocks.db.friendship.findMany.mockResolvedValue([]);
  mocks.db.friendship.count.mockResolvedValue(0);
  mocks.db.friendship.create.mockResolvedValue(pair());
  mocks.db.friendship.update.mockResolvedValue(pair('alice', 'accepted'));
  mocks.db.friendship.delete.mockResolvedValue(pair());
  mocks.db.trainingSession.findMany.mockResolvedValue([]);
  mocks.db.crystalTransaction.findUnique.mockResolvedValue(null);
  mocks.db.crystalTransaction.findMany.mockResolvedValue([]);
  mocks.db.crystalTransaction.create.mockImplementation(async ({ data }) => ({ id: 'transaction', ...data }));
  mocks.db.dailyCheckIn.findUnique.mockResolvedValue({ userId: 'alice', dayKey: '2026-12-01' });
  mocks.db.dailyCheckIn.create.mockResolvedValue({});
  mocks.db.leagueMembership.count.mockResolvedValue(0);
});
afterEach(() => vi.useRealTimers());

describe('authentication and trusted request boundaries', () => {
  it('rejects every unauthenticated community route without a database operation', async () => {
    mocks.auth.mockResolvedValue({ response: new Response('{}', { status: 401 }) });
    const calls = [
      () => summary(new Request('http://localhost/api/community')),
      () => patchProfile(request({ displayName: 'Name', avatarColor: 'mint' }, 'PATCH')),
      () => checkIn(request({})),
      () => friends(new Request('http://localhost/api/friends')),
      () => friendAction(request({ action: 'send', targetUserId: 'bob' })),
      () => search(new Request('http://localhost/api/friends/search?q=bo')),
      () => publicProfile(new Request('http://localhost/api/profiles/bob'), { params: Promise.resolve({ userId: 'bob' }) }),
      () => shop(new Request('http://localhost/api/shop')),
      () => buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1' })),
    ];
    for (const call of calls) expect((await call()).status).toBe(401);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it('rejects client-controlled check-in date, XP and owner fields', async () => {
    for (const body of [{ date: '2026-12-05' }, { userId: 'bob' }, { xp: 999 }, { streak: 5 }]) expect((await checkIn(request(body))).status).toBe(400);
    expect(mocks.sync).not.toHaveBeenCalled();
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });
  it('rejects forged balance and profile-owner updates', async () => {
    expect((await patchProfile(request({ displayName: 'Name', avatarColor: 'mint', crystals: 100 }, 'PATCH'))).status).toBe(400);
    expect((await patchProfile(request({ displayName: 'Name', avatarColor: 'mint', userId: 'bob' }, 'PATCH'))).status).toBe(400);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
  it('validates profile names and colors before writing', async () => {
    for (const data of [{ displayName: 'x', avatarColor: 'mint' }, { displayName: '<script>', avatarColor: 'mint' }, { displayName: 'A\u0000B', avatarColor: 'mint' }, { displayName: 'Name', avatarColor: 'admin' }]) expect((await patchProfile(request(data, 'PATCH'))).status).toBe(400);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
  it('updates only the signed profile and returns a private non-cacheable response', async () => {
    const response = await patchProfile(request({ displayName: '  Есқат  ', avatarColor: 'blue' }, 'PATCH'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(mocks.db.communityProfile.update).toHaveBeenCalledWith({ where: { userId: 'alice' }, data: { displayName: 'Есқат', nameKey: profileNameKey('Есқат'), nameChosen: true, avatarColor: 'blue' } });
  });
  it('rejects an equivalent name owned by another account and keeps both profiles unchanged', async () => {
    mocks.db.communityProfile.findUnique.mockImplementation(async ({ where }) => where.nameKey ? { userId: 'bob' } : profile(where.userId));
    const response = await patchProfile(request({ displayName: 'ＥсҚат', avatar: DEFAULT_AVATAR }, 'PATCH'));
    expect(response.status).toBe(409);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
  it('maps a simultaneous unique-name constraint failure to a retryable name conflict', async () => {
    mocks.db.communityProfile.update.mockRejectedValue({ code: 'P2002', meta: { target: ['nameKey'] } });
    expect((await patchProfile(request({ displayName: 'New Name', avatar: DEFAULT_AVATAR }, 'PATCH'))).status).toBe(409);
  });
  it('saves the whitelisted avatar on the signed profile and rejects injected SVG fields', async () => {
    expect((await patchProfile(request({ displayName: 'Есқат', avatar: { ...DEFAULT_AVATAR, svg: '<script>bad</script>' } }, 'PATCH'))).status).toBe(400);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
    expect((await patchProfile(request({ displayName: 'Есқат', avatar: DEFAULT_AVATAR }, 'PATCH'))).status).toBe(200);
    expect(mocks.db.communityProfile.update).toHaveBeenCalledWith({ where: { userId: 'alice' }, data: { displayName: 'Есқат', nameKey: profileNameKey('Есқат'), nameChosen: true, avatarConfig: DEFAULT_AVATAR } });
  });
  it('rejects invalid JSON and oversized bodies', async () => {
    expect((await checkIn(new Request('http://localhost', { method: 'POST', body: '{' }))).status).toBe(400);
    expect((await checkIn(new Request('http://localhost', { method: 'POST', body: ' '.repeat(4097) }))).status).toBe(413);
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it('settles leagues before entering the daily check-in transaction', async () => {
    const response = await checkIn(request({}));
    expect(response.status).toBe(200);
    expect(mocks.sync.mock.invocationCallOrder[0]).toBeLessThan(mocks.db.$transaction.mock.invocationCallOrder[0]);
    expect(await response.json()).toMatchObject({ checkIn: { alreadyCheckedIn: true, crystalsAwarded: 0, freezesUsed: 0 } });
  });
  it('uses the new Kazakhstan day when a check-in waits across midnight for its lock', async () => {
    vi.setSystemTime(new Date('2026-12-01T18:59:59Z'));
    mocks.db.dailyCheckIn.findUnique.mockResolvedValue(null);
    mocks.db.$queryRaw.mockImplementation(async () => {
      vi.setSystemTime(new Date('2026-12-01T19:00:01Z'));
      return [{ id: 'alice' }];
    });
    expect((await checkIn(request({}))).status).toBe(200);
    expect(mocks.db.dailyCheckIn.create.mock.calls[0][0].data).toMatchObject({ dayKey: '2026-12-02', streakAfter: 5, crystalsAwarded: 25 });
    expect(mocks.db.crystalTransaction.create.mock.calls[0][0].data.reference).toBe('streak:alice:2026-12-02');
  });
});

describe('administrators stay outside the learner community', () => {
  it('rejects every community service for an admin even when a stale session and profile exist', async () => {
    // Route auth is intentionally mocked as accepted: the service must defend itself too.
    mocks.db.user.findUnique.mockResolvedValue({ id: 'alice', role: 'admin' });
    const calls = [
      () => summary(new Request('http://localhost/api/community')),
      () => patchProfile(request({ displayName: 'Name', avatarColor: 'mint' }, 'PATCH')),
      () => checkIn(request({})),
      () => friends(new Request('http://localhost/api/friends')),
      () => friendAction(request({ action: 'send', targetUserId: 'bob' })),
      () => search(new Request('http://localhost/api/friends/search?q=bo')),
      () => publicProfile(new Request('http://localhost/api/profiles/bob'), { params: Promise.resolve({ userId: 'bob' }) }),
      () => shop(new Request('http://localhost/api/shop')),
      () => buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1' })),
    ];
    for (const call of calls) expect((await call()).status).toBe(403);
    expect(mocks.db.communityProfile.create).not.toHaveBeenCalled();
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
    expect(mocks.db.dailyCheckIn.create).not.toHaveBeenCalled();
    expect(mocks.db.crystalTransaction.create).not.toHaveBeenCalled();
    expect(mocks.db.friendship.create).not.toHaveBeenCalled();
  });
  it('rejects all friendship actions targeting an admin before reading or changing a stale relation', async () => {
    mocks.db.user.findUnique.mockImplementation(async ({ where }) => ({ id: where.id, role: where.id === 'bob' ? 'admin' : 'user' }));
    mocks.db.friendship.findUnique.mockResolvedValue(pair('bob', 'accepted'));
    for (const action of ['send', 'accept', 'decline', 'cancel', 'remove']) {
      expect((await friendAction(request({ action, targetUserId: 'bob' }))).status).toBe(404);
    }
    expect(mocks.db.friendship.findUnique).not.toHaveBeenCalled();
    expect(mocks.db.friendship.create).not.toHaveBeenCalled();
    expect(mocks.db.friendship.update).not.toHaveBeenCalled();
    expect(mocks.db.friendship.delete).not.toHaveBeenCalled();
  });
  it('hides an admin public profile even if its internal profile still exists', async () => {
    mocks.db.communityProfile.findUnique.mockImplementation(async ({ where }) => where.user?.role === 'user' && where.userId === 'bob' ? null : profile(where.userId));
    expect((await publicProfile(new Request('http://localhost/api/profiles/bob'), { params: Promise.resolve({ userId: 'bob' }) })).status).toBe(404);
    expect(mocks.db.communityProfile.findUnique).toHaveBeenCalledWith({ where: { userId: 'bob', user: { role: 'user' } } });
    expect(mocks.db.trainingSession.findMany).not.toHaveBeenCalled();
  });
  it('excludes stale admin relations from friend lists, incoming counts and profile achievement counts', async () => {
    expect((await friends(new Request('http://localhost/api/friends'))).status).toBe(200);
    const friendQuery = mocks.db.friendship.findMany.mock.calls[0][0].where;
    expect(friendQuery).toMatchObject({ userA: { role: 'user' }, userB: { role: 'user' } });
    expect(mocks.db.communityProfile.findMany.mock.calls[0][0].where.user).toEqual({ role: 'user' });
    expect((await summary(new Request('http://localhost/api/community'))).status).toBe(200);
    expect(mocks.db.friendship.count.mock.calls[0][0].where).toMatchObject({ userA: { role: 'user' }, userB: { role: 'user' } });
    expect((await publicProfile(new Request('http://localhost/api/profiles/bob'), { params: Promise.resolve({ userId: 'bob' }) })).status).toBe(200);
    for (const [query] of mocks.db.friendship.count.mock.calls) expect(query.where).toMatchObject({ userA: { role: 'user' }, userB: { role: 'user' } });
  });
  it('never awards crystals to an admin, including idempotent replay of an old reward', async () => {
    mocks.db.user.findUnique.mockResolvedValue({ id: 'alice', role: 'admin' });
    mocks.db.crystalTransaction.findUnique.mockResolvedValue({ userId: 'alice', amount: 25, reason: 'streak-bonus' });
    await expect(awardCrystals(mocks.db as never, 'alice', 'old-streak-reference', 25, 'streak-bonus')).rejects.toMatchObject({ status: 403 });
    expect(mocks.db.crystalTransaction.findUnique).not.toHaveBeenCalled();
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
});

describe('two-party friendship permissions', () => {
  it('rejects self-friending and invalid actions', async () => {
    expect((await friendAction(request({ action: 'send', targetUserId: 'alice' }))).status).toBe(400);
    expect((await friendAction(request({ action: 'admin-accept', targetUserId: 'bob' }))).status).toBe(400);
    expect(mocks.db.friendship.create).not.toHaveBeenCalled();
  });
  it('prevents a sender from accepting their own request', async () => {
    mocks.db.friendship.findUnique.mockResolvedValue(pair('alice'));
    expect((await friendAction(request({ action: 'accept', targetUserId: 'bob' }))).status).toBe(403);
    expect(mocks.db.friendship.update).not.toHaveBeenCalled();
  });
  it('does not let recipients cancel a senders request or senders decline their own request', async () => {
    mocks.db.friendship.findUnique.mockResolvedValue(pair('bob'));
    expect((await friendAction(request({ action: 'cancel', targetUserId: 'bob' }))).status).toBe(403);
    mocks.db.friendship.findUnique.mockResolvedValue(pair('alice'));
    expect((await friendAction(request({ action: 'decline', targetUserId: 'bob' }))).status).toBe(403);
    expect(mocks.db.friendship.delete).not.toHaveBeenCalled();
  });
  it('a third party can query only their own pair, never a supplied relationship id', async () => {
    mocks.auth.mockResolvedValue({ userId: 'carol' });
    const response = await friendAction(request({ action: 'accept', targetUserId: 'bob' }));
    expect(response.status).toBe(404);
    expect(mocks.db.friendship.findUnique).toHaveBeenCalledWith({ where: { userAId_userBId: { userAId: 'bob', userBId: 'carol' } } });
    expect(mocks.db.friendship.update).not.toHaveBeenCalled();
  });
  it('allows the recipient to accept and never changes requestedById', async () => {
    mocks.db.friendship.findUnique.mockResolvedValue(pair('bob'));
    expect((await friendAction(request({ action: 'accept', targetUserId: 'bob' }))).status).toBe(200);
    expect(mocks.db.friendship.update).toHaveBeenCalledWith({ where: { id: 'pair-alice-bob' }, data: { status: 'accepted' } });
  });
  it('deduplicates an outgoing request and requires explicit acceptance of an incoming one', async () => {
    mocks.db.friendship.findUnique.mockResolvedValue(pair('alice'));
    expect((await friendAction(request({ action: 'send', targetUserId: 'bob' }))).status).toBe(200);
    expect(mocks.db.friendship.create).not.toHaveBeenCalled();
    mocks.db.friendship.findUnique.mockResolvedValue(pair('bob'));
    expect((await friendAction(request({ action: 'send', targetUserId: 'bob' }))).status).toBe(409);
    expect(mocks.db.friendship.update).not.toHaveBeenCalled();
  });
  it('enforces pending limits and does not create a new pair beyond the limit', async () => {
    mocks.db.friendship.count.mockResolvedValue(30);
    expect((await friendAction(request({ action: 'send', targetUserId: 'bob' }))).status).toBe(409);
    expect(mocks.db.friendship.create).not.toHaveBeenCalled();
  });
  it('allows either accepted party to remove the friendship', async () => {
    mocks.db.friendship.findUnique.mockResolvedValue(pair('bob', 'accepted'));
    expect((await friendAction(request({ action: 'remove', targetUserId: 'bob' }))).status).toBe(200);
    expect(mocks.db.friendship.delete).toHaveBeenCalledWith({ where: { id: 'pair-alice-bob' } });
  });
});

describe('public identity and shop', () => {
  it('never serializes email, wallet, private goal or password in public profiles', async () => {
    mocks.db.communityProfile.findUnique.mockImplementation(async ({ where }) => ({ ...profile(where.userId), email: 'private@example.invalid', password: 'private-hash', goal: 'private-goal' }));
    const response = await publicProfile(new Request('http://localhost'), { params: Promise.resolve({ userId: 'bob' }) });
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.profile).toMatchObject({ userId: 'bob', handle: 'barys_bob', totalXp: 0, streak: 4, completedLessons: 0 });
    for (const forbidden of ['email', 'password', 'goal', 'crystals', 'freezes', 'diagnostic']) expect(payload.profile).not.toHaveProperty(forbidden);
    expect(JSON.stringify(payload)).not.toContain('private');
  });
  it('bounds search and queries only nickname/handle, not email', async () => {
    expect((await search(new Request('http://localhost/api/friends/search?q=x'))).status).toBe(400);
    expect((await search(new Request('http://localhost/api/friends/search?q=bo'))).status).toBe(200);
    const query = mocks.db.communityProfile.findMany.mock.calls[0][0];
    expect(query.take).toBe(20);
    expect(JSON.stringify(query.where)).not.toContain('email');
    expect(query.where.userId).toEqual({ not: 'alice' });
    expect(query.where.user).toEqual({ role: 'user' });
  });
  it('rejects client-supplied price and invalid purchase keys before mutations', async () => {
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1', price: 0 }))).status).toBe(400);
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: '../escape' }))).status).toBe(400);
    expect((await buy(request({ itemId: 'xp', idempotencyKey: 'purchase-1' }))).status).toBe(400);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
  it('will not spend beyond wallet balance or inventory limit', async () => {
    mocks.db.communityProfile.findUnique.mockResolvedValue({ ...profile(), crystals: 19 });
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1' }))).status).toBe(409);
    mocks.db.communityProfile.findUnique.mockResolvedValue({ ...profile(), freezes: 2 });
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-2' }))).status).toBe(409);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
  });
  it('charges the server price and records the signed owner', async () => {
    const response = await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1' }));
    expect(response.status).toBe(200);
    expect(mocks.db.communityProfile.update).toHaveBeenCalledWith({ where: { userId: 'alice' }, data: { crystals: { decrement: 20 }, freezes: { increment: 1 } } });
    expect(mocks.db.crystalTransaction.create.mock.calls[0][0].data).toMatchObject({ userId: 'alice', reference: 'shop:alice:purchase-1', amount: -20, balanceAfter: 10, reason: 'freeze-purchase' });
  });
  it('does not debit a repeated completed purchase', async () => {
    mocks.db.crystalTransaction.findUnique.mockResolvedValue({ userId: 'alice', reference: 'shop:alice:purchase-1', amount: -20, reason: 'freeze-purchase' });
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'purchase-1' }))).status).toBe(200);
    expect(mocks.db.communityProfile.update).not.toHaveBeenCalled();
    expect(mocks.db.crystalTransaction.create).not.toHaveBeenCalled();
  });
  it('settles the new day rather than yesterday when a purchase waits across midnight', async () => {
    vi.setSystemTime(new Date('2026-12-01T18:59:59Z'));
    mocks.db.dailyCheckIn.findUnique.mockResolvedValue(null);
    mocks.db.$queryRaw.mockImplementation(async () => {
      vi.setSystemTime(new Date('2026-12-01T19:00:01Z'));
      return [{ id: 'alice' }];
    });
    expect((await buy(request({ itemId: 'streak-freeze', idempotencyKey: 'midnight-purchase' }))).status).toBe(200);
    expect(mocks.db.dailyCheckIn.create.mock.calls[0][0].data.dayKey).toBe('2026-12-02');
    expect(mocks.db.crystalTransaction.create.mock.calls.at(-1)![0].data.createdAt).toEqual(new Date('2026-12-01T19:00:01Z'));
  });
});

