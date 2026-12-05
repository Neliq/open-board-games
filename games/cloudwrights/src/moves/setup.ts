import { hexKey, type CornerId, type EdgeId } from '@obg/components/boards/hex';
import { add, type Bag } from '@obg/components/resources';
import type { GameState, MoveApi, PlayerId, TurnOrder } from '@obg/engine';
import { YIELD, type Resource } from '../constants';
import { ARCHIPELAGO, BOARD } from '../map';
import { tileAt } from '../queries';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
export interface PlacePayload {
  corner: CornerId;
  edge: EdgeId;
}

const CORE = new Set(ARCHIPELAGO.core.map(hexKey));

/** An opening camp and the bridge touching it. */
export function isPlaceLegal(s: S, _p: PlayerId, pl: PlacePayload): true | string {
  const c = BOARD.corners[pl.corner];
  if (!c) return `unknown corner: ${pl.corner}`;
  if (!c.hexes.some((k) => CORE.has(k))) return 'an opening camp must touch a core island';
  if (s.g.buildings[pl.corner]) return 'that corner is taken';
  if (c.adjacent.some((a) => s.g.buildings[a])) return 'a building is next to that corner';
  if (!c.edges.includes(pl.edge)) return 'the bridge must touch the new camp';
  if (s.g.bridges[pl.edge]) return 'that edge already has a bridge';
  return true;
}

export function enumeratePlace(s: S, p: PlayerId): PlacePayload[] {
  return Object.entries(BOARD.corners).flatMap(([corner, c]) =>
    c.edges.map((edge) => ({ corner, edge })).filter((pl) => isPlaceLegal(s, p, pl) === true),
  );
}

/**
 * Places the camp and bridge. Opening bridges never flip tiles. The second camp collects 1 of each
 * face-up neighbouring tile's resource. After everyone's second camp the first roll is due.
 */
export function applyPlace(d: S, api: MoveApi<PlacePayload>): void {
  const { player, payload } = api;
  const second = Object.values(d.g.buildings).some((b) => b.owner === player);
  d.g.buildings[payload.corner] = { owner: player, kind: 'camp' };
  d.g.bridges[payload.edge] = player;
  const gained: Bag<Resource> = {};
  if (second) {
    for (const k of BOARD.corners[payload.corner]!.hexes) {
      const tile = tileAt(d, k);
      if (tile) add(gained, { [YIELD[tile.kind]]: 1 });
    }
    add((d.g.hands[player] ??= {}), gained);
  }
  api.emit({ type: 'Placed', player, corner: payload.corner, edge: payload.edge, gained });
  if (Object.keys(d.g.buildings).length === 2 * d.ctx.players.length) api.setPhase('roll');
  api.endTurn();
}

/**
 * Opening snake: seats forward, then the last seat goes again and the order runs back to the
 * first seat, who places twice and then takes the first roll; after that, clockwise.
 */
export const snakeOrder: TurnOrder = {
  first: (players, rng) => rng.pick(players),
  next: (ctx) => {
    const n = ctx.players.length;
    const t = ctx.turn;
    const i = ctx.players.indexOf(ctx.currentPlayer);
    const step = t === n || t === 2 * n ? 0 : n < t && t < 2 * n ? -1 : 1;
    return ctx.players[(i + step + n) % n]!;
  },
};
