import { describe, expect, it } from 'vitest';
import { legalPaths } from '../../src';
import { clickPad, confirmEmpty, destinations, highlights, sceneHighlights, selectDie, type Selection } from '../selection';
import { scenario } from './fixtures';

const keys = (m: Map<string, unknown>) => [...m.keys()].sort();

describe('selectDie', () => {
  it('is idle when the die is not in the pool', () => {
    expect(selectDie(scenario({ used: ['green'] }), 'green')).toEqual({ kind: 'idle' });
  });

  it('is idle when the game is over', () => {
    const s = scenario({ dice: { green: 2 } });
    const over = { ...s, ctx: { ...s.ctx, gameover: { winners: ['p1'] } } };
    expect(selectDie(over, 'green')).toEqual({ kind: 'idle' });
  });
});

describe('path selection', () => {
  it('a 2 from a3 offers x2 and y2; clicking x2 submits [x1, x2]', () => {
    const sel = selectDie(scenario({ pads: { a3: ['green'] }, dice: { green: 2 } }), 'green');
    expect(sel.kind).toBe('die');
    expect(keys(highlights(sel))).toEqual(['x2', 'y2']);
    expect([...highlights(sel).values()]).toEqual(['destination', 'destination']);
    const r = clickPad(sel, 'x2');
    expect(r.submit).toEqual({ color: 'green', path: ['x1', 'x2'] });
    expect(r.sel).toEqual({ kind: 'idle' });
  });

  it('[RF4] skips a sunk y3: highlights equal legalPaths ends and the submit is a legal path', () => {
    const s = scenario({ pads: { a3: ['green'] }, dice: { green: 3 }, sunk: ['y3'] });
    const legal = legalPaths(s, 'green');
    const sel = selectDie(s, 'green');
    expect(keys(highlights(sel))).toEqual([...new Set(legal.map((p) => p.at(-1)!))].sort());
    expect(keys(highlights(sel))).toEqual(['x3', 'y4']);
    const r = clickPad(sel, 'y4');
    expect(r.submit?.path).not.toContain('y3');
    expect(legal).toContainEqual(r.submit!.path);
    expect(r.submit).toEqual({ color: 'green', path: ['y1', 'y2', 'y4'] });
  });

  it('[RF4] ↩ from the merge c1 offers x3 and y4', () => {
    const sel = selectDie(scenario({ pads: { c1: ['green'] }, dice: { green: -1 } }), 'green');
    expect(keys(highlights(sel))).toEqual(['x3', 'y4']);
    expect(clickPad(sel, 'x3').submit).toEqual({ color: 'green', path: ['x3'] });
    expect(clickPad(sel, 'y4').submit).toEqual({ color: 'green', path: ['y4'] });
  });

  it('[RF4] ↩ with the frog on the bank is confirmed, not clicked', () => {
    const sel = selectDie(scenario({ dice: { green: -1 } }), 'green');
    expect(destinations(sel.kind === 'idle' ? [] : sel.paths).has('')).toBe(true);
    expect(highlights(sel).size).toBe(0);
    expect(confirmEmpty(sel)).toEqual({ color: 'green', path: [] });
  });

  it('confirmEmpty is undefined without an empty path', () => {
    const sel = selectDie(scenario({ pads: { a3: ['green'] }, dice: { green: 2 } }), 'green');
    expect(confirmEmpty(sel)).toBeUndefined();
    expect(confirmEmpty({ kind: 'idle' })).toBeUndefined();
  });

  it('[RF4] two paths to the same pad branch at the first differing node (real board)', () => {
    // v2 sunk: from c2 a 3 reaches d1 via u1,u2 and via v1,v3.
    const s = scenario({ pads: { c2: ['green'] }, dice: { green: 3 }, sunk: ['v2'] });
    const sel = selectDie(s, 'green');
    expect(keys(highlights(sel))).toEqual(['d1']);
    const r1 = clickPad(sel, 'd1');
    expect(r1.submit).toBeUndefined();
    expect(r1.sel.kind).toBe('branch');
    expect(highlights(r1.sel)).toEqual(new Map([['u1', 'branch'], ['v1', 'branch']]));
    const r2 = clickPad(r1.sel, 'v1');
    expect(r2.submit).toEqual({ color: 'green', path: ['v1', 'v3', 'd1'] });
    expect(legalPaths(s, 'green')).toContainEqual(r2.submit!.path);
  });

  it('[RF4] branch on synthetic paths highlights only the differing nodes', () => {
    const paths = [
      ['p', 'q', 'z'],
      ['r', 's', 'z'],
    ];
    expect(destinations(paths)).toEqual(new Map([['z', paths]]));
    const sel: Selection = { kind: 'die', color: 'blue', paths };
    const r1 = clickPad(sel, 'z');
    expect(r1.sel).toEqual({ kind: 'branch', color: 'blue', paths });
    expect(highlights(r1.sel)).toEqual(new Map([['p', 'branch'], ['r', 'branch']]));
    expect(clickPad(r1.sel, 'q')).toEqual({ sel: r1.sel });
    expect(clickPad(r1.sel, 'r')).toEqual({ sel: { kind: 'idle' }, submit: { color: 'blue', path: ['r', 's', 'z'] } });
  });

  it('branch narrows step by step when more than two paths share the end', () => {
    const paths = [
      ['a', 'b', 'z'],
      ['a', 'c', 'z'],
      ['d', 'e', 'z'],
    ];
    const r1 = clickPad({ kind: 'die', color: 'red', paths }, 'z');
    expect(highlights(r1.sel)).toEqual(new Map([['a', 'branch'], ['d', 'branch']]));
    const r2 = clickPad(r1.sel, 'a');
    expect(r2.submit).toBeUndefined();
    expect(highlights(r2.sel)).toEqual(new Map([['b', 'branch'], ['c', 'branch']]));
    expect(clickPad(r2.sel, 'c').submit).toEqual({ color: 'red', path: ['a', 'c', 'z'] });
  });

  it('[RF1] clicking a pad while idle submits nothing', () => {
    expect(clickPad({ kind: 'idle' }, 'a1')).toEqual({ sel: { kind: 'idle' } });
  });

  it('clicking a pad that is not a destination keeps the selection', () => {
    const sel = selectDie(scenario({ pads: { a3: ['green'] }, dice: { green: 2 } }), 'green');
    expect(clickPad(sel, 'c1')).toEqual({ sel });
  });
});

describe('sceneHighlights', () => {
  it('maps frog:, die: and pad: ids and ignores unknown ids', () => {
    const r = sceneHighlights(['frog:red', 'die:blue', 'pad:a2', 'nope', 'pad:']);
    expect([...r.frogs]).toEqual(['red']);
    expect([...r.dice]).toEqual(['blue']);
    expect([...r.pads]).toEqual([['a2', 'destination']]);
  });
  it('maps the bank id', () => {
    expect(sceneHighlights(['bank']).bank).toBe(true);
    expect(sceneHighlights(['pad:a1']).bank).toBe(false);
  });
  it('is empty for undefined', () => {
    const r = sceneHighlights(undefined);
    expect(r.frogs.size + r.dice.size + r.pads.size).toBe(0);
    expect(r.bank).toBe(false);
  });
});
