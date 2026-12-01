import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { getLesson } from '../../src/data/curriculum';
import { gradeLesson } from '../../src/lib/lesson-grading';
import { dateKey } from '../../src/lib/learning-progress';
import { leagueWeek, leagueWindow, shiftLeagueDay } from '../../src/lib/league-rules';
import type { CheckInResponse, CommunitySummary, FriendsResponse, LeagueResponse, PublicLearner, PublicProfile, ShopResponse } from '../../src/lib/community-types';
import type { SubmitLessonResponse } from '../../src/lib/learning-types';

// Deliberately independent of .env. Only this disposable database may receive fixtures.
const testDatabaseUrl = 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test';
const db = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
const password = 'CommunitySyntheticOnly42!';
const ownedUsers = new Set<string>();
const ownedSeedGroups = new Set<string>();
type Account = { id: string; email: string; token: string; headers: { Authorization: string } };

async function json<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status(), await response.text()).toBe(status);
  return response.json() as Promise<T>;
}

async function account(request: APIRequestContext, label: string, initialize = true): Promise<Account> {
  const email = 'community-' + label + '-' + randomUUID() + '@example.invalid';
  const data = await json<{ token: string; user: { id: string } }>(await request.post('/api/auth/register', {
    data: { email, displayName: 'Community ' + randomUUID().slice(0, 12), password, level: 'A1', goal: 'Private synthetic goal for community testing' },
  }));
  ownedUsers.add(data.user.id);
  const result = { id: data.user.id, email, token: data.token, headers: { Authorization: 'Bearer ' + data.token } };
  if (initialize) await json<CommunitySummary>(await request.get('/api/community', { headers: result.headers }));
  return result;
}

async function friend(request: APIRequestContext, actor: Account, target: Account, action: string, status = 200) {
  return json<FriendsResponse>(await request.post('/api/friends', { headers: actor.headers, data: { action, targetUserId: target.id } }), status);
}

async function checkIn(request: APIRequestContext, user: Account) {
  return json<CheckInResponse>(await request.post('/api/community/check-in', { headers: user.headers, data: {} }));
}

async function seedLesson(userId: string, lessonId: string, completedAt: Date, wrong = 0, xp?: number) {
  const lesson = getLesson(lessonId)!;
  const grade = gradeLesson(lesson, lesson.exercises.map((exercise, index) => index < wrong ? 'Deliberately incorrect fixture answer' : exercise.answer));
  const id = 'community-e2e-' + randomUUID();
  const passed = grade.accuracy >= 80;
  return db.trainingSession.create({ data: {
    id, userId, status: 'completed', createdAt: completedAt, updatedAt: completedAt,
    metaJson: JSON.stringify({ source: 'lesson', schemaVersion: 1, lessonId, contentVersion: 'synthetic-history-fixture' }),
    metricsJson: JSON.stringify({ schemaVersion: 1, attemptId: id, lessonId, ...grade, passed,
      xpEarned: xp ?? (passed ? 30 + Math.round(grade.accuracy / 10) : 0), completedAt: completedAt.toISOString() }),
  } });
}

test.setTimeout(180_000);
test.beforeAll(async () => {
  const url = new URL(testDatabaseUrl);
  expect([url.hostname, url.port, url.pathname]).toEqual(['127.0.0.1', '55432', '/aea_lab_test']);
  const database = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  expect(database[0].name).toBe('aea_lab_test');
});
test.beforeEach(async ({ baseURL }) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
});
test.afterAll(async () => {
  try {
    const ids = [...ownedUsers];
    const memberships = await db.leagueMembership.findMany({ where: { userId: { in: ids } }, select: { leagueId: true } });
    const groupIds = [...new Set([...ownedSeedGroups, ...memberships.map(member => member.leagueId)])];
    // User-owned fixtures cascade; keep any group still used by a different test's users.
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.leagueGroup.deleteMany({ where: { id: { in: groupIds }, memberships: { none: {} } } });
  } finally { await db.$disconnect(); }
});

