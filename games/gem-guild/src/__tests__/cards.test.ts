import { describe, expect, it } from 'vitest';
import { CARDS, NOBLES } from '../cards';
import { GEMS, LEVELS, NOBLE_POINTS, type Level } from '../constants';
import type { GemCost } from '../state';

const total = (cost: GemCost) => Object.values(cost).reduce((a, b) => a + b, 0);
const ofLevel = (l: Level) => Object.entries(CARDS).filter(([, c]) => c.level === l);

describe('gem guild cards', () => {
  it('has 40 / 30 / 20 cards with 8 / 6 / 4 of every bonus colour', () => {
    expect(LEVELS.map((l) => ofLevel(l).length)).toEqual([40, 30, 20]);
    for (const [l, per] of [[1, 8], [2, 6], [3, 4]] as const) {
      for (const g of GEMS) expect(ofLevel(l).filter(([, c]) => c.bonus === g), `level ${l} ${g}`).toHaveLength(per);
    }
  });

  it('numbers its ids card:<level>:<n> from 0 within each level', () => {
    for (const l of LEVELS) {
      const ids = ofLevel(l).map(([id]) => id);
      expect(ids).toEqual(ids.map((_, n) => `card:${l}:${n}`));
    }
  });

  it('prices and prestige fit their level', () => {
    const range = { 1: { cost: [3, 5], points: [0, 1] }, 2: { cost: [5, 8], points: [1, 3] }, 3: { cost: [7, 14], points: [3, 5] } };
    for (const [id, c] of Object.entries(CARDS)) {
      const r = range[c.level];
      expect(total(c.cost), id).toBeGreaterThanOrEqual(r.cost[0]!);
      expect(total(c.cost), id).toBeLessThanOrEqual(r.cost[1]!);
      expect(c.points, id).toBeGreaterThanOrEqual(r.points[0]!);
      expect(c.points, id).toBeLessThanOrEqual(r.points[1]!);
      for (const n of Object.values(c.cost)) expect(Number.isInteger(n) && n > 0, id).toBe(true);
    }
    // Level 1 is mostly worth nothing but its bonus.
    expect(ofLevel(1).filter(([, c]) => c.points === 0).length).toBeGreaterThanOrEqual(30);
  });

  it('asks for every colour equally often on each level', () => {
    for (const l of LEVELS) {
      const asked = GEMS.map((g) => ofLevel(l).reduce((n, [, c]) => n + (c.cost[g] ?? 0), 0));
      expect(new Set(asked).size, `level ${l}`).toBe(1);
    }
  });

  it('has 10 different nobles worth 3: five want 4 + 4, five want 3 + 3 + 3', () => {
    const nobles = Object.values(NOBLES);
    expect(Object.keys(NOBLES)).toEqual(Array.from({ length: 10 }, (_, n) => `noble:${n}`));
    expect(nobles.every((n) => n.points === NOBLE_POINTS && NOBLE_POINTS === 3)).toBe(true);
    const shape = (need: GemCost) => Object.values(need).sort().join('+');
    expect(nobles.filter((n) => shape(n.need) === '4+4')).toHaveLength(5);
    expect(nobles.filter((n) => shape(n.need) === '3+3+3')).toHaveLength(5);
    expect(new Set(nobles.map((n) => JSON.stringify(n.need))).size).toBe(10);
  });
});
