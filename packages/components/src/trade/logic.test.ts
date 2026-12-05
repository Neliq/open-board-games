import { EngineError } from '@obg/engine';
import { describe, expect, it } from 'vitest';
import { type Offer, offerProblem, swap } from './logic';

type K = 'timber' | 'grain' | 'gold';
const hand = { timber: 2, grain: 1 };
const offer = (give: Offer<K>['give'], want: Offer<K>['want']): Offer<K> => ({
  from: 'p1',
  give,
  want,
});

describe('offerProblem', () => {
  it('accepts a valid offer', () => {
    expect(offerProblem(offer({ timber: 1 }, { gold: 1 }), hand)).toBeNull();
  });
  it('rejects an empty give or want', () => {
    expect(offerProblem(offer({}, { gold: 1 }), hand)).toEqual(expect.any(String));
    expect(offerProblem(offer({ timber: 1 }, {}), hand)).toEqual(expect.any(String));
    expect(offerProblem(offer({ timber: 0 }, { gold: 1 }), hand)).toEqual(expect.any(String));
  });
  it('rejects zero, negative or fractional counts', () => {
    expect(offerProblem(offer({ timber: 1 }, { gold: 0 }), hand)).toEqual(expect.any(String));
    expect(offerProblem(offer({ timber: 1.5 }, { gold: 1 }), hand)).toEqual(expect.any(String));
    expect(offerProblem(offer({ timber: -1 }, { gold: 1 }), hand)).toEqual(expect.any(String));
    expect(offerProblem(offer({ timber: 1 }, { gold: 0.5 }), hand)).toEqual(expect.any(String));
  });
  it('rejects a give the hand cannot cover', () => {
    expect(offerProblem(offer({ timber: 3 }, { gold: 1 }), hand)).toEqual(expect.any(String));
  });
  it('rejects a key on both sides', () => {
    expect(offerProblem(offer({ timber: 1 }, { timber: 1 }), hand)).toEqual(expect.any(String));
  });
});

describe('swap', () => {
  it('moves both sides', () => {
    const a: Record<string, number> = { timber: 2, grain: 1 };
    const b: Record<string, number> = { gold: 1 };
    swap<K>(a, b, { timber: 1 }, { gold: 1 });
    expect(a).toEqual({ timber: 1, grain: 1, gold: 1 });
    expect(b).toEqual({ timber: 1 });
  });
  it('throws and changes nothing if either side cannot pay', () => {
    const a: Record<string, number> = { timber: 2 };
    const b: Record<string, number> = { gold: 1 };
    expect(() => swap<K>(a, b, { timber: 1 }, { gold: 2 })).toThrow(EngineError);
    expect(a).toEqual({ timber: 2 });
    expect(b).toEqual({ gold: 1 });
  });
});
