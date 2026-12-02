import { useId } from 'react';
import { avatarColor, normalizeAvatar } from '@/lib/avatar';
import { DiamondStuds, LionChain, PufferBody, PufferHood, StreetShades, StreetwearDefs, UnionBeanie } from './AvatarStreetwear';
import AvatarIronMan, { IronManDefs } from './AvatarIronMan';
import { DaemonArmor, DaemonBack, DaemonDefs, DaemonHelmet } from './AvatarDaemon';
import AvatarCharacter, { AvatarCharacterDefs } from './AvatarCharacters';

/** Original layered portrait. Every shape is local SVG and every choice is allowlisted. */
export default function Avatar({ value, label = 'Менің аватарым', decorative = false, className = '' }: { value?: unknown; label?: string; decorative?: boolean; className?: string }) {
  const a = normalizeAvatar(value);
  const id = useId().replace(/:/g, '');
  const skin = avatarColor('skin', a.skin), hair = avatarColor('hairColor', a.hairColor), outfit = avatarColor('outfitColor', a.outfitColor), background = avatarColor('background', a.background);
  const hood = a.outfit === 'barys', space = a.outfit === 'astronaut', puffer = a.outfit === 'puffer';
  const readyCharacter = a.character !== 'personal';
  const ironMan = !readyCharacter && a.outfit === 'iron-man';
  const daemon = !readyCharacter && a.outfit === 'daemon-armor';
  const beanie = a.headwear === 'union-beanie' && !daemon, coveredHair = hood || puffer || beanie || daemon;
  const eye = (x: number, closed: boolean) => closed ? <path d={`M${x - 13} 164q13 -12 26 0`} fill="none" stroke="#2C2937" strokeWidth="7" strokeLinecap="round" /> : <g><ellipse cx={x} cy={164} rx="17" ry={a.eyes === 'calm' ? 19 : 24} fill="#FFFDF7" /><ellipse cx={x + 3} cy={167} rx="9" ry="13" fill="#303343" /><circle cx={x + 6} cy={160} r="3.5" fill="white" /></g>;
  return <svg className={'character-avatar ' + (daemon ? 'daemon-avatar ' : '') + (readyCharacter ? 'preset-avatar ' : '') + className} viewBox="0 0 320 360" role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined} focusable="false">
    <defs><clipPath id={id + 'clip'}><rect width="320" height="360" rx="48" /></clipPath><linearGradient id={id + 'bg'} x2="1" y2="1"><stop stopColor={background} /><stop offset="1" stopColor="#121927" /></linearGradient>{readyCharacter ? <AvatarCharacterDefs character={a.character} id={id} /> : <StreetwearDefs id={id} color={outfit} />}{ironMan && <IronManDefs id={id} />}{daemon && <><DaemonDefs id={id} /><clipPath id={id + 'daemonHair'}><path d="M68 190H104V277H68ZM216 190H252V277H216Z" /></clipPath></>}</defs>
    <g clipPath={'url(#' + id + 'clip)'}>
      <path fill={'url(#' + id + 'bg)'} d="M0 0h320v360H0z" /><circle cx="254" cy="69" r="87" fill="white" opacity=".04" /><circle cx="42" cy="300" r="125" fill={outfit} opacity=".08" />
      <path d="m43 76 4-11 4 11 11 4-11 4-4 11-4-11-11-4z" fill={outfit} opacity=".5" /><circle cx="267" cy="228" r="5" fill={outfit} opacity=".6" />
      {readyCharacter ? <AvatarCharacter character={a.character} id={id} /> : ironMan ? <AvatarIronMan id={id} /> : <>
      {daemon && <DaemonBack id={id} />}
      {!puffer && !beanie && !daemon && a.hair === 'bun' && <circle cx="161" cy="64" r="37" fill={hair} />}
      {!puffer && !beanie && ['long', 'bob'].includes(a.hair) && <path d={a.hair === 'long' ? 'M77 152Q62 77 115 65Q162 37 209 65Q257 80 245 170L263 292Q213 315 161 284Q101 315 57 288Z' : 'M77 155Q62 73 115 65Q162 37 209 65Q257 80 245 170L249 249Q205 275 160 244Q107 273 71 248Z'} fill={hair} clipPath={daemon ? 'url(#' + id + 'daemonHair)' : undefined} />}
      {space && <circle cx="160" cy="155" r="126" fill="#9FDCED" fillOpacity=".15" stroke="#D8F4F5" strokeWidth="9" />}
      {hood && <><circle cx="87" cy="77" r="37" fill="#CDD8E4" /><circle cx="87" cy="77" r="21" fill="#BCABC0" /><circle cx="233" cy="77" r="37" fill="#CDD8E4" /><circle cx="233" cy="77" r="21" fill="#BCABC0" /><path d="M65 172Q44 54 160 42Q276 54 255 172L258 266H62Z" fill="#DCE6EE" /></>}
      {puffer && <PufferHood id={id} />}
      <path d="M35 368v-39q0-67 85-85h80q85 18 85 85v39Z" fill={daemon ? '#0D1016' : space ? '#DBE9ED' : hood ? '#DAE4EB' : outfit} />
      <path d="M120 243q0 31 40 38q40-7 40-38v-30h-80Z" fill={skin} /><path d="M123 231q38 20 74 0v14q-37 22-74 0Z" fill="#2C2130" opacity=".13" />
      {puffer && <PufferBody id={id} />}
      {daemon && <DaemonArmor id={id} />}
      {a.outfit === 'hoodie' && <><path d="M110 245l50 35-37 30-39-51Z" fill="white" opacity=".3" /><path d="m210 245-50 35 37 30 39-51Z" fill="black" opacity=".1" /><path d="M130 302v31m60-31v31" stroke="#FFF9EF" strokeWidth="5" strokeLinecap="round" /><path d="M118 350q42-21 84 0" fill="none" stroke="#183F3C" strokeOpacity=".2" strokeWidth="4" /></>}
      {a.outfit === 'shirt' && <path d="M115 246q45 55 90 0" fill="none" stroke="#213449" strokeOpacity=".25" strokeWidth="12" />}
      {a.outfit === 'jacket' && <><path d="m125 246 35 35 35-35-16 114h-38Z" fill="#F3F1E9" /><path d="M118 250 97 290l33 6-11 29 25 35m58-110 21 40-33 6 11 29-25 35" fill="none" stroke="#17283A" strokeOpacity=".28" strokeWidth="5" /></>}
      {space && <><path d="M96 257q64 54 128 0" fill="none" stroke="#8AA8B8" strokeWidth="19" /><rect x="126" y="303" width="68" height="47" rx="13" fill={outfit} /><circle cx="145" cy="322" r="6" fill="#FFF7DB" /><path d="M162 317h17m-17 13h17" stroke="#315466" strokeWidth="4" strokeLinecap="round" /><path d="M49 306h30v54H44m227-54h-30v54h35" fill={outfit} /></>}
      {hood && <><path d="M107 263q52 55 106 0l-19 96h-68Z" fill="#F8F9F4" /><path d="M82 298q17-9 18 7t-18 5m147-9q-17-9-18 7t18 5M59 337q17-9 18 7t-18 5m199-9q-17-9-18 7t18 5" fill="none" stroke="#72788A" strokeWidth="8" strokeLinecap="round" /><path d="m120 263 40 21 40-21-15 47-25-16-25 16Z" fill={outfit} /></>}
      <ellipse cx="82" cy="173" rx="17" ry="25" fill={skin} /><ellipse cx="238" cy="173" rx="17" ry="25" fill={skin} />
      <path d="M84 141q0-64 76-66q76 2 76 66v42q-5 64-76 74q-71-10-76-74Z" fill={skin} />
      <path d="M86 170q-10-12-12 0m160 0q10-12 12 0" fill="none" stroke="#703E3D" strokeOpacity=".23" strokeWidth="4" strokeLinecap="round" />
      {!coveredHair && a.hair === 'sweep' && <path d="M77 157q-22-68 38-86q17-41 69-20q62-11 61 55q20 32-5 65l-16-47q-26-4-44-30q-29 47-85 40l-8 34Z" fill={hair} />}
      {!coveredHair && a.hair === 'crop' && <path d="M78 151q-15-58 39-82q56-25 103 10q34 22 20 79l-18-49q-12 6-27-9q-18 17-35 3q-24 20-53 8l-15 49Z" fill={hair} />}
      {!coveredHair && a.hair === 'curls' && <g fill={hair}>{[[82,119,26],[90,87,29],[124,69,30],[164,61,32],[203,74,31],[230,98,29],[236,131,23]].map(([cx,cy,r]) => <circle key={cx} cx={cx} cy={cy} r={r} />)}</g>}
      {!coveredHair && ['bob', 'long', 'bun'].includes(a.hair) && <path d="M76 147q-9-75 79-83q92 0 91 89l-20-30q-42 4-67-33q-23 43-65 43l-12 34Z" fill={hair} />}
      {!coveredHair && a.hair !== 'none' && a.hair !== 'curls' && <path d="M107 95q31-28 65-20" fill="none" stroke="white" strokeOpacity=".12" strokeWidth="8" strokeLinecap="round" />}
      {hood && <><path d="M76 142q1-78 84-80q83 2 84 80l-26-27q-20-18-58-19q-38 1-58 19Z" fill="#F2F6F7" /><path d="M125 68q-12 8 0 16q12-8 0-16Zm70 2q-12 8 0 16q12-8 0-16Z" fill="#777D90" /><path d="M155 68h10m-62 37 10-6m104 0 10 6" stroke="#777D90" strokeWidth="8" strokeLinecap="round" /></>}
      {beanie && <UnionBeanie id={id} />}
      <path d="M104 135q13-7 28-1m56 0q15-6 28 1" fill="none" stroke={hair} strokeWidth="6" strokeLinecap="round" />
      {eye(121, a.eyes === 'happy')}{eye(199, a.eyes === 'happy' || a.eyes === 'wink')}
      <path d="m159 173-7 20q8 8 17 0" fill="#B66A53" fillOpacity=".35" />
      <ellipse cx="108" cy="198" rx="15" ry="7" fill="#E17978" opacity=".22" /><ellipse cx="212" cy="198" rx="15" ry="7" fill="#E17978" opacity=".22" />
      {a.mouth === 'smile' && <path d="M135 213q25 24 50 0" fill="none" stroke="#A96352" strokeWidth="7" strokeLinecap="round" />}
      {a.mouth === 'grin' && <><path d="M132 210h56q-2 28-28 28t-28-28Z" fill="#6C3540" /><path d="M136 210h48v11h-48Z" fill="#FFF9EF" /><path d="M145 234q15-11 30 0" fill="#E69093" /></>}
      {a.mouth === 'soft' && <path d="M144 216q16 6 32-1" fill="none" stroke="#A96352" strokeWidth="6" strokeLinecap="round" />}
      {a.mouth === 'surprised' && <ellipse cx="160" cy="220" rx="10" ry="14" fill="#7A3C46" />}
      {daemon && <DaemonHelmet id={id} />}
      <g transform={daemon ? 'translate(160 166) scale(.88) translate(-160 -166)' : undefined}>
      {a.accessory === 'round' && <g fill="none" stroke="#334354" strokeWidth="6"><circle cx="120" cy="166" r="29" /><circle cx="200" cy="166" r="29" /><path d="M149 164q11-9 22 0m-80-3-12-5m150 5 12-5" /></g>}
      {a.accessory === 'square' && <g stroke="#343B49" strokeWidth="7" strokeLinejoin="round"><path d="M88 147h62v28q-4 19-31 17t-29-18Z" fill="#303849" /><path d="M170 147h62l-2 27q-2 17-29 18t-31-17Z" fill="#303849" /><path d="M150 157h20m-82-6-10-5m154 5 10-5" fill="none" /><path d="m101 176 19-19m64 19 19-19" stroke="#99B8C9" strokeOpacity=".25" strokeWidth="8" /></g>}
      {a.accessory === 'street-shades' && <StreetShades id={id} />}
      </g>
      {!daemon && a.accessory === 'headphones' && <><path d="M66 166V145q0-91 94-91t94 91v21" fill="none" stroke="#282D42" strokeWidth="17" /><path d="M70 137q5-78 90-78t90 78" fill="none" stroke={outfit} strokeWidth="7" /><rect x="57" y="151" width="27" height="59" rx="13" fill={outfit} /><rect x="236" y="151" width="27" height="59" rx="13" fill={outfit} /></>}
      {!daemon && a.accessory === 'earrings' && a.earJewelry !== 'diamond-studs' && <g fill="#F5D67B" stroke="#BB9953" strokeWidth="2"><circle cx="80" cy="202" r="8" /><circle cx="240" cy="202" r="8" /></g>}
      {!daemon && a.earJewelry === 'diamond-studs' && <DiamondStuds id={id} />}
      {!daemon && a.necklace === 'lion-chain' && <LionChain id={id} />}
      {space && <path d="M75 111q20-45 62-54" fill="none" stroke="white" strokeOpacity=".3" strokeWidth="10" strokeLinecap="round" />}
      </>}
    </g>
  </svg>;
}
