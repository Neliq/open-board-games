import { describe, expect, it } from 'vitest';
import { ease, hopArc, lerp3 } from './tween';

describe('hopArc', () => {
  const a = [0, 0, 0] as const;
  const b = [4, 2, 6] as const;
  it('hits the endpoints', () => {
    expect(hopArc(a, b, 0, 3)).toEqual([0, 0, 0]);
    expect(hopArc(a, b, 1, 3)).toEqual([4, 2, 6]);
  });
  it('peaks at mid.y + height', () => {
    expect(hopArc(a, b, 0.5, 3)).toEqual([2, 4, 3]);
  });
});

describe('lerp3', () => {
  it('interpolates', () => {
    expect(lerp3([0, 0, 0], [2, 4, 6], 0.5)).toEqual([1, 2, 3]);
  });
});

describe('ease', () => {
  it('inOutCubic is 0 at 0, 1 at 1 and monotonic', () => {
    expect(ease.inOutCubic(0)).toBe(0);
    expect(ease.inOutCubic(1)).toBe(1);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = ease.inOutCubic(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
  it('linear and outBack hit endpoints', () => {
    expect(ease.linear(0.3)).toBe(0.3);
    expect(ease.outBack(0)).toBeCloseTo(0);
    expect(ease.outBack(1)).toBeCloseTo(1);
  });
});
