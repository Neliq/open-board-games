import { describe, expect, it } from 'vitest';
import { overviewPreset, presetValues, samePreset } from './camera';

describe('samePreset / presetValues', () => {
  const make = () => overviewPreset({ min: [0, 0, 0], max: [4, 1, 4] });
  it('treats a re-created preset with equal values as the same', () => {
    expect(make()).not.toBe(make());
    expect(samePreset(make(), make())).toBe(true);
    expect(presetValues(make())).toEqual(presetValues(make()));
  });
  it('detects a changed value', () => {
    const a = make();
    const b = { position: a.position, target: [a.target[0] + 1, a.target[1], a.target[2]] as const };
    expect(samePreset(a, b)).toBe(false);
  });
});

describe('overviewPreset', () => {
  it('targets the bounds center from above', () => {
    const p = overviewPreset({ min: [-4, 0, -2], max: [6, 1, 8] });
    expect(p.target).toEqual([1, 0.5, 3]);
    expect(p.position[1]).toBeGreaterThan(1);
  });
});