test('private community APIs require authentication and enforce two-party friendship permissions', async ({ request }) => {
  const unauthenticated = await Promise.all([
    request.get('/api/community'),
    request.patch('/api/community', { data: { displayName: 'Nobody', avatarColor: 'mint' } }),
    request.post('/api/community/check-in', { data: {} }),
    request.get('/api/friends'),
    request.post('/api/friends', { data: { action: 'send', targetUserId: 'not-a-user' } }),
    request.get('/api/friends/search?q=Nobody'),
    request.get('/api/profiles/not-a-user'),
    request.get('/api/shop'),
    request.post('/api/shop', { data: { itemId: 'streak-freeze', idempotencyKey: randomUUID() } }),
    request.get('/api/league'),
  ]);
  for (const response of unauthenticated) expect(response.status()).toBe(401);
  const [alice, bob, outsider] = await Promise.all([account(request, 'friend-a'), account(request, 'friend-b'), account(request, 'outsider')]);
  const nickname = 'QA Friend ' + randomUUID().slice(0, 6);
  const profile = await json<CommunitySummary>(await request.patch('/api/community', { headers: alice.headers, data: { displayName: nickname, avatarColor: 'blue' } }));
  expect(profile.profile.displayName).toBe(nickname);
  expect(profile.profile.handle).not.toContain(alice.email.split('@')[0]);
  expect((await request.patch('/api/community', { headers: alice.headers, data: { displayName: 'Forged', avatarColor: 'mint', crystals: 999999, totalXp: 999999 } })).status()).toBe(400);
  expect((await db.communityProfile.findUniqueOrThrow({ where: { userId: alice.id } })).displayName).toBe(nickname);
  expect((await request.patch('/api/community', { headers: alice.headers, data: { displayName: '<script>', avatarColor: 'blue' } })).status()).toBe(400);
  expect((await request.post('/api/friends', { headers: alice.headers, data: { action: 'send', targetUserId: alice.id } })).status()).toBe(400);

  const sent = await Promise.all(Array.from({ length: 5 }, () => friend(request, alice, bob, 'send')));
  for (const result of sent) expect(result.outgoing.some(person => person.userId === bob.id)).toBe(true);
  const [userAId, userBId] = [alice.id, bob.id].sort();
  expect(await db.friendship.count({ where: { userAId, userBId } })).toBe(1);
  await friend(request, alice, bob, 'accept', 403);
  await friend(request, outsider, bob, 'accept', 404);
  expect((await request.post('/api/friends', { headers: outsider.headers, data: { action: 'accept', targetUserId: bob.id, userId: alice.id } })).status()).toBe(400);
  const accepted = await friend(request, bob, alice, 'accept');
  expect(accepted.friends.find(person => person.userId === alice.id)?.friendship).toBe('friends');
  await friend(request, bob, alice, 'accept');
  const aliceFriends = await json<FriendsResponse>(await request.get('/api/friends', { headers: alice.headers }));
  expect(aliceFriends.friends.map(person => person.userId)).toContain(bob.id);

  const found = await json<{ users: PublicLearner[] }>(await request.get('/api/friends/search?q=' + encodeURIComponent(nickname), { headers: bob.headers }));
  expect(found.users.find(person => person.userId === alice.id)?.friendship).toBe('friends');
  const publicResult = await json<{ profile: PublicProfile }>(await request.get('/api/profiles/' + alice.id, { headers: bob.headers }));
  expect(publicResult.profile).toMatchObject({ userId: alice.id, displayName: nickname, totalXp: 0, friendship: 'friends' });
  expect(publicResult.profile.achievements.find(item => item.id === 'first-friend')?.earned).toBe(true);
  const serialized = JSON.stringify(publicResult);
  for (const privateValue of [alice.email, password, 'Private synthetic goal', 'password', 'metricsJson', 'feedback', 'testResults']) expect(serialized).not.toContain(privateValue);
  expect(Object.keys(publicResult.profile).sort()).toEqual(['achievements', 'avatar', 'avatarColor', 'completedLessons', 'displayName', 'friendship', 'handle', 'joinedAt', 'longestStreak', 'streak', 'totalLessons', 'totalXp', 'userId'].sort());
  await friend(request, alice, bob, 'remove');
  expect(await db.friendship.count({ where: { userAId, userBId } })).toBe(0);

  await friend(request, alice, bob, 'send');
  await friend(request, bob, alice, 'cancel', 403);
  await friend(request, alice, bob, 'decline', 403);
  await friend(request, alice, bob, 'cancel');
  await friend(request, alice, bob, 'send');
  await friend(request, bob, alice, 'decline');
  expect(await db.friendship.count({ where: { userAId, userBId } })).toBe(0);
});

