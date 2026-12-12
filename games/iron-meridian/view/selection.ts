import type { GameState, MoveRequest } from '@obg/engine';
import { payments, routeOpen, routePayments, stationCost, stationsLeft, type IronMeridianG, type Payment } from '../src';

/** What the player has picked on the map. */
export type Selection = { kind: 'idle' } | { kind: 'route'; route: string } | { kind: 'city'; city: string };

export const IDLE: Selection = { kind: 'idle' };

/** Why the selection cannot be bought right now, or the ways to pay for it. */
export function offers(view: GameState<IronMeridianG>, sel: Selection): { problem: string | null; ways: Payment[] } {
  const me = view.ctx.currentPlayer;
  if (sel.kind === 'route') {
    const open = routeOpen(view, me, sel.route);
    if (open !== true) return { problem: open, ways: [] };
    return { problem: null, ways: routePayments(view, me, sel.route) };
  }
  if (sel.kind === 'city') {
    if (view.g.stations[sel.city] !== undefined) return { problem: 'that city already has a station', ways: [] };
    if (stationsLeft(view, me) === 0) return { problem: 'you have no stations left', ways: [] };
    return { problem: null, ways: payments(view, me, stationCost(view, me), 0) };
  }
  return { problem: null, ways: [] };
}

/** The move that pays for a picked route or city one way. */
export function buyMove(sel: Exclude<Selection, { kind: 'idle' }>, way: Payment): MoveRequest {
  return sel.kind === 'route'
    ? { move: 'claimRoute', payload: { route: sel.route, ...way } }
    : { move: 'buildStation', payload: { city: sel.city, ...way } };
}
