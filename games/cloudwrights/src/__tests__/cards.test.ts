import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, moveEntities, type GameState, type MoveResult } from '@obg/engine';
import { CARDS, CARD_IDS, cardKey } from '../cards';
import { MARKET_SIZE, ids } from '../constants';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { isFaceUp, pointsOf } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
type Draft = Parameters<Parameters<typeof createScenarioMatch<CloudwrightsG>>[1]['setup'] & {}>[0];

/** Puts `id` in market slot 0 (the card it displaces goes under the deck). */
function stock(d: Draft, id: string): void {
  const t = d.table;
  const old = t.zones[ids.slot(0)]!.entities[0];
  if (old === id) return;
  if (old !== undefined) moveEntities(t, [old], ids.DECK);
  moveEntities(t, [id], ids.slot(0));
}

const table = (a: Arrangement = {}, market?: string, players = ['p0', 'p1', 'p2']): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'cards',
    players,
    seed: 5,
    setup: (d) => {
      arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a });
      if (market) stock(d, market);
    },
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const fail = (r: MoveResult<CloudwrightsG>) => {
  if (r.ok) throw new Error('expected a rejection');
  return r.error;
};
const mv = (s: S, p: string, move: string, payload: object) => applyMove(cloudwrights, s, p, { move, payload });
const buy = (s: S, card: string, p = 'p0') => mv(s, p, 'buyCard', { card });
const play = (s: S, card: string, extra: object = {}, p = 'p0') => mv(s, p, 'playEvent', { card, ...extra });

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const edge = (a: string, b: string) => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;
const corner = (...h: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, h))!;

describe('the deck', () => {
  it('has 30 cards matching the card table', () => {
    expect(CARD_IDS).toHaveLength(30);
    expect(Object.values(CARDS).reduce((n, c) => n + c.count, 0)).toBe(30);
    const counts = Object.fromEntries(Object.values(CARDS).map((c) => [c.key, c.count]));
    expect(counts).toEqual({
      skyFerry: 2, crystalLens: 2, granary: 2, tradeGuild: 2, stormWard: 1, prospector: 2, timberMill: 1,
      tailwind: 3, windfall: 3, gale: 3, expedition: 2, levy: 2, skyShrine: 3, greatBeacon: 2,
    });
    expect(CARDS.greatBeacon).toMatchObject({ kind: 'monument', points: 2, cost: { crystal: 3, stone: 2, gold: 1 } });
    expect(CARDS.skyShrine).toMatchObject({ kind: 'monument', points: 1, cost: { crystal: 2, stone: 1, grain: 1 } });
  });
});

