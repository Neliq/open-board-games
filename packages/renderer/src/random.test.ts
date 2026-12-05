import { describe, expect, it } from 'vitest';
import { hashSeed, mulberry32 } from './random';

describe('mulberry32', () => {
  it('repeats for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const first = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(first);
  });
  it('stays in [0, 1)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('hashSeed', () => {
  it('differs per string', () => {
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
    expect(hashSeed('a')).toBe(hashSeed('a'));
  });
});
