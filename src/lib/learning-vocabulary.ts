import { randomUUID } from 'node:crypto';
import { VOCAB_WORDS } from '@/data/vocabularyData';
import { prisma } from '@/lib/prisma';
import { LearningError } from '@/lib/learning-service';
import { normalizeTutorWord, tutorWordKey } from '@/lib/tutor-word';
import type { SavedTutorWord, VocabularyNotebook } from '@/lib/learning-types';

export const NOTEBOOK_META = JSON.stringify({ source: 'vocabulary-notebook', schemaVersion: 1 });
export const CUSTOM_VOCABULARY_LIMIT = 500;
const wordIds = new Set(VOCAB_WORDS.map(word => word.id));
const catalogByKey = new Map(VOCAB_WORDS.map(word => [tutorWordKey(word), word.id]));
const customIdPattern = /^custom_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type VocabularyAction = 'save' | 'remove' | 'review' | 'reset-review';
type NotebookContents = Pick<VocabularyNotebook, 'savedWordIds' | 'reviewedWordIds' | 'customWords'>;

function unreadable(): never { throw new LearningError(409, 'Сөздік дәптерінің деректері оқылмады.'); }

function parseCustomWords(raw: unknown): SavedTutorWord[] {
  if (raw === undefined) return []; // Existing v1 notebooks predate private chat cards.
  if (!Array.isArray(raw) || raw.length > CUSTOM_VOCABULARY_LIMIT) return unreadable();
  const ids = new Set<string>(), keys = new Set<string>();
  return raw.map(entry => {
    const word = normalizeTutorWord(entry);
    if (!word || !entry || typeof entry !== 'object' ||
        typeof entry.id !== 'string' || !customIdPattern.test(entry.id) ||
        typeof entry.reviewed !== 'boolean' || typeof entry.createdAt !== 'string' ||
        !Number.isFinite(Date.parse(entry.createdAt))) return unreadable();
    const key = tutorWordKey(word);
    if (ids.has(entry.id) || keys.has(key)) return unreadable();
    ids.add(entry.id); keys.add(key);
    return { ...word, id: entry.id, reviewed: entry.reviewed, createdAt: entry.createdAt };
  });
}

function parseNotebook(record: { metricsJson: string | null; updatedAt: Date } | null): VocabularyNotebook {
  if (!record) return { savedWordIds: [], reviewedWordIds: [], customWords: [], updatedAt: null };
  let stored: unknown;
  try { stored = JSON.parse(record.metricsJson ?? 'null'); } catch { return unreadable(); }
  const data = stored as { schemaVersion?: unknown; savedWordIds?: unknown; reviewedWordIds?: unknown; customWords?: unknown } | null;
  const validIds = (ids: unknown): ids is number[] => Array.isArray(ids) && ids.length <= VOCAB_WORDS.length && ids.every(id => typeof id === 'number' && wordIds.has(id)) && new Set(ids).size === ids.length;
  if (!data || data.schemaVersion !== 1 || !validIds(data.savedWordIds) || !validIds(data.reviewedWordIds)) return unreadable();
  const savedIds = data.savedWordIds;
  if (data.reviewedWordIds.some(id => !savedIds.includes(id))) return unreadable();
  return { savedWordIds: data.savedWordIds, reviewedWordIds: data.reviewedWordIds, customWords: parseCustomWords(data.customWords), updatedAt: record.updatedAt.toISOString() };
}

export async function loadVocabularyNotebook(userId: string): Promise<VocabularyNotebook> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw new LearningError(401, 'Аккаунт табылмады. Қайта кіріңіз.');
  return parseNotebook(await prisma.trainingSession.findFirst({ where: { userId, metaJson: NOTEBOOK_META }, orderBy: { createdAt: 'desc' }, select: { metricsJson: true, updatedAt: true } }));
}

