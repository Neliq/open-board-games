import { EngineError, type GameState, type PlayerId } from '@obg/engine';
import { canDrawBlind, colorOf, handCounts, slotCard } from './cards';
import {
  COLORS,
  LONGEST_BONUS,
  MARKET_SIZE,
  SINGLE_TRACK_MAX_PLAYERS,
  STATION_POINTS,
  STATIONS,
  WILD,
  ids,
  type Color,
} from './constants';
import { ROUTES, type Route } from './map';
import type { FinalScore, IronMeridianG, TicketProps } from './state';

type S = GameState<IronMeridianG>;

/** How a route, station or tunnel is paid: `n` cards of `color` (null: none) plus `wilds` engines. */
export interface Payment {
  color: Color | null;
  wilds: number;
}

export const inZone = (s: S, zone: string): readonly string[] => s.table.zones[zone]?.entities ?? [];

export function ticketProps(s: S, id: string): TicketProps {
  const e = s.table.entities[id];
  if (e?.type !== 'ticket') throw new EngineError(`Unknown ticket: ${id}`);
  return e.props as unknown as TicketProps;
}

export function routeOf(id: string): Route {
  const r = Object.hasOwn(ROUTES, id) ? ROUTES[id] : undefined;
  if (!r) throw new EngineError(`Unknown route: ${id}`);
  return r;
}

export const stationsBuilt = (s: S, p: PlayerId): number => Object.values(s.g.stations).filter((o) => o === p).length;
export const stationsLeft = (s: S, p: PlayerId): number => STATIONS - stationsBuilt(s, p);

/** Why `p` may not lay track on a route at all (owned, its twin closed to them), or true. */
export function routeOpen(s: S, p: PlayerId, id: string): true | string {
  const r = routeOf(id);
  if (s.g.routes[id] !== undefined) return 'that route is taken';
  if (r.twin !== undefined) {
    const twinOwner = s.g.routes[r.twin];
    if (twinOwner === p) return 'you already own the other track';
    if (twinOwner !== undefined && s.ctx.players.length <= SINGLE_TRACK_MAX_PLAYERS) {
      return `with ${s.ctx.players.length} players only one track of a double route is used`;
    }
  }
  if (s.g.trains[p]! < r.length) return 'not enough trains left';
  return true;
}

/**
 * Every way to pay `n` cards of one colour from `p`'s hand, at least `minWilds` of them engines:
 * fewest engines first, colours in order. `colors` limits the colours (a coloured route).
 */
export function payments(s: S, p: PlayerId, n: number, minWilds: number, colors: readonly Color[] = COLORS): Payment[] {
  const hand = handCounts(s, p);
  const out: Payment[] = [];
  for (const color of colors) {
    for (let wilds = minWilds; wilds < n && wilds <= hand[WILD]; wilds++) {
      if (hand[color] >= n - wilds) out.push({ color, wilds });
    }
  }
  if (hand[WILD] >= n && n >= minWilds) out.push({ color: null, wilds: n });
  return out.sort((a, b) => a.wilds - b.wilds);
}

/** The payments that claim a route (engines for a ferry's marked spaces, its colour unless gray). */
export const routePayments = (s: S, p: PlayerId, id: string): Payment[] => {
  const r = routeOf(id);
  return payments(s, p, r.length, r.ferry, r.color === 'gray' ? COLORS : [r.color]);
};

/** Whether `pay` is one of the ways listed (compared by value). */
export const isListed = (list: readonly Payment[], pay: Payment): boolean =>
  list.some((o) => o.color === pay.color && o.wilds === pay.wilds);

/** Cards the next station costs: 1, 2, then 3 of one colour. */
export const stationCost = (s: S, p: PlayerId): number => stationsBuilt(s, p) + 1;

/** Routes `p` can claim right now, with how to pay for each. */
export function claimable(s: S, p: PlayerId): { route: string; options: Payment[] }[] {
  return Object.keys(ROUTES)
    .filter((id) => routeOpen(s, p, id) === true)
    .map((route) => ({ route, options: routePayments(s, p, route) }))
    .filter((c) => c.options.length > 0);
}

/** Face-up cards that may be taken now: any first; no engine as the second card. */
export function takeableSlots(s: S): number[] {
  const second = s.ctx.phase === 'draw';
  return Array.from({ length: MARKET_SIZE }, (_, i) => i).filter((i) => {
    const c = slotCard(s.table, i);
    return c !== undefined && !(second && colorOf(s.table, c) === WILD);
  });
}

