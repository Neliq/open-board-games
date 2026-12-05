import type { GameOver, GameState, PlayerId, Table } from '@obg/engine';
import { distanceToGoal } from '@obg/components/boards/graph';
import { heightOf } from '@obg/components/stack';
import { START, boardOf } from './board';
import { FROG_COLORS, ids, type FrogColor } from './constants';
import { frogNode } from './movement';
import type { LilyLeapG } from './state';

/** The player whose secret zone holds the role of color `c`, else undefined. */
export function ownerOf(t: Table, c: FrogColor): PlayerId | undefined {
  for (const [zoneId, zone] of Object.entries(t.zones)) {
    if (zoneId.startsWith('secret:') && zone.entities.includes(ids.role(c))) {
      return zone.owner ?? zoneId.slice('secret:'.length);
    }
  }
  return undefined;
}

/** Every owned color mapped to its owner (read-only; works on plain state and Immer drafts). */
export function rolesOf(t: Table): Record<PlayerId, FrogColor> {
  const roles: Record<PlayerId, FrogColor> = {};
  for (const c of FROG_COLORS) {
    const o = ownerOf(t, c);
    if (o !== undefined) roles[o] = c;
  }
  return roles;
}

export function decideWinners(s: GameState<LilyLeapG>, mover: FrogColor): GameOver {
  const t = s.table;
  const inOrder = (ps: PlayerId[]) => s.ctx.players.filter((p) => ps.includes(p));

  const moverOwner = ownerOf(t, mover);
  if (moverOwner !== undefined) return { winners: [moverOwner], reason: 'mover' };

  const sunk = new Set(s.g.sunk);
  const isSunk = (n: string) => sunk.has(n);
  const owned = FROG_COLORS.flatMap((color) => {
    const owner = ownerOf(t, color);
    return owner === undefined ? [] : [{ color, owner, node: frogNode(t, color) }];
  });
  if (owned.length === 0) return { winners: [], reason: 'closest' };

  const dist = owned.map((f) => distanceToGoal(boardOf(s), f.node, isSunk));
  const min = Math.min(...dist);
  const cands = owned.filter((_, i) => dist[i] === min);
  const first = cands[0]!;

  if (cands.length === 1) return { winners: [first.owner], reason: 'closest' };
  if (cands.every((c) => c.node === first.node)) {
    if (first.node === START) return { winners: inOrder(cands.map((c) => c.owner)), reason: 'shared' };
    const top = cands.reduce((best, c) =>
      heightOf(t, ids.frog(c.color)) > heightOf(t, ids.frog(best.color)) ? c : best,
    );
    return { winners: [top.owner], reason: 'closest' };
  }
  return { winners: inOrder(cands.map((c) => c.owner)), reason: 'shared' };
}
