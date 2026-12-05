import { addEntity, addZone, createTable } from '@obg/engine';
import type { PlayerId, Rng, Table } from '@obg/engine';
import { rollDice } from '@obg/components/dice';
import { assignRoles } from '@obg/components/hidden-role';
import { boardFor } from './board';
import { DIE_FACES, FROG_COLORS, ids, type FrogColor } from './constants';
import type { LilyLeapG } from './state';

export function setupLilyLeap(a: { players: PlayerId[]; rng: Rng; map?: string }): { table: Table; g: LilyLeapG } {
  const board = boardFor(a.map);
  const t = createTable();
  addZone(t, { id: ids.BANK, ordered: false, visibility: 'public' });
  for (const id of Object.keys(board.nodes)) {
    if (id === board.start) continue;
    addZone(t, { id: ids.pad(id), ordered: true, visibility: 'public' });
  }
  addZone(t, { id: ids.POOL, ordered: false, visibility: 'public' });
  addZone(t, { id: ids.USED, ordered: false, visibility: 'public' });
  for (const p of a.players) {
    addZone(t, { id: ids.secret(p), ordered: false, visibility: 'owner', owner: p });
  }
  addZone(t, { id: ids.UNUSED_ROLES, ordered: false, visibility: 'hidden' });

  for (const color of FROG_COLORS) {
    addEntity(t, { id: ids.frog(color), type: 'frog', props: { color } }, ids.BANK);
    addEntity(
      t,
      { id: ids.die(color), type: 'die', props: { color, faces: [...DIE_FACES], faceIndex: 0 } },
      ids.POOL,
    );
  }
  rollDice(t, FROG_COLORS.map(ids.die), a.rng);

  const roles = assignRoles(a.players, FROG_COLORS, a.rng);
  const ownerOf = new Map<FrogColor, PlayerId>(Object.entries(roles).map(([p, c]) => [c, p]));
  for (const color of FROG_COLORS) {
    const owner = ownerOf.get(color);
    const zone = owner === undefined ? ids.UNUSED_ROLES : ids.secret(owner);
    addEntity(t, { id: ids.role(color), type: 'role', props: { color } }, zone);
  }

  return { table: t, g: { landings: {}, sunk: [] } };
}
