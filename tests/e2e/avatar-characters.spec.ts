import { test, expect, type Locator } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { DEFAULT_AVATAR, type AvatarConfig } from '../../src/lib/avatar';

// Add the next character here only after the preceding implementation is verified.
const characterCases = [
  { id: 'spiderman_raimi_2002', label: 'Spider-Man', file: 'spiderman', parts: ['mask', 'lenses', 'web', 'suit', 'emblem'] },
  { id: 'doctor_strange_2016', label: 'Doctor Strange', file: 'doctor-strange', parts: ['face', 'hair', 'beard', 'cloak', 'collar', 'tunic', 'amulet'] },
  { id: 'heisenberg_classic', label: 'Heisenberg', file: 'heisenberg', parts: ['face', 'hat', 'glasses', 'beard', 'jacket', 'shirt'] },
] as const;
const facePath = 'M84 141q0-64 76-66q76 2 76 66v42q-5 64-76 74q-71-10-76-74Z';
const beaniePath = 'M78 129C76 81 107 50 158 49C211 47 244 79 243 128L239 143Q160 119 81 143Z';
const headphonesPath = 'M66 166V145q0-91 94-91t94 91v21';
const chainPath = 'M110 257Q115 288 158 290Q201 288 206 257';

const paintedShapes = (portrait: Locator) => portrait.locator(':scope > g path, :scope > g ellipse, :scope > g circle, :scope > g rect').evaluateAll(elements =>
  elements.map(element => element.outerHTML.replace(/url\(#[^)]+\)/g, 'url(#local)')).join(''));

async function assertCharacter(portrait: Locator, id: string, parts: readonly string[]) {
  await expect(portrait.locator('[data-avatar-character]')).toHaveCount(1);
  await expect(portrait.locator('[data-avatar-character]')).toHaveAttribute('data-avatar-character', id);
  for (const part of parts) await expect(portrait.locator(`[data-character-part="${part}"]`).first()).toBeVisible();
  // The body intentionally ends at the bust crop; head, collar and focal details must fit fully.
  for (const part of ['mask', 'lenses', 'face', 'hair', 'beard', 'collar', 'amulet', 'hat', 'glasses']) {
    if (!parts.includes(part)) continue;
    const bounds = await portrait.locator(`[data-character-part="${part}"]`).evaluateAll(elements => elements.map(element => {
      const shape = element as SVGGraphicsElement;
      const box = shape.getBBox();
      const matrix = shape.ownerSVGElement!.getScreenCTM()!.inverse().multiply(shape.getScreenCTM()!);
      const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
        .map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix));
      return { left: Math.min(...corners.map(point => point.x)), top: Math.min(...corners.map(point => point.y)), right: Math.max(...corners.map(point => point.x)), bottom: Math.max(...corners.map(point => point.y)) };
    }));
    for (const box of bounds) {
      expect(box.left, `${id} ${part} left`).toBeGreaterThanOrEqual(0);
      expect(box.top, `${id} ${part} top`).toBeGreaterThanOrEqual(0);
      expect(box.right, `${id} ${part} right`).toBeLessThanOrEqual(320);
      expect(box.bottom, `${id} ${part} bottom`).toBeLessThanOrEqual(360);
    }
  }
  const incompatible = new Set<string>();
  for (const other of characterCases) for (const part of other.parts) if (!parts.includes(part)) incompatible.add(part);
  for (const part of incompatible) await expect(portrait.locator(`[data-character-part="${part}"]`)).toHaveCount(0);
  for (const path of [facePath, beaniePath, headphonesPath, chainPath]) {
    await expect(portrait.locator(`:scope > g path[d="${path}"]`)).toHaveCount(0);
  }
  await expect(portrait.locator('[data-daemon-part], [data-iron-man-part]')).toHaveCount(0);
}

for (const character of characterCases) test(`${character.label} saves independently and restores the complete personal avatar`, async ({ request, page, baseURL }, testInfo) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  test.setTimeout(180_000);
  // Synthetic data stays in the disposable test database, never the user's .env database.
  const db = new PrismaClient({ datasources: { db: { url: 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test' } } });
  let userId: string | undefined;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const suffix = randomUUID().slice(0, 10);
    const displayName = 'Character QA ' + suffix;
    const registration = await request.post('/api/auth/register', { data: { email: 'character-' + suffix + '@example.invalid', password: 'CharacterSyntheticOnly42!', displayName, level: 'A1' } });
    expect(registration.status(), await registration.text()).toBe(200);
    const account = await registration.json();
    userId = account.user.id;
    expect(await db.user.count({ where: { id: userId } })).toBe(1);
    const headers = { Authorization: 'Bearer ' + account.token };
    const personal: AvatarConfig = { ...DEFAULT_AVATAR, skin: 'ebony', hair: 'long', hairColor: 'plum', eyes: 'wink', mouth: 'grin', outfit: 'puffer', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs', background: 'forest' };
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: personal } })).status()).toBe(200);
    // Establish today's normal visit before measuring avatar-only changes.
    expect((await request.post('/api/community/check-in', { headers, data: {} })).status()).toBe(200);
    await page.addInitScript(data => {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
    }, account);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile');
    const portrait = page.getByRole('img', { name: 'Аватардың алдын ала көрінісі', exact: true });
    await expect(portrait).toBeVisible();
    await expect(page.locator('#display-name')).toHaveValue(displayName);
    for (const path of [facePath, beaniePath, headphonesPath, chainPath]) await expect(portrait.locator(`:scope > g path[d="${path}"]`)).toBeVisible();
    const originalShapes = await paintedShapes(portrait);
    const background = portrait.locator('linearGradient[id$="bg"] stop').first();
    const backgroundColor = await background.getAttribute('stop-color');
    const before = await (await request.get('/api/community', { headers })).json();
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    const characterButton = page.getByRole('button', { name: 'Дайын кейіпкер: ' + character.label, exact: true });
    const personalButton = page.getByRole('button', { name: 'Дайын кейіпкер: Жеке аватар', exact: true });
    const characterGroup = page.getByRole('group', { name: 'Дайын кейіпкер', exact: true });
    await expect(characterGroup.getByRole('button')).toHaveCount(characterCases.length + 1);
    await expect(personalButton).toHaveCount(1);
    for (const candidate of characterCases) {
      const card = page.getByRole('button', { name: 'Дайын кейіпкер: ' + candidate.label, exact: true });
      await expect(card).toHaveCount(1);
      await expect(card.locator('[data-avatar-character]')).toHaveAttribute('data-avatar-character', candidate.id);
    }
    const catalogIds = await characterGroup.locator('[data-avatar-character]').evaluateAll(elements => elements.map(element => element.getAttribute('data-avatar-character')));
    expect(catalogIds).toEqual(characterCases.map(candidate => candidate.id));
    expect(new Set(catalogIds).size).toBe(characterCases.length);
    for (const label of ['Худи', 'Футболка', 'Күртеше', 'Ғарышкер', 'Барыс капюшоны', 'Капюшонды пуховик', 'Iron Man', 'Деймонның сауыты']) {
      await expect(page.getByRole('button', { name: 'Киім мен костюм: ' + label, exact: true })).toHaveCount(1);
    }
    await characterButton.click();
    await expect(characterButton).toHaveAttribute('aria-pressed', 'true');
    await expect(characterGroup.locator('button[aria-pressed="true"]')).toHaveCount(1);
    await assertCharacter(portrait, character.id, character.parts);
    await expect(background).toHaveAttribute('stop-color', backgroundColor!);
    await expect(page.getByRole('group', { name: 'Киім түсі', exact: true })).toHaveCount(0);

    const references = await page.locator('svg.character-avatar').evaluateAll(avatars => {
      const ids = avatars.flatMap(avatar => Array.from(avatar.querySelectorAll('[id]'), element => element.id));
      const missing: string[] = [];
      for (const avatar of avatars) {
        const localIds = new Set(Array.from(avatar.querySelectorAll('[id]'), element => element.id));
        for (const element of avatar.querySelectorAll('*')) for (const attribute of element.attributes) {
          for (const match of attribute.value.matchAll(/url\(#([^)]+)\)/g)) if (!localIds.has(match[1])) missing.push(match[1]);
        }
      }
      return { unique: new Set(ids).size === ids.length, missing };
    });
    expect(references).toEqual({ unique: true, missing: [] });
    await portrait.screenshot({ path: testInfo.outputPath(character.file + '-portrait.png') });
    await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath(character.file + '-stage.png') });
    await page.locator('.avatar-studio').screenshot({ path: testInfo.outputPath(character.file + '-editor-desktop.png') });

    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    const selected = { ...personal, character: character.id };
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(selected);
    const after = await (await request.get('/api/community', { headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(after.profile.streak).toBe(before.profile.streak);
    await page.reload();
    await assertCharacter(portrait, character.id, character.parts);
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await expect(characterButton).toHaveAttribute('aria-pressed', 'true');

    // Returning after a saved preset restores the entire previous personal configuration.
    await personalButton.click();
    await expect(portrait.locator('[data-avatar-character]')).toHaveCount(0);
    expect(await paintedShapes(portrait)).toBe(originalShapes);
    await expect(page.getByRole('button', { name: 'Киім түсі: Маржан', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(personal);

    // A regular clothing card exits preset mode without resetting the saved puffer color.
    await characterButton.click();
    await page.getByRole('button', { name: 'Киім мен костюм: Капюшонды пуховик', exact: true }).click();
    await expect(portrait.locator('[data-avatar-character]')).toHaveCount(0);
    expect(await paintedShapes(portrait)).toBe(originalShapes);
    await characterButton.click();
    await page.getByRole('tab', { name: 'Бет', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Тері түсі: Бал', exact: true })).toBeDisabled();
    await page.getByRole('tab', { name: 'Фон', exact: true }).click();
    await page.getByRole('button', { name: 'Фон түсі: Күн батуы', exact: true }).click();
    await assertCharacter(portrait, character.id, character.parts);
    await expect(background).toHaveAttribute('stop-color', '#9E686B');
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual({ ...selected, background: 'sunset' });
    await page.reload();
    await assertCharacter(portrait, character.id, character.parts);
    await expect(background).toHaveAttribute('stop-color', '#9E686B');

    // Restore the first background for consistent screenshots of the same saved character.
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: selected } })).status()).toBe(200);
    await page.reload();
    await assertCharacter(portrait, character.id, character.parts);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.avatar-stage').screenshot({ path: testInfo.outputPath(character.file + '-mobile.png') });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/profile/' + userId);
    const publicHero = page.locator('.public-profile-hero');
    await expect(publicHero.locator('[data-avatar-character]')).toHaveAttribute('data-avatar-character', character.id);
    await publicHero.screenshot({ path: testInfo.outputPath(character.file + '-public-profile.png') });
    const compact = page.locator('.sidebar .character-avatar').first();
    await assertCharacter(compact, character.id, character.parts);
    await expect(compact).toHaveCSS('transform', 'none');
    const compactBox = await compact.boundingBox();
    expect(compactBox!.width).toBeLessThan(60);
    await compact.screenshot({ path: testInfo.outputPath(character.file + '-compact.png') });
    await page.locator('.sidebar .profile-link').screenshot({ path: testInfo.outputPath(character.file + '-sidebar-profile.png') });
    const publicData = await (await request.get('/api/profiles/' + userId, { headers })).json();
    expect(publicData.profile.avatar).toEqual(selected);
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

test('Verified characters switch without mixing or overwriting the personal avatar', async ({ request, page, baseURL }) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  test.setTimeout(180_000);
  const db = new PrismaClient({ datasources: { db: { url: 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test' } } });
  let userId: string | undefined;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const suffix = randomUUID().slice(0, 10);
    const displayName = 'Switch QA ' + suffix;
    const response = await request.post('/api/auth/register', { data: { email: 'switch-' + suffix + '@example.invalid', password: 'SwitchSyntheticOnly42!', displayName, level: 'A1' } });
    expect(response.status(), await response.text()).toBe(200);
    const account = await response.json();
    userId = account.user.id;
    expect(await db.user.count({ where: { id: userId } })).toBe(1);
    const headers = { Authorization: 'Bearer ' + account.token };
    const personal: AvatarConfig = { ...DEFAULT_AVATAR, skin: 'honey', hair: 'bun', hairColor: 'mint', eyes: 'calm', mouth: 'soft', outfit: 'jacket', outfitColor: 'navy', accessory: 'street-shades', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs', background: 'ocean' };
    expect((await request.patch('/api/community', { headers, data: { displayName, avatar: personal } })).status()).toBe(200);
    // Establish today's normal visit before measuring avatar-only changes.
    expect((await request.post('/api/community/check-in', { headers, data: {} })).status()).toBe(200);
    const before = await (await request.get('/api/community', { headers })).json();
    await page.addInitScript(data => {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
    }, account);
    await page.goto('/profile');
    const portrait = page.getByRole('img', { name: 'Аватардың алдын ала көрінісі', exact: true });
    await expect(portrait).toBeVisible();
    await expect(page.locator('#display-name')).toHaveValue(displayName);
    const original = await paintedShapes(portrait);
    const seen = new Map<string, string>();
    // Each stage is saved and reloaded, including the return to the first character.
    const sequence = [characterCases[0], characterCases[1], characterCases[2], characterCases[0]];
    for (const character of sequence) {
      await page.getByRole('tab', { name: 'Киім', exact: true }).click();
      await page.getByRole('button', { name: 'Дайын кейіпкер: ' + character.label, exact: true }).click();
      await assertCharacter(portrait, character.id, character.parts);
      await expect(portrait.locator('linearGradient[id$="bg"] stop').first()).toHaveAttribute('stop-color', '#396A87');
      const rendered = await paintedShapes(portrait);
      if (seen.has(character.id)) expect(rendered).toBe(seen.get(character.id));
      else seen.set(character.id, rendered);
      await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
      await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
      expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual({ ...personal, character: character.id });
      await page.reload();
      await assertCharacter(portrait, character.id, character.parts);
      expect(await paintedShapes(portrait)).toBe(rendered);
    }
    await page.getByRole('tab', { name: 'Киім', exact: true }).click();
    await page.getByRole('button', { name: 'Дайын кейіпкер: Жеке аватар', exact: true }).click();
    await expect(portrait.locator('[data-avatar-character]')).toHaveCount(0);
    expect(await paintedShapes(portrait)).toBe(original);
    await page.getByRole('button', { name: 'Өзгерісті сақтау', exact: true }).click();
    await expect(page.getByText('Атың мен аватарың сақталды.', { exact: true })).toBeVisible();
    expect((await db.communityProfile.findUniqueOrThrow({ where: { userId } })).avatarConfig).toEqual(personal);
    await page.reload();
    await expect(portrait).toBeVisible();
    await expect(page.locator('#display-name')).toHaveValue(displayName);
    await expect(portrait.locator(`:scope > g path[d="${facePath}"]`)).toBeVisible();
    await expect(portrait.locator('[data-avatar-character]')).toHaveCount(0);
    expect(await paintedShapes(portrait)).toBe(original);
    const after = await (await request.get('/api/community', { headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(after.profile.streak).toBe(before.profile.streak);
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