test('daily entry rewards and crystal purchases stay idempotent under real parallel transactions', async ({ request }) => {
  const learner = await account(request, 'wallet');
  const today = dateKey(new Date());
  await db.communityProfile.update({ where: { userId: learner.id }, data: {
    lastCheckInDate: shiftLeagueDay(today, -1), loginStreak: 4, longestLoginStreak: 4,
    totalCheckInDays: 4, crystals: 0, freezes: 0,
  } });
  const entries = await Promise.all(Array.from({ length: 8 }, () => checkIn(request, learner)));
  expect(entries.filter(entry => !entry.checkIn.alreadyCheckedIn)).toHaveLength(1);
  expect(entries.reduce((sum, entry) => sum + entry.checkIn.crystalsAwarded, 0)).toBe(25);
  expect(await db.dailyCheckIn.count({ where: { userId: learner.id, dayKey: today } })).toBe(1);
  expect(await db.crystalTransaction.count({ where: { userId: learner.id, reason: 'streak-bonus' } })).toBe(1);
  expect(await db.communityProfile.findUniqueOrThrow({ where: { userId: learner.id } })).toMatchObject({ loginStreak: 5, totalCheckInDays: 5, crystals: 25 });
  const idempotencyKey = randomUUID();
  const buys = await Promise.all(Array.from({ length: 5 }, () => request.post('/api/shop', { headers: learner.headers, data: { itemId: 'streak-freeze', idempotencyKey } })));
  for (const response of buys) expect((await json<ShopResponse>(response)).summary).toMatchObject({ crystals: 5, freezes: 1 });
  expect(await db.crystalTransaction.count({ where: { userId: learner.id, reason: 'freeze-purchase' } })).toBe(1);
  expect((await request.post('/api/shop', { headers: learner.headers, data: { itemId: 'streak-freeze', idempotencyKey: randomUUID() } })).status()).toBe(409);
  expect((await request.post('/api/shop', { headers: learner.headers, data: { itemId: 'streak-freeze', idempotencyKey: randomUUID(), price: 0 } })).status()).toBe(400);
  expect((await request.post('/api/community/check-in', { headers: learner.headers, data: { xp: 1000, now: '2100-01-01' } })).status()).toBe(400);
  const ledger = await db.crystalTransaction.aggregate({ where: { userId: learner.id }, _sum: { amount: true } });
  expect(ledger._sum.amount).toBe(5);
  const publicResult = await json<{ profile: PublicProfile }>(await request.get('/api/profiles/' + learner.id, { headers: learner.headers }));
  expect(publicResult.profile.streak).toBe(5);
  expect(publicResult.profile.achievements.find(item => item.id === 'login-five')?.earned).toBe(true);
});

