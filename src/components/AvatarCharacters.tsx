import type { ComponentType } from 'react';
import type { AvatarConfig } from '@/lib/avatar';
import AvatarSpiderMan, { SpiderManDefs } from './AvatarSpiderMan';
import AvatarDoctorStrange, { DoctorStrangeDefs } from './AvatarDoctorStrange';
import AvatarHeisenberg, { HeisenbergDefs } from './AvatarHeisenberg';

type CharacterProps = { id: string };
type SelectionProps = CharacterProps & { character: AvatarConfig['character'] };
// Each entry owns its entire portrait and palette; personal settings are never passed in.
const characters: Record<Exclude<AvatarConfig['character'], 'personal'>, {
  Portrait: ComponentType<CharacterProps>;
  Definitions: ComponentType<CharacterProps>;
}> = {
  spiderman_raimi_2002: { Portrait: AvatarSpiderMan, Definitions: SpiderManDefs },
  doctor_strange_2016: { Portrait: AvatarDoctorStrange, Definitions: DoctorStrangeDefs },
  heisenberg_classic: { Portrait: AvatarHeisenberg, Definitions: HeisenbergDefs },
};

export function AvatarCharacterDefs({ character, id }: SelectionProps) {
  if (character === 'personal') return null;
  const { Definitions } = characters[character];
  return <Definitions id={id} />;
}

export default function AvatarCharacter({ character, id }: SelectionProps) {
  if (character === 'personal') return null;
  const { Portrait } = characters[character];
  return <Portrait id={id} />;
}
