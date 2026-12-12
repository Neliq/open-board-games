import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createScenarioMatch, enumerateLegal, type GameState, type MoveResult } from '@obg/engine';
import { colorOf, handCounts } from '../cards';
import { WILD, ids, type CardColor } from '../constants';
import { ironMeridian } from '../definition';
import { ROUTES, routeBetween } from '../map';
import { finalScores, longestLine, routeOf } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { IronMeridianG } from '../state';
import { ticketBetween } from '../tickets';

type S = GameState<IronMeridianG>;

const table = (a: Arrangement = {}, players = ['p0', 'p1']): S =>
  createScenarioMatch<IronMeridianG>(ironMeridian, { id: 'moves', players, seed: 1, setup: (d) => arrange(d, { current: 'p0', ...a }) });
const play = (s: S, move: string, payload: unknown = {}) => applyMove(ironMeridian, s, s.ctx.currentPlayer, { move, payload });
const ok = (r: MoveResult<IronMeridianG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const error = (r: MoveResult<IronMeridianG>) => (r.ok ? 'ok' : r.error);
const zone = (s: S, id: string) => s.table.zones[id]!.entities;
const colors = (s: S, id: string) => zone(s, id).map((c) => colorOf(s.table, c));
const claim = (s: S, route: string, color: string | null, wilds = 0) => play(s, 'claimRoute', { route, color, wilds });

const GREEN = routeBetween('ashford', 'corvel', 'green');
const ORANGE = routeBetween('ashford', 'corvel', 'orange');
const GRAY3 = routeBetween('kelvane', 'corvel');
const FERRY = routeBetween('skerry', 'brightspire');
const TUNNEL = routeBetween('highcrag', 'stonehollow');

describe('the start', () => {
  it('each player keeps at least 2 of 4 tickets in seat order, then the first seat plays', () => {
    let s = createMatch(ironMeridian, { players: ['a', 'b'], seed: 2 });
    const offer = zone(s, ids.offer('a'));
    expect(error(play(s, 'keepTickets', { keep: [offer[0]] }))).toBe('keep at least 2 tickets');
    expect(error(play(s, 'drawCard', { from: 'deck' }))).toMatch(/not allowed in phase pick/);
    s = ok(play(s, 'keepTickets', { keep: offer.slice(0, 2) })).state;
    expect(zone(s, ids.tickets('a'))).toEqual(offer.slice(0, 2));
    expect(zone(s, ids.BOX)).toEqual(expect.arrayContaining(offer.slice(2)));
    expect(s.ctx).toMatchObject({ currentPlayer: 'b', phase: 'pick' });
    s = ok(play(s, 'keepTickets', { keep: zone(s, ids.offer('b')) })).state;
    expect(s.ctx).toMatchObject({ currentPlayer: 'a', phase: 'main' });
  });

  it('nobody sees another player’s offer or hand', () => {
    const s = createMatch(ironMeridian, { players: ['a', 'b'], seed: 2 });
    const v = ironMeridian.playerView!(s, 'b');
    expect(zone(v, ids.offer('a')).every((id) => id.startsWith('hidden:'))).toBe(true);
    expect(zone(v, ids.hand('a')).every((id) => id.startsWith('hidden:'))).toBe(true);
    expect(zone(v, ids.offer('b')).some((id) => id.startsWith('hidden:'))).toBe(false);
  });
});

describe('drawing train cards', () => {
  const market: CardColor[] = ['red', WILD, 'blue', 'green', 'yellow'];

  it('takes two cards; a face-up one is replaced at once', () => {
    const s = table({ market });
    const r1 = ok(play(s, 'drawCard', { from: 0 }));
    expect(r1.events[0]).toEqual({ type: 'CardDrawn', player: 'p0', from: 0, color: 'red' });
    expect(r1.events[1]).toMatchObject({ type: 'CardDealt', slot: 0 });
    expect(r1.state.ctx).toMatchObject({ currentPlayer: 'p0', phase: 'draw' });
    expect(error(play(r1.state, 'drawCard', { from: 1 }))).toBe('a face-up engine cannot be your second card');
    expect(error(play(r1.state, 'claimRoute', { route: GREEN, color: 'green', wilds: 0 }))).toMatch(/not allowed in phase draw/);
    const r2 = ok(play(r1.state, 'drawCard', { from: 'deck' }));
    expect(r2.events[0]).toEqual({ type: 'CardDrawn', player: 'p0', from: 'deck' });
    expect(r2.state.ctx).toMatchObject({ currentPlayer: 'p1', phase: 'main' });
    expect(zone(r2.state, ids.hand('p0'))).toHaveLength(6);
  });

  it('a face-up engine is the only card that turn; a blind one counts as one', () => {
    const r = ok(play(table({ market }), 'drawCard', { from: 1 }));
    expect(r.state.ctx.currentPlayer).toBe('p1');
    const blind = ok(play(table({ deckTop: [WILD] }), 'drawCard', { from: 'deck' }));
    expect(blind.state.ctx).toMatchObject({ currentPlayer: 'p0', phase: 'draw' });
  });

  it('three face-up engines sweep the market', () => {
    const s = table({ market: ['red', WILD, WILD, 'green', 'yellow'], deckTop: [WILD, 'blue', 'blue', 'blue', 'blue', 'blue'] });
    const r = ok(play(s, 'drawCard', { from: 0 }));
    expect(r.events.map((e) => e.type)).toContain('MarketSwept');
    expect(Array.from({ length: 5 }, (_, i) => colors(r.state, ids.slot(i))[0])).toEqual(['blue', 'blue', 'blue', 'blue', 'blue']);
    expect(colors(r.state, ids.DISCARD).filter((c) => c === WILD)).toHaveLength(3);
  });

  it('shuffles the discard pile into a new deck when the deck runs out', () => {
    const s = table();
    const d = createScenarioMatch<IronMeridianG>(ironMeridian, {
      id: 'empty',
      players: ['p0', 'p1'],
      setup: (x) => {
        arrange(x, { current: 'p0' });
        x.table.zones[ids.DISCARD]!.entities = [...x.table.zones[ids.DECK]!.entities];
        x.table.zones[ids.DECK]!.entities = [];
      },
    });
    const r = ok(play(d, 'drawCard', { from: 'deck' }));
    expect(r.events[0]).toMatchObject({ type: 'DeckReshuffled' });
    expect(zone(r.state, ids.DISCARD)).toEqual([]);
    expect(zone(s, ids.DECK).length).toBeGreaterThan(0);
  });
});

describe('claiming routes', () => {
  it('pays a coloured route with its colour, engines filling in, and scores by length', () => {
    const s = table({ hands: { p0: ['green', 'green', WILD, 'red'] } });
    expect(error(claim(s, GREEN, 'red', 2))).toBe('this route needs green cards');
    expect(error(claim(s, GREEN, 'green', 0))).toBe('not enough cards');
    const r = ok(claim(s, GREEN, 'green', 1));
    expect(r.state.g.routes[GREEN]).toBe('p0');
    expect(r.state.g.trains.p0).toBe(42);
    expect(r.state.g.score.p0).toBe(4);
    expect(colors(r.state, ids.hand('p0'))).toEqual(['red']);
    expect(r.events[0]).toEqual({ type: 'RouteClaimed', player: 'p0', route: GREEN, color: 'green', wilds: 1, points: 4 });
  });

  it('pays a gray route in any one colour, or all engines', () => {
    const s = table({ hands: { p0: ['yellow', 'yellow', 'red', WILD, WILD, WILD] } });
    expect(error(claim(s, GRAY3, 'yellow', 0))).toBe('not enough cards');
    ok(claim(s, GRAY3, 'yellow', 1));
    ok(claim(s, GRAY3, null, 3));
    expect(error(claim(s, GRAY3, null, 2))).toMatch(/one colour/);
  });

  it('a ferry needs an engine per marked space', () => {
    const s = table({ hands: { p0: [WILD, 'blue', 'blue', 'blue', 'blue'] } });
    expect(routeOf(FERRY).ferry).toBe(2);
    expect(error(claim(s, FERRY, 'blue', 1))).toBe('this ferry needs 2 engines');
    ok(claim(table({ hands: { p0: [WILD, WILD, 'blue', 'blue'] } }), FERRY, 'blue', 2));
  });

  it('a double route: never both tracks; with 2-3 players only one is used', () => {
    const hands = { p0: ['orange', 'orange', 'orange'] as CardColor[], p1: ['orange', 'orange', 'orange'] as CardColor[] };
    expect(error(claim(table({ routes: { p0: [GREEN] }, hands }), ORANGE, 'orange'))).toBe('you already own the other track');
    expect(error(claim(table({ routes: { p1: [GREEN] }, hands }), ORANGE, 'orange'))).toMatch(/only one track/);
    ok(claim(table({ routes: { p1: [GREEN] }, hands }, ['p0', 'p1', 'p2', 'p3']), ORANGE, 'orange'));
  });

  it('cannot claim a taken route or one longer than the trains left', () => {
    const hands = { p0: ['green', 'green', 'green'] as CardColor[] };
    expect(error(claim(table({ routes: { p1: [GREEN] }, hands }, ['p0', 'p1', 'p2', 'p3']), GREEN, 'green'))).toBe('that route is taken');
    expect(error(claim(table({ hands, trains: { p0: 2 } }), GREEN, 'green'))).toBe('not enough trains left');
  });
});

describe('tunnels', () => {
  const hands = { p0: ['red', 'red', 'red', WILD, 'blue'] as CardColor[] };

  it('each turned-over card of the colour played, or engine, costs one more card', () => {
    const r = ok(claim(table({ hands, deckTop: ['red', 'green', WILD] }), TUNNEL, 'red'));
    expect(r.events[0]).toEqual({ type: 'TunnelRevealed', player: 'p0', route: TUNNEL, cards: ['red', 'green', WILD], extra: 2 });
    expect(r.state.ctx).toMatchObject({ currentPlayer: 'p0', phase: 'tunnel' });
    expect(r.state.g.routes[TUNNEL]).toBeUndefined();
    expect(colors(r.state, ids.TUNNEL)).toEqual(['red', 'red']);
    expect(enumerateLegal(ironMeridian, r.state, 'p0').map((m) => m.payload)).toEqual([{ wilds: 1 }, {}]);
    expect(error(play(r.state, 'payTunnel', { wilds: 0 }))).toBe('not enough cards for the tunnel');
    const paid = ok(play(r.state, 'payTunnel', { wilds: 1 }));
    expect(paid.state.g.routes[TUNNEL]).toBe('p0');
    expect(colors(paid.state, ids.hand('p0'))).toEqual(['blue']);
    expect(zone(paid.state, ids.REVEAL)).toEqual([]);
    expect(paid.events[0]).toMatchObject({ type: 'RouteClaimed', wilds: 1, points: 2 });
    expect(paid.state.ctx.currentPlayer).toBe('p1');
  });

  it('nothing matching: claimed at once', () => {
    const r = ok(claim(table({ hands, deckTop: ['green', 'blue', 'white'] }), TUNNEL, 'red'));
    expect(r.state.g.routes[TUNNEL]).toBe('p0');
    expect(colors(r.state, ids.DISCARD).slice(-3)).toEqual(expect.arrayContaining(['green', 'blue', 'white']));
  });

  it('giving up takes the cards back and ends the turn', () => {
    const s = ok(claim(table({ hands, deckTop: [WILD, WILD, WILD] }), TUNNEL, 'red')).state;
    const r = ok(play(s, 'abandonTunnel'));
    expect(handCounts(r.state, 'p0')).toMatchObject({ red: 3, wild: 1, blue: 1 });
    expect(r.state.g.routes[TUNNEL]).toBeUndefined();
    expect(r.state.ctx.currentPlayer).toBe('p1');
  });

  it('paid with engines only, only engines turned over count', () => {
    const r = ok(claim(table({ hands: { p0: [WILD, WILD, WILD] }, deckTop: ['red', WILD, 'red'] }), TUNNEL, null, 2));
    expect(r.state.g.tunnel).toEqual({ route: TUNNEL, color: null, extra: 1 });
    ok(play(r.state, 'payTunnel', { wilds: 1 }));
  });
});

describe('tickets', () => {
  it('draws three, keeps at least one, returns the rest under the pile', () => {
    const s = table();
    const top = zone(s, ids.TICKETS).slice(-3).reverse();
    const r = ok(play(s, 'drawTickets'));
    expect(zone(r.state, ids.offer('p0'))).toEqual(top);
    expect(error(play(r.state, 'keepTickets', { keep: ['ticket:999'] }))).toBe('keep only tickets you were offered');
    const k = ok(play(r.state, 'keepTickets', { keep: [top[1]] }));
    expect(zone(k.state, ids.tickets('p0'))).toContain(top[1]);
    expect(zone(k.state, ids.TICKETS).slice(0, 2)).toEqual([top[0], top[2]]);
    expect(k.state.ctx.currentPlayer).toBe('p1');
  });
});

describe('stations', () => {
  it('cost 1, then 2, then 3 cards of one colour, one per city', () => {
    const s = table({ hands: { p0: ['red', 'blue', 'blue', 'green', 'green', 'green'] }, stations: { p1: ['tallow'] } });
    expect(error(play(s, 'buildStation', { city: 'tallow', color: 'red', wilds: 0 }))).toBe('that city already has a station');
    const r = ok(play(s, 'buildStation', { city: 'corvel', color: 'red', wilds: 0 }));
    expect(r.state.g.stations.corvel).toBe('p0');
    const two = table({ hands: { p0: ['red', 'blue', 'blue'] }, stations: { p0: ['corvel'] } });
    expect(error(play(two, 'buildStation', { city: 'ironpass', color: 'red', wilds: 0 }))).toBe('not enough cards');
    ok(play(two, 'buildStation', { city: 'ironpass', color: 'blue', wilds: 0 }));
    const none = table({ hands: { p0: ['red'] }, stations: { p0: ['corvel', 'tallow', 'yarrow'] } });
    expect(error(play(none, 'buildStation', { city: 'ironpass', color: 'red', wilds: 0 }))).toBe('you have no stations left');
  });
});

describe('scoring', () => {
  it('finds the longest line through repeated cities, each route once', () => {
    const r = (a: string, b: string) => ROUTES[routeBetween(a, b)]!;
    const tail = r('thornwick', 'quarrow');
    // A star at Thornwick: the two longest arms, 3 + 3.
    expect(longestLine([r('ashford', 'thornwick'), r('corvel', 'thornwick'), tail])).toBe(6);
    // Close the triangle with Ashford–Corvel: Quarrow, Thornwick, Ashford, Corvel, Thornwick again: 3 + 2 + 3 + 3.
    expect(longestLine([r('ashford', 'thornwick'), r('corvel', 'thornwick'), tail, ROUTES[GREEN]!])).toBe(11);
    expect(longestLine([])).toBe(0);
  });

  it('a station borrows the one rival route that completes the most', () => {
    const s = table({
      routes: { p0: [routeBetween('kelvane', 'corvel')], p1: [routeBetween('corvel', 'thornwick'), GREEN] },
      stations: { p0: ['corvel'] },
      tickets: { p0: [ticketBetween('kelvane', 'thornwick')], p1: [] },
    });
    const f = finalScores(s);
    expect(f.p0!.borrowed).toEqual({ corvel: routeBetween('corvel', 'thornwick') });
    expect(f.p0!.tickets).toEqual([{ id: ticketBetween('kelvane', 'thornwick'), points: 6, done: true }]);
    expect(f.p0!.stationPoints).toBe(8);
    // p1's line (3 + 3) beats p0's 3.
    expect(f.p1!.longestBonus).toBe(10);
    expect(f.p0!.total).toBe(4 + 6 + 8);
  });

  it('an unfinished ticket costs its value', () => {
    const s = table({ tickets: { p0: [ticketBetween('kelvane', 'thornwick')] } });
    expect(finalScores(s).p0!.ticketPoints).toBe(-6);
  });
});

describe('the end', () => {
  it('2 trains or fewer starts the last round: everyone plays once more, then the game ends', () => {
    let s = table({ trains: { p0: 5 }, hands: { p0: ['green', 'green', 'green', 'red', 'red'] } });
    let r = ok(claim(s, GREEN, 'green'));
    expect(r.events).toContainEqual({ type: 'LastRound', player: 'p0' });
    expect(r.state.g.finalTurns).toBe(2);
    s = ok(play(r.state, 'drawCard', { from: 'deck' })).state;
    s = ok(play(s, 'drawCard', { from: 'deck' })).state;
    expect(s.ctx.gameover).toBeUndefined();
    r = ok(play(s, 'drawTickets'));
    r = ok(play(r.state, 'keepTickets', { keep: [zone(r.state, ids.offer('p0'))[0]] }));
    expect(r.state.ctx.gameover).toBeDefined();
    expect(r.state.g.final).not.toBeNull();
    expect(r.events.at(-1)).toMatchObject({ type: 'GameWon' });
  });

  it('pass only when nothing else is possible', () => {
    expect(error(play(table(), 'pass'))).toBe('you can still draw, claim or build');
  });
});
