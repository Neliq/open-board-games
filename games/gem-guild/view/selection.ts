import type { GameState, MoveRequest } from '@obg/engine';
import {
  GEMS,
  GOLD,
  LEVELS,
  RESERVE_LIMIT,
  TAKE_TWO_MIN,
  TOKEN_LIMIT,
  TOKENS,
  bonusesOf,
  canAfford,
  ids,
  marketCards,
  nobleProps,
  type Gem,
  type GemGuildG,
  type Level,
  type Token,
  type TokenCounts,
} from '../src';
import { cardOf } from './layout';

/** What the player chose to do, before the end-of-turn choices (tokens to return, a noble). */
export type Action =
  | { move: 'takeGems'; gems: Gem[] }
  /** `card` is a market card id or `deck:<level>` for a blind reserve. */
  | { move: 'reserve'; card: string }
  | { move: 'buy'; card: string };

export type Selection =
  | { kind: 'idle' }
  /** Gems picked from the supply so far. */
  | { kind: 'gems'; gems: Gem[] }
  /** A market card, a deck (`deck:<level>`) or one of the player's reserved cards: buy or reserve it. */
  | { kind: 'card'; card: string }
  /** The action would leave more than ten tokens: `need` of them go back first. */
  | { kind: 'discard'; action: Action; need: number; returned: Token[] }
  /** Several nobles would visit: the player picks one. */
  | { kind: 'noble'; action: Action; returned: Token[]; options: string[] };

export const IDLE: Selection = { kind: 'idle' };

/** A step of the selection: the next selection and, once complete, the move to submit. */
export interface Step {
  sel: Selection;
  submit?: MoveRequest;
}

const DECK_PREFIX = 'deck:';

/** Gems left in the supply. */
function stocked(view: GameState<GemGuildG>): Gem[] {
  return GEMS.filter((g) => view.g.supply[g] > 0);
}

/** Whether `gems` is a whole take: three different gems (every colour left, if fewer remain) or two alike from a pile of four or more. */
export function isFullTake(view: GameState<GemGuildG>, gems: readonly Gem[]): boolean {
  const [a, b] = gems;
  if (gems.length === 2 && a === b) return view.g.supply[a!] >= TAKE_TWO_MIN;
  const left = stocked(view);
  return gems.length > 0 && new Set(gems).size === gems.length && gems.length === Math.min(3, left.length) && gems.every((g) => left.includes(g));
}

/**
 * Clicking a supply pile while picking gems. A new colour joins the pick (up to three); a lone
 * gem clicked again becomes a pair when its pile holds four or more, otherwise it drops out; a
 * pair clicked again is put back, and another colour starts a new pick. Empty piles do nothing.
 */
export function toggleGem(view: GameState<GemGuildG>, sel: Selection, gem: Gem): Selection {
  if (view.g.supply[gem] <= 0) return sel;
  const picked = sel.kind === 'gems' ? sel.gems : [];
  let next: Gem[];
  if (picked.length === 2 && picked[0] === picked[1]) next = picked[0] === gem ? [] : [gem];
  else if (picked.includes(gem)) next = picked.length === 1 && view.g.supply[gem] >= TAKE_TWO_MIN ? [gem, gem] : picked.filter((g) => g !== gem);
  else next = picked.length < 3 ? [...picked, gem] : picked;
  return next.length === 0 ? IDLE : { kind: 'gems', gems: next };
}

/** The level of a `deck:<level>` id, or null for anything else. */
export function deckLevel(card: string): Level | null {
  if (!card.startsWith(DECK_PREFIX)) return null;
  const l = Number(card.slice(DECK_PREFIX.length));
  return (LEVELS as readonly number[]).includes(l) ? (l as Level) : null;
}

/** What a clicked card (or deck) offers the player to move: buying it, reserving it, both or neither. */
export function cardOptions(view: GameState<GemGuildG>, card: string): { buy: boolean; reserve: boolean } {
  const p = view.ctx.currentPlayer;
  const reserved = view.table.zones[ids.reserve(p)]?.entities ?? [];
  const room = reserved.length < RESERVE_LIMIT;
  const level = deckLevel(card);
  if (level !== null) return { buy: false, reserve: room && (view.table.zones[ids.deck(level)]?.entities.length ?? 0) > 0 };
  const market = LEVELS.some((l) => marketCards(view, l).includes(card));
  // A reserved card the viewer cannot see (a `hidden:` placeholder) offers nothing.
  const own = reserved.includes(card) && cardOf(view, card) !== null;
  return { buy: (market || own) && canAfford(view, p, card), reserve: market && room };
}

