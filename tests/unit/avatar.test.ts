import { describe, expect, it } from 'vitest';
import { AVATAR_OPTIONS, AVATAR_PARTS, DEFAULT_AVATAR, normalizeAvatar, validateAvatar } from '@/lib/avatar';

describe('versioned local avatar choices', () => {
  it('accepts every authored choice without accepting arbitrary markup or remote URLs', () => {
    for (const part of AVATAR_PARTS) {
      for (const option of AVATAR_OPTIONS[part]) expect(validateAvatar({ ...DEFAULT_AVATAR, [part]: option.value })).not.toBeNull();
      for (const invalid of ['<svg onload=alert(1)>', 'https://example.com/avatar.svg', '#ffffff', null, 1, {}]) expect(validateAvatar({ ...DEFAULT_AVATAR, [part]: invalid })).toBeNull();
    }
  });
  it('rejects missing fields, unsupported versions and extra properties', () => {
    expect(validateAvatar({ ...DEFAULT_AVATAR, version: 2 })).toBeNull();
    expect(validateAvatar({ ...DEFAULT_AVATAR, svg: '<svg />' })).toBeNull();
    expect(validateAvatar({ version: 1, skin: 'peach' })).toBeNull();
    expect(validateAvatar(Object.values(DEFAULT_AVATAR))).toBeNull();
    expect(validateAvatar(null)).toBeNull();
  });
  it('falls back safely for old accounts and never returns a mutable shared default', () => {
    const avatar = normalizeAvatar(undefined);
    expect(avatar).toEqual(DEFAULT_AVATAR);
    avatar.skin = 'ebony';
    expect(DEFAULT_AVATAR.skin).toBe('peach');
    const input = { ...DEFAULT_AVATAR };
    const accepted = validateAvatar(input)!;
    accepted.hair = 'none';
    expect(input.hair).toBe('sweep');
  });
  it('preserves every choice in previously saved v1 avatars', () => {
    const legacy = { version: 1, skin: 'ebony', hair: 'bun', hairColor: 'silver', eyes: 'wink', mouth: 'grin', outfit: 'jacket', outfitColor: 'navy', accessory: 'earrings', background: 'forest' };
    expect(validateAvatar(legacy)).toEqual({ ...legacy, headwear: 'none', necklace: 'none', earJewelry: 'none' });
    expect(normalizeAvatar(legacy)).toMatchObject(legacy);
    for (const requiredPart of Object.keys(legacy)) {
      const missing = { ...legacy } as Record<string, unknown>;
      delete missing[requiredPart];
      expect(validateAvatar(missing)).toBeNull();
    }
  });
  it('allows the entire streetwear set to be worn and serialized together', () => {
    const look = { ...DEFAULT_AVATAR, outfit: 'puffer', outfitColor: 'silver', accessory: 'street-shades', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs' };
    expect(validateAvatar(JSON.parse(JSON.stringify(look)))).toEqual(look);
    const partial = { ...look } as Record<string, unknown>;
    delete partial.necklace;
    expect(validateAvatar(partial)).toEqual({ ...look, necklace: 'none' });
    expect(validateAvatar({ ...partial, headwear: undefined })).toBeNull();
    expect(validateAvatar({ ...partial, necklace: 'unknown' })).toBeNull();
  });
  it('retains the underlying personal choices when saving a complete Iron Man suit', () => {
    const personal = { ...DEFAULT_AVATAR, skin: 'ebony', hair: 'long', hairColor: 'plum', eyes: 'wink', mouth: 'grin', outfit: 'jacket', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs' };
    const saved = validateAvatar(JSON.parse(JSON.stringify({ ...personal, outfit: 'iron-man' })));
    expect(saved).toEqual({ ...personal, outfit: 'iron-man' });
    expect(normalizeAvatar({ ...saved, outfit: personal.outfit })).toEqual(personal);
    expect(personal.outfit).toBe('jacket');
  });
});
