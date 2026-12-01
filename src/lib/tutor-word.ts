export type TutorWord = {
  word: string;
  kz: string;
  transcription: string;
  example: string;
  level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
};

const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
const limits = { word: 80, kz: 240, transcription: 100, example: 400 } as const;

/** One bounded plain-text card, shared by provider parsing and private notebook writes. */
export function normalizeTutorWord(value: unknown): TutorWord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (!levels.includes(input.level as TutorWord['level'])) return null;
  const result = { level: input.level } as TutorWord;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const raw = input[key];
    if (typeof raw !== 'string' || raw.length > limits[key] || /[<>\p{Cc}\p{Cf}]/u.test(raw)) return null;
    const text = raw.normalize('NFC').trim().replace(/\s+/gu, ' ');
    if (key !== 'transcription' && !text) return null;
    result[key] = text;
  }
  return result;
}

/** Keep distinct meanings separate, while treating case/spacing variants as one card. */
export function tutorWordKey(word: Pick<TutorWord, 'word' | 'kz'>): string {
  const canonical = (text: string) => text.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US');
  return JSON.stringify([canonical(word.word), canonical(word.kz)]);
}
