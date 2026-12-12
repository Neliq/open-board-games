import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId, Scenario } from '@obg/engine';
import { colorOf } from './cards';
import { MARKET_SIZE, ROUTE_POINTS, WILD, ids, type CardColor } from './constants';
import { routeBetween } from './map';
import { inZone, routeOf } from './queries';
import type { IronMeridianG } from './state';
import { ticketBetween } from './tickets';

export const SCENARIO_PLAYERS = ['p0', 'p1'] as const;

export interface Arrangement {
  /** Each listed player's whole hand, by colour; cards come out of the deck. */
  hands?: Partial<Record<PlayerId, CardColor[]>>;
  /** The five face-up cards, by colour. */
  market?: CardColor[];
  /** Cards put on top of the deck, by colour; the first is drawn first. */
  deckTop?: CardColor[];
  /** Routes each player owns; their trains and points are counted. */
  routes?: Partial<Record<PlayerId, string[]>>;
  stations?: Partial<Record<PlayerId, string[]>>;
  /** Each listed player's kept tickets (others keep what they were dealt). */
  tickets?: Partial<Record<PlayerId, string[]>>;
  /** Tickets put on top of the ticket pile; the first is drawn first. */
  ticketTop?: string[];
  /** Trains left, set after the routes are counted. */
  trains?: Partial<Record<PlayerId, number>>;
  current?: PlayerId;
}

/**
 * Rearranges a freshly set-up state (call from a Scenario `setup`). The start is skipped: every
 * player keeps their tickets and play is in the main phase.
 */
export function arrange(draft: GameState<IronMeridianG>, a: Arrangement): void {
  const t = draft.table;
  const fetch = (color: CardColor): string => {
    const card = [...inZone(draft, ids.DECK)].reverse().find((c) => colorOf(t, c) === color);
    if (card === undefined) throw new EngineError(`No ${color} card left in the deck`);
    return card;
  };

  for (const p of draft.ctx.players) {
    const want = a.tickets?.[p];
    if (want) moveEntities(t, [...inZone(draft, ids.offer(p))], ids.TICKETS, 'bottom');
    moveEntities(t, want ?? [...inZone(draft, ids.offer(p))], ids.tickets(p));
  }
  if (a.ticketTop) moveEntities(t, [...a.ticketTop].reverse(), ids.TICKETS);
  draft.ctx.phase = 'main';

  for (const [p, colors] of Object.entries(a.hands ?? {})) {
    moveEntities(t, [...inZone(draft, ids.hand(p))], ids.DECK, 'bottom');
    for (const c of colors ?? []) moveEntities(t, [fetch(c)], ids.hand(p));
  }
  if (a.market) {
    for (let i = 0; i < MARKET_SIZE; i++) moveEntities(t, [...inZone(draft, ids.slot(i))], ids.DECK, 'bottom');
    a.market.forEach((c, i) => moveEntities(t, [fetch(c)], ids.slot(i)));
  }
  if (a.deckTop) {
    const cards = a.deckTop.map((c) => {
      const card = fetch(c);
      moveEntities(t, [card], ids.DISCARD);
      return card;
    });
    moveEntities(t, cards.reverse(), ids.DECK);
  }

  for (const [p, routes] of Object.entries(a.routes ?? {})) {
    for (const id of routes ?? []) {
      draft.g.routes[id] = p;
      draft.g.trains[p]! -= routeOf(id).length;
      draft.g.score[p]! += ROUTE_POINTS[routeOf(id).length]!;
    }
  }
  for (const [p, cities] of Object.entries(a.stations ?? {})) for (const c of cities ?? []) draft.g.stations[c] = p;
  Object.assign(draft.g.trains, a.trains);

  if (a.current !== undefined) {
    if (!draft.ctx.players.includes(a.current)) throw new EngineError(`Unknown player: ${a.current}`);
    draft.ctx.currentPlayer = a.current;
  }
}

export type IronMeridianScenarioId = 'setup' | 'draw-cards' | 'claim' | 'ferry' | 'tunnel' | 'tickets' | 'station' | 'last-round';

const players = [...SCENARIO_PLAYERS];
type Script = NonNullable<Scenario<IronMeridianG>['script']>;