test('shop waits for a delayed daily reward before purchase and keeps the settled balance after reload', async ({ request, page }) => {
  const learner = await account(request, 'shop-daily-reward-ui');
  const today = dateKey(new Date());
  await db.communityProfile.update({ where: { userId: learner.id }, data: {
    lastCheckInDate: shiftLeagueDay(today, -1), loginStreak: 4, longestLoginStreak: 4,
    totalCheckInDays: 4, crystals: 0, freezes: 0,
  } });
  await page.addInitScript(({ token, user }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  }, { token: learner.token, user: { id: learner.id, email: learner.email, level: 'A1', hasCompletedOnboarding: false } });

  let delayedFirstCheckIn = false;
  await page.route('**/api/community/check-in', async route => {
    if (route.request().method() === 'POST' && !delayedFirstCheckIn) {
      delayedFirstCheckIn = true;
      // Continue the real authenticated endpoint after a slow network hop. The shop
      // must not pin a pre-reward GET snapshot over the provider's completed check-in.
      await new Promise(resolve => setTimeout(resolve, 900));
    }
    await route.continue();
  });

  await page.goto('/shop');
  const balance = page.locator('.wallet-banner strong').first();
  await expect(balance).toHaveText(/^25\s+кристалл$/);
  expect(delayedFirstCheckIn).toBe(true);
  const buy = page.getByRole('button', { name: 'Мұздатқыш сатып алу', exact: true });
  await expect(buy).toBeEnabled();
  await buy.click();
  await expect(page.getByText('Сатып алу расталды. Мұздатқыш қорың жаңарды.', { exact: true })).toBeVisible();
  await expect(balance).toHaveText(/^5\s+кристалл$/);
  await expect(page.locator('.product-heading')).toContainText('1 / 2 қорда');

  await page.reload();
  await expect(balance).toHaveText(/^5\s+кристалл$/);
  await expect(page.locator('.product-heading')).toContainText('1 / 2 қорда');
  await expect(page.getByRole('button', { name: 'Кристалл жеткіліксіз', exact: true })).toBeDisabled();
  expect(await db.dailyCheckIn.count({ where: { userId: learner.id, dayKey: today } })).toBe(1);
  expect(await db.crystalTransaction.count({ where: { userId: learner.id, reason: 'streak-bonus' } })).toBe(1);
  expect(await db.crystalTransaction.count({ where: { userId: learner.id, reason: 'freeze-purchase' } })).toBe(1);
  expect(await db.communityProfile.findUniqueOrThrow({ where: { userId: learner.id } })).toMatchObject({
    crystals: 5, freezes: 1, loginStreak: 5, totalCheckInDays: 5,
  });
});

test('freezes protect missed days without earning phantom visits and stock cannot exceed two', async ({ request }) => {
  const [protectedUser, resetUser, shopper] = await Promise.all([account(request, 'protected'), account(request, 'reset'), account(request, 'stock')]);
  const today = dateKey(new Date());
  await db.communityProfile.update({ where: { userId: protectedUser.id }, data: {
    lastCheckInDate: shiftLeagueDay(today, -2), loginStreak: 4, longestLoginStreak: 4,
    totalCheckInDays: 4, freezes: 1, crystals: 0,
  } });
  const protectedResult = await checkIn(request, protectedUser);
  expect(protectedResult.checkIn).toMatchObject({ alreadyCheckedIn: false, freezesUsed: 1, crystalsAwarded: 25, streakReset: false });
  expect(protectedResult.summary).toMatchObject({ streak: 5, totalCheckInDays: 5, freezes: 0, crystals: 25 });
  await db.communityProfile.update({ where: { userId: resetUser.id }, data: {
    lastCheckInDate: shiftLeagueDay(today, -3), loginStreak: 4, longestLoginStreak: 4,
    totalCheckInDays: 4, freezes: 1, crystals: 0,
  } });
  const resetResult = await checkIn(request, resetUser);
  expect(resetResult.checkIn).toMatchObject({ freezesUsed: 0, crystalsAwarded: 0, streakReset: true });
  expect(resetResult.summary).toMatchObject({ streak: 1, longestStreak: 4, totalCheckInDays: 5, freezes: 1 });

  await checkIn(request, shopper);
  await db.$transaction(async tx => {
    await tx.communityProfile.update({ where: { userId: shopper.id }, data: { crystals: 100 } });
    await tx.crystalTransaction.create({ data: { userId: shopper.id, reference: 'fixture:' + shopper.id, reason: 'synthetic-test-credit', amount: 100, balanceAfter: 100 } });
  });
  const responses = await Promise.all(Array.from({ length: 7 }, () => request.post('/api/shop', { headers: shopper.headers, data: { itemId: 'streak-freeze', idempotencyKey: randomUUID() } })));
  expect(responses.filter(response => response.status() === 200)).toHaveLength(2);
  expect(responses.filter(response => response.status() === 409)).toHaveLength(5);
  const stock = await db.communityProfile.findUniqueOrThrow({ where: { userId: shopper.id } });
  expect(stock).toMatchObject({ crystals: 60, freezes: 2 });
  const ledger = await db.crystalTransaction.aggregate({ where: { userId: shopper.id }, _sum: { amount: true } });
  expect(ledger._sum.amount).toBe(stock.crystals);
});

