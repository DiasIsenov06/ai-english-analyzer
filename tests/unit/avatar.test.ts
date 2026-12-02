import { describe, expect, it, vi } from 'vitest';
import { AVATAR_OPTIONS, AVATAR_PARTS, DEFAULT_AVATAR, normalizeAvatar, randomAvatar, selectAvatarPart, validateAvatar, type AvatarConfig } from '@/lib/avatar';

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
    expect(validateAvatar(legacy)).toEqual({ ...legacy, headwear: 'none', necklace: 'none', earJewelry: 'none', character: 'personal' });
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
  it('round-trips Daemon armour without replacing the face, hair or covered accessories', () => {
    const personal = { ...DEFAULT_AVATAR, skin: 'sand', hair: 'long', hairColor: 'silver', eyes: 'wink', mouth: 'grin', outfit: 'puffer', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs' };
    const armored = { ...personal, outfit: 'daemon-armor' };
    expect(validateAvatar(JSON.parse(JSON.stringify(armored)))).toEqual(armored);
    expect(normalizeAvatar({ ...armored, outfit: personal.outfit })).toEqual(personal);
    expect(AVATAR_OPTIONS.outfit.filter(option => option.value === 'daemon-armor')).toEqual([{ value: 'daemon-armor', label: 'Деймонның сауыты' }]);
  });
  it('upgrades the optional character slot without accepting unknown or undefined choices', () => {
    const previous = { ...DEFAULT_AVATAR } as Record<string, unknown>;
    delete previous.character;
    expect(validateAvatar(previous)).toEqual({ ...previous, character: 'personal' });
    expect(validateAvatar({ ...previous, character: undefined })).toBeNull();
    expect(validateAvatar({ ...previous, character: 'remote-character' })).toBeNull();
  });
  it('saves a complete character separately from every personal choice', () => {
    const personal: AvatarConfig = { ...DEFAULT_AVATAR, skin: 'ebony', hair: 'long', hairColor: 'plum', eyes: 'wink', mouth: 'grin', outfit: 'puffer', outfitColor: 'coral', accessory: 'headphones', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs', background: 'forest' };
    const selected = selectAvatarPart(personal, 'character', 'spiderman_raimi_2002');
    expect(selected).toEqual({ ...personal, character: 'spiderman_raimi_2002' });
    const saved = validateAvatar(JSON.parse(JSON.stringify(selected)))!;
    expect(saved).toEqual(selected);
    expect(selectAvatarPart(saved, 'character', 'personal')).toEqual(personal);
    expect(selectAvatarPart(saved, 'outfit', 'puffer')).toEqual(personal);
    expect(selectAvatarPart(saved, 'skin', 'honey')).toEqual({ ...personal, skin: 'honey' });
    expect(selectAvatarPart(saved, 'background', 'sunset')).toEqual({ ...selected, background: 'sunset' });
    expect(personal.character).toBe('personal');
  });
  it('keeps the existing random avatar action in personal mode', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(.999);
    try {
      expect(randomAvatar().character).toBe('personal');
      expect(validateAvatar(randomAvatar())).not.toBeNull();
    } finally { random.mockRestore(); }
  });
  it('keeps three unique characters and roundtrips each without overwriting personal features', () => {
    const ids = ['spiderman_raimi_2002', 'doctor_strange_2016', 'heisenberg_classic'] as const;
    const catalogIds = AVATAR_OPTIONS.character.filter(option => option.value !== 'personal').map(option => option.value);
    expect(catalogIds).toEqual(ids);
    expect(new Set(catalogIds).size).toBe(3);
    const personal: AvatarConfig = { ...DEFAULT_AVATAR, skin: 'honey', hair: 'bun', hairColor: 'mint', eyes: 'wink', mouth: 'grin', outfit: 'puffer', outfitColor: 'coral', accessory: 'street-shades', headwear: 'union-beanie', necklace: 'lion-chain', earJewelry: 'diamond-studs', background: 'ocean' };
    const saved = ids.map(id => validateAvatar(JSON.parse(JSON.stringify(selectAvatarPart(personal, 'character', id))))!);
    for (const [index, avatar] of saved.entries()) {
      expect(avatar).toEqual({ ...personal, character: ids[index] });
      expect(selectAvatarPart(avatar, 'character', 'personal')).toEqual(personal);
      expect(selectAvatarPart(avatar, 'background', 'sunset')).toEqual({ ...personal, character: ids[index], background: 'sunset' });
      for (const [nextIndex, nextId] of ids.entries()) expect(selectAvatarPart(avatar, 'character', nextId)).toEqual(saved[nextIndex]);
    }
    let selected = personal;
    for (const id of [...ids, ids[0], 'personal']) selected = validateAvatar(JSON.parse(JSON.stringify(selectAvatarPart(selected, 'character', id))))!;
    expect(selected).toEqual(personal);
    expect(personal.character).toBe('personal');
  });
});
