import type { HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import type { GameState, PlayerId } from '@obg/engine';
import { add } from '@obg/components/resources';
import { CARDS, cardKey, hasCharter } from './cards';
import { BANNER_POINTS, GRANARY_LIMIT, HOLD_LIMIT, PIECES, YIELD, ids, type Resource } from './constants';
import { BOARD } from './map';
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

/** Resources `p` may keep at the end of their turn (gold counts). */
export const holdLimit = (s: S, p: PlayerId): number => (hasCharter(s, p, 'granary') ? GRANARY_LIMIT : HOLD_LIMIT);

/**
 * What the current dice give: only the roller (the current player) collects. Every distinct number
 * counts once, per face-up tile showing it (the storm's tile is silent, except with a Storm Ward);
 * the roller's camps take 1, villages 2. A Timber Mill adds 1 timber once when the roll gave any.
 * Keyed by player, holding just the roller.
 */
export function production(s: S): Record<PlayerId, Bag<Resource>> {
  const roller = s.ctx.currentPlayer;
  const gain: Bag<Resource> = {};
  const faces = new Set(s.g.dice ?? []);
  for (const [corner, b] of Object.entries(s.g.buildings)) {
    if (b.owner !== roller) continue;
    for (const k of BOARD.corners[corner]!.hexes) {
      const tile = tileAt(s, k);
      if (!tile || !faces.has(tile.face)) continue;
      if (s.g.storm === k && !hasCharter(s, roller, 'stormWard')) continue;
      add(gain, { [YIELD[tile.kind]]: b.kind === 'village' ? 2 : 1 });
    }
  }
  if (gain.timber && hasCharter(s, roller, 'timberMill')) gain.timber++;
  return { [roller]: gain };
}

/** Why the storm cannot go to `hex` (null = off the map); null when it can. */
export function stormTargetProblem(s: S, hex: HexKey | null): string | null {
  if (hex === s.g.storm) return 'the storm is already there';
  if (hex !== null && !isFaceUp(s, hex)) return 'the storm needs a face-up tile';
  return null;
}

/** The guard every act move of the active player shares: a posted offer is settled first. */
export const openOfferProblem = (s: S): string | null => (s.g.offer ? 'settle the open offer first' : null);
