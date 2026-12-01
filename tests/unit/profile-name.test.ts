import { describe, expect, it } from 'vitest';
import { normalizeProfileName, profileNameKey, ProfileNameError } from '@/lib/profile-name';

describe('unique public names', () => {
  it('normalizes full-width letters and repeated whitespace while preserving readable Kazakh', () => {
    expect(normalizeProfileName('  Ａzat   Есқат  ')).toEqual({ displayName: 'Azat Есқат', nameKey: profileNameKey('Azat Есқат') });
  });
  it.each([
    ['Dias', 'ＤＩＡＳ'], ['Dias', 'Dіas'], ['Esqat', 'Еsqat'],
    ['Есқат', 'ЕСҚАТ'], ['Аружан', 'Aружан'], ['Azat Uly', 'azat._-uly'],
  ])('protects %s from a visually equivalent %s registration', (first, second) => {
    expect(normalizeProfileName(first).nameKey).toBe(normalizeProfileName(second).nameKey);
  });
  it('keeps distinct Kazakh letters meaningful instead of flattening names to ASCII', () => {
    expect(profileNameKey('Канат')).not.toBe(profileNameKey('Қанат'));
    expect(profileNameKey('Сания')).not.toBe(profileNameKey('Сәния'));
    expect(profileNameKey('Улан')).not.toBe(profileNameKey('Ұлан'));
  });
  it.each([null, undefined, 123, 'A', '_Azat', 'Azat-', '<script>', 'Azat\u200b', 'Azat\nUly', '🙂🙂', 'a'.repeat(33), 'A._ -'])('rejects unsafe or ambiguous invalid name %s', value => {
    expect(() => normalizeProfileName(value)).toThrow(ProfileNameError);
  });
});
