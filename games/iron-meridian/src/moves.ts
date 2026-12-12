import { moveEntities } from '@obg/engine';
import type { GameOver, GameState, MoveApi, PlayerId } from '@obg/engine';
import { canDrawBlind, colorOf, refillSlot, slotCard, takeFromHand, topCard } from './cards';
import { CITIES } from './map';
import {
  LAST_ROUND_TRAINS,
  ROUTE_POINTS,
  TICKET_DRAW,
  TUNNEL_REVEAL,
  WILD,
  ids,
  type Color,
} from './constants';
import {
  canDrawSecond,
  claimable,
  finalScores,
  inZone,
  isListed,
  payments,
  routeOf,
  routeOpen,
  routePayments,
  stationCost,
  stationsLeft,
  takeableSlots,
  type Payment,
} from './queries';
import type { FinalScore, IronMeridianG } from './state';

type S = GameState<IronMeridianG>;

/** `'deck'` draws blind; a number takes that face-up card. */
export type DrawCardPayload = { from: 'deck' | number };
export type ClaimPayload = { route: string } & Payment;
export type StationPayload = { city: string } & Payment;
/** Engines among the extra tunnel cards; the rest are of the colour played. */
export type PayTunnelPayload = { wilds: number };
export type KeepTicketsPayload = { keep: string[] };
export type Empty = Record<string, never>;
export type IronMeridianMoves = {
  drawCard: DrawCardPayload;
  claimRoute: ClaimPayload;
  payTunnel: PayTunnelPayload;
  abandonTunnel: Empty;
  drawTickets: Empty;
  keepTickets: KeepTicketsPayload;
  buildStation: StationPayload;
  pass: Empty;
};

// ── end of turn ──────────────────────────────────────────────────────────────

/** Most points wins; then most tickets completed; then fewest stations built; then the longest line. */
export function decideWinners(s: S, final: Record<PlayerId, FinalScore>): GameOver {
  let pool = [...s.ctx.players];
  const tiebreaks: [string, (p: PlayerId) => number][] = [
    ['points', (p) => final[p]!.total],
    ['tickets', (p) => final[p]!.tickets.filter((t) => t.done).length],
    ['stations', (p) => stationsLeft(s, p)],
    ['longest', (p) => final[p]!.longestBonus],
  ];
  for (const [reason, key] of tiebreaks) {
    const top = Math.max(...pool.map(key));
    pool = pool.filter((p) => key(p) === top);
    if (pool.length === 1) return { winners: pool, reason };
  }
  return { winners: pool, reason: 'shared' };
}

/** Ends the turn: counts down the last round (started at 2 trains or fewer) and ends the game after it. */
export function finishTurn<P>(draft: S, api: MoveApi<P>): void {
  const p = api.player;
  draft.ctx.phase = 'main';
  if (draft.g.finalTurns !== null) {
    draft.g.finalTurns--;
  } else if (draft.g.trains[p]! <= LAST_ROUND_TRAINS) {
    draft.g.finalTurns = draft.ctx.players.length;
    api.emit({ type: 'LastRound', player: p });
  }
  if (draft.g.finalTurns === 0) {
    const final = finalScores(draft);
    draft.g.final = final;
    const over = decideWinners(draft, final);
    api.emit({ type: 'GameWon', winners: over.winners, reason: over.reason });
    api.endGame(over);
    return;
  }
  api.endTurn();
}

// ── train cards ──────────────────────────────────────────────────────────────

export function isDrawCardLegal(s: S, _p: PlayerId, { from }: DrawCardPayload): true | string {
  if (from === 'deck') return canDrawBlind(s) ? true : 'no cards left to draw';
  if (!takeableSlots(s).includes(from)) {
    return slotCard(s.table, from) === undefined ? 'that slot is empty' : 'a face-up engine cannot be your second card';
  }
  return true;
}

export const enumerateDrawCard = (s: S): DrawCardPayload[] => [
  ...takeableSlots(s).map((from) => ({ from })),
  ...(canDrawBlind(s) ? [{ from: 'deck' as const }] : []),
];

export function applyDrawCard(draft: S, api: MoveApi<DrawCardPayload>): void {
  const p = api.player;
  const { from } = api.payload;
  const first = draft.ctx.phase === 'main';
  let wildFaceUp = false;
  if (from === 'deck') {
    moveEntities(draft.table, [topCard(draft.table, api.rng, api.emit)!], ids.hand(p));
    // Everyone sees a blind draw happen, never its colour.
    api.emit({ type: 'CardDrawn', player: p, from: 'deck' });
  } else {
    const card = slotCard(draft.table, from)!;
    const color = colorOf(draft.table, card);
    wildFaceUp = color === WILD;
    moveEntities(draft.table, [card], ids.hand(p));
    api.emit({ type: 'CardDrawn', player: p, from, color });
    refillSlot(draft.table, from, api.rng, api.emit);
  }
  if (first && !wildFaceUp) {
    draft.ctx.phase = 'draw';
    if (canDrawSecond(draft)) return;
  }
  finishTurn(draft, api);
}

