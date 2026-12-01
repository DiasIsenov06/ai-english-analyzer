import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { curriculum, type Lesson } from '../../src/data/curriculum';
import { ALL_QUESTIONS } from '../../src/data/testQuestions';
import { VOCAB_WORDS } from '../../src/data/vocabularyData';

// playwright.config.ts + start-test-server.mjs force the disposable localhost:55432 database.
// Never use this suite against a public/production baseURL or a real learner account.
const password = 'SyntheticLearningOnly42!';
type Account = { token: string; email: string; user: { id: string; email: string }; headers: { Authorization: string } };
async function account(request: APIRequestContext, label: string): Promise<Account> {
  const email = `learning-${label}-${randomUUID()}@example.invalid`;
  const response = await request.post('/api/auth/register', { data: { email, displayName: 'Learner ' + randomUUID().slice(0, 12), password, level: 'A1', goal: 'Everyday English' } });
  expect(response.status()).toBe(200);
  const data = await response.json();
  return { ...data, email, headers: { Authorization: `Bearer ${data.token}` } };
}
async function signIn(page: Page, learner: Account) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(learner.email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Кіру', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
async function start(request: APIRequestContext, learner: Account, lesson: Lesson) {
  const response = await request.post('/api/learning/start', { headers: learner.headers, data: { lessonId: lesson.id } });
  expect(response.status()).toBe(200);
  return response.json() as Promise<{ attemptId: string; lessonId: string; resumed: boolean }>;
}
async function complete(request: APIRequestContext, learner: Account, lesson: Lesson, correct = true) {
  const attempt = await start(request, learner, lesson);
  const response = await request.post('/api/learning/submit', { headers: learner.headers, data: { attemptId: attempt.attemptId, answers: lesson.exercises.map(exercise => correct ? exercise.answer : 'Deliberately incorrect synthetic answer') } });
  expect(response.status()).toBe(200);
  return response.json();
}
const firstLesson = curriculum.find(lesson => lesson.id === 'a1-01')!;
const secondLesson = curriculum.find(lesson => lesson.id === 'a1-02')!;

test.beforeEach(async ({ baseURL }) => {
  // A changed CLI baseURL must not silently send synthetic users to a live server.
  expect(baseURL).toBe('http://127.0.0.1:3100');
});

test('real lesson API: owner isolation, server grading, race-safe XP and sequential unlock', async ({ request }) => {
  const alice = await account(request, 'owner');
  const bob = await account(request, 'outsider');
  expect((await request.get('/api/learning/progress')).status()).toBe(401);
  expect((await request.post('/api/learning/start', { headers: alice.headers, data: { lessonId: secondLesson.id } })).status()).toBe(403);
  const attempt = await start(request, alice, firstLesson);
  const resumed = await start(request, alice, firstLesson);
  expect(resumed.attemptId).toBe(attempt.attemptId);
  expect(resumed.resumed).toBe(true);
  const answers = firstLesson.exercises.map(exercise => exercise.answer);
  expect((await request.post('/api/learning/submit', { headers: bob.headers, data: { attemptId: attempt.attemptId, answers } })).status()).toBe(404);
  expect((await request.post('/api/learning/submit', { headers: alice.headers, data: { attemptId: attempt.attemptId, answers, xpEarned: 99999 } })).status()).toBe(400);

  // Concurrent duplicate submits exercise PostgreSQL locking rather than a mocked idempotency branch.
  const responses = await Promise.all([0, 1].map(() => request.post('/api/learning/submit', { headers: alice.headers, data: { attemptId: attempt.attemptId, answers } })));
  for (const response of responses) expect(response.status()).toBe(200);
  const submissions = await Promise.all(responses.map(response => response.json()));
  expect(submissions.filter(item => item.alreadySubmitted === false)).toHaveLength(1);
  expect(submissions.filter(item => item.alreadySubmitted === true)).toHaveLength(1);
  for (const item of submissions) {
    expect(item.result).toMatchObject({ accuracy: 100, correct: firstLesson.exercises.length, total: firstLesson.exercises.length, passed: true, xpEarned: 40 });
    expect(item.progress.totalXp).toBe(40);
  }
  const repeated = await complete(request, alice, firstLesson);
  expect(repeated.result.xpEarned).toBe(0);
  expect(repeated.progress.totalXp).toBe(40);
  expect(repeated.progress.totalAttempts).toBe(2);
  expect(repeated.progress.unlockedLessonIds).toContain(secondLesson.id);
  expect((await start(request, alice, secondLesson)).lessonId).toBe(secondLesson.id);
  const bobProgress = await (await request.get(`/api/learning/progress?userId=${alice.user.id}`, { headers: bob.headers })).json();
  expect(bobProgress.totalXp).toBe(0);
  expect(bobProgress.completedLessonIds).toEqual([]);
});

test('browser lesson: all exercise types finish, persist and appear on the reloaded dashboard', async ({ request, page }) => {
  const learner = await account(request, 'browser');
  await signIn(page, learner);
  const xpCard = page.locator('.stat-card').filter({ hasText: 'Жиналған XP' });
  await expect(xpCard.locator('strong')).toHaveText('0');
  await page.goto(`/learn/${firstLesson.id}`);
  await page.getByRole('button', { name: 'Жаттығуды бастау', exact: true }).click();
  for (let index = 0; index < firstLesson.exercises.length; index++) {
    const exercise = firstLesson.exercises[index];
    await expect(page.getByRole('heading', { name: exercise.prompt, exact: true })).toBeVisible();
    if (exercise.audioText) {
      await page.getByText('Дыбысты тыңдай алмасаң, мәтінді аш', { exact: true }).click();
      await expect(page.locator('.transcript')).toContainText(exercise.audioText);
    }
    if (exercise.options) {
      const escaped = exercise.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      await page.getByRole('group', { name: 'Жауап нұсқалары' }).getByRole('button', { name: new RegExp(`^[A-Z]\\s*${escaped}$`) }).click();
    } else if (exercise.type === 'order') {
      for (const word of exercise.answer.split(' ')) await page.locator('.word-bank').getByRole('button', { name: word, exact: true }).click();
    } else {
      await page.getByLabel('Жауабыңды ағылшынша жаз').fill(exercise.answer);
    }
    await page.getByRole('button', { name: 'Жауапты тексеру', exact: true }).click();
    await expect(page.getByText('Дәл таптың!', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: index === firstLesson.exercises.length - 1 ? 'Сабақты аяқтау' : 'Келесі сұрақ', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: 'Тағы бір жеңіс сенікі!', exact: true })).toBeVisible();
  await expect(page.locator('.result-stats')).toContainText('+40');
  await page.locator('main').getByRole('link', { name: 'Менің прогресім', exact: true }).click();
  await expect(page.locator('.stat-card').filter({ hasText: 'Жиналған XP' }).locator('strong')).toHaveText('40');
  await page.reload();
  await expect(page.locator('.stat-card').filter({ hasText: 'Жиналған XP' }).locator('strong')).toHaveText('40');
  await expect(page.locator('.stat-card').filter({ has: page.getByText('Меңгерілген сабақ', { exact: true }) }).locator('strong')).toHaveText(`1 / ${curriculum.length}`);
  await expect(page.locator('.stat-card').filter({ hasText: 'Жауап дәлдігі' }).locator('strong')).toHaveText('100%');
  await page.screenshot({ path: 'test-results/qa-dashboard-desktop.png', fullPage: true });
  const saved = await (await request.get('/api/learning/progress', { headers: learner.headers })).json();
  expect(saved.completedLessonIds).toEqual([firstLesson.id]);
  expect(saved.totalAnswers).toBe(firstLesson.exercises.length);
  await page.goto('/learn?level=A1');
  await expect(page.getByRole('tab', { name: 'A1', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.lesson-card').filter({ hasText: secondLesson.title }).getByRole('link', { name: 'Сабақты ашу', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/qa-learning-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('vocabulary notebook: save, reload, review and user isolation without fake XP', async ({ request, page }) => {
  const learner = await account(request, 'words');
  const other = await account(request, 'other-words');
  const word = VOCAB_WORDS[0];
  await signIn(page, learner);
  await page.goto('/vocabulary');
  const card = page.locator('.vocab-card').filter({ has: page.getByRole('heading', { name: word.word, exact: true }) });
  await card.getByRole('button', { name: 'Қайталауға сақтау', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Сақталған · алып тастау', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Сақталған 1', exact: true }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Қайталадым', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Қайта жаттығу', exact: true })).toBeVisible();
  const mine = await (await request.get('/api/vocabulary-progress', { headers: learner.headers })).json();
  expect(mine.savedWordIds).toContain(word.id);
  expect(mine.reviewedWordIds).toContain(word.id);
  const foreign = await (await request.get(`/api/vocabulary-progress?userId=${learner.user.id}`, { headers: other.headers })).json();
  expect(foreign.savedWordIds).toEqual([]);
  expect(foreign.reviewedWordIds).toEqual([]);
  expect((await (await request.get('/api/learning/progress', { headers: learner.headers })).json()).totalXp).toBe(0);
});

test('offline tutor: authored explanations, real saved mistakes and private persisted conversation', async ({ request, page }) => {
  const learner = await account(request, 'tutor');
  const other = await account(request, 'other-tutor');
  const failed = await complete(request, learner, firstLesson, false);
  expect(failed.result).toMatchObject({ correct: 0, accuracy: 0, passed: false, xpEarned: 0 });
  const review = await request.post('/api/tutor', { headers: learner.headers, data: { mode: 'review', content: 'Сақталған қателерімді көрсет' } });
  expect(review.status()).toBe(200);
  const reviewData = await review.json();
  expect(reviewData).toMatchObject({ mode: 'offline', aiEnabled: false });
  expect(reviewData.reply).toContain(firstLesson.exercises[0].prompt);
  expect(reviewData.reply).toContain(firstLesson.exercises[0].explanation);
  const explanation = await request.post('/api/tutor', { headers: learner.headers, data: { mode: 'explain', content: 'Осы ережені түсіндір', lessonId: firstLesson.id } });
  expect(explanation.status()).toBe(200);
  const explained = await explanation.json();
  expect(explained.reply).toContain(firstLesson.explanation);
  const history = await (await request.get('/api/tutor', { headers: learner.headers })).json();
  expect(history.messages.map((message: { role: string }) => message.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  const otherHistory = await (await request.get(`/api/tutor?userId=${learner.user.id}`, { headers: other.headers })).json();
  expect(otherHistory.messages).toEqual([]);
  await signIn(page, learner);
  await page.goto('/tutor');
  await expect(page.getByText('AI-сыз режим', { exact: true })).toBeVisible();
  await expect(page.getByRole('log', { name: 'Барыспен әңгіме' })).toContainText(firstLesson.explanation);
  await page.reload();
  await expect(page.getByRole('log', { name: 'Барыспен әңгіме' })).toContainText('Осы ережені түсіндір');
  expect((await (await request.get('/api/learning/progress', { headers: learner.headers })).json()).totalXp).toBe(0);
});

test('assessment: rejects forged scores, computes real answers and displays stored profile history', async ({ request, page }) => {
  const learner = await account(request, 'assessment');
  const other = await account(request, 'other-assessment');
  for (const endpoint of ['/api/assessment', '/api/test/results', '/api/test-results']) {
    expect((await request.post(endpoint, { headers: learner.headers, data: { score: 999, total: 999, level: 'C2' } })).status()).toBe(400);
  }
  const response = await request.post('/api/assessment', { headers: learner.headers, data: { answers: ALL_QUESTIONS.map(question => question.correctIndex) } });
  expect(response.status()).toBe(200);
  const saved = await response.json();
  expect(saved.result.score).toBe(ALL_QUESTIONS.length);
  expect(saved.result.total).toBe(ALL_QUESTIONS.length);
  expect(saved.user.hasCompletedOnboarding).toBe(true);
  expect(saved.user.level).toBe(saved.result.level);
  expect(saved.user).not.toHaveProperty('password');
  const history = await (await request.get('/api/test/results', { headers: learner.headers })).json();
  expect(Array.isArray(history)).toBe(true);
  expect(history).toHaveLength(1);
  expect(history[0].id).toBe(saved.result.id);
  expect(await (await request.get('/api/test/results', { headers: other.headers })).json()).toEqual([]);
  await signIn(page, learner);
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Диагностика тарихы', exact: true })).toBeVisible();
  await expect(page.getByText(`${saved.result.level} · ${saved.result.score}/${saved.result.total}`, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(`${saved.result.level} · ${saved.result.score}/${saved.result.total}`, { exact: true })).toBeVisible();
});

test('curriculum plan: manual checkoff is rejected and verified completion appears after a real lesson', async ({ request, page }) => {
  const learner = await account(request, 'plan');
  const other = await account(request, 'other-plan');
  expect((await request.post('/api/plan/generate', { headers: learner.headers, data: {} })).status()).toBe(200);
  const { plan } = await (await request.get('/api/plan/current', { headers: learner.headers })).json();
  expect(plan.days).toHaveLength(28);
  expect(JSON.parse(plan.metaJson)).toMatchObject({ source: 'curriculum-plan', level: 'A1', duration_days: 28 });
  const day = plan.days[0];
  const dayData = JSON.parse(day.dataJson);
  expect(dayData.lessonId).toBe(firstLesson.id);
  expect((await request.patch('/api/plan/day/1', { headers: other.headers, data: { dayId: day.id, status: 'completed' } })).status()).toBe(404);
  expect((await request.patch('/api/plan/day/1', { headers: learner.headers, data: { dayId: day.id, status: 'completed' } })).status()).toBe(409);
  const detail = await (await request.get('/api/plan/day/1', { headers: learner.headers })).json();
  expect(detail.day.tasks).toHaveLength(3);
  expect(detail.day.status).toBe('pending');
  await complete(request, learner, firstLesson);
  await signIn(page, learner);
  await page.goto('/daily-plan/1');
  await expect(page.getByText('Нәтижемен расталды', { exact: true })).toBeVisible();
  await page.goto('/plan');
  await expect(page.locator('.stat-card').filter({ hasText: 'Нәтижемен расталған күн' }).locator('strong')).toHaveText('1 / 28');
  await page.reload();
  await expect(page.locator('.stat-card').filter({ hasText: 'Нәтижемен расталған күн' }).locator('strong')).toHaveText('1 / 28');
  const stillPrivate = await (await request.get('/api/plan/current', { headers: other.headers })).json();
  expect(stillPrivate.plan).toBeNull();
});