async function mutateNotebook(userId: string, change: (current: VocabularyNotebook) => NotebookContents): Promise<VocabularyNotebook> {
  return prisma.$transaction(async tx => {
    // One learner's catalog and custom-card writes share the same database lock.
    const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (!users.length) throw new LearningError(401, 'Аккаунт табылмады. Қайта кіріңіз.');
    const existing = await tx.trainingSession.findFirst({ where: { userId, metaJson: NOTEBOOK_META }, orderBy: { createdAt: 'desc' } });
    const current = parseNotebook(existing);
    const next = change(current);
    if (JSON.stringify(next.savedWordIds) === JSON.stringify(current.savedWordIds) &&
        JSON.stringify(next.reviewedWordIds) === JSON.stringify(current.reviewedWordIds) &&
        JSON.stringify(next.customWords) === JSON.stringify(current.customWords)) return current;
    const metricsJson = JSON.stringify({ schemaVersion: 1, ...next });
    const record = existing ? await tx.trainingSession.update({ where: { id: existing.id }, data: { metricsJson } }) :
      await tx.trainingSession.create({ data: { userId, status: 'active', metaJson: NOTEBOOK_META, metricsJson } });
    return { ...next, updatedAt: record.updatedAt.toISOString() };
  }, { isolationLevel: 'ReadCommitted', maxWait: 10_000, timeout: 20_000 });
}

export async function updateVocabularyNotebook(userId: string, wordId: number, action: VocabularyAction): Promise<VocabularyNotebook> {
  if (!wordIds.has(wordId)) throw new LearningError(400, 'Сөз табылмады.');
  return mutateNotebook(userId, current => {
    const saved = new Set(current.savedWordIds), reviewed = new Set(current.reviewedWordIds);
    if (action === 'save') saved.add(wordId);
    else if (action === 'remove') { saved.delete(wordId); reviewed.delete(wordId); }
    else if (action === 'review') {
      if (!saved.has(wordId)) throw new LearningError(409, 'Алдымен сөзді қайталау тізіміне сақтаңыз.');
      reviewed.add(wordId);
    } else reviewed.delete(wordId);
    return { savedWordIds: [...saved].sort((a, b) => a - b), reviewedWordIds: [...reviewed].sort((a, b) => a - b), customWords: current.customWords };
  });
}

export async function saveCustomVocabularyWord(userId: string, input: unknown): Promise<VocabularyNotebook> {
  const word = normalizeTutorWord(input);
  if (!word) throw new LearningError(400, 'Сөз, қазақша мағына, мысал немесе деңгей дұрыс емес.');
  const key = tutorWordKey(word);
  const catalogId = catalogByKey.get(key);
  if (catalogId !== undefined) return updateVocabularyNotebook(userId, catalogId, 'save');
  return mutateNotebook(userId, current => {
    if (current.customWords.some(item => tutorWordKey(item) === key)) return current;
    if (current.customWords.length >= CUSTOM_VOCABULARY_LIMIT) throw new LearningError(409, 'Чаттан 500 сөз сақтауға болады. Жаңа сөз қосу үшін қажет емес сөзді алып тастаңыз.');
    const entry: SavedTutorWord = { ...word, id: 'custom_' + randomUUID(), reviewed: false, createdAt: new Date().toISOString() };
    return { savedWordIds: current.savedWordIds, reviewedWordIds: current.reviewedWordIds, customWords: [...current.customWords, entry] };
  });
}

export async function updateCustomVocabularyWord(userId: string, customWordId: string, action: Exclude<VocabularyAction, 'save'>): Promise<VocabularyNotebook> {
  if (!customIdPattern.test(customWordId)) throw new LearningError(400, 'Сөз дұрыс көрсетілмеген.');
  return mutateNotebook(userId, current => {
    if (!current.customWords.some(item => item.id === customWordId)) throw new LearningError(404, 'Сақталған сөз табылмады.');
    const customWords = action === 'remove' ? current.customWords.filter(item => item.id !== customWordId) :
      current.customWords.map(item => item.id === customWordId ? { ...item, reviewed: action === 'review' } : item);
    return { savedWordIds: current.savedWordIds, reviewedWordIds: current.reviewedWordIds, customWords };
  });
}
