import { add, covers, subtract, type Bag } from '@obg/components/resources';
import { offerProblem, swap } from '@obg/components/trade';
import type { GameState, MoveApi, PlayerId } from '@obg/engine';
import { hasCharter } from '../cards';
import { BANK_RATE, BASE, GUILD_RATE, MAX_OFFERS, RESOURCES, type Base, type Resource } from '../constants';
import { handOf, openOfferProblem } from '../queries';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;

export interface BankTradePayload {
  give: Base;
  get: Resource;
}
export interface OfferPayload {
  give: Bag<Resource>;
  want: Bag<Resource>;
  to: PlayerId | 'all';
}
export interface AnswerPayload {
  accept: boolean;
}
export interface PickPartnerPayload {
  partner: PlayerId | null;
}

const bankRate = (s: S, p: PlayerId): number => (hasCharter(s, p, 'tradeGuild') ? GUILD_RATE : BANK_RATE);

export function isBankTradeLegal(s: S, p: PlayerId, { give, get }: BankTradePayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  if (give === get) return 'trade for a different resource';
  return covers(handOf(s, p), { [give]: bankRate(s, p) }) ? true : `you need ${bankRate(s, p)} ${give}`;
}

export function enumerateBankTrade(s: S, p: PlayerId): BankTradePayload[] {
  const out: BankTradePayload[] = [];
  for (const give of BASE) for (const get of RESOURCES) out.push({ give, get });
  return out.filter((pl) => isBankTradeLegal(s, p, pl) === true);
}

export function applyBankTrade(d: S, api: MoveApi<BankTradePayload>): void {
  const { player } = api;
  const { give, get } = api.payload;
  const hand = (d.g.hands[player] ??= {});
  subtract(hand, { [give]: bankRate(d, player) });
  add(hand, { [get]: 1 });
  api.emit({ type: 'BankTraded', player, give, get });
}

/** Everyone but `p`, in seat order starting after `p`. */
function othersFrom(s: S, p: PlayerId): PlayerId[] {
  const seats = s.ctx.players;
  const i = seats.indexOf(p);
  return [...seats.slice(i + 1), ...seats.slice(0, i)];
}

export function isOfferLegal(s: S, p: PlayerId, pl: OfferPayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  if (s.g.turn.offers >= MAX_OFFERS) return `at most ${MAX_OFFERS} offers a turn`;
  if (pl.to === p) return 'you cannot offer to yourself';
  if (pl.to !== 'all' && !s.ctx.players.includes(pl.to)) return `unknown player: ${pl.to}`;
  return offerProblem({ from: p, give: pl.give, want: pl.want }, handOf(s, p)) ?? true;
}

/** Simple offers only: one of a resource for one of another, to everyone or to each rival. */
export function enumerateOffer(s: S, p: PlayerId): OfferPayload[] {
  const out: OfferPayload[] = [];
  for (const give of RESOURCES) {
    for (const want of RESOURCES) {
      for (const to of ['all', ...othersFrom(s, p)]) out.push({ give: { [give]: 1 }, want: { [want]: 1 }, to });
    }
  }
  return out.filter((pl) => isOfferLegal(s, p, pl) === true);
}

export function applyOffer(d: S, api: MoveApi<OfferPayload>): void {
  const { player } = api;
  const { give, want } = api.payload;
  const to = api.payload.to === 'all' ? othersFrom(d, player) : [api.payload.to];
  d.g.offer = { from: player, give: { ...give }, want: { ...want }, to, accepted: [] };
  d.g.turn.offers++;
  api.emit({ type: 'OfferMade', from: player, give, want, to });
  api.awaitAnswers(to, ['answer']);
}

export function isAnswerLegal(s: S, p: PlayerId, { accept }: AnswerPayload): true | string {
  const offer = s.g.offer;
  if (!offer || s.ctx.awaiting?.players[0] !== p) return 'there is no offer for you to answer';
  if (accept && !covers(handOf(s, p), offer.want)) return 'cannot accept without the wanted resources';
  return true;
}

export const enumerateAnswer = (s: S, p: PlayerId): AnswerPayload[] =>
  [{ accept: true }, { accept: false }].filter((pl) => isAnswerLegal(s, p, pl) === true);

export function applyAnswer(d: S, api: MoveApi<AnswerPayload>): void {
  const { player } = api;
  const { accept } = api.payload;
  const offer = d.g.offer!;
  if (accept) offer.accepted.push(player);
  api.emit({ type: 'OfferAnswered', player, accept });
  // The queue pops after this move, so a single entry left means this is the last answer.
  if (d.ctx.awaiting!.players.length === 1 && offer.accepted.length === 0) {
    d.g.offer = null;
    api.emit({ type: 'OfferClosed' });
  }
}

export function isPickPartnerLegal(s: S, p: PlayerId, { partner }: PickPartnerPayload): true | string {
  const offer = s.g.offer;
  if (!offer || s.ctx.awaiting || offer.accepted.length === 0) return 'there is no accepted offer to settle';
  if (partner !== null && !offer.accepted.includes(partner)) return 'that player did not accept';
  return p === offer.from ? true : 'only the offering player picks';
}

export function enumeratePickPartner(s: S, p: PlayerId): PickPartnerPayload[] {
  const partners: (PlayerId | null)[] = [...(s.g.offer?.accepted ?? []), null];
  return partners.map((partner) => ({ partner })).filter((pl) => isPickPartnerLegal(s, p, pl) === true);
}

export function applyPickPartner(d: S, api: MoveApi<PickPartnerPayload>): void {
  const { partner } = api.payload;
  const { from } = d.g.offer!;
  const give = { ...d.g.offer!.give };
  const want = { ...d.g.offer!.want };
  if (partner !== null) {
    swap((d.g.hands[from] ??= {}), (d.g.hands[partner] ??= {}), give, want);
    api.emit({ type: 'Traded', from, to: partner, give, want });
  } else {
    api.emit({ type: 'OfferClosed' });
  }
  d.g.offer = null;
}
