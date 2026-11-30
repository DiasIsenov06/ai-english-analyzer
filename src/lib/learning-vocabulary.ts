import { VOCAB_WORDS } from "@/data/vocabularyData";
import { prisma } from "@/lib/prisma";
import { LearningError } from "@/lib/learning-service";
import type { VocabularyNotebook } from "@/lib/learning-types";

export const NOTEBOOK_META = JSON.stringify({ source: "vocabulary-notebook", schemaVersion: 1 });
const wordIds = new Set(VOCAB_WORDS.map((word) => word.id));
export type VocabularyAction = "save" | "remove" | "review" | "reset-review";

function parseNotebook(record: { metricsJson: string | null; updatedAt: Date } | null): VocabularyNotebook {
  if (!record) return { savedWordIds: [], reviewedWordIds: [], updatedAt: null };
  let stored: unknown;
  try { stored = JSON.parse(record.metricsJson ?? "null"); } catch { throw new LearningError(409, "Сөздік дәптерінің деректері оқылмады."); }
  const data = stored as { schemaVersion?: unknown; savedWordIds?: unknown; reviewedWordIds?: unknown } | null;
  const validIds = (ids: unknown): ids is number[] => Array.isArray(ids) && ids.length <= VOCAB_WORDS.length && ids.every((id) => typeof id === "number" && wordIds.has(id)) && new Set(ids).size === ids.length;
  if (!data || data.schemaVersion !== 1 || !validIds(data.savedWordIds) || !validIds(data.reviewedWordIds)) {
    throw new LearningError(409, "Сөздік дәптерінің деректері оқылмады.");
  }
  const savedIds = data.savedWordIds;
  if (data.reviewedWordIds.some((id) => !savedIds.includes(id))) throw new LearningError(409, "Сөздік дәптерінің деректері оқылмады.");
  return { savedWordIds: data.savedWordIds, reviewedWordIds: data.reviewedWordIds, updatedAt: record.updatedAt.toISOString() };
}

export async function loadVocabularyNotebook(userId: string): Promise<VocabularyNotebook> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw new LearningError(401, "Аккаунт табылмады. Қайта кіріңіз.");
  return parseNotebook(await prisma.trainingSession.findFirst({ where: { userId, metaJson: NOTEBOOK_META }, orderBy: { createdAt: "desc" }, select: { metricsJson: true, updatedAt: true } }));
}

export async function updateVocabularyNotebook(userId: string, wordId: number, action: VocabularyAction): Promise<VocabularyNotebook> {
  if (!wordIds.has(wordId)) throw new LearningError(400, "Сөз табылмады.");
  return prisma.$transaction(async (tx) => {
    const users = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    if (!users.length) throw new LearningError(401, "Аккаунт табылмады. Қайта кіріңіз.");
    const existing = await tx.trainingSession.findFirst({ where: { userId, metaJson: NOTEBOOK_META }, orderBy: { createdAt: "desc" } });
    const current = parseNotebook(existing);
    const saved = new Set(current.savedWordIds);
    const reviewed = new Set(current.reviewedWordIds);
    if (action === "save") saved.add(wordId);
    else if (action === "remove") { saved.delete(wordId); reviewed.delete(wordId); }
    else if (action === "review") {
      if (!saved.has(wordId)) throw new LearningError(409, "Алдымен сөзді қайталау тізіміне сақтаңыз.");
      reviewed.add(wordId);
    } else reviewed.delete(wordId);
    const savedWordIds = [...saved].sort((a, b) => a - b);
    const reviewedWordIds = [...reviewed].sort((a, b) => a - b);
    if (JSON.stringify(savedWordIds) === JSON.stringify(current.savedWordIds) && JSON.stringify(reviewedWordIds) === JSON.stringify(current.reviewedWordIds)) return current;
    const metricsJson = JSON.stringify({ schemaVersion: 1, savedWordIds, reviewedWordIds });
    const record = existing ? await tx.trainingSession.update({ where: { id: existing.id }, data: { metricsJson } }) :
      await tx.trainingSession.create({ data: { userId, status: "active", metaJson: NOTEBOOK_META, metricsJson } });
    return { savedWordIds, reviewedWordIds, updatedAt: record.updatedAt.toISOString() };
  }, { isolationLevel: "ReadCommitted", maxWait: 10_000, timeout: 20_000 });
}
