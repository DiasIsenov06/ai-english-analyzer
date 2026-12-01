import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DEFAULT_AVATAR } from '../../src/lib/avatar';

// Keep synthetic accounts off the real .env database.
const db = new PrismaClient({ datasources: { db: { url: 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test' } } });

test('Iron Man is one saved suit and restores the personal avatar when removed', async ({ request, page, baseURL }, testInfo) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  test.setTimeout(120_000);
  let userId: string | undefined;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const suffix = randomUUID().slice(0, 10);
    const displayName = 'Armor QA ' + suffix;
    const registration = await request.post('/api/auth/register', { data: { email: 'armor-' + suffix + '@example.invalid', password: 'ArmorSyntheticOnly42!', displayName, level: 'A1' } });
    expect(registration.status(), await registration.text()).toBe(200);
    const account = await registration.json();
    userId = account.user.id;
    expect(await db.user.count({ where: { id: userId } })).toBe(1);
    const headers = { Authorization: 'Bearer ' + account.token };
    const personal = { ...DEFAULT_AVATAR, skin: 'ebony', hair: 'long', hairColor: 'plum', eyes: 'wink', mouth: 'grin', outfit: 'jacket', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs' };
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: personal } })).status()).toBe(200);
    await page.addInitScript(data => { localStorage.setItem('token', data.token); localStorage.setItem('user', JSON.stringify(data.user)); }, account);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile');
    const portrait = page.getByRole('img', { name: 'Аватардың алдын ала көрінісі', exact: true });
    await expect(portrait).toBeVisible();
    await expect(page.locator('#display-name')).toHaveValue(displayName);
    const originalShapes = await portrait.locator('path, ellipse, circle, rect').evaluateAll(elements => elements.map(element => element.outerHTML.replace(/url\(#[^)]+\)/g, 'url(#local)')).join(''));
    const before = await (await request.get('/api/community', { headers })).json();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    const suitButton = page.getByRole('button', { name: 'Киім мен костюм: Iron Man', exact: true });
    await expect(suitButton).toHaveCount(1);
    await suitButton.click();
    await expect(suitButton).toHaveAttribute('aria-pressed', 'true');
    await expect(portrait.locator('[data-avatar-outfit="iron-man"]')).toBeVisible();
    await expect(portrait.locator('[data-iron-man-part="helmet"]')).toBeVisible();
    await expect(portrait.locator('[data-iron-man-part="reactor"]')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Киім түсі', exact: true })).toHaveCount(0);
    await portrait.screenshot({ path: testInfo.outputPath('iron-man-portrait.png') });
    await page.locator('.avatar-studio').screenshot({ path: testInfo.outputPath('iron-man-editor-desktop.png') });
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    const armored = { ...personal, outfit: 'iron-man' };
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(armored);
    const after = await (await request.get('/api/community', { headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(after.profile.streak).toBe(before.profile.streak);

    await page.reload();
    await expect(portrait.locator('[data-avatar-outfit="iron-man"]')).toBeVisible();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await expect(suitButton).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Киім мен костюм: Күртеше', exact: true }).click();
    await expect(portrait.locator('[data-avatar-outfit="iron-man"]')).toHaveCount(0);
    const restoredShapes = await portrait.locator('path, ellipse, circle, rect').evaluateAll(elements => elements.map(element => element.outerHTML.replace(/url\(#[^)]+\)/g, 'url(#local)')).join(''));
    expect(restoredShapes).toBe(originalShapes);
    await portrait.screenshot({ path: testInfo.outputPath('iron-man-restored-personal.png') });
    await page.getByRole('tab', { name: 'Аксессуар', exact: true }).click();
    for (const label of ['Бас киім: Британ бөркі', 'Аксессуар: Құлаққап', 'Алқа: Арыстан алқасы', 'Құлақ әшекейі: Гауһар сырғалар']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(personal);

    // Hair becomes visible again too, including styles taller than the helmet.
    await page.getByRole('button', { name: 'Бас киім: Бас киімсіз', exact: true }).click();
    await page.getByRole('button', { name: 'Аксессуар: Аксессуарсыз', exact: true }).click();
    await page.getByRole('tab', { name: 'Шаш', exact: true }).click();
    for (const hair of ['Ұзын', 'Түйілген']) {
      await page.getByRole('button', { name: 'Шаш үлгісі: ' + hair, exact: true }).click();
      const hairShapes = await portrait.locator('path, ellipse, circle, rect').evaluateAll(elements => elements.map(element => element.outerHTML).join(''));
      await page.getByRole('tab', { name: 'Киім', exact: true }).click();
      await suitButton.click();
      await expect(portrait.locator('[data-avatar-outfit="iron-man"]')).toBeVisible();
      await page.getByRole('button', { name: 'Киім мен костюм: Күртеше', exact: true }).click();
      expect(await portrait.locator('path, ellipse, circle, rect').evaluateAll(elements => elements.map(element => element.outerHTML).join(''))).toBe(hairShapes);
      await page.getByRole('tab', { name: 'Шаш', exact: true }).click();
    }
    // Fixed red/gold paint must not replace the chosen color of another outfit.
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await page.getByRole('button', { name: 'Киім мен костюм: Капюшонды пуховик', exact: true }).click();
    await page.getByRole('button', { name: 'Киім түсі: Маржан', exact: true }).click();
    await suitButton.click();
    await page.getByRole('button', { name: 'Киім мен костюм: Капюшонды пуховик', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Киім түсі: Маржан', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // Restore the saved suit for real public-profile and compact sidebar screenshots.
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: armored } })).status()).toBe(200);
    await page.reload();
    await expect(portrait.locator('[data-avatar-outfit="iron-man"]')).toBeVisible();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath('iron-man-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile/' + userId);
    const publicHero = page.locator('.public-profile-hero');
    await expect(publicHero.locator('[data-iron-man-part="helmet"]')).toBeVisible();
    await expect(publicHero.locator('[data-iron-man-part="reactor"]')).toBeVisible();
    await publicHero.screenshot({ path: testInfo.outputPath('iron-man-public-profile.png') });
    const compact = page.locator('.sidebar .character-avatar').first();
    await expect(compact.locator('[data-avatar-outfit="iron-man"]')).toBeVisible();
    await compact.screenshot({ path: testInfo.outputPath('iron-man-compact.png') });
    const publicData = await (await request.get('/api/profiles/' + userId, { headers })).json();
    expect(publicData.profile.avatar).toEqual(armored);
    const league = await (await request.get('/api/league', { headers })).json();
    expect(league.members.find((member: { userId: string }) => member.userId === userId).avatar).toEqual(armored);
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
