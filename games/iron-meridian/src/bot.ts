import { EngineError, enumerateLegal, type GameState, type MoveRequest, type PlayerId, type Rng } from '@obg/engine';
import { colorOf, handCounts, slotCard } from './cards';
import { COLORS, MARKET_SIZE, WILD, ids, type Color } from './constants';
import { ironMeridian } from './definition';
import { CITIES, ROUTES } from './map';
import type { ClaimPayload, DrawCardPayload, KeepTicketsPayload, PayTunnelPayload } from './moves';
import { inZone, routeOf, ticketProps } from './queries';
import type { IronMeridianG, TicketProps } from './state';

type S = GameState<IronMeridianG>;

/** A route `p` could still lay track on, whatever their cards (their twin rules aside). */
function usable(s: S, p: PlayerId, id: string): boolean {
  const r = ROUTES[id]!;
  if (s.g.routes[id] !== undefined) return false;
  const twin = r.twin === undefined ? undefined : s.g.routes[r.twin];
  return twin === undefined || (twin !== p && s.ctx.players.length > 3);
}

/** The cheapest unowned routes that would join a ticket's cities (own routes are free), or null. */
function plan(s: S, p: PlayerId, t: TicketProps): { cost: number; routes: string[] } | null {
  const dist: Record<string, number> = { [t.a]: 0 };
  const via: Record<string, string> = {};
  const open = new Set(Object.keys(CITIES));
  while (open.size > 0) {
    let city: string | null = null;
    for (const c of open) if (dist[c] !== undefined && (city === null || dist[c]! < dist[city]!)) city = c;
    if (city === null) return null;
    if (city === t.b) break;
    open.delete(city);
    for (const r of Object.values(ROUTES)) {
      if (r.a !== city && r.b !== city) continue;
      const cost = s.g.routes[r.id] === p ? 0 : usable(s, p, r.id) ? r.length : Infinity;
      const next = r.a === city ? r.b : r.a;
      if (open.has(next) && dist[city]! + cost < (dist[next] ?? Infinity)) {
        dist[next] = dist[city]! + cost;
        via[next] = r.id;
      }
    }
  }
  const routes: string[] = [];
  for (let c = t.b; c !== t.a; ) {
    const r = routeOf(via[c]!);
    if (s.g.routes[r.id] !== p) routes.push(r.id);
    c = r.a === c ? r.b : r.a;
  }
  return { cost: dist[t.b]!, routes };
}

/** Routes the bot still needs for its kept tickets, cheapest tickets first. */
function wanted(s: S, p: PlayerId): string[] {
  const plans = inZone(s, ids.tickets(p))
    .map((id) => plan(s, p, ticketProps(s, id)))
    .filter((x) => x !== null && x.cost > 0)
    .sort((a, b) => a!.cost - b!.cost);
  return [...new Set(plans.flatMap((x) => x!.routes))];
}

/** Keeps the cheapest tickets it must, plus any more its trains can still cover. */
function chooseKeep(s: S, p: PlayerId, legal: MoveRequest[]): MoveRequest {
  const offer = inZone(s, ids.offer(p));
  const min = Math.min(s.ctx.phase === 'pick' ? 2 : 1, offer.length);
  const cost = (id: string) => plan(s, p, ticketProps(s, id))?.cost ?? Infinity;
  const ranked = [...offer].sort((a, b) => cost(a) - cost(b));
  const keep = ranked.slice(0, min);
  let budget = s.g.trains[p]! - 12 - keep.reduce((n, id) => n + Math.min(cost(id), 20), 0);
  for (const id of ranked.slice(min)) {
    if (cost(id) <= budget) {
      keep.push(id);
      budget -= cost(id);
    }
  }
  const set = new Set(keep);
  return legal.find((m) => {
    const k = (m.payload as KeepTicketsPayload).keep;
    return k.length === set.size && k.every((id) => set.has(id));
  })!;
}

/**
 * Easy bot: keeps the cheapest tickets, claims the longest route it needs for them (fewest engines
 * spent), draws cards of the colours those routes want, draws new tickets once its are done,
 * then claims whatever scores most. It never builds stations.
 * `rng` is the bot's own stream, never `s.ctx.rng`.
 */
export function chooseBotMove(s: S, player: PlayerId, rng: Rng): MoveRequest {
  const legal = enumerateLegal(ironMeridian, s, player);
  if (legal.length === 0) throw new EngineError('No legal moves for bot');
  const of = (move: string) => legal.filter((m) => m.move === move);
  const phase = s.ctx.phase;

  if (phase === 'pick' || phase === 'tickets') return chooseKeep(s, player, legal);
  if (phase === 'tunnel') {
    const pays = of('payTunnel').sort((a, b) => (a.payload as PayTunnelPayload).wilds - (b.payload as PayTunnelPayload).wilds);
    return pays[0] ?? of('abandonTunnel')[0]!;
  }

  const need = wanted(s, player);
  const claims = of('claimRoute');
  const byLength = (ms: MoveRequest[]) =>
    ms.sort((a, b) => {
      const x = a.payload as ClaimPayload;
      const y = b.payload as ClaimPayload;
      return routeOf(y.route).length - routeOf(x.route).length || x.wilds - y.wilds;
    })[0];

  if (phase === 'main') {
    const needed = byLength(claims.filter((m) => need.includes((m.payload as ClaimPayload).route)));
    if (needed) return needed;
    if (need.length === 0) {
      if (of('drawTickets').length > 0 && s.g.trains[player]! >= 15 && s.g.finalTurns === null) return of('drawTickets')[0]!;
      const any = byLength(claims.filter((m) => routeOf((m.payload as ClaimPayload).route).length >= 3 || s.g.trains[player]! < 8));
      if (any) return any;
    }
    if (s.g.finalTurns !== null && claims.length > 0) return byLength(claims)!;
  }

  // Draw toward the colours the needed routes ask for (gray ones: the colour held most).
  const hand = handCounts(s, player);
  const most = [...COLORS].sort((a, b) => hand[b] - hand[a])[0]!;
  const colors = new Set<Color>(need.map((id) => (ROUTES[id]!.color === 'gray' ? most : (ROUTES[id]!.color as Color))));
  const draws = of('drawCard');
  const face = (m: MoveRequest) => {
    const from = (m.payload as DrawCardPayload).from;
    const c = from === 'deck' ? undefined : slotCard(s.table, from);
    return c === undefined ? null : colorOf(s.table, c);
  };
  const pick =
    draws.find((m) => {
      const c = face(m);
      return c !== null && c !== WILD && colors.has(c);
    }) ??
    (phase === 'main' && rng.int(0, 2) === 0 ? draws.find((m) => face(m) === WILD) : undefined) ??
    draws.find((m) => (m.payload as DrawCardPayload).from === 'deck') ??
    draws[rng.int(0, Math.max(0, Math.min(draws.length, MARKET_SIZE) - 1))];
  if (pick) return pick;
  // No cards to draw: lay any track at all, then tickets, then whatever is left.
  return byLength(claims) ?? of('drawTickets')[0] ?? rng.pick(legal);
}
