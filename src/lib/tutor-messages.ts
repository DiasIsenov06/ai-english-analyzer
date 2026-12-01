import { normalizeTutorWord, tutorWordKey, type TutorWord } from '@/lib/tutor-word';
import type { TutorMessage, TutorProvider } from '@/lib/tutor-types';

const SOURCE = 'barys-tutor-message';
export const TUTOR_REPLY_LIMIT = 6000;
export const TUTOR_WORD_LIMIT = 6;
export type TutorReply = { reply: string; words: TutorWord[] };

/** Validate provider output before it can reach either the UI or persisted history. */
export function parseTutorReply(value: unknown): TutorReply | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (typeof data.reply !== 'string' || !data.reply.trim() || data.reply.length > TUTOR_REPLY_LIMIT || !Array.isArray(data.words) || data.words.length > TUTOR_WORD_LIMIT) return null;
  const words: TutorWord[] = [];
  const seen = new Set<string>();
  for (const raw of data.words) {
    const word = normalizeTutorWord(raw);
    if (!word) return null;
    const key = tutorWordKey(word);
    if (!seen.has(key)) { words.push(word); seen.add(key); }
  }
  return { reply: data.reply.trim(), words };
}

export function encodeTutorReply(value: TutorReply, provider: TutorProvider): string {
  return JSON.stringify({ source: SOURCE, version: 1, provider, reply: value.reply, words: value.words });
}

export function decodeTutorMessage(message: { id: string; role: string; content: string; createdAt: Date | string }): TutorMessage {
  const result: TutorMessage = {
    id: message.id, role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content,
    createdAt: typeof message.createdAt === 'string' ? message.createdAt : message.createdAt.toISOString(),
    words: [], provider: message.role === 'assistant' ? 'offline' : null,
  };
  // User input is always text, even if it resembles the internal envelope.
  if (message.role !== 'assistant' || message.content.length > 20000) return result;
  try {
    const stored = JSON.parse(message.content);
    const reply = stored?.source === SOURCE && stored.version === 1 && ['groq', 'offline'].includes(stored.provider) ? parseTutorReply(stored) : null;
    if (reply) return { ...result, content: reply.reply, words: reply.words, provider: stored.provider };
  } catch { /* Earlier conversations stored plain text and remain readable. */ }
  return result;
}