test('twenty-five simultaneous real users are assigned once and never overflow a twenty-seat league', async ({ request }) => {
  const users = await Promise.all(Array.from({ length: 25 }, (_, index) => account(request, 'capacity-' + index, false)));
  const leagues = await Promise.all(users.map(async user => json<LeagueResponse>(await request.get('/api/league', { headers: user.headers }))));
  const weekStart = leagueWeek(new Date()).weekStart;
  const memberships = await db.leagueMembership.findMany({ where: { userId: { in: users.map(user => user.id) }, weekStart } });
  expect(memberships).toHaveLength(25);
  expect(new Set(memberships.map(member => member.userId)).size).toBe(25);
  expect(new Set(memberships.map(member => member.leagueId)).size).toBeGreaterThanOrEqual(2);
  for (const leagueId of new Set(memberships.map(member => member.leagueId))) {
    const allMembers = await db.leagueMembership.findMany({ where: { leagueId } });
    expect(allMembers.length).toBeLessThanOrEqual(20);
    expect(new Set(allMembers.map(member => member.seat)).size).toBe(allMembers.length);
    expect(allMembers.every(member => member.seat >= 1 && member.seat <= 20)).toBe(true);
  }
  for (let index = 0; index < users.length; index++) {
    expect(leagues[index].members.some(member => member.userId === users[index].id && member.isMe)).toBe(true);
    expect(leagues[index].capacity).toBe(20);
  }
  const repeated = await json<LeagueResponse>(await request.get('/api/league', { headers: users[0].headers }));
  expect(repeated.leagueId).toBe(leagues[0].leagueId);
  expect(await db.leagueMembership.count({ where: { userId: users[0].id, weekStart } })).toBe(1);
});

test('league XP follows actual lesson grading and normalizes old duplicates before filtering the week', async ({ request }) => {
  const learner = await account(request, 'lesson-xp');
  const lesson = getLesson('a1-01')!;
  async function complete() {
    const started = await json<{ attemptId: string }>(await request.post('/api/learning/start', { headers: learner.headers, data: { lessonId: lesson.id } }));
    return json<SubmitLessonResponse>(await request.post('/api/learning/submit', { headers: learner.headers, data: { attemptId: started.attemptId, answers: lesson.exercises.map(exercise => exercise.answer) } }));
  }
  expect((await complete()).result.xpEarned).toBe(40);
  expect((await complete()).result.xpEarned).toBe(0);
  await seedLesson(learner.id, lesson.id, new Date(), 0, 40);
  const league = await json<LeagueResponse>(await request.get('/api/league', { headers: learner.headers }));
  expect(league.myWeeklyXp).toBe(40);
  expect(league.members.find(member => member.isMe)?.totalXp).toBe(40);
  const profile = await json<{ profile: PublicProfile }>(await request.get('/api/profiles/' + learner.id, { headers: learner.headers }));
  expect(profile.profile.totalXp).toBe(40);

  const historicUser = await account(request, 'history-xp');
  const weekStart = leagueWeek(new Date()).weekStart;
  const priorDate = new Date(shiftLeagueDay(weekStart, -2) + 'T12:00:00Z');
  const currentDate = new Date(Math.max(Date.parse(leagueWindow(weekStart).startsAt), Date.now() - 1000));
  await seedLesson(historicUser.id, 'a1-01', priorDate, 1, 38);
  await seedLesson(historicUser.id, 'a1-01', currentDate, 0, 40);
  await seedLesson(historicUser.id, 'a1-02', currentDate, 0, 40);
  const historicLeague = await json<LeagueResponse>(await request.get('/api/league', { headers: historicUser.headers }));
  expect(historicLeague.myWeeklyXp).toBe(40);
  expect(historicLeague.members.find(member => member.isMe)?.totalXp).toBe(78);
  const historicProfile = await json<{ profile: PublicProfile }>(await request.get('/api/profiles/' + historicUser.id, { headers: learner.headers }));
  expect(historicProfile.profile.totalXp).toBe(78);
});