// ── routes and tunnels ───────────────────────────────────────────────────────

export function isClaimLegal(s: S, p: PlayerId, { route, color, wilds }: ClaimPayload): true | string {
  const open = routeOpen(s, p, route);
  if (open !== true) return open;
  const r = routeOf(route);
  if (wilds < r.ferry) return `this ferry needs ${r.ferry} engine${r.ferry === 1 ? '' : 's'}`;
  if (color !== null && r.color !== 'gray' && color !== r.color) return `this route needs ${r.color} cards`;
  if (color === null && wilds !== r.length) return 'pay the whole route in one colour, engines filling in';
  return isListed(routePayments(s, p, route), { color, wilds }) ? true : 'not enough cards';
}

export const enumerateClaim = (s: S, p: PlayerId): ClaimPayload[] =>
  claimable(s, p).flatMap((c) => c.options.map((o) => ({ route: c.route, ...o })));

function claim<P>(draft: S, api: MoveApi<P>, route: string, color: Color | null, wilds: number): void {
  const p = api.player;
  const r = routeOf(route);
  draft.g.routes[route] = p;
  draft.g.trains[p]! -= r.length;
  const points = ROUTE_POINTS[r.length] ?? 0;
  draft.g.score[p]! += points;
  api.emit({ type: 'RouteClaimed', player: p, route, color, wilds, points });
}

/** Turned-over tunnel cards go to the discard pile at the end of the turn. */
const clearReveal = (draft: S) => moveEntities(draft.table, [...inZone(draft, ids.REVEAL)], ids.DISCARD);

export function applyClaim(draft: S, api: MoveApi<ClaimPayload>): void {
  const p = api.player;
  const { route, color, wilds } = api.payload;
  const r = routeOf(route);
  const n = r.length - wilds;
  if (!r.tunnel) {
    takeFromHand(draft, p, color, n, wilds, ids.DISCARD);
    claim(draft, api, route, color, wilds);
    finishTurn(draft, api);
    return;
  }
  takeFromHand(draft, p, color, n, wilds, ids.TUNNEL);
  const turned: string[] = [];
  for (let i = 0; i < TUNNEL_REVEAL; i++) {
    const c = topCard(draft.table, api.rng, api.emit);
    if (c === undefined) break;
    moveEntities(draft.table, [c], ids.REVEAL);
    turned.push(colorOf(draft.table, c));
  }
  const extra = turned.filter((c) => c === WILD || c === color).length;
  api.emit({ type: 'TunnelRevealed', player: p, route, cards: turned, extra });
  if (extra === 0) {
    moveEntities(draft.table, [...inZone(draft, ids.TUNNEL)], ids.DISCARD);
    clearReveal(draft);
    claim(draft, api, route, color, wilds);
    finishTurn(draft, api);
    return;
  }
  draft.g.tunnel = { route, color, extra };
  draft.ctx.phase = 'tunnel';
}

/** The ways to pay a pending tunnel's extra cards. */
export function tunnelPayments(s: S, p: PlayerId): Payment[] {
  const t = s.g.tunnel;
  if (!t) return [];
  return payments(s, p, t.extra, 0, t.color === null ? [] : [t.color]);
}

export function isPayTunnelLegal(s: S, p: PlayerId, { wilds }: PayTunnelPayload): true | string {
  const t = s.g.tunnel!;
  return isListed(tunnelPayments(s, p), { color: wilds === t.extra ? null : t.color, wilds }) ? true : 'not enough cards for the tunnel';
}

export const enumeratePayTunnel = (s: S, p: PlayerId): PayTunnelPayload[] => tunnelPayments(s, p).map((o) => ({ wilds: o.wilds }));

export function applyPayTunnel(draft: S, api: MoveApi<PayTunnelPayload>): void {
  const p = api.player;
  const t = draft.g.tunnel!;
  const { wilds } = api.payload;
  takeFromHand(draft, p, t.color, t.extra - wilds, wilds, ids.DISCARD);
  const played = inZone(draft, ids.TUNNEL);
  const playedWilds = played.filter((c) => colorOf(draft.table, c) === WILD).length;
  moveEntities(draft.table, [...played], ids.DISCARD);
  clearReveal(draft);
  draft.g.tunnel = null;
  claim(draft, api, t.route, t.color, playedWilds + wilds);
  finishTurn(draft, api);
}

