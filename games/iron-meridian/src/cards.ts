import { EngineError, moveEntities } from '@obg/engine';
import type { GameEvent, GameState, PlayerId, Rng, Table } from '@obg/engine';
import { COLORS, MARKET_SIZE, MARKET_WILD_LIMIT, WILD, ids, type CardColor, type Color } from './constants';
import type { CardProps, IronMeridianG } from './state';

type S = GameState<IronMeridianG>;
type Emit = (e: GameEvent) => void;

// Card helpers on the bare table, so setup can use them too.

export const colorOf = (t: Table, card: string): CardColor => {
  const e = t.entities[card];
  if (e?.type !== 'card') throw new EngineError(`Unknown card: ${card}`);
  return (e.props as unknown as CardProps).color;
};

/** The card in a market slot, if any. */
export const slotCard = (t: Table, i: number): string | undefined => t.zones[ids.slot(i)]?.entities[0];

/**
 * The top card of the deck, shuffling the discard pile into a new deck first when the deck is
 * empty; undefined when both are empty.
 */
export function topCard(t: Table, rng: Rng, emit: Emit): string | undefined {
  const deck = t.zones[ids.DECK]!;
  if (deck.entities.length === 0) {
    const discard = t.zones[ids.DISCARD]!.entities;
    if (discard.length === 0) return undefined;
    deck.entities = rng.shuffle(discard);
    t.zones[ids.DISCARD]!.entities = [];
    emit({ type: 'DeckReshuffled', cards: deck.entities.length });
  }
  return deck.entities.at(-1);
}

/** Deals a card into an empty slot (it stays empty when no card is left). */
function dealSlot(t: Table, i: number, rng: Rng, emit: Emit): void {
  const card = topCard(t, rng, emit);
  if (card === undefined) return;
  moveEntities(t, [card], ids.slot(i));
  emit({ type: 'CardDealt', slot: i, color: colorOf(t, card) });
}

const faceUpWilds = (t: Table): number =>
  Array.from({ length: MARKET_SIZE }, (_, i) => slotCard(t, i)).filter((c) => c !== undefined && colorOf(t, c) === WILD).length;

/**
 * Three or more engines face up: all five cards go to the discard pile and five new ones are dealt.
 * shortcut: gives up after 5 sweeps in a row, for a deck too small to ever settle.
 */
export function sweepMarket(t: Table, rng: Rng, emit: Emit): void {
  for (let n = 0; n < 5 && faceUpWilds(t) >= MARKET_WILD_LIMIT; n++) {
    for (let i = 0; i < MARKET_SIZE; i++) moveEntities(t, [slotCard(t, i)!].filter(Boolean), ids.DISCARD);
    emit({ type: 'MarketSwept' });
    for (let i = 0; i < MARKET_SIZE; i++) dealSlot(t, i, rng, emit);
  }
}

/** Refills an emptied slot, then sweeps the market if it now shows three engines. */
export function refillSlot(t: Table, i: number, rng: Rng, emit: Emit): void {
  dealSlot(t, i, rng, emit);
  sweepMarket(t, rng, emit);
}

/** Cards of each colour (and engines) in a player's hand. */
export function handCounts(s: S, p: PlayerId): Record<CardColor, number> {
  const out = Object.fromEntries([...COLORS, WILD].map((c) => [c, 0])) as Record<CardColor, number>;
  for (const id of s.table.zones[ids.hand(p)]?.entities ?? []) {
    const e = s.table.entities[id];
    if (e?.type === 'card') out[(e.props as unknown as CardProps).color]++;
  }
  return out;
}

/** Moves `n` cards of `color` (null: none) plus `wilds` engines from a hand to `to`; returns their ids. */
export function takeFromHand(s: S, p: PlayerId, color: Color | null, n: number, wilds: number, to: string): string[] {
  const hand = s.table.zones[ids.hand(p)]!.entities;
  const pick = (c: CardColor, k: number) => hand.filter((id) => colorOf(s.table, id) === c).slice(0, k);
  const cards = [...(color && n > 0 ? pick(color, n) : []), ...pick(WILD, wilds)];
  if (cards.length !== n + wilds) throw new EngineError('not enough cards in hand');
  moveEntities(s.table, cards, to);
  return cards;
}

/** Whether a card can still be drawn blind (from the deck, or a reshuffled discard pile). */
export const canDrawBlind = (s: S): boolean =>
  (s.table.zones[ids.DECK]?.entities.length ?? 0) + (s.table.zones[ids.DISCARD]?.entities.length ?? 0) > 0;
