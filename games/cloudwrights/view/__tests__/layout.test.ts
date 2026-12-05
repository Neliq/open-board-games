import { describe, expect, it } from 'vitest';
import { cornersOf, hexKey, neighbors, parseHex } from '@obg/components/boards/hex';
import { BOARD, TILE_KINDS } from '../../src';
import { TILE_WIDTH, cornerWorld, edgeWorld, silhouette, tileWorld, type Point } from '../layout';
import { DRESS_RADIUS, STONE_SPOT, placeProps } from '../props';

const key = (p: { x: number; z: number }) => `${p.x.toFixed(4)},${p.z.toFixed(4)}`;

describe('layout', () => {
  it('gives every corner and every edge of the board its own spot', () => {
    const corners = Object.keys(BOARD.corners);
    const edges = Object.keys(BOARD.edges);
    expect(new Set(corners.map((c) => key(cornerWorld(c)))).size).toBe(corners.length);
    expect(new Set(edges.map((e) => key(edgeWorld(e)))).size).toBe(edges.length);
  });

  it('puts neighbouring tiles one tile width apart', () => {
    let pairs = 0;
    for (const k of BOARD.tiles) {
      for (const n of neighbors(parseHex(k)).map(hexKey).filter((x) => BOARD.tiles.includes(x))) {
        const a = tileWorld(k);
        const b = tileWorld(n);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(TILE_WIDTH, 6);
        pairs++;
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });

  it('lays each edge between its two corners, turned along them', () => {
    for (const [e, { corners }] of Object.entries(BOARD.edges)) {
      const [a, b] = corners.map(cornerWorld) as [Point, Point];
      const w = edgeWorld(e);
      expect(w.x).toBeCloseTo((a.x + b.x) / 2, 6);
      expect(w.z).toBeCloseTo((a.z + b.z) / 2, 6);
      // A piece's local x axis, turned by `angle`, runs from one corner to the other.
      const along = [Math.cos(w.angle), -Math.sin(w.angle)] as const;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      expect(Math.abs(along[0] * (b.x - a.x) + along[1] * (b.z - a.z)) / len).toBeCloseTo(1, 6);
    }
  });

  it('keeps the rim of every island inside what the cameras frame', () => {
    const pts = silhouette();
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
    const [z0, z1] = [Math.min(...pts.map((p) => p[2])), Math.max(...pts.map((p) => p[2]))];
    for (const k of BOARD.tiles) {
      for (const c of cornersOf(parseHex(k)).map(cornerWorld)) {
        expect(c.x, k).toBeGreaterThanOrEqual(x0 - 1e-9);
        expect(c.x, k).toBeLessThanOrEqual(x1 + 1e-9);
        expect(c.z, k).toBeGreaterThanOrEqual(z0 - 1e-9);
        expect(c.z, k).toBeLessThanOrEqual(z1 + 1e-9);
      }
    }
  });
});

describe('placeProps', () => {
  it.each(TILE_KINDS)('dresses %s islands the same way per seed, clear of the stone and the rim', (kind) => {
    const full = placeProps(kind, 42, 1);
    expect(full.length).toBeGreaterThan(0);
    expect(placeProps(kind, 42, 1)).toEqual(full);
    expect(placeProps(kind, 43, 1)).not.toEqual(full);
    for (const p of full) {
      expect(Math.hypot(p.x, p.z), p.kind).toBeLessThanOrEqual(DRESS_RADIUS);
      expect(Math.hypot(p.x - STONE_SPOT.x, p.z - STONE_SPOT.z), p.kind).toBeGreaterThan(0.3);
    }
    // Lite tiers show the same island with fewer props.
    const half = placeProps(kind, 42, 0.5);
    expect(half.length).toBeLessThan(full.length);
    for (const p of half) expect(full).toContainEqual(p);
  });
});
