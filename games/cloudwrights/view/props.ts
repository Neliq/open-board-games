import { mulberry32 } from '@obg/renderer';
import type { TileKind } from '../src';

export type PropKind = 'pine' | 'bush' | 'wheat' | 'hay' | 'block' | 'rock' | 'spire' | 'seam' | 'nugget';

/** One piece of island dressing, in the tile's own coordinates (its centre at the origin). */
export interface PlacedProp {
  kind: PropKind;
  x: number;
  z: number;
  /** About the vertical axis, radians. */
  rotation: number;
  scale: number;
}

/** The standing stone with the die face, a little in front of the centre so it faces the camera clear. */
export const STONE_SPOT = { x: 0, z: 0.3 };
/** Room kept around the standing stone. */
const STONE_CLEAR = 0.36;
/** Dressing stays inside this radius: clear of the corners (buildings) and the rim (bridges). */
export const DRESS_RADIUS = 0.98;
const ATTEMPTS = 300;

/** What grows on each kind of island: kind, how many, footprint radius, scale range. Big things first. */
const RECIPES: Record<TileKind, [PropKind, number, number, number, number][]> = {
  forest: [
    ['pine', 7, 0.2, 0.8, 1.25],
    ['bush', 4, 0.13, 0.7, 1.1],
  ],
  fields: [['hay', 1, 0.2, 0.9, 1.1]],
  quarry: [
    ['block', 5, 0.17, 0.8, 1.2],
    ['rock', 4, 0.13, 0.6, 1],
  ],
  crystal: [
    ['spire', 6, 0.15, 0.7, 1.3],
    ['rock', 3, 0.13, 0.55, 0.9],
  ],
  gold: [
    ['seam', 3, 0.22, 0.8, 1.1],
    ['nugget', 7, 0.08, 0.7, 1.25],
  ],
};

/** Wheat stands in rows this far apart on fields. */
const ROW = 0.24;

/**
 * Seeded dressing for an island of `kind`: pines and bushes, rows of wheat and a haystack, cut stone
 * blocks, crystal spires, or gold-veined rocks and nuggets. Nothing lands on the standing stone or
 * outside `DRESS_RADIUS`, and props keep their footprints apart. At density 0.5 every other prop of
 * each kind is kept, so lite tiers show the same island with fewer props. Deterministic per seed.
 */
export function placeProps(kind: TileKind, seed: number, density: 1 | 0.5): PlacedProp[] {
  const rng = mulberry32(seed);
  const between = (a: number, b: number) => a + (b - a) * rng();
  const out: PlacedProp[] = [];
  const spots: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) =>
    Math.hypot(x, z) <= DRESS_RADIUS - r &&
    Math.hypot(x - STONE_SPOT.x, z - STONE_SPOT.z) >= STONE_CLEAR + r &&
    spots.every((s) => Math.hypot(x - s.x, z - s.z) >= s.r + r);
  const add = (k: PropKind, x: number, z: number, r: number, scale: number) => {
    out.push({ kind: k, x, z, rotation: rng() * Math.PI * 2, scale });
    spots.push({ x, z, r });
  };

  for (const [k, count, r, s0, s1] of RECIPES[kind]) {
    for (let i = 0, n = 0; i < ATTEMPTS && n < count; i++) {
      const s = between(s0, s1);
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * DRESS_RADIUS;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (!free(x, z, r * s)) continue;
      add(k, x, z, r * s, s);
      n++;
    }
  }

  if (kind === 'fields') {
    // Rows of wheat at a seeded angle across the island, jittered so they read as grown, not printed.
    const turn = rng() * Math.PI;
    const c = Math.cos(turn);
    const sn = Math.sin(turn);
    for (let u = -4; u <= 4; u++) {
      for (let v = -4; v <= 4; v++) {
        const lx = u * ROW + between(-0.03, 0.03);
        const lz = v * ROW * 0.8 + between(-0.03, 0.03);
        const x = lx * c - lz * sn;
        const z = lx * sn + lz * c;
        const s = between(0.8, 1.15);
        if (free(x, z, 0.08)) add('wheat', x, z, 0.08, s);
      }
    }
  }

  if (density === 1) return out;
  const seen: Partial<Record<PropKind, number>> = {};
  return out.filter((p) => {
    const k = (seen[p.kind] = (seen[p.kind] ?? -1) + 1);
    return k % 2 === 0;
  });
}
