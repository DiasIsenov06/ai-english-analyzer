import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { VOCAB_WORDS } from '../../src/data/vocabularyData';
import { TUTOR_META } from '../../src/lib/tutor';
import { encodeTutorReply } from '../../src/lib/tutor-messages';
import type { TutorWord } from '../../src/lib/tutor-word';
import type { VocabularyNotebook } from '../../src/lib/learning-types';

// Never use the application's real .env for synthetic conversations or notebooks.
const databaseUrl = 'postgresql://lab_test:lab_test_local_only@127.0.0.1:55432/aea_lab_test';
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
type Account = { token: string; user: { id: string; email: string }; headers: { Authorization: string } };

async function register(request: APIRequestContext, owned: string[]): Promise<Account> {
  const suffix = randomUUID().slice(0, 10);
  const response = await request.post('/api/auth/register', { data: {
    email: 'tutor-words-' + suffix + '@example.invalid', password: 'TutorWordsSynthetic42!', displayName: 'Words QA ' + suffix, level: 'A1',
  } });
  expect(response.status(), await response.text()).toBe(200);
  const account = await response.json();
  owned.push(account.user.id);
  expect(await db.user.count({ where: { id: account.user.id } })).toBe(1);
  return { ...account, headers: { Authorization: 'Bearer ' + account.token } };
}

async function signIn(page: Page, account: Account) {
  await page.addInitScript(data => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
  }, account);
}

async function notebook(request: APIRequestContext, account: Account): Promise<VocabularyNotebook> {
  const response = await request.get('/api/vocabulary-progress', { headers: account.headers });
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}

async function cleanup(owned: string[]) {
  if (!owned.length) return;
  const memberships = await db.leagueMembership.findMany({ where: { userId: { in: owned } }, select: { leagueId: true } });
  await db.user.deleteMany({ where: { id: { in: owned } } });
  await db.leagueGroup.deleteMany({ where: { id: { in: memberships.map(row => row.leagueId) }, memberships: { none: {} } } });
}

test.beforeEach(async ({ baseURL }) => {
  expect(baseURL).toBe('http://127.0.0.1:3100');
  expect(new URL(databaseUrl).port).toBe('55432');
});
test.afterAll(async () => { await db.$disconnect(); });

