import { mulberry32, type Vec3 } from '@obg/renderer';
import type { GraphBoard } from '@obg/components/boards/graph';
import { DOCK, ISLAND_SEED, RIVER_Y, TRAY, islandOutline, riverChannel, type Vec2 } from './island';
import { GRASS_TOP, PAD_SIZE, padPosition } from './layout';

export type PropKind = 'reeds' | 'rock' | 'tree' | 'signpost' | 'pebble' | 'torii';

export interface PlacedProp {
  kind: PropKind;
  position: Vec3;
  /** Rotation about the vertical axis, radians. */
  rotation: number;
  scale: number;
}

/** How many of each kind stand on the island at full density (half of them at density 0.5). */
const COUNTS = { reeds: 14, rock: 10, pebble: 10, tree: 8 } as const;
/** Props keep this far inside the island outline, so nothing hangs over the sand. */
const EDGE = 0.7;
/** Clear ground around the dock and the dice tray (the tray holds dice that tower above it). */
const DOCK_MARGIN = 0.45;
const TRAY_MARGIN = 0.7;
/** Clear ground around the river for rocks and trees; reeds grow right up to the water. */
const RIVER_MARGIN = 0.35;
const ATTEMPTS = 400;

function pointInPolygon(poly: Vec2[], [px, pz]: Vec2): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function distToSegment([px, pz]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function edgeDistance(poly: Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) best = Math.min(best, distToSegment(p, poly[i]!, poly[(i + 1) % poly.length]!));
  return best;
}

const inRect = ([x, z]: Vec2, x0: number, z0: number, x1: number, z1: number, m: number) =>
  x >= x0 - m && x <= x1 + m && z >= z0 - m && z <= z1 + m;

/**
 * Where seeded scenery goes on the island: reed clusters along the river banks, rocks, little
 * trees on the far (back) bank, pebbles in the river, and a signpost beside each fork of `board`.
 * With `torii`, a shrine gate stands on the far bank behind the start of the river. Nothing lands
 * on a pad, the dock or the dice tray. The result at density 0.5 is a subset of the full one
 * (every other prop of each kind, signposts and the torii excepted), so lite tiers show the same
 * island with fewer props. Deterministic per seed.
 */
export function placeProps(board: GraphBoard, seed: number, density: 1 | 0.5, opts: { torii?: boolean } = {}): PlacedProp[] {
  const rng = mulberry32(seed);
  const outline = islandOutline(ISLAND_SEED);
  const ch = riverChannel();
  const pads = Object.keys(board.nodes).map((n) => padPosition(board, n));
  const [tx, , tz] = TRAY.center;
  const tray = [tx - TRAY.width / 2, tz - TRAY.depth / 2, tx + TRAY.width / 2, tz + TRAY.depth / 2] as const;
  const between = (a: number, b: number) => a + (b - a) * rng();

  const onLand = (p: Vec2, r: number) =>
    pointInPolygon(outline, p) &&
    edgeDistance(outline, p) >= EDGE + r &&
    !inRect(p, DOCK.x0, DOCK.z0, DOCK.x1, DOCK.z1, DOCK_MARGIN + r) &&
    !inRect(p, ...tray, TRAY_MARGIN + r) &&
    pads.every(([x, , z]) => Math.hypot(p[0] - x, p[1] - z) > PAD_SIZE + 0.2 + r);

  const out: PlacedProp[] = [];
  const spots: Vec2[] = [];
  const add = (kind: PropKind, [x, z]: Vec2, y: number, scale: number, rotation = rng() * Math.PI * 2) => {
    out.push({ kind, position: [x, y, z], rotation, scale });
    spots.push([x, z]);
  };
  const apart = (p: Vec2, d: number) => spots.every(([x, z]) => Math.hypot(p[0] - x, p[1] - z) >= d);

  // Landmarks first: they claim their spots before anything else. A signpost just outside the far
  // edge of the river, level with where each fork leaves the main line.
  Object.values(board.nodes)
    .filter((n) => n.next.length > 1)
    .forEach((n, i) => add('signpost', [padPosition(board, n.id)[0] + 0.3, ch.z0 - 0.5], GRASS_TOP, 1, i % 2 ? -0.2 : 0.2));
  // The gate faces the camera across the river, behind the head of the dock.
  if (opts.torii) add('torii', [DOCK.x1 - 0.6, ch.z0 - 1.3], GRASS_TOP, 1, 0);

  // Trees stand on the far bank only: from the front or the end-on camera they sit behind the pads.
  const trees: PlacedProp[] = [];
  for (let i = 0, n = 0; i < ATTEMPTS && n < COUNTS.tree; i++) {
    const s = between(0.9, 1.3);
    const p: Vec2 = [between(DOCK.x0 - 1, ch.x1 + 2.5), between(ch.z0 - 2.6, ch.z0 - 0.8)];
    if (!onLand(p, 0.5 * s) || !apart(p, 1.15 * s + 0.3)) continue;
    add('tree', p, GRASS_TOP, s);
    trees.push(out[out.length - 1]!);
    n++;
  }

  // Reeds crowd the banks, a little way out from the water; rocks sit anywhere on clear grass.
  for (let i = 0, n = 0; i < ATTEMPTS && n < COUNTS.reeds; i++) {
    const far = rng() < 0.55;
    const p: Vec2 = [between(ch.x0 + 0.5, ch.x1 - 0.5), far ? ch.z0 - between(0.3, 0.9) : ch.z1 + between(0.3, 0.9)];
    if (!onLand(p, 0.3) || !apart(p, 0.9)) continue;
    add('reeds', p, GRASS_TOP, between(0.8, 1.2));
    n++;
  }
  for (let i = 0, n = 0; i < ATTEMPTS && n < COUNTS.rock; i++) {
    const s = between(0.3, 0.6);
    const p: Vec2 = [between(DOCK.x0 - 1.8, ch.x1 + 4), between(ch.z0 - 3.2, ch.z1 + 4)];
    const clearOfRiver = !inRect(p, ch.x0, ch.z0, ch.x1, ch.z1, RIVER_MARGIN + s);
    if (!clearOfRiver || !onLand(p, s) || !apart(p, 1.2)) continue;
    add('rock', p, GRASS_TOP, s);
    n++;
  }

  // Pebbles lie on the river bed in the gaps between the pads.
  for (let i = 0, n = 0; i < ATTEMPTS * 2 && n < COUNTS.pebble; i++) {
    const p: Vec2 = [between(ch.x0 + 1, ch.x1 - 1), between(ch.z0 + 0.3, ch.z1 - 0.3)];
    const clear = pads.every(([x, , z]) => Math.hypot(p[0] - x, p[1] - z) > PAD_SIZE + 0.25);
    if (!clear || !inRect(p, ch.x0 + 0.9, ch.z0 + 0.3, ch.x1 - 0.9, ch.z1 - 0.3, 0) || !apart(p, 0.7)) continue;
    add('pebble', p, RIVER_Y - 0.04, between(0.8, 1.3));
    n++;
  }

  if (density === 1) return out;
  // Half density: every other prop of each kind (trees keep the minimum of four).
  const seen: Record<string, number> = {};
  return out.filter((p) => {
    if (p.kind === 'signpost' || p.kind === 'torii') return true;
    const k = (seen[p.kind] = (seen[p.kind] ?? -1) + 1);
    return k % 2 === 0;
  });
}