describe('buying cards', () => {
  it('pays, takes the card and refills the slot from the deck top', () => {
    const s = table({ hands: { p0: { timber: 1, crystal: 2 } } }, 'card:skyFerry:0');
    const top = s.table.zones[ids.DECK]!.entities.at(-1)!;
    const r = ok(buy(s, 'card:skyFerry:0'));
    expect(r.state.g.hands.p0).toEqual({ crystal: 1 });
    expect(r.state.table.zones[ids.cards('p0')]!.entities).toEqual(['card:skyFerry:0']);
    expect(r.state.table.zones[ids.slot(0)]!.entities).toEqual([top]);
    expect(r.state.table.zones[ids.DECK]!.entities).not.toContain(top);
    expect(r.events).toContainEqual({ type: 'CardBought', player: 'p0', card: 'card:skyFerry:0', key: 'skyFerry', slot: 0 });
  });

  it('pays a missing resource with gold', () => {
    const s = table({ hands: { p0: { timber: 1, gold: 1 } } }, 'card:skyFerry:0');
    expect(ok(buy(s, 'card:skyFerry:0')).state.g.hands.p0).toEqual({});
  });

  it('leaves the slot empty when the deck is out', () => {
    const s = createScenarioMatch<CloudwrightsG>(cloudwrights, {
      id: 'empty',
      players: ['p0', 'p1'],
      seed: 5,
      setup: (d) => {
        arrange(d, { phase: 'act', current: 'p0', hands: { p0: { crystal: 2 } } });
        stock(d, 'card:crystalLens:0');
        moveEntities(d.table, [...d.table.zones[ids.DECK]!.entities], ids.DISCARD);
      },
    });
    const r = ok(buy(s, 'card:crystalLens:0'));
    expect(r.state.table.zones[ids.slot(0)]!.entities).toEqual([]);
    expect(r.state.table.zones[ids.slot(1)]!.entities).toHaveLength(1);
  });

  it('rejects a second copy of a held charter but not of an event or monument', () => {
    const held = table({ hands: { p0: { crystal: 5 } }, cards: { p0: ['card:crystalLens:0'] } }, 'card:crystalLens:1');
    expect(fail(buy(held, 'card:crystalLens:1'))).toMatch(/already hold/);
    const levy = table({ hands: { p0: { crystal: 5 } }, cards: { p0: ['card:levy:0'] } }, 'card:levy:1');
    ok(buy(levy, 'card:levy:1'));
    const shrine = table({ hands: { p0: { crystal: 9, stone: 3, grain: 3 } }, cards: { p0: ['card:skyShrine:0'] } }, 'card:skyShrine:1');
    ok(buy(shrine, 'card:skyShrine:1'));
  });

  it('rejects what is not in the market or not affordable', () => {
    const s = table({ hands: { p0: { crystal: 1 } } }, 'card:crystalLens:0');
    expect(fail(buy(s, 'card:crystalLens:0'))).toMatch(/cannot pay/);
    const inDeck = s.table.zones[ids.DECK]!.entities[0]!;
    expect(fail(buy(table({ hands: { p0: { crystal: 9 } } }), inDeck))).toMatch(/not in the market/);
  });

  it('is refused while an offer is open', () => {
    const posted = ok(mv(table({ hands: { p0: { crystal: 5, timber: 1 }, p1: { grain: 1 } } }, 'card:crystalLens:0'), 'p0', 'offer', {
      give: { timber: 1 },
      want: { grain: 1 },
      to: 'p1',
    })).state;
    const s = ok(mv(posted, 'p1', 'answer', { accept: true })).state;
    expect(fail(buy(s, 'card:crystalLens:0'))).toMatch(/offer/);
  });

  it('enumerates only affordable market cards', () => {
    const s = table({ hands: { p0: { crystal: 2 } } }, 'card:crystalLens:0');
    const moves = enumerateLegal(cloudwrights, s, 'p0').filter((m) => m.move === 'buyCard');
    expect(moves).toContainEqual({ move: 'buyCard', payload: { card: 'card:crystalLens:0' } });
    for (const m of moves) expect(buy(s, (m.payload as { card: string }).card).ok).toBe(true);
    expect(MARKET_SIZE).toBe(4);
  });
});

describe('monuments', () => {
  it('add their printed points to the score', () => {
    const s = table({ cards: { p0: ['card:skyShrine:0', 'card:greatBeacon:0', 'card:levy:0'], p1: ['card:skyShrine:1'] } });
    expect(pointsOf(s, 'p0')).toBe(1 + 2);
    expect(pointsOf(s, 'p1')).toBe(1);
    expect(cardKey(s, 'card:greatBeacon:0')).toBe('greatBeacon');
  });
});

