import { moveEntities } from '@obg/engine';
import type { GameOver, GameState, MoveApi, PlayerId } from '@obg/engine';
import { TOKEN_LIMIT, TOKENS, WIN_POINTS, ids, type Token } from './constants';
import { inZone, prestigeOf, qualifyingNobles, tokenTotal, tokensOf } from './queries';
import type { GemGuildG, TokenCounts } from './state';

type S = GameState<GemGuildG>;

/** The end-of-turn part of a payload: tokens returned down to 10, and the noble chosen to visit. */
export type TurnEnd = { discard?: Token[]; noble?: string };

/** `held` plus `gained` (a fresh object). */
export function plus(held: TokenCounts, gained: readonly Token[]): TokenCounts {
  const out = { ...held };
  for (const t of gained) out[t]++;
  return out;
}

/** `discard` must be exactly the tokens above 10 in `held` (nothing when within the limit). */
export function checkDiscard(held: TokenCounts, discard: readonly Token[] = []): true | string {
  const excess = Math.max(0, tokenTotal(held) - TOKEN_LIMIT);
  if (discard.length !== excess) {
    return excess === 0 ? 'no tokens to return' : `return exactly ${excess} token${excess === 1 ? '' : 's'}`;
  }
  const left = { ...held };
  for (const t of discard) if (--left[t] < 0) return `not enough ${t} tokens to return`;
  return true;
}

/** A noble must be named when several qualify, and a named noble must be one of them. */
export function checkNoble(qualifying: readonly string[], noble: string | undefined): true | string {
  if (noble === undefined) return qualifying.length > 1 ? 'choose which noble visits' : true;
  return qualifying.includes(noble) ? true : 'that noble cannot visit';
}

/** Every multiset of `k` tokens out of `held`, each in TOKENS order. */
function multisets(held: TokenCounts, k: number, from = 0): Token[][] {
  if (k === 0) return [[]];
  const t = TOKENS[from];
  if (t === undefined) return [];
  const out: Token[][] = [];
  for (let n = Math.min(k, held[t]); n >= 0; n--) {
    for (const rest of multisets(held, k - n, from + 1)) out.push([...Array<Token>(n).fill(t), ...rest]);
  }
  return out;
}

/** Every legal end of turn for a player who will hold `held` and qualify for `qualifying`. */
export function turnEnds(held: TokenCounts, qualifying: readonly string[]): TurnEnd[] {
  const excess = tokenTotal(held) - TOKEN_LIMIT;
  const discards: TurnEnd[] = excess > 0 ? multisets(held, excess).map((discard) => ({ discard })) : [{}];
  if (qualifying.length < 2) return discards;
  return discards.flatMap((d) => qualifying.map((noble) => ({ ...d, noble })));
}

/** Most prestige wins; a tie goes to the fewest bought cards; a tie on both is shared. */
export function decideWinners(s: S): GameOver {
  const { players } = s.ctx;
  const best = (ps: PlayerId[], score: (p: PlayerId) => number) => {
    const top = Math.max(...ps.map(score));
    return ps.filter((p) => score(p) === top);
  };
  const leaders = best(players, (p) => prestigeOf(s, p));
  if (leaders.length === 1) return { winners: leaders, reason: 'points' };
  const fewest = best(leaders, (p) => -inZone(s, ids.tableau(p)).length);
  return { winners: fewest, reason: fewest.length === 1 ? 'fewest-cards' : 'shared' };
}

/**
 * Ends the mover's turn: returns the discarded tokens, welcomes one qualifying noble (the chosen
 * one, else the first), starts the last round at 15 prestige, and ends the game after the last seat.
 */
export function finishTurn(draft: S, api: MoveApi<TurnEnd>): void {
  const p = api.player;
  const { discard = [], noble } = api.payload;
  if (discard.length > 0) {
    const held = tokensOf(draft, p);
    for (const t of discard) {
      held[t]--;
      draft.g.supply[t]++;
    }
    api.emit({ type: 'TokensReturned', player: p, tokens: [...discard] });
  }

  const visitor = noble ?? qualifyingNobles(draft, p)[0];
  if (visitor !== undefined) {
    moveEntities(draft.table, [visitor], ids.noblesOf(p));
    api.emit({ type: 'NobleVisited', player: p, noble: visitor });
  }

  if (!draft.g.lastRound && prestigeOf(draft, p) >= WIN_POINTS) {
    draft.g.lastRound = true;
    api.emit({ type: 'LastRound', player: p });
  }

  const { players } = draft.ctx;
  if (draft.g.lastRound && p === players[players.length - 1]) {
    const over = decideWinners(draft);
    api.emit({ type: 'GameWon', winners: over.winners, reason: over.reason });
    api.endGame(over);
    return;
  }
  api.endTurn();
}
