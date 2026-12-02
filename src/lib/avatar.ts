export const AVATAR_OPTIONS = {
  character: [{ value: 'personal', label: 'Жеке аватар' }, { value: 'spiderman_raimi_2002', label: 'Spider-Man' }, { value: 'doctor_strange_2016', label: 'Doctor Strange' }, { value: 'heisenberg_classic', label: 'Heisenberg' }],
  skin: [
    { value: 'porcelain', label: 'Ашық фарфор', color: '#FFE1D2' }, { value: 'peach', label: 'Шабдалы', color: '#FFD0AF' },
    { value: 'rose', label: 'Қызғылт', color: '#F5B9A4' }, { value: 'sand', label: 'Құм', color: '#ECAF82' },
    { value: 'honey', label: 'Бал', color: '#DFA36C' }, { value: 'golden', label: 'Алтын', color: '#CF9362' },
    { value: 'caramel', label: 'Карамель', color: '#C28154' }, { value: 'copper', label: 'Мыс', color: '#AF704C' },
    { value: 'umber', label: 'Қоңыр', color: '#955D43' }, { value: 'cocoa', label: 'Какао', color: '#7D4F3D' },
    { value: 'chestnut', label: 'Қою қоңыр', color: '#654236' }, { value: 'ebony', label: 'Қара қоңыр', color: '#4E362E' },
  ],
  hair: [
    { value: 'sweep', label: 'Қиғаш кекіл' }, { value: 'crop', label: 'Қысқа' }, { value: 'curls', label: 'Бұйра' },
    { value: 'bob', label: 'Каре' }, { value: 'long', label: 'Ұзын' }, { value: 'bun', label: 'Түйілген' }, { value: 'none', label: 'Шашсыз' },
  ],
  hairColor: [
    { value: 'ink', label: 'Қара', color: '#28283B' }, { value: 'espresso', label: 'Кофе', color: '#50332F' },
    { value: 'brown', label: 'Каштан', color: '#79503B' }, { value: 'ginger', label: 'Жирен', color: '#BB6842' },
    { value: 'gold', label: 'Сары', color: '#E6B75C' }, { value: 'silver', label: 'Күміс', color: '#CED6E5' },
    { value: 'plum', label: 'Күлгін', color: '#8562B5' }, { value: 'mint', label: 'Жалбыз', color: '#64BAA8' },
  ],
  eyes: [{ value: 'bright', label: 'Жарқын' }, { value: 'calm', label: 'Сабырлы' }, { value: 'happy', label: 'Қуанышты' }, { value: 'wink', label: 'Көз қысу' }],
  mouth: [{ value: 'smile', label: 'Жымию' }, { value: 'grin', label: 'Күлімдеу' }, { value: 'soft', label: 'Байсалды' }, { value: 'surprised', label: 'Таңдану' }],
  outfit: [{ value: 'hoodie', label: 'Худи' }, { value: 'shirt', label: 'Футболка' }, { value: 'jacket', label: 'Күртеше' }, { value: 'astronaut', label: 'Ғарышкер' }, { value: 'barys', label: 'Барыс капюшоны' }, { value: 'puffer', label: 'Капюшонды пуховик' }, { value: 'iron-man', label: 'Iron Man' }, { value: 'daemon-armor', label: 'Деймонның сауыты' }],
  outfitColor: [
    { value: 'mint', label: 'Жалбыз', color: '#7FE3C6' }, { value: 'lilac', label: 'Күлгін', color: '#BAA0F5' },
    { value: 'sky', label: 'Көгілдір', color: '#7EC8F2' }, { value: 'coral', label: 'Маржан', color: '#F69689' },
    { value: 'sun', label: 'Сары', color: '#F6CF72' }, { value: 'navy', label: 'Қою көк', color: '#4D6389' },
    { value: 'silver', label: 'Күміс', color: '#C8CCD8' },
  ],
  accessory: [{ value: 'none', label: 'Аксессуарсыз' }, { value: 'round', label: 'Дөңгелек көзілдірік' }, { value: 'square', label: 'Күн көзілдірігі' }, { value: 'headphones', label: 'Құлаққап' }, { value: 'earrings', label: 'Сырғалар' }, { value: 'street-shades', label: 'Қара көзілдірік' }],
  headwear: [{ value: 'none', label: 'Бас киімсіз' }, { value: 'union-beanie', label: 'Британ бөркі' }],
  necklace: [{ value: 'none', label: 'Алқасыз' }, { value: 'lion-chain', label: 'Арыстан алқасы' }],
  earJewelry: [{ value: 'none', label: 'Сырғасыз' }, { value: 'diamond-studs', label: 'Гауһар сырғалар' }],
  background: [
    { value: 'midnight', label: 'Түнгі көк', color: '#25314B' }, { value: 'lavender', label: 'Күлгін әлем', color: '#665383' },
    { value: 'forest', label: 'Орман', color: '#305E57' }, { value: 'ocean', label: 'Мұхит', color: '#396A87' },
    { value: 'sunset', label: 'Күн батуы', color: '#9E686B' }, { value: 'sand', label: 'Алтын құм', color: '#9A8055' },
  ],
} as const;

