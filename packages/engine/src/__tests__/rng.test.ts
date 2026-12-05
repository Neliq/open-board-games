import { describe, expect, it } from 'vitest';
import { EngineError } from '../table.js';
import { createRng, type RngState } from '../rng.js';

describe('seeded rng', () => {
  it('same seed gives same 20 ints', () => {
    const a = createRng({ kind: 'seeded', seed: 42, cursor: 0 });
    const b = createRng({ kind: 'seeded', seed: 42, cursor: 0 });
    const xs = Array.from({ length: 20 }, () => a.int(1, 100));
    const ys = Array.from({ length: 20 }, () => b.int(1, 100));
    expect(xs).toEqual(ys);
  });
  it('different seeds differ', () => {
    const a = createRng({ kind: 'seeded', seed: 1, cursor: 0 });
    const b = createRng({ kind: 'seeded', seed: 2, cursor: 0 });
    const xs = Array.from({ length: 20 }, () => a.int(1, 1000));
    const ys = Array.from({ length: 20 }, () => b.int(1, 1000));
    expect(xs).not.toEqual(ys);
  });
  it('adjacent seeds are not shifted copies of each other', () => {
    const a = createRng({ kind: 'seeded', seed: 1, cursor: 0 });
    const b = createRng({ kind: 'seeded', seed: 2, cursor: 0 });
    const s1 = Array.from({ length: 21 }, () => a.int(0, 1_000_000));
    const s2 = Array.from({ length: 20 }, () => b.int(0, 1_000_000));
    expect(s2).not.toEqual(s1.slice(1, 21));
  });
  it('cursor increments per draw and resume from state matches', () => {
    const s: RngState = { kind: 'seeded', seed: 7, cursor: 0 };
    const r = createRng(s);
    const first = [r.int(1, 6), r.int(1, 6), r.int(1, 6)];
    expect(s.cursor).toBe(3);
    const fresh = createRng({ kind: 'seeded', seed: 7, cursor: 2 });
    expect(fresh.int(1, 6)).toBe(first[2]);
  });
  it('stays in range and validates args', () => {
    const r = createRng({ kind: 'seeded', seed: 5, cursor: 0 });
    for (let i = 0; i < 200; i++) {
      const v = r.int(3, 5);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(5);
    }
    expect(() => r.int(5, 3)).toThrow(EngineError);
    expect(() => r.int(1.5, 3)).toThrow(EngineError);
  });
});

describe('forced rng', () => {
  it('returns values in order', () => {
    const s: RngState = { kind: 'forced', values: [3, 1], cursor: 0 };
    const r = createRng(s);
    expect(r.int(1, 6)).toBe(3);
    expect(r.int(1, 6)).toBe(1);
    expect(s.cursor).toBe(2);
  });
  it('throws when exhausted', () => {
    const r = createRng({ kind: 'forced', values: [1], cursor: 1, label: 'x' });
    expect(() => r.int(1, 6)).toThrow(/exhausted/);
    expect(() => r.int(1, 6)).toThrow(EngineError);
  });
  it('throws when out of range', () => {
    const r = createRng({ kind: 'forced', values: [9], cursor: 0 });
    expect(() => r.int(1, 6)).toThrow(EngineError);
  });
  it('shuffle with forced zeros is deterministic permutation', () => {
    const items = ['a', 'b', 'c', 'd'];
    const out = createRng({ kind: 'forced', values: [0, 0, 0], cursor: 0 }).shuffle(items);
    const out2 = createRng({ kind: 'forced', values: [0, 0, 0], cursor: 0 }).shuffle(items);
    expect(out).toEqual(['b', 'c', 'd', 'a']);
    expect(out).toEqual(out2);
    expect([...out].sort()).toEqual(items);
    expect(items).toEqual(['a', 'b', 'c', 'd']);
  });
  it('pick uses int(0,len-1)', () => {
    const r = createRng({ kind: 'forced', values: [2], cursor: 0 });
    expect(r.pick(['a', 'b', 'c'])).toBe('c');
  });
});

describe('redacted rng', () => {
  it('throws EngineError on any draw', () => {
    const r = createRng({ kind: 'redacted' });
    expect(() => r.int(1, 6)).toThrow(EngineError);
    expect(() => r.int(1, 6)).toThrow(/redacted/);
  });
});
