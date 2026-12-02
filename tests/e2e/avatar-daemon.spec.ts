import { test, expect, type Locator } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DEFAULT_AVATAR } from '../../src/lib/avatar';

// Never use the user's real .env database for synthetic avatar acceptance tests.
const db = new PrismaClient({ datasources: { db: { url: 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test' } } });
const facePath = 'M84 141q0-64 76-66q76 2 76 66v42q-5 64-76 74q-71-10-76-74Z';
const grinPath = 'M132 210h56q-2 28-28 28t-28-28Z';
const beaniePath = 'M78 129C76 81 107 50 158 49C211 47 244 79 243 128L239 143Q160 119 81 143Z';
const headphonesPath = 'M66 166V145q0-91 94-91t94 91v21';
const chainPath = 'M110 257Q115 288 158 290Q201 288 206 257';

const shapes = (portrait: Locator) => portrait.locator('path, ellipse, circle, rect').evaluateAll(elements =>
  elements.map(element => element.outerHTML.replace(/url\(#[^)]+\)/g, 'url(#local)')).join(''));

test('Daemon armour keeps the learner face, saves as one outfit and restores covered choices', async ({ request, page, baseURL }, testInfo) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  test.setTimeout(180_000);
  let userId: string | undefined;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const suffix = randomUUID().slice(0, 10);
    const displayName = 'Daemon QA ' + suffix;
    const registration = await request.post('/api/auth/register', { data: { email: 'daemon-' + suffix + '@example.invalid', password: 'DaemonSyntheticOnly42!', displayName, level: 'A1' } });
    expect(registration.status(), await registration.text()).toBe(200);
    const account = await registration.json();
    userId = account.user.id;
    expect(await db.user.count({ where: { id: userId } })).toBe(1);
    const headers = { Authorization: 'Bearer ' + account.token };
    const personal = { ...DEFAULT_AVATAR, skin: 'sand', hair: 'long', hairColor: 'silver', eyes: 'wink', mouth: 'grin', outfit: 'jacket', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs' };
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: personal } })).status()).toBe(200);
    await page.addInitScript(data => {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
    }, account);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile');
    const portrait = page.getByRole('img', { name: 'Аватардың алдын ала көрінісі', exact: true });
    await expect(portrait).toBeVisible();
    await expect(page.locator('#display-name')).toHaveValue(displayName);
    // Inspect painted layers, not reusable paths kept inside <defs>/<clipPath>.
    for (const path of [beaniePath, headphonesPath, chainPath]) await expect(portrait.locator(`:scope > g path[d="${path}"]`)).toBeVisible();
    await expect(portrait.locator(':scope > g g[transform="translate(80 201)"]')).toBeVisible();
    const originalShapes = await shapes(portrait);
    const originalFace = await portrait.locator(`path[d="${facePath}"]`).evaluate(element => element.outerHTML);
    const originalMouth = await portrait.locator(`path[d="${grinPath}"]`).evaluate(element => element.outerHTML);
    const before = await (await request.get('/api/community', { headers })).json();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    const suitButton = page.getByRole('button', { name: 'Киім мен костюм: Деймонның сауыты', exact: true });
    await expect(suitButton).toHaveCount(1);
    await suitButton.click();
    await expect(suitButton).toHaveAttribute('aria-pressed', 'true');
    for (const part of ['helmet', 'wings', 'plume', 'armor', 'gorget', 'engravings']) {
      await expect(portrait.locator(`[data-daemon-part="${part}"]`).first()).toBeVisible();
    }
    expect(await portrait.locator(`path[d="${facePath}"]`).evaluate(element => element.outerHTML)).toBe(originalFace);
    expect(await portrait.locator(`path[d="${grinPath}"]`).evaluate(element => element.outerHTML)).toBe(originalMouth);
    await expect(portrait.locator('ellipse[cx="121"][cy="164"]')).toBeVisible();
    await expect(portrait.locator('path[d="M186 164q13 -12 26 0"]')).toBeVisible();
    for (const path of [beaniePath, headphonesPath, chainPath]) await expect(portrait.locator(`:scope > g path[d="${path}"]`)).toHaveCount(0);
    await expect(portrait.locator(':scope > g g[transform="translate(80 201)"]')).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Киім түсі', exact: true })).toHaveCount(0);

    // Tall costume pieces must fit the existing portrait rather than shrinking its face.
    const bounds = await portrait.locator('[data-daemon-part="wings"], [data-daemon-part="plume"]').evaluateAll(elements => elements.map(element => {
      const box = (element as SVGGraphicsElement).getBBox();
      return { part: element.getAttribute('data-daemon-part'), x: box.x, y: box.y, right: box.x + box.width, bottom: box.y + box.height };
    }));
    for (const box of bounds) {
      expect(box.x, box.part ?? '').toBeGreaterThanOrEqual(0);
      expect(box.y, box.part ?? '').toBeGreaterThanOrEqual(0);
      expect(box.right, box.part ?? '').toBeLessThanOrEqual(320);
      expect(box.bottom, box.part ?? '').toBeLessThanOrEqual(360);
    }
    const localReferences = await page.locator('svg.character-avatar').evaluateAll(avatars => {
      const allIds = avatars.flatMap(avatar => Array.from(avatar.querySelectorAll('[id]'), element => element.id));
      const missing: string[] = [];
      for (const avatar of avatars) {
        const localIds = new Set(Array.from(avatar.querySelectorAll('[id]'), element => element.id));
        for (const element of avatar.querySelectorAll('*')) for (const attribute of element.attributes) {
          for (const match of attribute.value.matchAll(/url\(#([^)]+)\)/g)) if (!localIds.has(match[1])) missing.push(match[1]);
        }
      }
      return { unique: new Set(allIds).size === allIds.length, missing };
    });
    expect(localReferences).toEqual({ unique: true, missing: [] });
    await portrait.screenshot({ path: testInfo.outputPath('daemon-portrait.png') });
    await page.locator('.avatar-studio').screenshot({ path: testInfo.outputPath('daemon-editor-desktop.png') });

    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    const armored = { ...personal, outfit: 'daemon-armor' };
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(armored);
    const after = await (await request.get('/api/community', { headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(after.profile.streak).toBe(before.profile.streak);
    await page.reload();
    await expect(portrait.locator('[data-daemon-part="helmet"]')).toBeVisible();
    await expect(portrait.locator(`path[d="${facePath}"]`)).toHaveAttribute('fill', '#ECAF82');
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await expect(suitButton).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Киім мен костюм: Күртеше', exact: true }).click();
    await expect(portrait.locator('[data-daemon-part]')).toHaveCount(0);
    expect(await shapes(portrait)).toBe(originalShapes);
    await page.getByRole('tab', { name: 'Аксессуар', exact: true }).click();
    for (const label of ['Бас киім: Британ бөркі', 'Аксессуар: Құлаққап', 'Алқа: Арыстан алқасы', 'Құлақ әшекейі: Гауһар сырғалар']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(personal);

    // The open helmet supports glasses, and skin/expression remain user choices.
    await page.getByRole('button', { name: 'Аксессуар: Дөңгелек көзілдірік', exact: true }).click();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await suitButton.click();
    await expect(portrait.locator('circle[cx="120"][cy="166"][r="29"]')).toBeVisible();
    await expect(portrait.locator('circle[cx="200"][cy="166"][r="29"]')).toBeVisible();
    await portrait.screenshot({ path: testInfo.outputPath('daemon-glasses.png') });
    await page.getByRole('tab', { name: 'Бет', exact: true }).click();
    await page.getByRole('button', { name: 'Тері түсі: Қара қоңыр', exact: true }).click();
    await expect(portrait.locator(`path[d="${facePath}"]`)).toHaveAttribute('fill', '#4E362E');
    await page.getByRole('tab', { name: 'Мимика', exact: true }).click();
    await page.getByRole('button', { name: 'Көз: Қуанышты', exact: true }).click();
    await page.getByRole('button', { name: 'Күлкі: Таңдану', exact: true }).click();
    await expect(portrait.locator('path[d="M108 164q13 -12 26 0"]')).toBeVisible();
    await expect(portrait.locator('ellipse[cx="160"][cy="220"][rx="10"]')).toBeVisible();
    await portrait.screenshot({ path: testInfo.outputPath('daemon-alternate-face.png') });

    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await page.getByRole('button', { name: 'Киім мен костюм: Капюшонды пуховик', exact: true }).click();
    await page.getByRole('button', { name: 'Киім түсі: Маржан', exact: true }).click();
    await suitButton.click();
    await page.getByRole('button', { name: 'Киім мен костюм: Капюшонды пуховик', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Киім түсі: Маржан', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Киім мен костюм: Iron Man', exact: true }).click();
    await expect(portrait.locator('[data-iron-man-part="helmet"]')).toBeVisible();
    await expect(portrait.locator('[data-iron-man-part="reactor"]')).toBeVisible();
    await expect(portrait.locator('[data-daemon-part]')).toHaveCount(0);

    // Public profile and actual compact sidebar both consume the same saved configuration.
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: armored } })).status()).toBe(200);
    await page.reload();
    await expect(portrait.locator('[data-daemon-part="helmet"]')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('daemon-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile/' + userId);
    const publicHero = page.locator('.public-profile-hero');
    await expect(publicHero.locator('[data-daemon-part="helmet"]')).toBeVisible();
    await expect(publicHero.locator('[data-daemon-part="wings"]')).toBeVisible();
    await publicHero.screenshot({ path: testInfo.outputPath('daemon-public-profile.png') });
    const compact = page.locator('.sidebar .character-avatar').first();
    await expect(compact.locator('[data-daemon-part="helmet"]')).toBeVisible();
    // Unlike ordinary portraits, the winged outfit must not be enlarged and cropped.
    await expect(compact).toHaveCSS('transform', 'none');
    const compactFrame = compact.locator('..');
    await expect(compactFrame).toHaveCSS('border-radius', '15%');
    await compact.screenshot({ path: testInfo.outputPath('daemon-compact.png') });
    await page.locator('.sidebar .profile-link').screenshot({ path: testInfo.outputPath('daemon-sidebar-profile.png') });
    const publicData = await (await request.get('/api/profiles/' + userId, { headers })).json();
    expect(publicData.profile.avatar).toEqual(armored);
    expect(errors).toEqual([]);
  } finally {
    if (userId) {
      const memberships = await db.leagueMembership.findMany({ where: { userId }, select: { leagueId: true } });
      await db.user.deleteMany({ where: { id: userId } });
      await db.leagueGroup.deleteMany({ where: { id: { in: memberships.map(row => row.leagueId) }, memberships: { none: {} } } });
    }
    await db.$disconnect();
  }
});