/** Clicking a card or deck: its Buy / Reserve choice, or nothing when it offers neither. */
export function selectCard(view: GameState<GemGuildG>, card: string): Selection {
  const o = cardOptions(view, card);
  return o.buy || o.reserve ? { kind: 'card', card } : IDLE;
}

/** The tokens the player would hold after a take or a reserve, before returning any. */
export function tokensAfter(view: GameState<GemGuildG>, action: Action): TokenCounts {
  const t = { ...view.g.tokens[view.ctx.currentPlayer]! };
  if (action.move === 'takeGems') for (const g of action.gems) t[g]++;
  else if (action.move === 'reserve' && view.g.supply[GOLD] > 0) t[GOLD]++;
  return t;
}

/** How many tokens `action` forces back to the supply (a purchase only ever lowers the count). */
export function discardNeed(view: GameState<GemGuildG>, action: Action): number {
  if (action.move === 'buy') return 0;
  const t = tokensAfter(view, action);
  return Math.max(0, TOKENS.reduce((n, k) => n + t[k], 0) - TOKEN_LIMIT);
}

/** Face-up nobles whose needs the player meets after `action` (a purchase adds one bonus). */
export function noblesAfter(view: GameState<GemGuildG>, action: Action): string[] {
  const bonus = { ...bonusesOf(view, view.ctx.currentPlayer) };
  const bought = action.move === 'buy' ? cardOf(view, action.card) : null;
  if (bought) bonus[bought.bonus]++;
  return (view.table.zones[ids.NOBLES]?.entities ?? []).filter((id) => {
    const need = nobleProps(view, id).need;
    return GEMS.every((g) => bonus[g] >= (need[g] ?? 0));
  });
}

function request(action: Action, returned: readonly Token[], noble?: string): MoveRequest {
  const base = action.move === 'takeGems' ? { gems: [...action.gems] } : { card: action.card };
  return {
    move: action.move,
    payload: { ...base, ...(returned.length > 0 ? { discard: [...returned] } : {}), ...(noble ? { noble } : {}) },
  };
}

/** After picking an action (and returning tokens, if it took any): the next choice, or the move. */
export function proceed(view: GameState<GemGuildG>, action: Action, returned: readonly Token[] = []): Step {
  const need = discardNeed(view, action);
  if (returned.length !== need) return { sel: { kind: 'discard', action, need, returned: [...returned] } };
  const options = noblesAfter(view, action);
  if (options.length >= 2) return { sel: { kind: 'noble', action, returned: [...returned], options } };
  return { sel: IDLE, submit: request(action, returned) };
}

/** Clicking a token in the return chooser: one more of it goes back, or (`back`) one comes home again. */
export function toggleReturn(view: GameState<GemGuildG>, sel: Selection, t: Token, back = false): Selection {
  if (sel.kind !== 'discard') return sel;
  const i = sel.returned.lastIndexOf(t);
  if (back) return i < 0 ? sel : { ...sel, returned: sel.returned.filter((_, j) => j !== i) };
  const held = tokensAfter(view, sel.action)[t];
  const given = sel.returned.filter((x) => x === t).length;
  return sel.returned.length < sel.need && given < held ? { ...sel, returned: [...sel.returned, t] } : sel;
}

/** Picking the visiting noble completes the move. */
export function chooseNoble(sel: Selection, noble: string): MoveRequest | null {
  return sel.kind === 'noble' && sel.options.includes(noble) ? request(sel.action, sel.returned, noble) : null;
}

export interface SceneHighlights {
  /** Cards, nobles and decks (`deck:<level>`) by id. */
  ids: Set<string>;
  /** Supply piles (`supply:<token>`). */
  supply: Set<Token>;
  /** The current player's piles (`tokens:<token>`). */
  tokens: Set<Token>;
}

const isToken = (s: string): s is Token => (TOKENS as readonly string[]).includes(s);

/** Splits highlight ids into what the scene glows: `supply:<token>` and `tokens:<token>` piles, anything else by id. */
export function sceneHighlights(list: readonly string[] | undefined): SceneHighlights {
  const out: SceneHighlights = { ids: new Set(), supply: new Set(), tokens: new Set() };
  for (const id of list ?? []) {
    const [kind, rest = ''] = id.split(':', 2) as [string, string?];
    if (kind === 'supply' && isToken(rest)) out.supply.add(rest);
    else if (kind === 'tokens' && isToken(rest)) out.tokens.add(rest);
    else out.ids.add(id);
  }
  return out;
}
