import type { GameOver, GameState, MoveApi, PlayerId } from '@obg/engine';
import { canPlace, cellsOf, placementProblem, placements, scoreOf } from './queries';
import type { PlacePayload, TesseraG } from './state';

type S = GameState<TesseraG>;

export type TesseraMoves = { place: PlacePayload };

export const isPlaceLegal = (s: S, p: PlayerId, pl: PlacePayload): true | string => placementProblem(s.g, p, pl);

export const enumeratePlace = (s: S, p: PlayerId): PlacePayload[] => placements(s.g, p);

/** Most points wins; a tie is shared. */
export function decideWinners(s: S): GameOver {
  const score = (p: PlayerId) => scoreOf(s.g, p);
  const top = Math.max(...s.ctx.players.map(score));
  const winners = s.ctx.players.filter((p) => score(p) === top);
  return { winners, reason: winners.length === 1 ? 'points' : 'shared' };
}

/**
 * Hands the turn to the next seat that can still set a tile, the mover included last. Seats that
 * cannot are out for good (the board only fills up), so they are marked and skipped. When nobody
 * can set a tile the game ends.
 *
 * The engine's turn order only sees `ctx`, so the move advances the turn itself.
 */
function advance(draft: S, api: MoveApi<PlacePayload>): void {
  const { players } = draft.ctx;
  const from = players.indexOf(api.player);
  for (let i = 1; i <= players.length; i++) {
    const q = players[(from + i) % players.length]!;
    if (draft.g.out.includes(q)) continue;
    if (canPlace(draft.g, q)) {
      draft.ctx.currentPlayer = q;
      draft.ctx.turn++;
      api.emit({ type: 'TurnEnded', player: api.player });
      return;
    }
    draft.g.out.push(q);
    api.emit({ type: 'PlayerOut', player: q, finished: draft.g.hand[q]!.length === 0 });
  }
  const over = decideWinners(draft);
  api.emit({ type: 'GameWon', winners: over.winners, reason: over.reason });
  api.endGame(over);
}

export function applyPlace(draft: S, api: MoveApi<PlacePayload>): void {
  const { g } = draft;
  const p = api.player;
  const cells = cellsOf(api.payload);
  for (const [x, y] of cells) g.board[y * g.size + x] = p;
  const hand = g.hand[p]!;
  hand.splice(hand.indexOf(api.payload.piece), 1);
  api.emit({ type: 'TilePlaced', player: p, ...api.payload, cells: cells.map(([x, y]) => [x, y]) });
  advance(draft, api);
}
