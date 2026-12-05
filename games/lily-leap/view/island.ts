import { mulberry32 } from '@obg/renderer';
import { BOARD, FROG_COLORS } from '../src';
import { DOCK, PAD_SIZE, TRAY, bankSlot, padPosition, tableBounds } from './layout';

export { DOCK, TRAY };

/** A point on the ground plane, as `[x, z]`. */
export type Vec2 = [number, number];

export const ISLAND_SEED = 7;

/** The sea level the island's earth stands in, below the grass. */
export const SEA_Y = -0.75;
/** Water surface inside the river channel. */
export const RIVER_Y = 0.1;

/** Jitter of the outline radius, as a fraction of it. */
const JITTER = 0.07;
/** Clear ground wanted between anything on the table and the island's edge. */
const MARGIN = 1.2;
/** Squareness of the outline: 2 is an ellipse, higher hugs the rectangle of the play area more closely. */
const SQUARENESS = 2.6;
const OUTLINE_POINTS = 96;

/** The points the island must hold: every pad rim, the dock, the tray and the frog and dice spots. */
function mustEnclose(): Vec2[] {
  const out: Vec2[] = [];
  for (const n of Object.keys(BOARD.nodes)) {
    const [x, , z] = padPosition(n);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      out.push([x + Math.cos(a) * PAD_SIZE, z + Math.sin(a) * PAD_SIZE]);
    }
  }
  for (const c of FROG_COLORS) out.push([bankSlot(c)[0], bankSlot(c)[2]]);
  out.push([DOCK.x0, DOCK.z0], [DOCK.x1, DOCK.z0], [DOCK.x0, DOCK.z1], [DOCK.x1, DOCK.z1]);
  const [cx, , cz] = TRAY.center;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([cx + (sx * TRAY.width) / 2, cz + (sz * TRAY.depth) / 2]);
  return out;
}

/**
 * The island's outline: a jittered ellipse around the whole play area, counter-clockwise from +x,
 * as a closed x/z polygon (the last point is not repeated). Deterministic for a seed.
 */
export function islandOutline(seed: number): Vec2[] {
  const rng = mulberry32(seed);
  const { min, max } = tableBounds();
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  // A little deeper than the bare play area, so there is ground behind the river for props.
  const a = (max[0] - min[0]) / 2;
  const b = (max[2] - min[2]) / 2 + 0.4;
  // The smallest scale of the (a, b) superellipse that holds every point, then room for margin and jitter.
  const k = Math.max(
    ...mustEnclose().map(([x, z]) => (Math.abs((x - cx) / a) ** SQUARENESS + Math.abs((z - cz) / b) ** SQUARENESS) ** (1 / SQUARENESS)),
  );
  const rx = (k * a + MARGIN) / (1 - JITTER);
  const rz = (k * b + MARGIN) / (1 - JITTER);
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const out: Vec2[] = [];
  for (let i = 0; i < OUTLINE_POINTS; i++) {
    const t = (i / OUTLINE_POINTS) * Math.PI * 2;
    const wobble = 0.5 * Math.sin(2 * t + p1) + 0.3 * Math.sin(3 * t + p2) + 0.2 * (rng() * 2 - 1);
    const f = 1 + JITTER * wobble;
    const c = Math.cos(t);
    const n = Math.sin(t);
    const e = 2 / SQUARENESS;
    out.push([cx + Math.sign(c) * Math.abs(c) ** e * rx * f, cz + Math.sign(n) * Math.abs(n) ** e * rz * f]);
  }
  return out;
}

/** Moves every vertex of a closed polygon along its outward normal by `d` (negative shrinks it). */
export function offsetOutline(poly: Vec2[], d: number): Vec2[] {
  let area = 0;
  poly.forEach(([x, z], i) => {
    const [nx, nz] = poly[(i + 1) % poly.length]!;
    area += x * nz - nx * z;
  });
  const sign = area >= 0 ? 1 : -1;
  return poly.map(([x, z], i) => {
    const [px, pz] = poly[(i + poly.length - 1) % poly.length]!;
    const [nx, nz] = poly[(i + 1) % poly.length]!;
    const len = Math.hypot(nx - px, nz - pz) || 1;
    // For a counter-clockwise outline the outward normal is to the right of travel.
    return [x + (sign * d * (nz - pz)) / len, z - (sign * d * (nx - px)) / len];
  });
}

/** The rounded channel cut into the grass, from the dock to past the Lotus. */
export function riverChannel(): { x0: number; x1: number; z0: number; z1: number; radius: number } {
  const lotusX = padPosition(BOARD.goal)[0];
  let zMax = 0;
  for (const n of Object.keys(BOARD.nodes)) zMax = Math.max(zMax, Math.abs(padPosition(n)[2]));
  const half = zMax + PAD_SIZE + 0.05;
  return { x0: DOCK.x1 - 1.0, x1: lotusX + PAD_SIZE + 0.65, z0: -half, z1: half, radius: 1.6 };
}