test('offline translation offers a real catalog card that saves and survives reopening', async ({ request, page }, testInfo) => {
  const owned: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const account = await register(request, owned);
    await request.post('/api/community/check-in', { headers: account.headers, data: {} });
    const before = await (await request.get('/api/community', { headers: account.headers })).json();
    await signIn(page, account);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/tutor');
    await expect(page.getByText('AI-сыз режим', { exact: true })).toBeVisible();
    await page.getByLabel('Хабарлама немесе жауап', { exact: true }).fill('hello сөзін аудар');
    await page.getByRole('button', { name: 'Хабарламаны жіберу', exact: true }).click();
    const chatCard = page.getByRole('article', { name: 'hello — сөз карточкасы', exact: true });
    await expect(chatCard).toBeVisible();
    await expect(chatCard).toContainText('сәлем');
    await chatCard.getByRole('button', { name: 'hello — сөздікке сақтау', exact: true }).click();
    await expect(chatCard.getByRole('button', { name: 'hello — сөздікте сақталған', exact: true })).toBeDisabled();
    await page.reload();
    await expect(chatCard.getByRole('button', { name: 'hello — сөздікте сақталған', exact: true })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath('tutor-offline-translation-desktop.png'), fullPage: true });
    await page.getByRole('link', { name: 'Сақталған сөздер', exact: true }).click();
    await expect(page).toHaveURL(/\/vocabulary\?view=saved$/);
    await expect(page.getByRole('button', { name: 'Сақталған 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const savedCard = page.locator('.vocab-card').filter({ has: page.getByRole('heading', { name: 'hello', exact: true }) });
    await expect(savedCard).toBeVisible();
    await savedCard.getByRole('button', { name: 'Мағынасын ашу', exact: true }).click();
    await expect(savedCard.locator('.vocab-translation')).toHaveText('сәлем');
    const result = await notebook(request, account);
    expect(result.savedWordIds).toEqual([VOCAB_WORDS.find(word => word.word === 'hello')!.id]);
    expect(result.customWords).toEqual([]);
    const after = await (await request.get('/api/community', { headers: account.headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(errors).toEqual([]);
  } finally { await cleanup(owned); }
});

test('persisted AI word cards save privately, deduplicate concurrently and keep catalog progress intact', async ({ request, page }, testInfo) => {
  test.setTimeout(120_000);
  testInfo.annotations.push({ type: 'fixture', description: 'The Groq-tagged historical message is an explicit local fixture; this test makes no live Groq call.' });
  const owned: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const alice = await register(request, owned);
    const bob = await register(request, owned);
    const word: TutorWord = {
      word: 'serendipity', kz: 'күтпеген жерден жақсы нәрсе табу', transcription: '/ˌser.ənˈdɪp.ə.ti/',
      example: 'Finding this book was a moment of serendipity.', level: 'B2',
    };
    expect(VOCAB_WORDS.some(item => item.word === word.word)).toBe(false);
    for (const action of ['save', 'review']) {
      expect((await request.post('/api/vocabulary-progress', { headers: alice.headers, data: { wordId: VOCAB_WORDS[0].id, action } })).status()).toBe(200);
    }
    await request.post('/api/community/check-in', { headers: alice.headers, data: {} });
    const before = await (await request.get('/api/community', { headers: alice.headers })).json();
    const timestamp = Date.now();
    // Exercise the actual persisted-message decoder without simulating a live provider response.
    await db.trainingSession.create({ data: {
      userId: alice.user.id, status: 'active', metaJson: TUTOR_META,
      messages: { create: [
        { role: 'user', content: 'Serendipity сөзін қазақша түсіндір.', createdAt: new Date(timestamp) },
        { role: 'assistant', content: encodeTutorReply({ reply: 'Serendipity — күтпеген жерден жағымды жаңалық табу. Мысалға назар аудар, қаласаң сөздігіңе сақта.', words: [word] }, 'groq'), createdAt: new Date(timestamp + 1) },
      ] },
    } });
    await signIn(page, alice);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/tutor');
    const chatCard = page.getByRole('article', { name: word.word + ' — сөз карточкасы', exact: true });
    await expect(chatCard).toContainText(word.kz);
    await expect(chatCard).toContainText(word.example);
    await chatCard.getByRole('button', { name: word.word + ' — сөздікке сақтау', exact: true }).click();
    await expect(chatCard.getByRole('button', { name: word.word + ' — сөздікте сақталған', exact: true })).toBeDisabled();
    const initial = await notebook(request, alice);
    expect(initial.customWords).toHaveLength(1);
    expect(initial.customWords[0]).toMatchObject({ ...word, reviewed: false });
    const customId = initial.customWords[0].id;

    const parallel = await Promise.all([
      request.post('/api/vocabulary-progress', { headers: alice.headers, data: { action: 'save-custom', word } }),
      request.post('/api/vocabulary-progress', { headers: alice.headers, data: { action: 'save-custom', word: { ...word, word: '  SERENDIPITY  ', kz: '  ' + word.kz + '  ' } } }),
      request.post('/api/vocabulary-progress', { headers: alice.headers, data: { wordId: VOCAB_WORDS[1].id, action: 'save' } }),
    ]);
    for (const response of parallel) expect(response.status(), await response.text()).toBe(200);
    const merged = await notebook(request, alice);
    expect(merged.savedWordIds).toEqual([VOCAB_WORDS[0].id, VOCAB_WORDS[1].id]);
    expect(merged.reviewedWordIds).toEqual([VOCAB_WORDS[0].id]);
    expect(merged.customWords).toHaveLength(1);
    expect(merged.customWords[0].id).toBe(customId);
    const foreign = await (await request.get('/api/vocabulary-progress?userId=' + alice.user.id, { headers: bob.headers })).json();
    expect(foreign).toMatchObject({ savedWordIds: [], reviewedWordIds: [], customWords: [] });
    expect((await request.post('/api/vocabulary-progress', { headers: bob.headers, data: { customWordId: customId, action: 'remove' } })).status()).toBe(404);
    expect((await (await request.get('/api/tutor?userId=' + alice.user.id, { headers: bob.headers })).json()).messages).toEqual([]);

    await page.reload();
    await expect(chatCard.getByRole('button', { name: word.word + ' — сөздікте сақталған', exact: true })).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath('tutor-history-fixture-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('tutor-history-fixture-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('link', { name: 'Сақталған сөздер', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Сақталған 3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('Сөзді іздеу', { exact: true }).fill('күтпеген');
    const savedCard = page.locator('.vocab-card').filter({ has: page.getByRole('heading', { name: word.word, exact: true }) });
    await expect(savedCard).toBeVisible();
    await expect(savedCard.getByText('Чаттан', { exact: true })).toBeVisible();
    await expect(savedCard).toContainText(word.example);
    await savedCard.getByRole('button', { name: 'Мағынасын ашу', exact: true }).click();
    await expect(savedCard.locator('.vocab-translation')).toHaveText(word.kz);
    await savedCard.getByRole('button', { name: 'Қайталадым', exact: true }).click();
    await expect(savedCard.getByRole('button', { name: 'Қайта жаттығу', exact: true })).toBeVisible();
    const repeatedSave = await request.post('/api/vocabulary-progress', { headers: alice.headers, data: { action: 'save-custom', word } });
    expect(repeatedSave.status()).toBe(200);
    expect((await repeatedSave.json()).customWords[0]).toMatchObject({ id: customId, reviewed: true });
    await page.getByRole('button', { name: 'Қайталанған 2', exact: true }).click();
    await expect(savedCard).toBeVisible();
    await savedCard.getByRole('button', { name: 'Қайта жаттығу', exact: true }).click();
    await expect(savedCard).toHaveCount(0);
    await page.getByRole('button', { name: 'Сақталған 3', exact: true }).click();
    await expect(savedCard).toBeVisible();
    await page.getByRole('button', { name: 'B2', exact: true }).click();
    await expect(savedCard).toBeVisible();
    await page.getByRole('button', { name: 'Барлығы', exact: true }).click();
    await page.getByLabel('Сөзді іздеу', { exact: true }).fill('');
    await page.screenshot({ path: testInfo.outputPath('saved-chat-words-desktop.png'), fullPage: true });
    await savedCard.getByRole('button', { name: 'Сақталған · алып тастау', exact: true }).click();
    await expect(savedCard).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Сақталған 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect((await notebook(request, alice)).customWords).toEqual([]);

    await page.goto('/tutor');
    await chatCard.getByRole('button', { name: word.word + ' — сөздікке сақтау', exact: true }).click();
    await expect(chatCard.getByRole('button', { name: word.word + ' — сөздікте сақталған', exact: true })).toBeDisabled();
    await page.goto('/vocabulary?view=saved');
    await expect(savedCard).toBeVisible();
    await page.reload();
    await expect(savedCard).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('saved-chat-words-mobile.png'), fullPage: true });
    const finalNotebook = await notebook(request, alice);
    expect(finalNotebook.customWords).toHaveLength(1);
    expect(finalNotebook.savedWordIds).toEqual([VOCAB_WORDS[0].id, VOCAB_WORDS[1].id]);
    expect(finalNotebook.reviewedWordIds).toEqual([VOCAB_WORDS[0].id]);
    const after = await (await request.get('/api/community', { headers: alice.headers })).json();
    expect(after.profile.totalXp).toBe(before.profile.totalXp);
    expect(after.crystals).toBe(before.crystals);
    expect(errors).toEqual([]);
  } finally { await cleanup(owned); }
});
