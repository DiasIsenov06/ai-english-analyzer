/** Public names are account nicknames, never derived from private email. */
export const PROFILE_NAME_RULE = 'Атыңыз 2–32 таңбадан тұрсын: әріп, сан, бос орын, нүкте, _ немесе -. Алғашқы және соңғы таңба әріп не сан болсын.';

export class ProfileNameError extends Error {}

// A deliberately bounded set of common visual lookalikes. This is not a
// linguistic transliterator: distinct Kazakh letters remain distinct.
const lookalikes: Record<string, string> = {
  'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e', 'н': 'h', 'к': 'k', 'м': 'm',
  'о': 'o', 'р': 'p', 'т': 't', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j',
  'ѕ': 's', 'ӏ': 'l', 'ѵ': 'v',
};

/** Shared by registration, renaming, search and migration backfill. */
export function profileNameKey(value: string): string {
  return Array.from(value.normalize('NFKC').toLowerCase().replace(/[\s._-]/gu, ''))
    .map(character => lookalikes[character] ?? character).join('');
}

export function normalizeProfileName(value: unknown): { displayName: string; nameKey: string } {
  if (typeof value !== 'string' || value.length > 200 || /[\p{Cc}\p{Cf}]/u.test(value)) throw new ProfileNameError(PROFILE_NAME_RULE);
  const displayName = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  const length = Array.from(displayName).length;
  if (length < 2 || length > 32 || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*[\p{L}\p{N}]$/u.test(displayName)) throw new ProfileNameError(PROFILE_NAME_RULE);
  const nameKey = profileNameKey(displayName);
  if (Array.from(nameKey).length < 2) throw new ProfileNameError(PROFILE_NAME_RULE);
  return { displayName, nameKey };
}

export const PROFILE_NAME_TAKEN = 'Бұл ат немесе оған тым ұқсас ат бос емес. Басқа ат таңдаңыз.';