/** Whether a second card can be drawn this turn. */
export const canDrawSecond = (s: S): boolean =>
  canDrawBlind(s) ||
  Array.from({ length: MARKET_SIZE }, (_, i) => slotCard(s.table, i)).some((c) => c !== undefined && colorOf(s.table, c) !== WILD);

// ── networks and scoring ──────────────────────────────────────────────────────

/** Whether `routes` join `a` and `b`. */
export function connects(routes: readonly Route[], a: string, b: string): boolean {
  const seen = new Set([a]);
  const stack = [a];
  while (stack.length > 0) {
    const c = stack.pop()!;
    if (c === b) return true;
    for (const r of routes) {
      const next = r.a === c ? r.b : r.b === c ? r.a : null;
      if (next !== null && !seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return false;
}

export const routesOf = (s: S, p: PlayerId): Route[] =>
  Object.entries(s.g.routes)
    .filter(([, o]) => o === p)
    .map(([id]) => routeOf(id));

/** The longest continuous line in `routes`: each route counted once, cities may repeat. */
export function longestLine(routes: readonly Route[]): number {
  const used = new Set<string>();
  const walk = (city: string): number => {
    let best = 0;
    for (const r of routes) {
      if (used.has(r.id) || (r.a !== city && r.b !== city)) continue;
      used.add(r.id);
      best = Math.max(best, r.length + walk(r.a === city ? r.b : r.a));
      used.delete(r.id);
    }
    return best;
  };
  const cities = new Set(routes.flatMap((r) => [r.a, r.b]));
  let best = 0;
  for (const c of cities) best = Math.max(best, walk(c));
  return best;
}

/**
 * The rival routes `p`'s stations borrow: for each station one route of another player into its
 * city (or none), chosen to score the most for `tickets`.
 */
function bestBorrowing(s: S, p: PlayerId, tickets: readonly TicketProps[]): { borrowed: Record<string, string | null>; points: number } {
  const own = routesOf(s, p);
  const cities = Object.keys(s.g.stations).filter((c) => s.g.stations[c] === p);
  const choices = cities.map((c) => [
    null,
    ...Object.entries(s.g.routes)
      .filter(([id, o]) => o !== p && (routeOf(id).a === c || routeOf(id).b === c))
      .map(([id]) => id),
  ]);
  const score = (extra: readonly (string | null)[]) => {
    const net = [...own, ...extra.filter((x) => x !== null).map(routeOf)];
    return tickets.reduce((n, t) => n + (connects(net, t.a, t.b) ? t.points : -t.points), 0);
  };
  let best = { pick: cities.map(() => null as string | null), points: score([]) };
  const search = (i: number, pick: (string | null)[]) => {
    if (i === cities.length) {
      const points = score(pick);
      if (points > best.points) best = { pick: [...pick], points };
      return;
    }
    for (const c of choices[i]!) search(i + 1, [...pick, c]);
  };
  search(0, []);
  return { borrowed: Object.fromEntries(cities.map((c, i) => [c, best.pick[i]!])), points: best.points };
}

/** Every player's final tally (needs every kept ticket visible: the full state, or a game-over view). */
export function finalScores(s: S): Record<PlayerId, FinalScore> {
  const { players } = s.ctx;
  const longest = Object.fromEntries(players.map((p) => [p, longestLine(routesOf(s, p))]));
  const top = Math.max(...Object.values(longest));
  return Object.fromEntries(
    players.map((p) => {
      const kept = inZone(s, ids.tickets(p)).map((id) => ({ id, t: ticketProps(s, id) }));
      const { borrowed } = bestBorrowing(s, p, kept.map((k) => k.t));
      const net = [...routesOf(s, p), ...Object.values(borrowed).filter((x) => x !== null).map(routeOf)];
      const tickets = kept.map(({ id, t }) => ({ id, points: t.points, done: connects(net, t.a, t.b) }));
      const ticketPoints = tickets.reduce((n, t) => n + (t.done ? t.points : -t.points), 0);
      const stationPoints = stationsLeft(s, p) * STATION_POINTS;
      const longestBonus = top > 0 && longest[p] === top ? LONGEST_BONUS : 0;
      const routes = s.g.score[p]!;
      const total = routes + ticketPoints + stationPoints + longestBonus;
      return [p, { routes, tickets, ticketPoints, stationPoints, longest: longest[p]!, longestBonus, total, borrowed }];
    }),
  );
}

/** Whether `p`'s own routes (no stations) already join a ticket's cities: the in-game hint. */
export const ticketDone = (s: S, p: PlayerId, t: TicketProps): boolean => connects(routesOf(s, p), t.a, t.b);
