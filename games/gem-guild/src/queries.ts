import { EngineError, type GameState, type PlayerId } from '@obg/engine';
import { GEMS, GOLD, LEVELS, MARKET_SIZE, ids, type Gem, type Level, type Token } from './constants';
import type { CardProps, GemCost, GemGuildG, NobleProps, TokenCounts } from './state';

type S = GameState<GemGuildG>;

// Read-only queries; they work on plain states, Immer drafts and player views alike.

function propsOf<P>(s: S, id: string, type: 'card' | 'noble'): P {
  const e = s.table.entities[id];
  if (e?.type !== type) throw new EngineError(`Unknown ${type}: ${id}`);
  return e.props as P;
}

export const cardProps = (s: S, id: string): CardProps => propsOf(s, id, 'card');
export const nobleProps = (s: S, id: string): NobleProps => propsOf(s, id, 'noble');

/** Entity ids in a zone (empty for an unknown zone). */
export const inZone = (s: S, zone: string): readonly string[] => s.table.zones[zone]?.entities ?? [];

export function tokensOf(s: S, p: PlayerId): TokenCounts {
  const t = s.g.tokens[p];
  if (!t) throw new EngineError(`Unknown player: ${p}`);
  return t;
}

/** Tokens in a counter, gold included. */
export const tokenTotal = (t: TokenCounts): number => GEMS.reduce((n, g) => n + t[g], t[GOLD]);

export const tokenCount = (s: S, p: PlayerId): number => tokenTotal(tokensOf(s, p));

export function bonusesOf(s: S, p: PlayerId): Record<Gem, number> {
  const b = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const id of inZone(s, ids.tableau(p))) b[cardProps(s, id).bonus]++;
  return b;
}

export function prestigeOf(s: S, p: PlayerId): number {
  let n = 0;
  for (const id of inZone(s, ids.tableau(p))) n += cardProps(s, id).points;
  for (const id of inZone(s, ids.noblesOf(p))) n += nobleProps(s, id).points;
  return n;
}

/** What `cost` still asks for once `bonuses` are taken off (zeros left out). */
export function owed(cost: GemCost, bonuses: Record<Gem, number>): GemCost {
  const out: GemCost = {};
  for (const g of GEMS) {
    const n = (cost[g] ?? 0) - bonuses[g];
    if (n > 0) out[g] = n;
  }
  return out;
}

/** The part of a card's cost `p`'s bonuses do not cover: what is still to pay in tokens. */
export function costAfterBonuses(s: S, p: PlayerId, card: string | CardProps): GemCost {
  return owed((typeof card === 'string' ? cardProps(s, card) : card).cost, bonusesOf(s, p));
}

/** The tokens `p` hands over to buy `card`: matching gems first, gold for any shortfall. */
export function paymentFor(s: S, p: PlayerId, card: string): Partial<Record<Token, number>> {
  const due = costAfterBonuses(s, p, card);
  const held = tokensOf(s, p);
  const paid: Partial<Record<Token, number>> = {};
  let gold = 0;
  for (const g of GEMS) {
    const n = due[g] ?? 0;
    const own = Math.min(n, held[g]);
    if (own > 0) paid[g] = own;
    gold += n - own;
  }
  if (gold > 0) paid[GOLD] = gold;
  return paid;
}

export function canAfford(s: S, p: PlayerId, cardId: string): boolean {
  return (paymentFor(s, p, cardId)[GOLD] ?? 0) <= tokensOf(s, p)[GOLD];
}

/** Face-up nobles whose needs `bonuses` meet. */
export function noblesMet(s: S, bonuses: Record<Gem, number>): string[] {
  return inZone(s, ids.NOBLES).filter((id) => {
    const need = nobleProps(s, id).need;
    return GEMS.every((g) => bonuses[g] >= (need[g] ?? 0));
  });
}

/** Face-up nobles `p`'s bonuses qualify for right now. */
export function qualifyingNobles(s: S, p: PlayerId): string[] {
  return noblesMet(s, bonusesOf(s, p));
}

/** The face-up cards of a level per slot; null where the slot is empty. */
export function marketCards(s: S, level: Level): (string | null)[] {
  return Array.from({ length: MARKET_SIZE }, (_, i) => inZone(s, ids.slot(level, i))[0] ?? null);
}

/** Where a face-up card lies, if it is face up. */
export function marketSlotOf(s: S, card: string): { level: Level; slot: number } | undefined {
  for (const level of LEVELS) {
    const slot = marketCards(s, level).indexOf(card);
    if (slot >= 0) return { level, slot };
  }
  return undefined;
}
