import { moveEntities } from '@obg/engine';
import type { GameEvent, GameState, MoveApi, PlayerId } from '@obg/engine';
import { GEMS, GOLD, LEVELS, RESERVE_LIMIT, TAKE_TWO_MIN, ids, type Gem, type Level, type Token } from './constants';
import {
  bonusesOf,
  canAfford,
  cardProps,
  inZone,
  marketCards,
  marketSlotOf,
  noblesMet,
  paymentFor,
  qualifyingNobles,
  tokensOf,
} from './queries';
import type { GemGuildG } from './state';
import { checkDiscard, checkNoble, finishTurn, plus, turnEnds, type TurnEnd } from './turn';

type S = GameState<GemGuildG>;

/** 1–3 different gems, or exactly two of one colour. */
export type TakeGemsPayload = { gems: Gem[] } & TurnEnd;
/** A face-up card id, or `deck:<level>` to reserve the top card of a deck unseen. */
export type ReservePayload = { card: string } & TurnEnd;
/** A face-up card id or one of the mover's reserved card ids. */
export type BuyPayload = { card: string; noble?: string };
export type PassPayload = Record<string, never>;
export type GemGuildMoves = {
  takeGems: TakeGemsPayload;
  reserve: ReservePayload;
  buy: BuyPayload;
  pass: PassPayload;
};

/** Every k-combination of `items`, in order. */
function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) => combinations(items.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}

// ── take gems ────────────────────────────────────────────────────────────────

export function isTakeGemsLegal(s: S, p: PlayerId, { gems, ...end }: TakeGemsPayload): true | string {
  const supply = s.g.supply;
  const first = gems[0];
  if (first === undefined) return 'take 1 to 3 gems';
  if (gems.length === 2 && gems[1] === first) {
    if (supply[first] < TAKE_TWO_MIN) return `two of a colour need ${TAKE_TWO_MIN} in its pile`;
  } else {
    if (new Set(gems).size !== gems.length) return 'take different colours, or exactly two of one';
    if (gems.some((g) => supply[g] === 0)) return 'that pile is empty';
    const open = GEMS.filter((g) => supply[g] > 0).length;
    if (gems.length !== Math.min(3, open)) {
      return open >= 3 ? 'take three different colours' : 'take one of every colour left';
    }
  }
  const ok = checkDiscard(plus(tokensOf(s, p), gems), end.discard);
  return ok === true ? checkNoble(qualifyingNobles(s, p), end.noble) : ok;
}

export function enumerateTakeGems(s: S, p: PlayerId): TakeGemsPayload[] {
  const supply = s.g.supply;
  const open = GEMS.filter((g) => supply[g] > 0);
  const picks = [
    ...(open.length > 0 ? combinations(open, Math.min(3, open.length)) : []),
    ...GEMS.filter((g) => supply[g] >= TAKE_TWO_MIN).map((g) => [g, g]),
  ];
  const held = tokensOf(s, p);
  const nobles = qualifyingNobles(s, p);
  return picks.flatMap((gems) => turnEnds(plus(held, gems), nobles).map((end) => ({ gems, ...end })));
}

export function applyTakeGems(draft: S, api: MoveApi<TakeGemsPayload>): void {
  const held = tokensOf(draft, api.player);
  for (const g of api.payload.gems) {
    draft.g.supply[g]--;
    held[g]++;
  }
  api.emit({ type: 'GemsTaken', player: api.player, gems: [...api.payload.gems] });
  finishTurn(draft, api);
}

// ── reserve ──────────────────────────────────────────────────────────────────

/** Where a reservable card comes from: a market slot, or a non-empty deck (blind). */
function reserveSource(s: S, card: string): { level: Level; slot?: number } | undefined {
  const level = LEVELS.find((l) => ids.deck(l) === card);
  if (level === undefined) return marketSlotOf(s, card);
  return inZone(s, ids.deck(level)).length > 0 ? { level } : undefined;
}

/** Reserving takes a gold when one is left. */
const reserveGain = (s: S): Token[] => (s.g.supply[GOLD] > 0 ? [GOLD] : []);

export function isReserveLegal(s: S, p: PlayerId, { card, ...end }: ReservePayload): true | string {
  if (inZone(s, ids.reserve(p)).length >= RESERVE_LIMIT) return `you already hold ${RESERVE_LIMIT} reserved cards`;
  if (!reserveSource(s, card)) return 'that card cannot be reserved';
  const ok = checkDiscard(plus(tokensOf(s, p), reserveGain(s)), end.discard);
  return ok === true ? checkNoble(qualifyingNobles(s, p), end.noble) : ok;
}

