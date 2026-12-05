import { describe, expect, it } from 'vitest';
import { DURATIONS, planAnimations, reducedDurations } from '../animations';
import { scenario, take } from './fixtures';

const hop = (frogs: string[], from: string, to: string, baseIndex: number) => ({
  kind: 'hop',
  frogs,
  from,
  to,
  baseIndex,
  duration: DURATIONS.hop,
});

describe('planAnimations', () => {
  it('plans a die lift then one hop per pad, starting from the origin', () => {
    const before = scenario({ pads: { a2: ['yellow'], a3: ['blue', 'red'] }, dice: { green: 3 } });
    const plans = planAnimations(before, take(before, 'green', ['a1', 'a2', 'a3']));
    expect(plans).toEqual([
      { kind: 'dieLift', color: 'green', duration: DURATIONS.dieLift },
      hop(['green'], 'bank', 'a1', 0),
      hop(['green'], 'a1', 'a2', 1),
      // final baseIndex = frogs already on a3 in `before`
      hop(['green'], 'a2', 'a3', 2),
    ]);
  });

  it('carries riders and excludes the moving group from the stack heights', () => {
    const before = scenario({ pads: { a1: ['yellow', 'green', 'blue'] }, dice: { green: 1 } });
    const plans = planAnimations(before, take(before, 'green', ['a2']));
    expect(plans[1]).toEqual(hop(['green', 'blue'], 'a1', 'a2', 0));
  });

  it('plans ↩ from a1 as a hop to the bank', () => {
    const before = scenario({ pads: { a1: ['green'] }, dice: { green: -1 } });
    const plans = planAnimations(before, take(before, 'green', ['bank']));
    expect(plans[1]).toEqual(hop(['green'], 'a1', 'bank', 0));
  });

  it('plans sink then wash-back with the wash target stack height', () => {
    const before = scenario({
      pads: { a1: ['yellow', 'green'], a2: ['blue', 'red'] },
      dice: { green: 1 },
      landings: { a2: 1 },
    });
    const plans = planAnimations(before, take(before, 'green', ['a2']));
    expect(plans.map((p) => p.kind)).toEqual(['dieLift', 'hop', 'sink', 'wash']);
    expect(plans[1]).toEqual(hop(['green'], 'a1', 'a2', 2));
    expect(plans[2]).toEqual({ kind: 'sink', node: 'a2', duration: DURATIONS.sink });
    expect(plans[3]).toEqual({
      kind: 'wash',
      frogs: ['blue', 'red', 'green'],
      from: 'a2',
      to: 'a1',
      baseIndex: 1,
      duration: DURATIONS.wash,
    });
  });

  it('plans a reroll for DiceRolled', () => {
    const before = scenario({
      pads: { a1: ['green'] },
      dice: { green: 1 },
      used: ['blue', 'yellow'],
      forcedRolls: [0, 1, 2, 3, 4],
    });
    const plans = planAnimations(before, take(before, 'green', ['a2']));
    expect(plans.at(-1)).toEqual({
      kind: 'reroll',
      values: { green: 1, blue: 1, yellow: 2, red: 2, purple: 3 },
      duration: DURATIONS.reroll,
    });
  });

  it('plans celebrate last on a win', () => {
    const before = scenario({ pads: { d3: ['green'] }, dice: { green: 1 } });
    const plans = planAnimations(before, take(before, 'green', ['lotus']));
    expect(plans.map((p) => p.kind)).toEqual(['dieLift', 'hop', 'celebrate']);
    const last = plans.at(-1);
    expect(last?.kind).toBe('celebrate');
    expect(last?.duration).toBe(DURATIONS.celebrate);
  });

  it('keeps celebrate last even if other events follow GameWon', () => {
    const plans = planAnimations(scenario(), [
      { type: 'GameWon', winners: ['p2'], mover: 'green' },
      { type: 'DiceRolled', values: { green: 1 } },
    ]);
    expect(plans.map((p) => p.kind)).toEqual(['reroll', 'celebrate']);
    expect(plans[1]).toMatchObject({ winners: ['p2'] });
  });

  it('ignores unknown events', () => {
    expect(planAnimations(scenario(), [{ type: 'RolesRevealed', roles: {} }, { type: 'Nope' }])).toEqual([]);
  });
});

/** Today's step budget (Plan 3); Plan 4 may grow each step by at most 20 %. */
const TODAY = { dieLift: 0.35, hop: 0.32, sink: 0.7, wash: 0.5, reroll: 0.8, celebrate: 1.6 };
const STEPS = ['dieLift', 'hop', 'sink', 'wash', 'reroll'] as const;

describe('DURATIONS', () => {
  it.each(STEPS)('%s grows by at most 20 %% over today', (k) => {
    expect(DURATIONS[k]).toBeLessThanOrEqual(TODAY[k] * 1.2 + 1e-9);
  });

  it('lets the celebration run up to 3 s', () => {
    expect(DURATIONS.celebrate).toBeLessThanOrEqual(3);
  });

  it('[RF4] reduced motion never runs longer than today', () => {
    const r = reducedDurations();
    for (const k of Object.keys(TODAY) as (keyof typeof TODAY)[]) {
      expect(r[k], k).toBeLessThanOrEqual(TODAY[k]);
      expect(r[k], k).toBeLessThanOrEqual(DURATIONS[k]);
    }
    expect(r.celebrate).toBeLessThanOrEqual(1.6);
  });

  it('plans with the given durations (reduced motion)', () => {
    const before = scenario({ pads: { d3: ['green'] }, dice: { green: 1 } });
    const r = reducedDurations();
    const plans = planAnimations(before, take(before, 'green', ['lotus']), r);
    expect(plans.map((p) => p.duration)).toEqual([r.dieLift, r.hop, r.celebrate]);
  });
});
