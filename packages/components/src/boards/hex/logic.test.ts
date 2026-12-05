import { describe, expect, it } from 'vitest';
import {
  buildHexBoard,
  cornersOf,
  cornerToPixel,
  DIRECTIONS,
  edgesOf,
  hexDistance,
  hexKey,
  hexToPixel,
  neighbors,
  parseHex,
} from './logic';

const ORIGIN = { q: 0, r: 0 };
const FLOWER = [ORIGIN, ...DIRECTIONS];

describe('hex basics', () => {
  it('round-trips keys and lists neighbours in direction order', () => {
    expect(parseHex(hexKey({ q: -2, r: 3 }))).toEqual({ q: -2, r: 3 });
    expect(neighbors({ q: 1, r: 1 })).toEqual([
      { q: 2, r: 1 },
      { q: 2, r: 0 },
      { q: 1, r: 0 },
      { q: 0, r: 1 },
      { q: 0, r: 2 },
      { q: 1, r: 2 },
    ]);
  });
  it('measures distance', () => {
    expect(hexDistance({ q: 2, r: 1 }, ORIGIN)).toBe(3);
    expect(hexDistance(ORIGIN, ORIGIN)).toBe(0);
  });
});

describe('buildHexBoard', () => {
  it('gives a single hex 6 corners and 6 edges', () => {
    const b = buildHexBoard([ORIGIN]);
    expect(Object.keys(b.corners)).toHaveLength(6);
    expect(Object.keys(b.edges)).toHaveLength(6);
    expect(cornersOf(ORIGIN)).toHaveLength(6);
    expect(edgesOf(ORIGIN)).toHaveLength(6);
    for (const e of edgesOf(ORIGIN)) {
      for (const c of b.edges[e]!.corners) expect(cornersOf(ORIGIN)).toContain(c);
    }
  });
  it('shares 2 corners and 1 edge between neighbours', () => {
    const [d] = DIRECTIONS;
    const other = { q: d!.q, r: d!.r };
    const shared = cornersOf(ORIGIN).filter((c) => cornersOf(other).includes(c));
    expect(shared).toHaveLength(2);
    expect(edgesOf(ORIGIN).filter((e) => edgesOf(other).includes(e))).toHaveLength(1);
    const b = buildHexBoard([ORIGIN, other]);
    expect(Object.keys(b.corners)).toHaveLength(10);
    expect(Object.keys(b.edges)).toHaveLength(11);
    for (const c of shared) expect(b.corners[c]!.hexes).toHaveLength(2);
  });
  it('builds the 7-hex flower', () => {
    const b = buildHexBoard(FLOWER);
    expect(b.tiles).toHaveLength(7);
    expect(Object.keys(b.corners)).toHaveLength(24);
    expect(Object.keys(b.edges)).toHaveLength(30);
  });
  it('lists only placed tiles on corners and edges', () => {
    const b = buildHexBoard([ORIGIN]);
    for (const c of Object.values(b.corners)) expect(c.hexes).toEqual(['0,0']);
    for (const e of Object.values(b.edges)) expect(e.hexes).toEqual(['0,0']);
  });
  it('makes corner adjacency the far ends of its edges', () => {
    const b = buildHexBoard(FLOWER);
    for (const [id, c] of Object.entries(b.corners)) {
      const ends = c.edges.map((e) => b.edges[e]!.corners.find((x) => x !== id)!);
      expect([...c.adjacent].sort()).toEqual([...ends].sort());
      expect(c.adjacent.length).toBeGreaterThanOrEqual(2);
      expect(c.adjacent.length).toBeLessThanOrEqual(3);
    }
  });
  it('is independent of tile order', () => {
    const a = buildHexBoard(FLOWER);
    const b = buildHexBoard([...FLOWER].reverse());
    expect(Object.keys(a.corners).sort()).toEqual(Object.keys(b.corners).sort());
    expect(Object.keys(a.edges).sort()).toEqual(Object.keys(b.edges).sort());
    expect([...a.tiles].sort()).toEqual([...b.tiles].sort());
  });
});

describe('pixel layout', () => {
  it('places hexes pointy-top', () => {
    expect(hexToPixel(ORIGIN, 1)).toEqual({ x: 0, z: 0 });
    const p = hexToPixel({ q: 1, r: 0 }, 2);
    expect(p.x).toBeCloseTo(2 * Math.sqrt(3));
    expect(p.z).toBeCloseTo(0);
    const r = hexToPixel({ q: 0, r: 1 }, 2);
    expect(r.x).toBeCloseTo(Math.sqrt(3));
    expect(r.z).toBeCloseTo(3);
  });
  it('puts corners at distance size from the hex centre', () => {
    for (const c of cornersOf(ORIGIN)) {
      const p = cornerToPixel(c, 2);
      expect(Math.hypot(p.x, p.z)).toBeCloseTo(2);
    }
  });
});
