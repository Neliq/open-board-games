import { EngineError } from '@obg/engine';
import { describe, expect, it } from 'vitest';
import { add, covers, isBag, payWithWild, subtract, total } from './logic';

type K = 'timber' | 'grain' | 'gold';

describe('resource bags', () => {
  it('totals counts', () => {
    expect(total<K>({ timber: 2, gold: 1 })).toBe(3);
    expect(total<K>({})).toBe(0);
  });

  it('adds into a bag, mutating it', () => {
    const b: Record<string, number> = { timber: 1 };
    add<K>(b, { timber: 2, grain: 1 });
    expect(b).toEqual({ timber: 3, grain: 1 });
  });

  it('subtracts and drops emptied keys', () => {
    const b: Record<string, number> = { timber: 2, grain: 1 };
    subtract<K>(b, { timber: 2 });
    expect(b).toEqual({ grain: 1 });
  });

  it('throws and leaves the bag untouched when subtracting below zero', () => {
    const b: Record<string, number> = { timber: 2, grain: 1 };
    expect(() => subtract<K>(b, { timber: 1, grain: 2 })).toThrow(EngineError);
    expect(b).toEqual({ timber: 2, grain: 1 });
  });

  it('covers exactly, with no wild', () => {
    expect(covers<K>({ timber: 2 }, { timber: 2 })).toBe(true);
    expect(covers<K>({ timber: 1, gold: 5 }, { timber: 2 })).toBe(false);
    expect(covers<K>({}, {})).toBe(true);
  });

  it('isBag accepts only non-negative integers', () => {
    expect(isBag({ a: 0, b: 3 })).toBe(true);
    expect(isBag({ a: -1 })).toBe(false);
    expect(isBag({ a: 1.5 })).toBe(false);
    expect(isBag({ a: Number.NaN })).toBe(false);
  });
});

describe('payWithWild', () => {
  it('pays from own keys first and the shortfall from wild', () => {
    expect(payWithWild<K>({ timber: 1, gold: 2 }, { timber: 2, grain: 1 }, 'gold')).toEqual({
      timber: 1,
      gold: 2,
    });
  });

  it('never uses more wild than needed or touches keys outside the cost', () => {
    expect(
      payWithWild<K>({ timber: 3, grain: 4, gold: 5 }, { timber: 2 }, 'gold'),
    ).toEqual({ timber: 2 });
  });

  it('returns null when unaffordable', () => {
    expect(payWithWild<K>({ timber: 1, gold: 1 }, { timber: 2, grain: 1 }, 'gold')).toBeNull();
    expect(payWithWild<K>({}, { grain: 1 }, 'gold')).toBeNull();
  });

  it('pays a wild-key cost from the wild key only', () => {
    expect(payWithWild<K>({ timber: 2, gold: 1 }, { gold: 1 }, 'gold')).toEqual({ gold: 1 });
    expect(payWithWild<K>({ timber: 2 }, { gold: 1 }, 'gold')).toBeNull();
  });

  it('shares remaining wild between a wild cost and other shortfalls', () => {
    expect(payWithWild<K>({ gold: 3 }, { gold: 1, grain: 2 }, 'gold')).toEqual({ gold: 3 });
    expect(payWithWild<K>({ gold: 2 }, { gold: 1, grain: 2 }, 'gold')).toBeNull();
  });

  it('pays an empty cost with an empty bag', () => {
    expect(payWithWild<K>({ gold: 1 }, {}, 'gold')).toEqual({});
  });
});
