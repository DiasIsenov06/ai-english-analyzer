import { test, expect, type APIRequestContext } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DEFAULT_AVATAR } from '../../src/lib/avatar';
import { getLesson } from '../../src/data/curriculum';

// Never inherit the real .env connection for synthetic users or administrator fixtures.
const databaseUrl = 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test';
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const ownedUsers = new Set<string>();
const password = 'IdentitySyntheticOnly42!';
type Account = { token: string; user: { id: string; email: string }; headers: { Authorization: string }; name: string };
const name = () => 'Learner ' + randomUUID().slice(0, 12);

async function register(request: APIRequestContext, displayName = name()): Promise<Account> {
  const response = await request.post('/api/auth/register', { data: { email: 'identity-' + randomUUID() + '@example.invalid', password, displayName, level: 'A1' } });
  expect(response.status(), await response.text()).toBe(200);
  const result = await response.json();
  ownedUsers.add(result.user.id);
  expect(await db.user.count({ where: { id: result.user.id } })).toBe(1);
  return { ...result, name: displayName, headers: { Authorization: 'Bearer ' + result.token } };
}

test.beforeEach(async ({ baseURL }) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  expect(new URL(databaseUrl).port).toBe('55432');
});
test.afterAll(async () => {
  try {
    const ids = [...ownedUsers];
    const memberships = await db.leagueMembership.findMany({ where: { userId: { in: ids } }, select: { leagueId: true } });
    await db.adminAudit.deleteMany({ where: { actorId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.leagueGroup.deleteMany({ where: { id: { in: memberships.map(row => row.leagueId) }, memberships: { none: {} } } });
  } finally { await db.$disconnect(); }
});

test('registration reserves a required normalized name atomically and rejects role or avatar injection', async ({ request }) => {
  const suffix = randomUUID().slice(0, 8);
  const displayName = 'Aida' + suffix;
  const first = await register(request, displayName);
  for (const duplicate of [displayName.toUpperCase(), 'A_ida' + suffix, 'Аida' + suffix, 'Aіda' + suffix]) {
    const email = 'duplicate-' + randomUUID() + '@example.invalid';
    const response = await request.post('/api/auth/register', { data: { email, password, displayName: duplicate } });
    expect(response.status()).toBe(409);
    expect(await db.user.count({ where: { email } })).toBe(0);
  }
  for (const extra of [{}, { displayName: name(), role: 'admin' }, { displayName: name(), isSuspended: false }]) {
    const response = await request.post('/api/auth/register', { data: { email: 'invalid-' + randomUUID() + '@example.invalid', password, ...extra } });
    expect(response.status()).toBe(400);
  }
  const busyName = 'Race ' + randomUUID().slice(0, 12);
  const emails = [0, 1].map(() => 'race-' + randomUUID() + '@example.invalid');
  const results = await Promise.all(emails.map(email => request.post('/api/auth/register', { data: { email, password, displayName: busyName } })));
  expect(results.map(result => result.status()).sort()).toEqual([200, 409]);
  for (const response of results) if (response.ok()) ownedUsers.add((await response.json()).user.id);
  expect(await db.user.count({ where: { email: { in: emails } } })).toBe(1);
  expect((await (await request.get('/api/profile-name?name=' + encodeURIComponent(displayName))).json()).available).toBe(false);
  expect((await (await request.get('/api/profile-name?name=' + encodeURIComponent(displayName), { headers: first.headers })).json()).available).toBe(true);
});

test('names and composed avatars persist across private, public, friend and league views without changing progress', async ({ request }) => {
  const [alice, bob] = await Promise.all([register(request), register(request)]);
  const avatar = { ...DEFAULT_AVATAR, skin: 'cocoa', hair: 'curls', outfit: 'astronaut', accessory: 'square', background: 'ocean' };
  const displayName = 'Айару ' + randomUUID().slice(0, 8);
  const saved = await request.patch('/api/community', { headers: alice.headers, data: { displayName, avatar } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await saved.json()).needsProfileName).toBe(false);
  const summary = await (await request.get('/api/community', { headers: alice.headers })).json();
  expect(summary.profile).toMatchObject({ displayName, avatar, totalXp: 0 });
  expect(summary.crystals).toBe(0);
  expect(await db.trainingSession.count({ where: { userId: alice.user.id } })).toBe(0);
  const duplicate = await request.patch('/api/community', { headers: bob.headers, data: { displayName: displayName.toUpperCase(), avatar: DEFAULT_AVATAR } });
  expect(duplicate.status()).toBe(409);
  const invalid = await request.patch('/api/community', { headers: alice.headers, data: { displayName, avatar: { ...avatar, markup: '<script>bad()</script>' } } });
  expect(invalid.status()).toBe(400);
  const publicProfile = await (await request.get('/api/profiles/' + alice.user.id, { headers: bob.headers })).json();
  expect(publicProfile.profile).toMatchObject({ displayName, avatar, totalXp: 0 });
  expect(JSON.stringify(publicProfile)).not.toContain(alice.user.email);
  await request.post('/api/friends', { headers: alice.headers, data: { action: 'send', targetUserId: bob.user.id } });
  await request.post('/api/friends', { headers: bob.headers, data: { action: 'accept', targetUserId: alice.user.id } });
  const friends = await (await request.get('/api/friends', { headers: bob.headers })).json();
  expect(friends.friends.find((person: { userId: string }) => person.userId === alice.user.id)).toMatchObject({ displayName, avatar });
  const league = await (await request.get('/api/league', { headers: alice.headers })).json();
  expect(league.members.find((person: { userId: string }) => person.userId === alice.user.id)).toMatchObject({ displayName, avatar });
  const search = await (await request.get('/api/friends/search?q=' + encodeURIComponent(displayName.replace(' ', '_')), { headers: bob.headers })).json();
  expect(search.users.some((person: { userId: string }) => person.userId === alice.user.id)).toBe(true);
});

test('admin authorization is current, suspension blocks old tokens and legacy routes, restore retains genuine lesson XP', async ({ request }) => {
  const [admin, learner, otherAdmin] = await Promise.all([register(request), register(request), register(request)]);
  expect((await request.get('/api/admin')).status()).toBe(401);
  expect((await request.get('/api/admin', { headers: learner.headers })).status()).toBe(403);
  expect((await request.post('/api/admin/users/' + admin.user.id, { headers: learner.headers, data: { action: 'suspend', reason: 'Cannot self promote role' } })).status()).toBe(403);
  await db.user.updateMany({ where: { id: { in: [admin.user.id, otherAdmin.user.id] } }, data: { role: 'admin' } });
  // The existing token was created as a normal learner: authorization must come from the database.
  expect((await (await request.get('/api/auth/me', { headers: admin.headers })).json()).user.role).toBe('admin');
  const overviewResponse = await request.get('/api/admin', { headers: admin.headers });
  expect(overviewResponse.status(), await overviewResponse.text()).toBe(200);
  const overview = await overviewResponse.json();
  expect(overview.curriculum.reduce((sum: number, row: { lessons: number }) => sum + row.lessons, 0)).toBe(72);
  expect(overview.system.aiEnabled).toBe(false);
  const start = await (await request.post('/api/learning/start', { headers: learner.headers, data: { lessonId: 'a1-01' } })).json();
  expect((await request.post('/api/learning/submit', { headers: learner.headers, data: { attemptId: start.attemptId, answers: getLesson('a1-01')!.exercises.map(item => item.answer) } })).status()).toBe(200);
  const before = await db.trainingSession.findMany({ where: { userId: learner.user.id }, orderBy: { id: 'asc' } });
  const detail = await (await request.get('/api/admin/users/' + learner.user.id, { headers: admin.headers })).json();
  expect(detail.user.totalXp).toBe(40);
  expect(detail.user.email).toBe(learner.user.email);
  expect(JSON.stringify(detail)).not.toContain('"password"');
  expect(JSON.stringify(detail)).not.toContain('"answers"');
  const endpoint = '/api/admin/users/' + learner.user.id;
  expect((await request.post(endpoint, { headers: admin.headers, data: { action: 'suspend', reason: '' } })).status()).toBe(400);
  for (const target of [admin, otherAdmin]) expect((await request.post('/api/admin/users/' + target.user.id, { headers: admin.headers, data: { action: 'suspend', reason: 'Synthetic restricted admin action' } })).status()).toBe(409);
  const suspension = { action: 'suspend', reason: 'Synthetic moderation verification' };
  const parallel = await Promise.all([0, 1].map(() => request.post(endpoint, { headers: admin.headers, data: suspension })));
  for (const response of parallel) expect(response.status()).toBe(200);
  expect(await db.adminAudit.count({ where: { actorId: admin.user.id, targetUserId: learner.user.id, action: 'account-suspended' } })).toBe(1);
  for (const path of ['/api/auth/me', '/api/community', '/api/learning/progress', '/api/test/results', '/api/training/session/nonexistent']) expect((await request.get(path, { headers: learner.headers })).status()).toBe(403);
  expect((await request.post('/api/training/session/start', { headers: learner.headers, data: {} })).status()).toBe(403);
  expect((await request.post('/api/auth/login', { data: { email: learner.user.email, password } })).status()).toBe(403);
  expect((await request.post(endpoint, { headers: admin.headers, data: { action: 'restore', reason: 'Synthetic review completed' } })).status()).toBe(200);
  expect((await request.get('/api/learning/progress', { headers: learner.headers })).status()).toBe(200);
  expect((await (await request.get('/api/learning/progress', { headers: learner.headers })).json()).totalXp).toBe(40);
  expect(await db.trainingSession.findMany({ where: { userId: learner.user.id }, orderBy: { id: 'asc' } })).toEqual(before);
  expect(await db.adminAudit.count({ where: { actorId: admin.user.id, targetUserId: learner.user.id, action: 'account-restored' } })).toBe(1);
  await db.user.update({ where: { id: admin.user.id }, data: { role: 'user' } });
  expect((await request.get('/api/admin', { headers: admin.headers })).status()).toBe(403);
});

test('browser saves an original composed avatar and nickname, then shows both after reload', async ({ request, page }) => {
  const learner = await register(request);
  await page.addInitScript(account => {
    localStorage.setItem('token', account.token);
    localStorage.setItem('user', JSON.stringify(account.user));
  }, learner);
  await page.goto('/profile');
  const editor = page.locator('#profile-settings');
  await expect(editor).toBeVisible();
  const displayName = 'Көркем ' + randomUUID().slice(0, 8);
  await page.locator('#display-name').fill(displayName);
  await page.getByRole('tab', { name: 'Бет', exact: true }).click();
  await page.getByRole('button', { name: 'Тері түсі: Бал', exact: true }).click();
  await page.getByRole('tab', { name: 'Шаш', exact: true }).click();
  await page.getByRole('button', { name: 'Шаш үлгісі: Бұйра', exact: true }).click();
  await page.getByRole('tab', { name: 'Киім', exact: true }).click();
  await page.getByRole('button', { name: 'Киім мен костюм: Ғарышкер', exact: true }).click();
  await page.getByRole('tab', { name: 'Аксессуар', exact: true }).click();
  await page.getByRole('button', { name: 'Аксессуар: Дөңгелек көзілдірік', exact: true }).click();
  await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
  await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('#display-name')).toHaveValue(displayName);
  await expect(page.locator('svg.character-avatar[aria-label="Аватардың алдын ала көрінісі"]')).toBeVisible();
  const saved = await db.communityProfile.findUniqueOrThrow({ where: { userId: learner.user.id } });
  expect(saved.avatarConfig).toMatchObject({ skin: 'honey', hair: 'curls', outfit: 'astronaut', accessory: 'round' });
  await page.goto('/profile/' + learner.user.id);
  await expect(page.getByRole('heading', { name: displayName, exact: true })).toBeVisible();
  await expect(page.locator('.public-profile-hero svg.character-avatar')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('browser admin workflow searches users, records a suspension reason and restores access', async ({ request, page }) => {
  const [admin, learner] = await Promise.all([register(request), register(request)]);
  await db.user.update({ where: { id: admin.user.id }, data: { role: 'admin' } });
  await page.addInitScript(account => {
    localStorage.setItem('token', account.token);
    localStorage.setItem('user', JSON.stringify(account.user));
  }, admin);
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Қолданушылар', exact: true }).click();
  await page.getByLabel('Аты немесе email', { exact: true }).fill(learner.user.email);
  await page.getByRole('button', { name: 'Іздеу', exact: true }).click();
  await page.getByRole('button', { name: learner.name + ' аккаунтын қарау', exact: true }).click();
  await page.getByLabel('Шектеу себебі', { exact: true }).fill('Synthetic browser moderation test');
  await page.getByRole('button', { name: 'Уақытша шектеуді растау', exact: true }).click();
  await expect(page.getByText('Аккаунт шектелді. Себебі журналға сақталды.', { exact: true })).toBeVisible();
  expect((await request.get('/api/community', { headers: learner.headers })).status()).toBe(403);
  await page.getByLabel('Шектеуді алу себебі', { exact: true }).fill('Synthetic browser review completed');
  await page.getByRole('button', { name: 'Шектеуді алуды растау', exact: true }).click();
  await expect(page.getByText('Шектеу алынды. Қолданушы қайта кіре алады.', { exact: true })).toBeVisible();
  expect((await request.get('/api/community', { headers: learner.headers })).status()).toBe(200);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('administrators stay invisible to learners and cannot participate through old tokens or stale social rows', async ({ request }) => {
  const [admin, learner] = await Promise.all([register(request), register(request)]);
  await request.post('/api/friends', { headers: admin.headers, data: { action: 'send', targetUserId: learner.user.id } });
  await request.post('/api/friends', { headers: learner.headers, data: { action: 'accept', targetUserId: admin.user.id } });
  const initialLeague = await (await request.get('/api/league', { headers: admin.headers })).json();
  expect(initialLeague.members.some((row: { userId: string }) => row.userId === admin.user.id)).toBe(true);
  await request.get('/api/league', { headers: learner.headers });
  const learnerBefore = await db.communityProfile.findUniqueOrThrow({ where: { userId: learner.user.id } });
  const membershipBefore = await db.leagueMembership.findUniqueOrThrow({ where: { userId_weekStart: { userId: learner.user.id, weekStart: initialLeague.weekStart } } });
  // Promote the fixture after it has friendships and a league seat: visibility must
  // not depend on a one-off cleanup or on the old token's role.
  await db.user.update({ where: { id: admin.user.id }, data: { role: 'admin' } });
  const adminBefore = await db.communityProfile.findUniqueOrThrow({ where: { userId: admin.user.id } });
  const adminCheckIns = await db.dailyCheckIn.count({ where: { userId: admin.user.id } });
  const paths = ['/api/community', '/api/friends', '/api/friends/search?q=Learner', '/api/league', '/api/shop', '/api/profiles/' + learner.user.id, '/api/learning/progress', '/api/plan/current', '/api/tutor', '/api/vocabulary-progress', '/api/test/results', '/api/test-results', '/api/study-activity'];
  for (const path of paths) expect((await request.get(path, { headers: admin.headers })).status(), path).toBe(403);
  for (const path of ['/api/community/check-in', '/api/friends', '/api/shop', '/api/learning/start', '/api/learning/submit', '/api/assessment', '/api/plan/generate', '/api/training/session/start', '/api/user/complete-onboarding']) {
    expect((await request.post(path, { headers: admin.headers, data: {} })).status(), path).toBe(403);
  }
  expect((await request.patch('/api/community', { headers: admin.headers, data: { displayName: name() } })).status()).toBe(403);
  expect((await request.get('/api/profiles/' + admin.user.id, { headers: learner.headers })).status()).toBe(404);
  const search = await (await request.get('/api/friends/search?q=' + encodeURIComponent(admin.name), { headers: learner.headers })).json();
  expect(search.users.some((row: { userId: string }) => row.userId === admin.user.id)).toBe(false);
  const friends = await (await request.get('/api/friends', { headers: learner.headers })).json();
  expect([...friends.friends, ...friends.incoming, ...friends.outgoing].some((row: { userId: string }) => row.userId === admin.user.id)).toBe(false);
  expect((await request.post('/api/friends', { headers: learner.headers, data: { action: 'send', targetUserId: admin.user.id } })).status()).toBe(404);
  const profile = await (await request.get('/api/profiles/' + learner.user.id, { headers: learner.headers })).json();
  expect(profile.profile.achievements.find((row: { id: string }) => row.id === 'first-friend').earned).toBe(false);
  const league = await (await request.get('/api/league', { headers: learner.headers })).json();
  expect(league.members.some((row: { userId: string }) => row.userId === admin.user.id)).toBe(false);
  expect(await db.leagueMembership.findUnique({ where: { id: membershipBefore.id } })).toEqual(membershipBefore);
  expect(await db.communityProfile.findUnique({ where: { userId: learner.user.id } })).toEqual(learnerBefore);
  expect(await db.communityProfile.findUnique({ where: { userId: admin.user.id } })).toEqual(adminBefore);
  expect(await db.dailyCheckIn.count({ where: { userId: admin.user.id } })).toBe(adminCheckIns);
  expect((await request.get('/api/admin', { headers: admin.headers })).status()).toBe(200);
});

test('admin login and direct learner URLs lead only to management with no automatic check-in', async ({ request, page }) => {
  const admin = await register(request);
  await db.user.update({ where: { id: admin.user.id }, data: { role: 'admin' } });
  const participantRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', item => { if (/\/api\/(community|league|friends|shop|learning|profiles)(\/|\?|$)/.test(item.url())) participantRequests.push(item.url()); });
  await page.goto('/login');
  await page.locator('#auth-email').fill(admin.user.email);
  await page.locator('#auth-password').fill(password);
  await page.getByRole('button', { name: 'Кіру', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Әкімші панелі', exact: true })).toBeVisible();
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Апталық лига', exact: true })).toHaveCount(0);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Достарым', exact: true })).toHaveCount(0);
  await expect(page.locator('.sidebar').getByRole('link', { name: 'Дүкен', exact: true })).toHaveCount(0);
  for (const path of ['/league', '/friends', '/profile', '/learn', '/dashboard', '/']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Әкімші панелі', exact: true })).toBeVisible();
  }
  expect(participantRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(await db.dailyCheckIn.count({ where: { userId: admin.user.id } })).toBe(0);
  expect(await db.leagueMembership.count({ where: { userId: admin.user.id } })).toBe(0);
  expect(await db.friendship.count({ where: { OR: [{ userAId: admin.user.id }, { userBId: admin.user.id }] } })).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
