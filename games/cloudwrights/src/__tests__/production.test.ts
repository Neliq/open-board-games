import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, type GameState, type MoveResult } from '@obg/engine';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { production } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement = {}): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'production',
    players: ['p0', 'p1'],
    seed: 3,
    setup: (d) => arrange(d, { phase: 'nudge', current: 'p0', ...a }),
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const fail = (r: MoveResult<CloudwrightsG>) => {
  if (r.ok) throw new Error('expected a rejection');
  return r.error;
};
const move = (s: S, name: string, payload: unknown = {}, p = 'p0') => applyMove(cloudwrights, s, p, { move: name, payload });
const sameSet = (a: string[], b: string[]) => a.length === b.length && b.every((x) => a.includes(x));
const corner = (...hexes: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;

// Core corner touching (0,0), (1,0) and (1,-1).
const C = corner('0,0', '1,0', '1,-1');
const base: Arrangement = {
  buildings: { [C]: { owner: 'p0', kind: 'camp' } },
  tiles: { '0,0': { kind: 'forest', face: 4 }, '1,0': { kind: 'quarry', face: 4 }, '1,-1': { kind: 'gold', face: 9 } },
};

describe('roll', () => {
  it('sets the dice and moves to the nudge phase', () => {
    const s = createScenarioMatch<CloudwrightsG>(cloudwrights, {
      id: 'roll',
      players: ['p0', 'p1'],
      seed: 3,
      setup: (d) => arrange(d, { phase: 'roll', current: 'p0' }),
    });
    const r = ok(move(s, 'roll'));
    expect(r.state.ctx.phase).toBe('nudge');
    const dice = r.state.g.dice!;
    expect(dice.every((x) => x >= 1 && x <= 6)).toBe(true);
    expect(r.events).toContainEqual({ type: 'Rolled', player: 'p0', dice });
  });
});

describe('production', () => {
  it('each distinct number produces once; a double produces once and leads to the storm', () => {
    const s = table({ ...base, dice: [4, 4] });
    expect(production(s).p0).toEqual({ timber: 1, stone: 1 });
    const r = ok(move(s, 'produce'));
    expect(r.state.g.hands.p0).toEqual({ timber: 1, stone: 1 });
    expect(r.state.ctx.phase).toBe('storm');
    expect(r.events.some((e) => e.type === 'Produced')).toBe(true);
  });

  it('a non-double goes to the act phase', () => {
    const r = ok(move(table({ ...base, dice: [4, 2] }), 'produce'));
    expect(r.state.ctx.phase).toBe('act');
    expect(r.state.g.hands.p0).toEqual({ timber: 1, stone: 1 });
  });

  it('camps get 1, villages 2; gold tiles give gold', () => {
    const s = table({
      ...base,
      buildings: { [C]: { owner: 'p0', kind: 'village' } },
      tiles: { ...base.tiles, '1,-1': { kind: 'gold', face: 2 } },
      dice: [4, 2],
    });
    expect(production(s).p0).toEqual({ timber: 2, stone: 2, gold: 2 });
  });

  it('the storm tile produces nothing, except for Storm Ward holders', () => {
    const open = table({ ...base, storm: '0,0', dice: [4, 2] });
    expect(production(open).p0).toEqual({ stone: 1 });
    const ward = table({ ...base, storm: '0,0', dice: [4, 2], cards: { p0: ['card:stormWard:0'] } });
    expect(production(ward).p0).toEqual({ timber: 1, stone: 1 });
  });

  it('a Timber Mill adds 1 timber once per roll, only when timber was produced', () => {
    const cards = { p0: ['card:timberMill:0'] };
    expect(production(table({ ...base, dice: [4, 4], cards })).p0).toEqual({ timber: 2, stone: 1 });
    expect(production(table({ ...base, dice: [1, 2], cards })).p0).toEqual({});
  });

  it('players without buildings on the tile get nothing', () => {
    expect(production(table({ ...base, dice: [4, 2] }))).toEqual({ p0: { timber: 1, stone: 1 } });
  });

  it("only the roller collects: other players' buildings give nothing on someone else's roll", () => {
    const P1 = corner('0,0', '-1,0', '0,-1');
    const tiles = { ...base.tiles, '-1,0': { kind: 'fields' as const, face: 4 }, '0,-1': { kind: 'crystal' as const, face: 2 } };
    const buildings = { [C]: { owner: 'p0', kind: 'camp' as const }, [P1]: { owner: 'p1', kind: 'village' as const } };
    const s = table({ buildings, tiles, dice: [4, 2] });
    expect(production(s)).toEqual({ p0: { timber: 1, stone: 1 } });
    const r = ok(move(s, 'produce'));
    expect(r.state.g.hands.p0).toEqual({ timber: 1, stone: 1 });
    expect(r.state.g.hands.p1).toEqual({});
    expect(r.events).toContainEqual({ type: 'Produced', gains: { p0: { timber: 1, stone: 1 } } });
    // On p1's roll the same dice pay p1's village and nothing to p0.
    expect(production(table({ buildings, tiles, dice: [4, 2], current: 'p1' }))).toEqual({
      p1: { timber: 2, grain: 2, crystal: 2 },
    });
  });

  it('face-down tiles do not produce', () => {
    const edge = corner('1,0', '2,0', '2,-1');
    const s = table({
      buildings: { [edge]: { owner: 'p0', kind: 'camp' } },
      tiles: { '1,0': { kind: 'forest', face: 9 }, '2,0': { kind: 'forest', face: 4 }, '2,-1': { kind: 'forest', face: 4 } },
      dice: [4, 4],
    });
    expect(production(s).p0).toEqual({});
  });
});

describe('nudge', () => {
  it('rejects 6 up and 1 down', () => {
    const s = table({ hands: { p0: { gold: 3 } }, dice: [6, 1] });
    expect(fail(move(s, 'nudge', { die: 0, delta: 1 }))).toMatch(/1 to 6/);
    expect(fail(move(s, 'nudge', { die: 1, delta: -1 }))).toMatch(/1 to 6/);
  });

  it('costs 1 gold and is rejected without gold', () => {
    expect(fail(move(table({ dice: [3, 3] }), 'nudge', { die: 0, delta: 1 }))).toMatch(/gold/);
    const r = ok(move(table({ hands: { p0: { gold: 2 } }, dice: [3, 3] }), 'nudge', { die: 0, delta: 1 }));
    expect(r.state.g.dice).toEqual([4, 3]);
    expect(r.state.g.hands.p0).toEqual({ gold: 1 });
    expect(r.events).toContainEqual({ type: 'Nudged', player: 'p0', die: 0, value: 4 });
  });

  it('the first nudge with a Crystal Lens is free, the second costs gold', () => {
    const s = table({ hands: { p0: { gold: 1 } }, dice: [2, 2], cards: { p0: ['card:crystalLens:0'] } });
    const one = ok(move(s, 'nudge', { die: 0, delta: 1 })).state;
    expect(one.g.hands.p0).toEqual({ gold: 1 });
    expect(one.g.turn.lensUsed).toBe(true);
    const two = ok(move(one, 'nudge', { die: 1, delta: 1 })).state;
    expect(two.g.hands.p0).toEqual({});
    expect(fail(move(two, 'nudge', { die: 1, delta: 1 }))).toMatch(/gold/);
  });

  it('nudging 3,4 to 4,4 makes a storm; nudging 4,4 to 4,5 does not', () => {
    const gold = { p0: { gold: 1 } };
    const up = ok(move(table({ hands: gold, dice: [3, 4] }), 'nudge', { die: 0, delta: 1 })).state;
    expect(ok(move(up, 'produce')).state.ctx.phase).toBe('storm');
    const apart = ok(move(table({ hands: gold, dice: [4, 4] }), 'nudge', { die: 1, delta: 1 })).state;
    expect(ok(move(apart, 'produce')).state.ctx.phase).toBe('act');
  });

  it('enumerates only affordable, in-range nudges', () => {
    const s = table({ hands: { p0: { gold: 1 } }, dice: [6, 1] });
    expect(enumerateLegal(cloudwrights, s, 'p0').filter((m) => m.move === 'nudge')).toHaveLength(2);
  });
});

describe('storm', () => {
  const stormy = (a: Arrangement = {}) => table({ ...base, phase: 'storm', dice: [4, 4], ...a });

  it('moves to a face-up tile or off the map, then the act phase', () => {
    const r = ok(move(stormy(), 'moveStorm', { hex: '0,0' }));
    expect(r.state.g.storm).toBe('0,0');
    expect(r.state.ctx.phase).toBe('act');
    expect(r.events).toContainEqual({ type: 'StormMoved', hex: '0,0' });
    expect(ok(move(stormy({ storm: '0,0' }), 'moveStorm', { hex: null })).state.g.storm).toBeNull();
  });

  it('rejects face-down tiles, unknown hexes and staying put', () => {
    const frontier = BOARD.tiles.find((k) => !stormy().table.zones[`island:${k}`]?.entities.length)!;
    expect(fail(move(stormy(), 'moveStorm', { hex: frontier }))).toMatch(/face-up/);
    expect(fail(move(stormy(), 'moveStorm', { hex: '99,99' }))).toMatch(/face-up/);
    expect(fail(move(stormy({ storm: '0,0' }), 'moveStorm', { hex: '0,0' }))).toMatch(/already/);
    expect(fail(move(stormy(), 'moveStorm', { hex: null }))).toMatch(/already/);
  });
});
