import type { HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import type { GameState, PlayerId } from '@obg/engine';
import { CARDS, cardKey } from './cards';
import { BANNER_POINTS, PIECES, ids, type Resource } from './constants';
import type { CloudwrightsG, TileProps } from './state';

type S = GameState<CloudwrightsG>;

// Read-only queries; they work on plain states, Immer drafts and player views alike.

/** The face-up tile at `k`; null when it is face down or `k` is not on the map. */
export function tileAt(s: S, k: HexKey): TileProps | null {
  const id = s.table.zones[ids.island(k)]?.entities[0];
  const e = id === undefined ? undefined : s.table.entities[id];
  return e?.type === 'tile' ? (e.props as unknown as TileProps) : null;
}

export const isFaceUp = (s: S, k: HexKey): boolean => tileAt(s, k) !== null;

export function pointsOf(s: S, p: PlayerId): number {
  let n = 0;
  for (const b of Object.values(s.g.buildings)) if (b.owner === p) n += b.kind === 'village' ? 2 : 1;
  for (const id of s.table.zones[ids.cards(p)]?.entities ?? []) {
    const key = cardKey(s, id);
    if (key) n += CARDS[key].points ?? 0;
  }
  if (s.g.banner === p) n += BANNER_POINTS;
  return n;
}

/** Pieces still in `p`'s supply. */
export function piecesLeft(s: S, p: PlayerId): { bridge: number; camp: number; village: number } {
  const left = { ...PIECES };
  for (const b of Object.values(s.g.buildings)) if (b.owner === p) left[b.kind]--;
  for (const owner of Object.values(s.g.bridges)) if (owner === p) left.bridge--;
  return left;
}

export const handOf = (s: S, p: PlayerId): Bag<Resource> => s.g.hands[p] ?? {};
