import { Euler, Quaternion } from 'three';
import { describe, expect, it } from 'vitest';
import { riderDelay, squash, tumble } from '../choreography';

describe('squash', () => {
  it('is exactly at rest at both ends of the hop', () => {
    expect(squash(0)).toEqual({ sx: 1, sy: 1 });
    expect(squash(1)).toEqual({ sx: 1, sy: 1 });
  });

  it('keeps the volume (sx * sx * sy ~ 1) all through the hop', () => {
    for (let i = 0; i <= 200; i++) {
      const { sx, sy } = squash(i / 200);
      expect(Math.abs(sx * sx * sy - 1)).toBeLessThan(0.05);
    }
  });

  it('anticipates, stretches at the top and squashes on landing', () => {
    expect(squash(0.1).sy).toBeLessThan(0.95);
    expect(squash(0.47).sy).toBeGreaterThan(1.1);
    expect(squash(0.89).sy).toBeLessThan(0.95);
  });
});

describe('tumble', () => {
  const targets = [
    new Quaternion(),
    new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, 0)),
    new Quaternion().setFromEuler(new Euler(0.3, -1.2, 2.5)),
  ];

  it.each([1, 42, 0xdeadbeef])('lands exactly on the target at t = 1 (seed %i)', (seed) => {
    for (const q of targets) expect(tumble(1, seed, q).equals(q)).toBe(true);
  });

  it('is turned away from the target mid-tumble, and seeds differ', () => {
    const q = targets[1]!;
    expect(tumble(0.3, 1, q).angleTo(q)).toBeGreaterThan(0.2);
    expect(tumble(0.3, 1, q).angleTo(tumble(0.3, 2, q))).toBeGreaterThan(1e-3);
  });

  it('does not mutate the target', () => {
    const q = targets[2]!.clone();
    tumble(0.5, 7, q);
    expect(q.equals(targets[2]!)).toBe(true);
  });
});

describe('riderDelay', () => {
  it('starts at zero and never decreases up the stack', () => {
    expect(riderDelay(0)).toBe(0);
    for (let i = 1; i < 6; i++) expect(riderDelay(i)).toBeGreaterThanOrEqual(riderDelay(i - 1));
    expect(riderDelay(1)).toBeGreaterThan(0);
  });
});
