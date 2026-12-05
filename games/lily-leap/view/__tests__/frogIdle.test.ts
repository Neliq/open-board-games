import { describe, expect, it } from 'vitest';
import { blinkAt, breath, puffAt } from '../frogIdle';

const STEP = 0.01;

function blinkSpans(seed: number, until: number): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let start: number | null = null;
  for (let t = 0; t < until; t += STEP) {
    const closed = blinkAt(seed, t) > 0;
    if (closed && start === null) start = t;
    if (!closed && start !== null) {
      spans.push([start, t]);
      start = null;
    }
  }
  return spans;
}

describe('blinkAt', () => {
  it('stays in [0, 1] and is open most of the time', () => {
    let closed = 0;
    let n = 0;
    for (let t = 0; t < 120; t += STEP, n++) {
      const v = blinkAt(7, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0) closed++;
    }
    expect(closed / n).toBeLessThan(0.1);
    expect(closed).toBeGreaterThan(0);
  });

  it('blinks last at most 0.15 s and start 2 to 6 s apart', () => {
    for (const seed of [1, 99, 123456789]) {
      const spans = blinkSpans(seed, 200);
      expect(spans.length).toBeGreaterThan(20);
      for (const [a, b] of spans) expect(b - a).toBeLessThanOrEqual(0.15 + STEP);
      for (let i = 1; i < spans.length; i++) {
        const gap = spans[i]![0] - spans[i - 1]![0];
        expect(gap).toBeGreaterThanOrEqual(2 - STEP);
        expect(gap).toBeLessThanOrEqual(6 + STEP);
      }
    }
  });

  it('is deterministic per seed and differs between seeds', () => {
    expect(blinkSpans(5, 60)).toEqual(blinkSpans(5, 60));
    expect(blinkSpans(5, 60)).not.toEqual(blinkSpans(6, 60));
  });
});

describe('breath', () => {
  it('stays within [0.97, 1.03], deterministic, and actually moves', () => {
    let lo = 2;
    let hi = 0;
    for (let t = 0; t < 60; t += 0.05) {
      const v = breath(3, t);
      expect(v).toBeGreaterThanOrEqual(0.97);
      expect(v).toBeLessThanOrEqual(1.03);
      expect(breath(3, t)).toBe(v);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(hi - lo).toBeGreaterThan(0.04);
  });
});

describe('puffAt', () => {
  it('puffs in [0, 1] every 8 to 14 s, briefly', () => {
    const starts: number[] = [];
    let on = false;
    for (let t = 0; t < 300; t += STEP) {
      const v = puffAt(11, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      if (v > 0 && !on) starts.push(t);
      on = v > 0;
    }
    expect(starts.length).toBeGreaterThan(15);
    for (let i = 1; i < starts.length; i++) {
      const gap = starts[i]! - starts[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(8 - 0.1);
      expect(gap).toBeLessThanOrEqual(14 + 0.1);
    }
  });
});