describe('events', () => {
  const held = (key: string, a: Arrangement = {}, n = 0) => table({ ...a, cards: { p0: [`card:${key}:${n}`] } });

  it('moves the card to the discard and allows one per turn', () => {
    const s = table({ cards: { p0: ['card:tailwind:0', 'card:tailwind:1'] } });
    const r = ok(play(s, 'card:tailwind:0'));
    expect(r.state.table.zones[ids.DISCARD]!.entities).toEqual(['card:tailwind:0']);
    expect(r.state.table.zones[ids.cards('p0')]!.entities).toEqual(['card:tailwind:1']);
    expect(r.state.g.turn.eventPlayed).toBe(true);
    expect(fail(play(r.state, 'card:tailwind:1'))).toMatch(/one event/);
  });

  it('can be played the turn it is bought, and only if held', () => {
    const bought = ok(buy(table({ hands: { p0: { crystal: 1 } } }, 'card:windfall:0'), 'card:windfall:0')).state;
    ok(play(bought, 'card:windfall:0', { take: { grain: 2 } }));
    expect(fail(play(table(), 'card:windfall:0', { take: { grain: 2 } }))).toMatch(/do not hold/);
    expect(fail(play(table({ cards: { p1: ['card:levy:0'] } }), 'card:levy:0'))).toMatch(/do not hold/);
    expect(fail(play(table({ cards: { p0: ['card:skyShrine:0'] } }), 'card:skyShrine:0'))).toMatch(/only events/);
  });

  it('is refused while an offer is open', () => {
    const posted = ok(mv(held('tailwind', { hands: { p0: { timber: 1 }, p1: { grain: 1 } } }), 'p0', 'offer', { give: { timber: 1 }, want: { grain: 1 }, to: 'p1' })).state;
    const s = ok(mv(posted, 'p1', 'answer', { accept: true })).state;
    expect(fail(play(s, 'card:tailwind:0'))).toMatch(/offer/);
  });

  describe('Tailwind', () => {
    it('makes the next two bridges free, then bridges cost again', () => {
      const home = corner('0,0', '1,0', '1,-1');
      const start = held('tailwind', {
        hands: { p0: { timber: 1, stone: 1 } },
        buildings: { [home]: { owner: 'p0', kind: 'camp' } },
      });
      let s = ok(play(start, 'card:tailwind:0')).state;
      expect(s.g.turn.freeBridges).toBe(2);
      const bridge = (st: S, at: string) => ok(mv(st, 'p0', 'build', { kind: 'bridge', at })).state;
      s = bridge(s, edge('0,0', '1,0'));
      s = bridge(s, edge('1,0', '1,-1'));
      expect(s.g.hands.p0).toEqual({ timber: 1, stone: 1 });
      expect(s.g.turn.freeBridges).toBe(0);
      s = bridge(s, edge('0,0', '1,-1'));
      expect(s.g.hands.p0).toEqual({});
    });
  });

  describe('Windfall', () => {
    it('gives exactly 2 base resources, any mix', () => {
      const s = held('windfall', { hands: { p0: { gold: 1 } } });
      expect(ok(play(s, 'card:windfall:0', { take: { grain: 2 } })).state.g.hands.p0).toEqual({ gold: 1, grain: 2 });
      expect(ok(play(s, 'card:windfall:0', { take: { timber: 1, stone: 1 } })).state.g.hands.p0).toEqual({ gold: 1, timber: 1, stone: 1 });
      for (const take of [undefined, {}, { grain: 1 }, { grain: 3 }, { gold: 2 }, { grain: 1, gold: 1 }, { grain: -1, stone: 3 }]) {
        expect(play(s, 'card:windfall:0', { take }).ok).toBe(false);
      }
    });

    it('enumerates the 10 mixes of 2 base resources', () => {
      const s = held('windfall');
      expect(enumerateLegal(cloudwrights, s, 'p0').filter((m) => m.move === 'playEvent')).toHaveLength(10);
    });
  });

  describe('Gale', () => {
    it('moves the storm like the storm move does', () => {
      const s = held('gale', { storm: '0,0' });
      const r = ok(play(s, 'card:gale:0', { hex: '1,0' }));
      expect(r.state.g.storm).toBe('1,0');
      expect(r.events).toContainEqual({ type: 'StormMoved', hex: '1,0' });
      expect(ok(play(s, 'card:gale:0', { hex: null })).state.g.storm).toBeNull();
      expect(fail(play(s, 'card:gale:0', { hex: '0,0' }))).toMatch(/already/);
      expect(fail(play(s, 'card:gale:0', { hex: '2,-1' }))).toMatch(/face-up/);
      expect(fail(play(s, 'card:gale:0'))).toMatch(/target/);
    });
  });

  describe('Expedition', () => {
    const bridges = { [edge('1,0', '1,-1')]: 'p0' } as const;
    it('flips a face-down tile touching one of your bridges and pays gold', () => {
      const s = held('expedition', { bridges });
      expect(isFaceUp(s, '2,-1')).toBe(false);
      const r = ok(play(s, 'card:expedition:0', { hex: '2,-1' }));
      expect(isFaceUp(r.state, '2,-1')).toBe(true);
      expect(r.state.g.hands.p0).toEqual({ gold: 1 });
      expect(r.state.g.flips.p0).toBe(1);
      expect(r.events).toContainEqual(expect.objectContaining({ type: 'Flipped', hex: '2,-1', player: 'p0' }));
    });

    it('pays 2 gold with a Prospector and can take the banner', () => {
      const s = table({ bridges, flips: { p0: 2 }, cards: { p0: ['card:expedition:0', 'card:prospector:0'] } });
      const r = ok(play(s, 'card:expedition:0', { hex: '2,-1' }));
      expect(r.state.g.hands.p0).toEqual({ gold: 2 });
      expect(r.state.g.banner).toBe('p0');
    });

    it('needs a face-down tile next to one of your bridges', () => {
      const s = held('expedition', { bridges });
      expect(fail(play(s, 'card:expedition:0', { hex: '0,0' }))).toMatch(/face-down/);
      expect(fail(play(s, 'card:expedition:0', { hex: '-2,2' }))).toMatch(/next to/);
      expect(fail(play(s, 'card:expedition:0', { hex: null }))).toMatch(/needs a tile/);
      expect(fail(play(s, 'card:expedition:0'))).toMatch(/needs a tile/);
      const rival = held('expedition', { bridges: { [edge('1,0', '1,-1')]: 'p1' } });
      expect(fail(play(rival, 'card:expedition:0', { hex: '2,-1' }))).toMatch(/next to/);
    });
  });

  describe('Levy', () => {
    it('asks each other player with cards for one resource of their choice', () => {
      const s = held('levy', { hands: { p0: { timber: 1 }, p1: { gold: 1, grain: 1 }, p2: { stone: 1 } } });
      let r = ok(play(s, 'card:levy:0'));
      expect(r.state.ctx.awaiting).toEqual({ players: ['p1', 'p2'], moves: ['levyGive'] });
      expect(fail(mv(r.state, 'p2', 'levyGive', { resource: 'stone' }))).toMatch(/not your turn/);
      expect(fail(mv(r.state, 'p1', 'levyGive', { resource: 'stone' }))).toMatch(/no stone/);
      r = ok(mv(r.state, 'p1', 'levyGive', { resource: 'gold' }));
      expect(r.events).toContainEqual({ type: 'LevyPaid', from: 'p1', to: 'p0', resource: 'gold' });
      r = ok(mv(r.state, 'p2', 'levyGive', { resource: 'stone' }));
      expect(r.state.ctx.awaiting).toBeUndefined();
      expect(r.state.g.hands).toMatchObject({ p0: { timber: 1, gold: 1, stone: 1 }, p1: { grain: 1 } });
      expect(r.state.g.hands.p2).toEqual({});
    });

    it('lists only held resources for the awaited player', () => {
      const r = ok(play(held('levy', { hands: { p1: { gold: 1, grain: 1 }, p2: { stone: 1 } } }), 'card:levy:0'));
      const moves = enumerateLegal(cloudwrights, r.state, 'p1');
      expect(moves.map((m) => m.move)).toEqual(['levyGive', 'levyGive']);
      expect(enumerateLegal(cloudwrights, r.state, 'p0')).toEqual([]);
    });

    it('skips players with empty hands, and awaits nobody when every hand is empty', () => {
      const some = ok(play(held('levy', { hands: { p1: {}, p2: { stone: 1 } } }), 'card:levy:0'));
      expect(some.state.ctx.awaiting?.players).toEqual(['p2']);
      const none = ok(play(held('levy', { hands: {} }), 'card:levy:0'));
      expect(none.state.ctx.awaiting).toBeUndefined();
      expect(none.state.table.zones[ids.DISCARD]!.entities).toEqual(['card:levy:0']);
    });

    it('rejects levyGive when nothing is awaited', () => {
      expect(mv(table({ hands: { p1: { grain: 1 } } }), 'p1', 'levyGive', { resource: 'grain' }).ok).toBe(false);
    });
  });
});