export type AvatarPart = keyof typeof AVATAR_OPTIONS;
export type AvatarConfig = { version: 1 } & { [Part in AvatarPart]: (typeof AVATAR_OPTIONS)[Part][number]['value'] };
export const DEFAULT_AVATAR: AvatarConfig = { version: 1, character: 'personal', skin: 'peach', hair: 'sweep', hairColor: 'espresso', eyes: 'bright', mouth: 'smile', outfit: 'hoodie', outfitColor: 'mint', accessory: 'none', headwear: 'none', necklace: 'none', earJewelry: 'none', background: 'midnight' };
export const AVATAR_PARTS = Object.keys(AVATAR_OPTIONS) as AvatarPart[];
const OPTIONAL_PARTS: readonly AvatarPart[] = ['headwear', 'necklace', 'earJewelry', 'character'];

/** Only the finite, versioned choices below may reach the renderer. No URLs or markup. */
export function validateAvatar(value: unknown): AvatarConfig | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (data.version !== 1 || Object.keys(data).some(key => key !== 'version' && !AVATAR_PARTS.includes(key as AvatarPart))) return null;
  const result = { version: 1 } as AvatarConfig;
  for (const part of AVATAR_PARTS) {
    // Older v1 portraits remain personal and may omit the later accessory slots.
    const choice = !Object.prototype.hasOwnProperty.call(data, part) && OPTIONAL_PARTS.includes(part) ? DEFAULT_AVATAR[part] : data[part];
    if (!AVATAR_OPTIONS[part].some(option => option.value === choice)) return null;
    Object.assign(result, { [part]: choice });
  }
  return result;
}
export function normalizeAvatar(value: unknown): AvatarConfig { return validateAvatar(value) ?? { ...DEFAULT_AVATAR }; }
export function avatarColor(part: 'skin' | 'hairColor' | 'outfitColor' | 'background', value: string) {
  return AVATAR_OPTIONS[part].find(option => option.value === value)?.color ?? AVATAR_OPTIONS[part][0].color;
}
export function randomAvatar(): AvatarConfig {
  const result: Record<string, unknown> = { version: 1 };
  for (const part of AVATAR_PARTS) { const options = AVATAR_OPTIONS[part]; result[part] = part === 'character' ? 'personal' : options[Math.floor(Math.random() * options.length)].value; }
  return result as AvatarConfig;
}

/** Character selection overlays, rather than replaces, the saved personal portrait. */
export function selectAvatarPart(value: AvatarConfig, part: AvatarPart, next: string): AvatarConfig {
  return {
    ...value,
    ...(part !== 'character' && part !== 'background' ? { character: 'personal' } : {}),
    [part]: next,
    ...(part === 'outfit' && next === 'puffer' && !['puffer', 'iron-man', 'daemon-armor'].includes(value.outfit) ? { outfitColor: 'silver' } : {}),
  } as AvatarConfig;
}