const sc = (id: IronMeridianScenarioId, a: Arrangement | null, script: Script = []): Scenario<IronMeridianG> => ({
  id,
  players,
  ...(a ? { setup: (draft: GameState<IronMeridianG>) => arrange(draft, { current: 'p0', ...a }) } : {}),
  script,
});

const move = (player: PlayerId, name: string, payload: unknown) => ({ player, move: name, payload });
const claim = (player: PlayerId, route: string, color: string | null, wilds = 0) => move(player, 'claimRoute', { route, color, wilds });

const MARKET: CardColor[] = ['red', 'blue', 'green', 'yellow', 'white'];

export const ironMeridianScenarios: Record<IronMeridianScenarioId, Scenario<IronMeridianG>> = {
  // A fresh two-player table: four cards each, five face up, a long ticket and three more to choose from.
  setup: sc('setup', null),
  // p0 takes the face-up red card (a new one is dealt in its place), then a card from the deck.
  'draw-cards': sc('draw-cards', { market: MARKET }, [move('p0', 'drawCard', { from: 0 }), move('p0', 'drawCard', { from: 'deck' })]),
  // p0 claims the green Ashford–Corvel track with 2 green cards and an engine: 3 trains, 4 points.
  // p1 claims the gray Kelvane–Corvel route with 3 yellow cards.
  claim: sc(
    'claim',
    { hands: { p0: ['green', 'green', WILD, 'red'], p1: ['yellow', 'yellow', 'yellow', 'black'] } },
    [claim('p0', routeBetween('ashford', 'corvel', 'green'), 'green', 1), claim('p1', routeBetween('kelvane', 'corvel'), 'yellow')],
  ),
  // The Skerry–Brightspire ferry has 2 engine spaces: p0 pays 2 engines and 2 blue cards.
  ferry: sc('ferry', { hands: { p0: [WILD, WILD, 'blue', 'blue', 'red'] } }, [claim('p0', routeBetween('skerry', 'brightspire'), 'blue', 2)]),
  // p0 plays 2 red on the Highcrag–Stonehollow tunnel. The deck shows red, green and an engine:
  // 2 extra cards, which p0 pays with a red and an engine.
  tunnel: sc('tunnel', { hands: { p0: ['red', 'red', 'red', WILD, 'blue'] }, deckTop: ['red', 'green', WILD] }, [
    claim('p0', routeBetween('highcrag', 'stonehollow'), 'red'),
    move('p0', 'payTunnel', { wilds: 1 }),
  ]),
  // p0 draws three tickets and keeps one; the other two go under the pile.
  tickets: sc('tickets', { ticketTop: [ticketBetween('elmrow', 'highcrag'), ticketBetween('norhaven', 'zephyr'), ticketBetween('saline', 'yarrow')] }, [
    move('p0', 'drawTickets', {}),
    move('p0', 'keepTickets', { keep: [ticketBetween('elmrow', 'highcrag')] }),
  ]),
  // p0 already has a station in Corvel; the second, in Tallow, costs 2 cards of one colour.
  station: sc('station', { stations: { p0: ['corvel'] }, hands: { p0: ['orange', 'orange', 'blue'] } }, [
    move('p0', 'buildStation', { city: 'tallow', color: 'orange', wilds: 0 }),
  ]),
  // p0 is down to 4 trains and claims a 2-train route: the last round starts. p1 plays once more,
  // then p0 spends its last 2 trains and the game ends. p0's line joins Kelvane and Thornwick.
  'last-round': sc(
    'last-round',
    {
      routes: {
        p0: [routeBetween('kelvane', 'corvel'), routeBetween('corvel', 'thornwick'), routeBetween('frostmere', 'kelvane')],
        p1: [routeBetween('lindqvist', 'oskarne'), routeBetween('oskarne', 'valecross', 'orange')],
      },
      tickets: { p0: [ticketBetween('kelvane', 'thornwick')], p1: [ticketBetween('vargstad', 'valecross')] },
      trains: { p0: 4, p1: 20 },
      hands: { p0: ['red', 'red', 'yellow', 'yellow'], p1: ['white', 'white', 'white', 'white'] },
    },
    [
      claim('p0', routeBetween('ashford', 'thornwick'), 'red'),
      claim('p1', routeBetween('umberlee', 'valecross'), 'white'),
      claim('p0', routeBetween('kelvane', 'duskwater', 'yellow'), 'yellow'),
    ],
  ),
};
