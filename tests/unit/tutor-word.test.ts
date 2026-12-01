import { describe, expect, it } from 'vitest';
import { normalizeTutorWord, tutorWordKey } from '@/lib/tutor-word';

const word = { word: 'take care', kz: 'қамқор болу', transcription: '/teɪk keər/', example: 'I take care of my family.', level: 'A2' };

describe('bounded plain-text tutor vocabulary', () => {
  it('normalizes plain text and strips properties outside a word card', () => {
    expect(normalizeTutorWord({ ...word, word: '  take   care ', id: 'not-authoritative', reviewed: true })).toEqual(word);
    expect(normalizeTutorWord({ ...word, transcription: '' })).toEqual({ ...word, transcription: '' });
    expect(normalizeTutorWord(null)).toBeNull();
    expect(normalizeTutorWord([word])).toBeNull();
  });
  it('rejects oversized fields, markup, hidden controls and incomplete cards', () => {
    const bounds = { word: 80, kz: 240, transcription: 100, example: 400 };
    for (const [field, max] of Object.entries(bounds)) {
      expect(normalizeTutorWord({ ...word, [field]: 'x'.repeat(max) })).not.toBeNull();
      expect(normalizeTutorWord({ ...word, [field]: 'x'.repeat(max + 1) })).toBeNull();
      for (const invalid of ['<svg>', '\u0000', '\n', '\u202e', 123, null]) expect(normalizeTutorWord({ ...word, [field]: invalid })).toBeNull();
    }
    for (const field of ['word', 'kz', 'example']) expect(normalizeTutorWord({ ...word, [field]: ' ' })).toBeNull();
    expect(normalizeTutorWord({ ...word, level: 'C3' })).toBeNull();
  });
  it('deduplicates case and whitespace but keeps different meanings distinct', () => {
    expect(tutorWordKey(word)).toBe(tutorWordKey({ word: 'TAKE   CARE', kz: ' ҚАМҚОР БОЛУ ' }));
    expect(tutorWordKey(word)).not.toBe(tutorWordKey({ word: word.word, kz: 'сақ болу' }));
    expect(tutorWordKey({ word: 'a', kz: 'bc' })).not.toBe(tutorWordKey({ word: 'ab', kz: 'c' }));
  });
});