export function enumerateReserve(s: S, p: PlayerId): ReservePayload[] {
  if (inZone(s, ids.reserve(p)).length >= RESERVE_LIMIT) return [];
  const cards = LEVELS.flatMap((l) => [
    ...marketCards(s, l).filter((c) => c !== null),
    ...(inZone(s, ids.deck(l)).length > 0 ? [ids.deck(l)] : []),
  ]);
  const ends = turnEnds(plus(tokensOf(s, p), reserveGain(s)), qualifyingNobles(s, p));
  return cards.flatMap((card) => ends.map((end) => ({ card, ...end })));
}

/** Moves the top card of a level's deck into an empty slot; the slot stays empty when the deck is. */
function refill(draft: S, level: Level, slot: number, emit: (e: GameEvent) => void): void {
  const card = inZone(draft, ids.deck(level)).at(-1);
  if (card === undefined) return;
  moveEntities(draft.table, [card], ids.slot(level, slot));
  emit({ type: 'CardDealt', level, slot, card });
}

export function applyReserve(draft: S, api: MoveApi<ReservePayload>): void {
  const p = api.player;
  const src = reserveSource(draft, api.payload.card)!;
  const blind = src.slot === undefined;
  const card = blind ? inZone(draft, ids.deck(src.level)).at(-1)! : api.payload.card;
  moveEntities(draft.table, [card], ids.reserve(p));
  const gold = draft.g.supply[GOLD] > 0;
  if (gold) {
    draft.g.supply[GOLD]--;
    tokensOf(draft, p)[GOLD]++;
  }
  // A blind reserve never names the card: events are seen by every player.
  api.emit({ type: 'CardReserved', player: p, level: src.level, card: blind ? null : card, gold });
  if (src.slot !== undefined) refill(draft, src.level, src.slot, api.emit);
  finishTurn(draft, api);
}

// ── buy ──────────────────────────────────────────────────────────────────────

export function isBuyLegal(s: S, p: PlayerId, { card, noble }: BuyPayload): true | string {
  if (!marketSlotOf(s, card) && !inZone(s, ids.reserve(p)).includes(card)) return 'that card cannot be bought';
  if (!canAfford(s, p, card)) return 'not enough gems for that card';
  return checkNoble(noblesAfterBuying(s, p, card), noble);
}

/** The face-up nobles `p` qualifies for once `card` joins their bought cards. */
function noblesAfterBuying(s: S, p: PlayerId, card: string): string[] {
  const bonuses = bonusesOf(s, p);
  bonuses[cardProps(s, card).bonus]++;
  return noblesMet(s, bonuses);
}

/** Face-up cards and `p`'s reserved cards. */
const buyable = (s: S, p: PlayerId): string[] => [
  ...LEVELS.flatMap((l) => marketCards(s, l).filter((c) => c !== null)),
  ...inZone(s, ids.reserve(p)),
];

export function enumerateBuy(s: S, p: PlayerId): BuyPayload[] {
  return buyable(s, p)
    .filter((card) => canAfford(s, p, card))
    .flatMap((card) => {
      const nobles = noblesAfterBuying(s, p, card);
      return nobles.length > 1 ? nobles.map((noble) => ({ card, noble })) : [{ card }];
    });
}

export function applyBuy(draft: S, api: MoveApi<BuyPayload>): void {
  const p = api.player;
  const { card } = api.payload;
  const slot = marketSlotOf(draft, card);
  const paid = paymentFor(draft, p, card);
  const held = tokensOf(draft, p);
  for (const [t, n] of Object.entries(paid) as [Token, number][]) {
    held[t] -= n;
    draft.g.supply[t] += n;
  }
  moveEntities(draft.table, [card], ids.tableau(p));
  api.emit({ type: 'CardBought', player: p, card, paid });
  if (slot) refill(draft, slot.level, slot.slot, api.emit);
  finishTurn(draft, api);
}

// ── pass ─────────────────────────────────────────────────────────────────────

/** Passing is allowed only when no gem can be taken, no card reserved and none bought. */
export function mustPass(s: S, p: PlayerId): boolean {
  if (GEMS.some((g) => s.g.supply[g] > 0)) return false;
  const canReserve =
    inZone(s, ids.reserve(p)).length < RESERVE_LIMIT &&
    LEVELS.some((l) => inZone(s, ids.deck(l)).length > 0 || marketCards(s, l).some((c) => c !== null));
  return !canReserve && !buyable(s, p).some((card) => canAfford(s, p, card));
}
