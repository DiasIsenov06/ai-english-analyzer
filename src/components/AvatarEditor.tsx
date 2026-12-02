'use client';

import { useId, useState, type CSSProperties, type KeyboardEvent } from 'react';
import Avatar from '@/components/Avatar';
import Icon from '@/components/Icon';
import { AVATAR_OPTIONS, DEFAULT_AVATAR, randomAvatar, selectAvatarPart as withChoice, type AvatarConfig, type AvatarPart } from '@/lib/avatar';

const sections = [
  { id: 'face', label: 'Бет', icon: 'user', parts: ['skin'] },
  { id: 'hair', label: 'Шаш', icon: 'spark', parts: ['hair', 'hairColor'] },
  { id: 'expression', label: 'Мимика', icon: 'star', parts: ['eyes', 'mouth'] },
  { id: 'outfit', label: 'Киім', icon: 'crown', parts: ['character', 'outfit', 'outfitColor'] },
  { id: 'accessory', label: 'Аксессуар', icon: 'globe', parts: ['headwear', 'accessory', 'necklace', 'earJewelry'] },
  { id: 'background', label: 'Фон', icon: 'target', parts: ['background'] },
] as const;
const partLabels: Record<AvatarPart, string> = { character: 'Дайын кейіпкер', skin: 'Тері түсі', hair: 'Шаш үлгісі', hairColor: 'Шаш түсі', eyes: 'Көз', mouth: 'Күлкі', outfit: 'Киім мен костюм', outfitColor: 'Киім түсі', accessory: 'Аксессуар', headwear: 'Бас киім', necklace: 'Алқа', earJewelry: 'Құлақ әшекейі', background: 'Фон түсі' };

export default function AvatarEditor({ value, onChange, disabled = false }: { value: AvatarConfig; onChange: (value: AvatarConfig) => void; disabled?: boolean }) {
  const [section, setSection] = useState<(typeof sections)[number]['id']>('face');
  const id = useId();
  const active = sections.find(item => item.id === section)!;
  const isCharacter = value.character !== 'personal';
  const isIronMan = !isCharacter && value.outfit === 'iron-man';
  const isDaemon = !isCharacter && value.outfit === 'daemon-armor';
  const fixedArmorColor = isCharacter || isIronMan || isDaemon;
  const characterName = AVATAR_OPTIONS.character.find(option => option.value === value.character)?.label;
  const select = (part: AvatarPart, next: string) => onChange(withChoice(value, part, next));
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % sections.length;
    else if (event.key === 'ArrowLeft') next = (index + sections.length - 1) % sections.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = sections.length - 1;
    else return;
    event.preventDefault(); setSection(sections[next].id);
    document.getElementById(id + '-tab-' + sections[next].id)?.focus();
  }
  return <div className="avatar-studio">
    <div className="avatar-stage"><div className="avatar-stage-heading"><span className="chip mint">{isCharacter ? characterName : 'Сенің кейіпкерің'}</span><span>Тікелей көрініс</span></div><Avatar value={value} label="Аватардың алдын ала көрінісі" /><div className="avatar-stage-actions"><button type="button" className="button ghost small" disabled={disabled} onClick={() => onChange(randomAvatar())}><Icon name="spark" size={17} />Кездейсоқ</button><button type="button" className="text-button" disabled={disabled} onClick={() => onChange({ ...DEFAULT_AVATAR })}>Бастапқы түр</button></div><p>{isCharacter ? 'Дайын кейіпкер тұтас қолданылады. Жеке бетің, шашың, киімің мен аксессуарларың сақтаулы. Фонды қалауыңша өзгерте аласың.' : isDaemon ? 'Қанатты дулыға мен сауыт бірге киіледі. Өз бетің мен көзілдірігің көрінеді. Дулыға жапқан шаш пен үйлеспейтін аксессуарлар басқа киімге ауысқанда қайта көрінеді.' : isIronMan ? 'Дулыға мен қызыл-алтын сауыт бірге киіледі. Бетің, шашың мен аксессуарларың сақталады: басқа киімге ауысқанда қайта көрінеді.' : 'Өзіңе ұқсайтын немесе қиялыңдағы кейіпкерді жаса.'}</p>{isCharacter && <button type="button" className="text-button" disabled={disabled} onClick={() => select('character', 'personal')}>Жеке аватарға оралу</button>}</div>
    <div className="avatar-controls"><div className="avatar-tabs" role="tablist" aria-label="Аватар бөліктері">{sections.map((item, index) => <button type="button" id={id + '-tab-' + item.id} key={item.id} role="tab" aria-selected={section === item.id} aria-controls={id + '-panel'} tabIndex={section === item.id ? 0 : -1} onKeyDown={event => onTabKey(event, index)} onClick={() => setSection(item.id)}><Icon name={item.icon} size={23} /><span>{item.label}</span></button>)}</div>
      <div className="avatar-options-panel" id={id + '-panel'} role="tabpanel" aria-labelledby={id + '-tab-' + section} tabIndex={0}>
        {isCharacter && !['outfit', 'background'].includes(section) && <p>Бұл — дайын кейіпкердің бейнесі. Жеке бөлшектерді өзгерту үшін «Жеке аватарға оралу» батырмасын бас.</p>}
        {active.parts.filter(part => !(fixedArmorColor && part === 'outfitColor')).map(part => <fieldset className="avatar-choice-group" key={part} disabled={disabled || (isCharacter && !['character', 'outfit', 'background'].includes(part))}><legend>{partLabels[part]}</legend><div className={'avatar-choice-grid ' + (['skin', 'hairColor', 'outfitColor', 'background'].includes(part) ? 'swatches' : 'portraits')}>
          {AVATAR_OPTIONS[part].map(option => {
            const color = 'color' in option ? option.color : null;
            const selected = value[part] === option.value && !(isCharacter && part === 'outfit');
            return <button key={option.value} type="button" className={'avatar-choice' + (selected ? ' selected' : '') + (color ? ' swatch-choice' : '')} aria-label={partLabels[part] + ': ' + option.label} aria-pressed={selected} title={option.label} onClick={() => select(part, option.value)}>
              {color ? <span className="avatar-swatch" style={{ '--swatch': color } as CSSProperties}>{selected && <Icon name="check" size={22} />}</span> : <><Avatar decorative value={withChoice(value, part, option.value)} /><span>{option.label}</span>{selected && <span className="avatar-choice-check"><Icon name="check" size={15} /></span>}</>}
            </button>;
          })}
        </div><p className="avatar-selected-label">{isCharacter && part !== 'character' && part !== 'background' ? 'Жеке аватарда сақтаулы: ' : 'Таңдалды: '}<strong>{AVATAR_OPTIONS[part].find(option => option.value === value[part])?.label}</strong></p></fieldset>)}
      </div>
    </div>
  </div>;
}