test('ended-week ranking and podium crystals settle once under concurrent visits and history stays frozen', async ({ request }) => {
  const users = await Promise.all(['winner', 'early-tie', 'late-tie', 'no-xp'].map(label => account(request, 'rollover-' + label)));
  const previousWeek = shiftLeagueDay(leagueWeek(new Date()).weekStart, -7);
  const last = await db.leagueGroup.findFirst({ where: { weekStart: previousWeek }, orderBy: { ordinal: 'desc' }, select: { ordinal: true } });
  const group = await db.leagueGroup.create({ data: { weekStart: previousWeek, ordinal: (last?.ordinal ?? 0) + 1 } });
  ownedSeedGroups.add(group.id);
  await db.leagueMembership.createMany({ data: users.map((user, index) => ({ userId: user.id, leagueId: group.id, weekStart: previousWeek, seat: index + 1, joinedAt: new Date(previousWeek + 'T07:00:00Z') })) });
  const winnerFirst = await seedLesson(users[0].id, 'a1-01', new Date(previousWeek + 'T08:00:00Z'));
  await seedLesson(users[0].id, 'a1-02', new Date(previousWeek + 'T12:00:00Z'));
  await seedLesson(users[1].id, 'a1-01', new Date(previousWeek + 'T09:00:00Z'));
  await seedLesson(users[2].id, 'a1-01', new Date(previousWeek + 'T11:00:00Z'));
  const results = await Promise.all(users.map(async user => json<LeagueResponse>(await request.get('/api/league', { headers: user.headers }))));
  const prizes = [100, 75, 50, 0];
  const xp = [80, 40, 40, 0];
  for (let index = 0; index < users.length; index++) {
    const history = results[index].history.find(item => item.leagueId === group.id);
    expect(history).toMatchObject({ rank: index + 1, weeklyXp: xp[index], prize: prizes[index], groupSize: 4 });
    const profile = await db.communityProfile.findUniqueOrThrow({ where: { userId: users[index].id } });
    expect(profile.crystals).toBe(prizes[index]);
    expect(await db.crystalTransaction.count({ where: { userId: users[index].id, reason: 'league-prize' } })).toBe(index < 3 ? 1 : 0);
  }
  expect((await db.leagueGroup.findUniqueOrThrow({ where: { id: group.id } })).settledAt).not.toBeNull();
  const snapshots = await db.leagueMembership.findMany({ where: { leagueId: group.id }, orderBy: { finalRank: 'asc' } });
  expect(snapshots.map(member => [member.finalRank, member.finalXp, member.prize])).toEqual([[1, 80, 100], [2, 40, 75], [3, 40, 50], [4, 0, 0]]);

  // Administrative fixture mutation after settlement must not rewrite already awarded history.
  const changedResult = { ...JSON.parse(winnerFirst.metricsJson!), xpEarned: 0 };
  await db.trainingSession.update({ where: { id: winnerFirst.id }, data: { metricsJson: JSON.stringify(changedResult) } });
  await Promise.all(Array.from({ length: 8 }, (_, index) => request.get('/api/league', { headers: users[index % users.length].headers }).then(response => json<LeagueResponse>(response))));
  const frozen = await json<LeagueResponse>(await request.get('/api/league', { headers: users[0].headers }));
  expect(frozen.history.find(item => item.leagueId === group.id)).toMatchObject({ rank: 1, weeklyXp: 80, prize: 100 });
  for (let index = 0; index < users.length; index++) expect((await db.communityProfile.findUniqueOrThrow({ where: { userId: users[index].id } })).crystals).toBe(prizes[index]);
  expect(await db.crystalTransaction.count({ where: { reference: { startsWith: 'league:' + group.id + ':' } } })).toBe(3);
});
