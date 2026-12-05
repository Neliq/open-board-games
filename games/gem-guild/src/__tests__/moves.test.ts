import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, type GameState, type MoveResult } from '@obg/engine';
import { CARDS } from '../cards';
import { ids, type Token } from '../constants';
import { gemGuild } from '../definition';
import type { BuyPayload, TakeGemsPayload } from '../moves';
import { bonusesOf, canAfford, costAfterBonuses, marketCards, prestigeOf, tokenCount } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { GemGuildG, TokenCounts } from '../state';

type S = GameState<GemGuildG>;

const table = (a: Arrangement = {}): S =>
  createScenarioMatch<GemGuildG>(gemGuild, {
    id: 'moves',
    players: ['p0', 'p1'],
    seed: 1,
    setup: (d) => arrange(d, { current: 'p0', ...a }),
  });
const play = (s: S, move: string, payload: unknown) => applyMove(gemGuild, s, s.ctx.currentPlayer, { move, payload });
const ok = (r: MoveResult<GemGuildG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const error = (r: MoveResult<GemGuildG>) => (r.ok ? 'ok' : r.error);
const zone = (s: S, id: string) => s.table.zones[id]!.entities;
const legal = (s: S, move: string) => enumerateLegal(gemGuild, s, s.ctx.currentPlayer).filter((m) => m.move === move);
const NO_GEMS = { white: 0, blue: 0, green: 0, red: 0, black: 0 };

describe('take gems', () => {
  it('takes three different gems and ends the turn', () => {
    const r = ok(play(table(), 'takeGems', { gems: ['white', 'blue', 'green'] }));
    expect(r.state.g.tokens.p0).toEqual({ white: 1, blue: 1, green: 1, red: 0, black: 0, gold: 0 });
    expect(r.state.g.supply).toEqual({ white: 3, blue: 3, green: 3, red: 4, black: 4, gold: 5 });
    expect(r.events).toEqual([
      { type: 'GemsTaken', player: 'p0', gems: ['white', 'blue', 'green'] },
      { type: 'TurnEnded', player: 'p0' },
    ]);
    expect(r.state.ctx.currentPlayer).toBe('p1');
  });

  it('takes two of a colour only from a pile of at least 4', () => {
    const s = table({ supply: { red: 3 } });
    expect(error(play(s, 'takeGems', { gems: ['red', 'red'] }))).toMatch(/need 4/);
    const r = ok(play(s, 'takeGems', { gems: ['blue', 'blue'] }));
    expect(r.state.g.supply.blue).toBe(2);
    expect(r.state.g.tokens.p0!.blue).toBe(2);
    expect(legal(s, 'takeGems').some((m) => (m.payload as TakeGemsPayload).gems.join() === 'red,red')).toBe(false);
  });

  it('must take three different colours while three are left', () => {
    const s = table({ supply: { white: 0 } });
    for (const gems of [['blue'], ['blue', 'green'], ['blue', 'blue', 'green'], ['blue', 'green', 'blue'], ['white', 'blue', 'green']]) {
      expect(error(play(s, 'takeGems', { gems })), gems.join()).not.toBe('ok');
    }
    expect(error(play(s, 'takeGems', { gems: ['blue', 'green', 'red', 'black'] }))).toMatch(/invalid payload/);
    expect(error(play(s, 'takeGems', { gems: [] }))).toMatch(/invalid payload/);
    ok(play(s, 'takeGems', { gems: ['blue', 'green', 'black'] }));
  });

  it('takes one of each colour left when fewer than three are left', () => {
    const s = table({ supply: { ...NO_GEMS, red: 2, black: 5 } });
    expect(error(play(s, 'takeGems', { gems: ['red'] }))).toBe('take one of every colour left');
    expect(error(play(s, 'takeGems', { gems: ['red', 'red'] }))).toMatch(/need 4/);
    expect(legal(s, 'takeGems').map((m) => m.payload)).toEqual([{ gems: ['red', 'black'] }, { gems: ['black', 'black'] }]);
    ok(play(s, 'takeGems', { gems: ['red', 'black'] }));
    ok(play(table({ supply: { ...NO_GEMS, black: 1 } }), 'takeGems', { gems: ['black'] }));
  });

  it('cannot take from an empty supply', () => {
    const s = table({ supply: NO_GEMS });
    expect(error(play(s, 'takeGems', { gems: ['white'] }))).toBe('that pile is empty');
    expect(legal(s, 'takeGems')).toEqual([]);
  });
});

describe('reserve', () => {
  it('reserves a face-up card, takes a gold and deals the deck’s top card into the same slot', () => {
    const s = table();
    const card = marketCards(s, 2)[1]!;
    const top = zone(s, ids.deck(2)).at(-1);
    const r = ok(play(s, 'reserve', { card }));
    expect(zone(r.state, ids.reserve('p0'))).toEqual([card]);
    expect(marketCards(r.state, 2)[1]).toBe(top);
    expect(r.state.g.tokens.p0!.gold).toBe(1);
    expect(r.state.g.supply.gold).toBe(4);
    expect(r.events).toEqual([
      { type: 'CardReserved', player: 'p0', level: 2, card, gold: true },
      { type: 'CardDealt', level: 2, slot: 1, card: top },
      { type: 'TurnEnded', player: 'p0' },
    ]);
  });

  it('reserves the top card of a deck unseen', () => {
    const s = table();
    const top = zone(s, ids.deck(3)).at(-1)!;
    const r = ok(play(s, 'reserve', { card: 'deck:3' }));
    expect(zone(r.state, ids.reserve('p0'))).toEqual([top]);
    expect(zone(r.state, ids.deck(3))).toHaveLength(15);
    expect(marketCards(r.state, 3)).toEqual(marketCards(s, 3));
    expect(r.events[0]).toEqual({ type: 'CardReserved', player: 'p0', level: 3, card: null, gold: true });
    expect(JSON.stringify(r.events)).not.toContain(top);
  });

  it('allows at most 3 reserved cards', () => {
    const s = table({ reserve: { p0: ['card:1:0', 'card:2:0', 'card:3:0'] } });
    expect(error(play(s, 'reserve', { card: marketCards(s, 1)[0] }))).toMatch(/3 reserved/);
    expect(error(play(s, 'reserve', { card: 'deck:1' }))).toMatch(/3 reserved/);
    expect(legal(s, 'reserve')).toEqual([]);
    expect(legal(table({ reserve: { p0: ['card:1:0', 'card:2:0'] } }), 'reserve')).toHaveLength(15);
  });

  it('still reserves once the gold is gone, without a gold', () => {
    const r = ok(play(table({ supply: { gold: 0 } }), 'reserve', { card: 'deck:1' }));
    expect(r.events[0]).toMatchObject({ type: 'CardReserved', gold: false });
    expect(r.state.g.tokens.p0!.gold).toBe(0);
    expect(r.state.g.supply.gold).toBe(0);
  });

  it('leaves the slot empty once the deck is empty, and cannot reserve blind from it', () => {
    const s = createScenarioMatch<GemGuildG>(gemGuild, {
      id: 'empty-deck',
      players: ['p0', 'p1'],
      setup: (d) => {
        d.table.zones[ids.deck(1)]!.entities = [];
      },
    });
    expect(error(play(s, 'reserve', { card: 'deck:1' }))).toBe('that card cannot be reserved');
    const card = marketCards(s, 1)[2]!;
    const r = ok(play(s, 'reserve', { card }));
    expect(marketCards(r.state, 1)[2]).toBeNull();
    expect(r.events.map((e) => e.type)).toEqual(['CardReserved', 'TurnEnded']);
    expect(legal(r.state, 'reserve').map((m) => m.payload)).not.toContainEqual({ card: 'deck:1' });
  });

  it('cannot reserve a card that is not face up', () => {
    const s = table();
    expect(error(play(s, 'reserve', { card: zone(s, ids.deck(1))[0] }))).toBe('that card cannot be reserved');
    expect(error(play(s, 'reserve', { card: 'deck:4' }))).toBe('that card cannot be reserved');
  });
});

describe('buy', () => {
  // card:2:0 is a white card worth 1: 3 blue, 2 green, 2 black. p0 owns 2 blue and 1 green bonus.
  const shop = (tokens: Partial<TokenCounts>) =>
    table({
      market: { 'market:2:0': 'card:2:0' },
      tableau: { p0: ['card:1:1', 'card:1:6', 'card:1:2'] },
      tokens: { p0: tokens },
    });

  it('pays the price minus bonuses, matching gems first and gold for the rest', () => {
    const s = shop({ blue: 1, green: 2, black: 1, gold: 2 });
    expect(costAfterBonuses(s, 'p0', 'card:2:0')).toEqual({ blue: 1, green: 1, black: 2 });
    expect(costAfterBonuses(s, 'p0', CARDS['card:2:0']!)).toEqual({ blue: 1, green: 1, black: 2 });
    expect(canAfford(s, 'p0', 'card:2:0')).toBe(true);
    const top = zone(s, ids.deck(2)).at(-1);
    const r = ok(play(s, 'buy', { card: 'card:2:0' }));
    expect(r.state.g.tokens.p0).toEqual({ white: 0, blue: 0, green: 1, red: 0, black: 0, gold: 1 });
    expect(r.state.g.supply).toEqual({ white: 4, blue: 4, green: 3, red: 4, black: 4, gold: 4 });
    expect(zone(r.state, ids.tableau('p0'))).toEqual(['card:1:1', 'card:1:6', 'card:1:2', 'card:2:0']);
    expect(bonusesOf(r.state, 'p0')).toEqual({ white: 1, blue: 2, green: 1, red: 0, black: 0 });
    expect(prestigeOf(r.state, 'p0')).toBe(1);
    expect(r.events).toEqual([
      { type: 'CardBought', player: 'p0', card: 'card:2:0', paid: { blue: 1, green: 1, black: 1, gold: 1 } },
      { type: 'CardDealt', level: 2, slot: 0, card: top },
      { type: 'TurnEnded', player: 'p0' },
    ]);
  });

  it('cannot buy without enough gems and gold', () => {
    const s = shop({ blue: 1, green: 1, black: 1 });
    expect(canAfford(s, 'p0', 'card:2:0')).toBe(false);
    expect(error(play(s, 'buy', { card: 'card:2:0' }))).toBe('not enough gems for that card');
    expect(legal(s, 'buy')).toEqual([]);
  });

  it('gets a card for free once bonuses cover its whole price', () => {
    // card:1:0 (white) costs 1 blue, 1 green, 1 red.
    const s = table({ market: { 'market:1:0': 'card:1:0' }, tableau: { p0: ['card:1:1', 'card:1:2', 'card:1:3'] } });
    const r = ok(play(s, 'buy', { card: 'card:1:0' }));
    expect(r.events[0]).toEqual({ type: 'CardBought', player: 'p0', card: 'card:1:0', paid: {} });
  });

  it('buys from its own reserve but never from another player’s, nor from a deck', () => {
    // card:1:5 (white) costs 1 green and 2 black: p0 could pay for it.
    const s = table({
      reserve: { p0: ['card:1:0'], p1: ['card:1:5'] },
      tableau: { p0: ['card:1:1', 'card:1:2', 'card:1:3'] },
      tokens: { p0: { black: 2 } },
    });
    expect(error(play(s, 'buy', { card: 'card:1:5' }))).toBe('that card cannot be bought');
    expect(error(play(s, 'buy', { card: zone(s, ids.deck(1))[0] }))).toBe('that card cannot be bought');
    const r = ok(play(s, 'buy', { card: 'card:1:0' }));
    expect(zone(r.state, ids.reserve('p0'))).toEqual([]);
    expect(zone(r.state, ids.tableau('p0'))).toContain('card:1:0');
    expect(r.events.map((e) => e.type)).toEqual(['CardBought', 'TurnEnded']);
  });
});

describe('ten tokens at most', () => {
  const nine = { white: 2, blue: 2, green: 2, red: 2, black: 1 };
  const ten = { white: 2, blue: 2, green: 2, red: 2, black: 2 };

  it('returns exactly the tokens above 10, which may be ones just taken', () => {
    const s = table({ tokens: { p0: nine } });
    const take = (discard?: Token[]) => play(s, 'takeGems', { gems: ['green', 'red', 'black'], discard });
    expect(error(take())).toBe('return exactly 2 tokens');
    expect(error(take(['white']))).toBe('return exactly 2 tokens');
    expect(error(take(['white', 'white', 'blue']))).toBe('return exactly 2 tokens');
    expect(error(take(['gold', 'white']))).toBe('not enough gold tokens to return');
    const r = ok(take(['black', 'black']));
    expect(tokenCount(r.state, 'p0')).toBe(10);
    expect(r.state.g.tokens.p0!.black).toBe(0);
    expect(r.state.g.supply.black).toBe(4);
    expect(r.events).toEqual([
      { type: 'GemsTaken', player: 'p0', gems: ['green', 'red', 'black'] },
      { type: 'TokensReturned', player: 'p0', tokens: ['black', 'black'] },
      { type: 'TurnEnded', player: 'p0' },
    ]);
  });

  it('returns nothing within the limit', () => {
    const s = table({ tokens: { p0: { white: 1 } } });
    expect(error(play(s, 'takeGems', { gems: ['white', 'blue', 'green'], discard: ['white'] }))).toBe('no tokens to return');
    ok(play(s, 'takeGems', { gems: ['white', 'blue', 'green'], discard: [] }));
  });

  it('a reserve at 10 tokens returns one token (the new gold will do), unless no gold is left', () => {
    const s = table({ tokens: { p0: ten } });
    expect(error(play(s, 'reserve', { card: 'deck:1' }))).toBe('return exactly 1 token');
    const r = ok(play(s, 'reserve', { card: 'deck:1', discard: ['gold'] }));
    expect(r.state.g.tokens.p0!.gold).toBe(0);
    expect(r.state.g.supply.gold).toBe(5);
    ok(play(table({ tokens: { p0: ten }, supply: { gold: 0 } }), 'reserve', { card: 'deck:1' }));
  });

  it('lists every distinct set of tokens to return', () => {
    const s = table({ tokens: { p0: ten } });
    const discards = legal(s, 'takeGems')
      .map((m) => m.payload as TakeGemsPayload)
      .filter((p) => p.gems.join() === 'white,blue,green')
      .map((p) => p.discard!);
    // 3 tokens out of white, blue, green (3 each), red, black (2 each): C(7,3) = 35 minus red×3 and black×3.
    expect(discards).toHaveLength(33);
    expect(new Set(discards.map((d) => d.join())).size).toBe(33);
    expect(discards).toContainEqual(['white', 'white', 'white']);
    expect(discards).not.toContainEqual(['red', 'red', 'red']);
  });
});

describe('nobles', () => {
  // noble:0 wants 4 white + 4 green; noble:7 wants 3 green, 3 red, 3 white; noble:9 3 black, 3 white, 3 green.
  // card:1:17 is green and costs 1 red, 1 white, 2 blue.
  const WHITE = ['card:1:0', 'card:1:5', 'card:1:10', 'card:1:15'];
  const GREEN = ['card:1:2', 'card:1:7', 'card:1:12'];
  const RED = ['card:1:3', 'card:1:8', 'card:1:13'];
  const BLACK = ['card:1:4', 'card:1:9', 'card:1:14'];
  const court = (tableau: string[]) =>
    table({
      nobles: ['noble:0', 'noble:7', 'noble:9'],
      market: { 'market:1:0': 'card:1:17' },
      tableau: { p0: tableau },
      tokens: { p0: { blue: 2, red: 1 } },
    });

  it('a noble whose needs the bonuses meet visits at the end of the turn', () => {
    const s = court([...WHITE, ...GREEN]);
    expect(error(play(s, 'buy', { card: 'card:1:17', noble: 'noble:7' }))).toBe('that noble cannot visit');
    const r = ok(play(s, 'buy', { card: 'card:1:17' }));
    expect(r.events.map((e) => e.type)).toEqual(['CardBought', 'CardDealt', 'NobleVisited', 'TurnEnded']);
    expect(r.events).toContainEqual({ type: 'NobleVisited', player: 'p0', noble: 'noble:0' });
    expect(zone(r.state, ids.noblesOf('p0'))).toEqual(['noble:0']);
    expect(zone(r.state, ids.NOBLES)).toEqual(['noble:7', 'noble:9']);
    expect(prestigeOf(r.state, 'p0')).toBe(3);
  });

  it('when several qualify the player picks one; another may visit on a later turn', () => {
    const s = court([...WHITE.slice(0, 3), ...GREEN.slice(0, 2), ...RED, ...BLACK]);
    expect(error(play(s, 'buy', { card: 'card:1:17' }))).toBe('choose which noble visits');
    expect(error(play(s, 'buy', { card: 'card:1:17', noble: 'noble:0' }))).toBe('that noble cannot visit');
    const choices = legal(s, 'buy').filter((m) => (m.payload as BuyPayload).card === 'card:1:17');
    expect(choices.map((m) => m.payload)).toEqual([
      { card: 'card:1:17', noble: 'noble:7' },
      { card: 'card:1:17', noble: 'noble:9' },
    ]);
    const r = ok(play(s, 'buy', { card: 'card:1:17', noble: 'noble:9' }));
    expect(r.events.filter((e) => e.type === 'NobleVisited')).toEqual([{ type: 'NobleVisited', player: 'p0', noble: 'noble:9' }]);
    expect(zone(r.state, ids.NOBLES)).toEqual(['noble:0', 'noble:7']);
    const p1 = ok(play(r.state, 'takeGems', { gems: ['white', 'blue', 'green'] }));
    const later = ok(play(p1.state, 'takeGems', { gems: ['white', 'blue', 'green'] }));
    expect(later.events).toContainEqual({ type: 'NobleVisited', player: 'p0', noble: 'noble:7' });
    expect(prestigeOf(later.state, 'p0')).toBe(6);
  });

  it('nobody visits a player who does not qualify', () => {
    const r = ok(play(table(), 'takeGems', { gems: ['white', 'blue', 'green'] }));
    expect(r.events.map((e) => e.type)).not.toContain('NobleVisited');
    const s = table({ nobles: ['noble:0', 'noble:7', 'noble:9'] });
    expect(error(play(s, 'takeGems', { gems: ['white', 'blue', 'green'], noble: 'noble:0' }))).toBe('that noble cannot visit');
  });
});

describe('pass', () => {
  it('is illegal while any other action is possible', () => {
    expect(error(play(table(), 'pass', {}))).toBe('you can still take, reserve or buy');
    expect(legal(table(), 'pass')).toEqual([]);
    // No gems left, but a card can still be reserved.
    expect(error(play(table({ supply: NO_GEMS }), 'pass', {}))).toBe('you can still take, reserve or buy');
  });

  it('is the only move when nothing can be taken, reserved or bought', () => {
    const s = table({ supply: NO_GEMS, reserve: { p0: ['card:3:0', 'card:3:1', 'card:3:2'] } });
    expect(enumerateLegal(gemGuild, s, 'p0')).toEqual([{ move: 'pass', payload: {} }]);
    const r = ok(play(s, 'pass', {}));
    expect(r.events).toEqual([{ type: 'TurnEnded', player: 'p0' }]);
    expect(r.state.ctx.currentPlayer).toBe('p1');
  });
});