export function applyAbandonTunnel(draft: S, api: MoveApi<Empty>): void {
  const t = draft.g.tunnel!;
  moveEntities(draft.table, [...inZone(draft, ids.TUNNEL)], ids.hand(api.player));
  clearReveal(draft);
  draft.g.tunnel = null;
  api.emit({ type: 'TunnelAbandoned', player: api.player, route: t.route });
  finishTurn(draft, api);
}

// ── stations ─────────────────────────────────────────────────────────────────

export function isStationLegal(s: S, p: PlayerId, { city, color, wilds }: StationPayload): true | string {
  if (!Object.hasOwn(CITIES, city)) return 'unknown city';
  if (s.g.stations[city] !== undefined) return 'that city already has a station';
  if (stationsLeft(s, p) === 0) return 'you have no stations left';
  return isListed(payments(s, p, stationCost(s, p), 0), { color, wilds }) ? true : 'not enough cards';
}

export function enumerateStation(s: S, p: PlayerId): StationPayload[] {
  if (stationsLeft(s, p) === 0) return [];
  const ways = payments(s, p, stationCost(s, p), 0);
  return Object.keys(CITIES)
    .filter((city) => s.g.stations[city] === undefined)
    .flatMap((city) => ways.map((w) => ({ city, ...w })));
}

export function applyStation(draft: S, api: MoveApi<StationPayload>): void {
  const p = api.player;
  const { city, color, wilds } = api.payload;
  takeFromHand(draft, p, color, stationCost(draft, p) - wilds, wilds, ids.DISCARD);
  draft.g.stations[city] = p;
  api.emit({ type: 'StationBuilt', player: p, city, color, wilds });
  finishTurn(draft, api);
}

// ── tickets ──────────────────────────────────────────────────────────────────

export const isDrawTicketsLegal = (s: S): true | string => (inZone(s, ids.TICKETS).length > 0 ? true : 'no tickets left');

export function applyDrawTickets(draft: S, api: MoveApi<Empty>): void {
  const p = api.player;
  const drawn = inZone(draft, ids.TICKETS).slice(-TICKET_DRAW);
  moveEntities(draft.table, [...drawn].reverse(), ids.offer(p));
  api.emit({ type: 'TicketsDrawn', player: p, count: drawn.length });
  draft.ctx.phase = 'tickets';
}

/** At the start keep at least 2 of the 4; later at least 1 of those drawn. */
const minKeep = (s: S): number => (s.ctx.phase === 'pick' ? 2 : 1);

export function isKeepLegal(s: S, p: PlayerId, { keep }: KeepTicketsPayload): true | string {
  const offer = inZone(s, ids.offer(p));
  if (new Set(keep).size !== keep.length || keep.some((id) => !offer.includes(id))) return 'keep only tickets you were offered';
  const min = Math.min(minKeep(s), offer.length);
  return keep.length >= min ? true : `keep at least ${min} ticket${min === 1 ? '' : 's'}`;
}

export function enumerateKeep(s: S, p: PlayerId): KeepTicketsPayload[] {
  const offer = inZone(s, ids.offer(p));
  const min = Math.min(minKeep(s), offer.length);
  const out: KeepTicketsPayload[] = [];
  for (let mask = 1; mask < 1 << offer.length; mask++) {
    const keep = offer.filter((_, i) => mask & (1 << i));
    if (keep.length >= min) out.push({ keep });
  }
  return out;
}

export function applyKeep(draft: S, api: MoveApi<KeepTicketsPayload>): void {
  const p = api.player;
  const { keep } = api.payload;
  const back = inZone(draft, ids.offer(p)).filter((id) => !keep.includes(id));
  const starting = draft.ctx.phase === 'pick';
  moveEntities(draft.table, keep, ids.tickets(p));
  // At the start the rest leave the game; later they go under the ticket pile.
  moveEntities(draft.table, back, starting ? ids.BOX : ids.TICKETS, starting ? 'top' : 'bottom');
  api.emit({ type: 'TicketsKept', player: p, kept: keep.length, returned: back.length });
  if (!starting) {
    finishTurn(draft, api);
    return;
  }
  // Everyone picks in seat order; then the first seat takes the first real turn.
  const { players } = draft.ctx;
  draft.ctx.phase = p === players[players.length - 1] ? 'main' : 'pick';
  api.endTurn();
}

// ── pass ─────────────────────────────────────────────────────────────────────

/** Passing is allowed only when no card, route, ticket or station can be had. */
export const mustPass = (s: S, p: PlayerId): boolean =>
  enumerateDrawCard(s).length === 0 &&
  isDrawTicketsLegal(s) !== true &&
  claimable(s, p).length === 0 &&
  enumerateStation(s, p).length === 0;
