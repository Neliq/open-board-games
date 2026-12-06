import type { HexKey } from '@obg/components/boards/hex';
import { add, covers, isBag, payWithWild, subtract, total, type Bag } from '@obg/components/resources';
import { moveEntities, type GameState, type MoveApi, type PlayerId } from '@obg/engine';
import { CARDS, cardKey, hasCharter } from '../cards';
import { BASE, MARKET_SIZE, ids, type Base, type Resource } from '../constants';
import { BOARD } from '../map';
import { handOf, isFaceUp, openOfferProblem, stormTargetProblem } from '../queries';
import type { CloudwrightsG } from '../state';
import { exploreTile } from './build';

type S = GameState<CloudwrightsG>;
export interface BuyCardPayload {
  card: string;
}
export interface PlayEventPayload {
  card: string;
  /** Gale: where the storm goes (null = off the map). Expedition: the tile to flip. */
  hex?: HexKey | null;
  /** Windfall: exactly 2 base resources. */
  take?: Bag<Base>;
}
export interface LevyGivePayload {
  resource: Resource;
}

/** Resources Windfall hands out. */
const WINDFALL_TAKE = 2;

const marketSlotOf = (s: S, card: string): number =>
  Array.from({ length: MARKET_SIZE }, (_, i) => i).find((i) => s.table.zones[ids.slot(i)]?.entities.includes(card)) ?? -1;

export function isBuyCardLegal(s: S, p: PlayerId, { card }: BuyCardPayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  const key = cardKey(s, card);
  if (key === null || marketSlotOf(s, card) < 0) return 'that card is not in the market';
  if (hasCharter(s, p, key)) return 'you already hold that charter';
  return payWithWild(handOf(s, p), CARDS[key].cost, 'gold') ? true : 'you cannot pay for that card';
}

export function enumerateBuyCard(s: S, p: PlayerId): BuyCardPayload[] {
  const out: BuyCardPayload[] = [];
  for (let i = 0; i < MARKET_SIZE; i++) {
    for (const card of s.table.zones[ids.slot(i)]?.entities ?? []) out.push({ card });
  }
  return out.filter((pl) => isBuyCardLegal(s, p, pl) === true);
}

export function applyBuyCard(d: S, api: MoveApi<BuyCardPayload>): void {
  const { player } = api;
  const { card } = api.payload;
  const key = cardKey(d, card)!;
  const slot = marketSlotOf(d, card);
  const hand = (d.g.hands[player] ??= {});
  subtract(hand, payWithWild(hand, CARDS[key].cost, 'gold')!);
  moveEntities(d.table, [card], ids.cards(player));
  const top = d.table.zones[ids.DECK]!.entities.at(-1);
  if (top !== undefined) moveEntities(d.table, [top], ids.slot(slot));
  api.emit({ type: 'CardBought', player, card, key, slot });
}

/** Whether `hex` is face down and touches (by a corner) one of `p`'s bridges. */
function expeditionProblem(s: S, p: PlayerId, hex: HexKey | null | undefined): string | null {
  if (typeof hex !== 'string' || !BOARD.tiles.includes(hex)) return 'Expedition needs a tile';
  if (isFaceUp(s, hex)) return 'Expedition needs a face-down tile';
  const touches = Object.entries(s.g.bridges).some(
    ([e, owner]) => owner === p && BOARD.edges[e]!.corners.some((c) => BOARD.corners[c]!.hexes.includes(hex)),
  );
  return touches ? null : 'Expedition needs a tile next to one of your bridges';
}

function windfallProblem(take: Bag<Base> | undefined): string | null {
  if (!take || !isBag(take) || total(take) !== WINDFALL_TAKE) return `Windfall takes exactly ${WINDFALL_TAKE} resources`;
  return Object.keys(take).every((r) => (BASE as readonly string[]).includes(r)) ? null : 'Windfall gives no gold';
}

export function isPlayEventLegal(s: S, p: PlayerId, pl: PlayEventPayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  const key = cardKey(s, pl.card);
  if (key === null || !(s.table.zones[ids.cards(p)]?.entities ?? []).includes(pl.card)) return 'you do not hold that card';
  if (CARDS[key].kind !== 'event') return 'only events are played';
  if (s.g.turn.eventPlayed) return 'one event a turn';
  switch (key) {
    case 'windfall':
      return windfallProblem(pl.take) ?? true;
    case 'gale':
      return pl.hex === undefined ? 'Gale needs a target' : (stormTargetProblem(s, pl.hex) ?? true);
    case 'expedition':
      return expeditionProblem(s, p, pl.hex) ?? true;
    default:
      return true;
  }
}

/** Every event in hand, with each target or take it can use (Windfall: any 2 of the 4 base). */
export function enumeratePlayEvent(s: S, p: PlayerId): PlayEventPayload[] {
  const out: PlayEventPayload[] = [];
  for (const card of s.table.zones[ids.cards(p)]?.entities ?? []) {
    switch (cardKey(s, card)) {
      case 'windfall':
        for (let i = 0; i < BASE.length; i++) {
          for (let j = i; j < BASE.length; j++) {
            const take: Bag<Base> = {};
            add(take, { [BASE[i]!]: 1 });
            add(take, { [BASE[j]!]: 1 });
            out.push({ card, take });
          }
        }
        break;
      case 'gale':
        for (const hex of [...BOARD.tiles, null]) out.push({ card, hex });
        break;
      case 'expedition':
        for (const hex of BOARD.tiles) out.push({ card, hex });
        break;
      default:
        out.push({ card });
    }
  }
  return out.filter((pl) => isPlayEventLegal(s, p, pl) === true);
}

export function applyPlayEvent(d: S, api: MoveApi<PlayEventPayload>): void {
  const { player } = api;
  const { card, hex, take } = api.payload;
  const key = cardKey(d, card)!;
  d.g.turn.eventPlayed = true;
  moveEntities(d.table, [card], ids.DISCARD);
  api.emit({ type: 'EventPlayed', player, card, key });
  switch (key) {
    case 'tailwind':
      d.g.turn.freeBridges += 2;
      break;
    case 'windfall':
      add((d.g.hands[player] ??= {}), take!);
      break;
    case 'gale':
      d.g.storm = hex!;
      api.emit({ type: 'StormMoved', hex: hex! });
      break;
    case 'expedition':
      exploreTile(d, player, hex as HexKey, api);
      break;
    case 'levy':
      api.awaitAnswers(
        d.ctx.players.filter((q) => q !== player && total(handOf(d, q)) > 0),
        ['levyGive'],
      );
      break;
  }
}

export function isLevyGiveLegal(s: S, p: PlayerId, { resource }: LevyGivePayload): true | string {
  if (s.ctx.awaiting?.players[0] !== p || !s.ctx.awaiting.moves.includes('levyGive')) return 'there is no levy for you to pay';
  return covers(handOf(s, p), { [resource]: 1 }) ? true : `you hold no ${resource}`;
}

export const enumerateLevyGive = (s: S, p: PlayerId): LevyGivePayload[] =>
  (Object.keys(handOf(s, p)) as Resource[]).map((resource) => ({ resource })).filter((pl) => isLevyGiveLegal(s, p, pl) === true);

export function applyLevyGive(d: S, api: MoveApi<LevyGivePayload>): void {
  const { player } = api;
  const { resource } = api.payload;
  const to = d.ctx.currentPlayer;
  subtract((d.g.hands[player] ??= {}), { [resource]: 1 });
  add((d.g.hands[to] ??= {}), { [resource]: 1 });
  api.emit({ type: 'LevyPaid', from: player, to, resource });
}
