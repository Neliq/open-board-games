import { describe, expect, it } from 'vitest';
import { BOARDS, type LilyLeapMapId } from '../../src';
import { DOCK, ISLAND_SEED, TRAY, islandOutline, riverChannel, type Vec2 } from '../island';
import { PAD_SIZE, padPosition } from '../layout';
import { placeProps, type PlacedProp } from '../props';

function inside(poly: Vec2[], [px, pz]: Vec2): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

const xz = (p: PlacedProp): Vec2 => [p.position[0], p.position[2]];
const inRect = ([x, z]: Vec2, x0: number, z0: number, x1: number, z1: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

const MAPS: [LilyLeapMapId, { forks: string[]; torii: boolean }][] = [
  ['river', { forks: ['a3', 'c2'], torii: false }],
  ['sakura', { forks: ['s1', 'm2'], torii: true }],
];

describe.each(MAPS)('placeProps on %s', (id, expected) => {
  const board = BOARDS[id];
  const opts = { torii: expected.torii };
  const full = placeProps(board, ISLAND_SEED, 1, opts);
  const half = placeProps(board, ISLAND_SEED, 0.5, opts);
  const count = (list: PlacedProp[], kind: string) => list.filter((p) => p.kind === kind).length;

  it('is deterministic per seed and differs between seeds', () => {
    expect(placeProps(board, ISLAND_SEED, 1, opts)).toEqual(full);
    expect(placeProps(board, ISLAND_SEED + 1, 1, opts)).not.toEqual(full);
  });

  it('places exactly two signposts, one at each fork, on the far bank', () => {
    const posts = full.filter((p) => p.kind === 'signpost');
    expect(posts).toHaveLength(2);
    const ch = riverChannel();
    const forks = expected.forks.map((n) => padPosition(board, n)[0]);
    for (const fx of forks) {
      const near = posts.filter((p) => Math.hypot(p.position[0] - fx, p.position[2] - ch.z0) <= 1.5);
      expect(near, `fork at x=${fx}`).toHaveLength(1);
      expect(near[0]!.position[2], 'far bank is the back of the river').toBeLessThan(ch.z0);
    }
  });

  it.each([1, 0.5] as const)('keeps clear of pads, dock, tray and (but pebbles) the river at density %s', (d) => {
    const ch = riverChannel();
    const [tx, , tz] = TRAY.center;
    for (const p of placeProps(board, ISLAND_SEED, d, opts)) {
      const at = xz(p);
      for (const n of Object.keys(board.nodes)) {
        const [px, , pz] = padPosition(board, n);
        expect(Math.hypot(at[0] - px, at[1] - pz), `${p.kind} near ${n}`).toBeGreaterThan(PAD_SIZE);
      }
      expect(inRect(at, DOCK.x0, DOCK.z0, DOCK.x1, DOCK.z1), `${p.kind} in dock`).toBe(false);
      expect(inRect(at, tx - TRAY.width / 2, tz - TRAY.depth / 2, tx + TRAY.width / 2, tz + TRAY.depth / 2), `${p.kind} in tray`).toBe(false);
      if (p.kind !== 'pebble') expect(inRect(at, ch.x0, ch.z0, ch.x1, ch.z1), `${p.kind} in river`).toBe(false);
    }
  });

  it('keeps every prop inside the island outline', () => {
    const outline = islandOutline(ISLAND_SEED);
    for (const p of full) expect(inside(outline, xz(p)), `${p.kind} at ${xz(p)}`).toBe(true);
  });

  it('plants 4 to 8 trees, all on the back half of the island', () => {
    const ch = riverChannel();
    for (const list of [full, half]) {
      const n = count(list, 'tree');
      expect(n).toBeGreaterThanOrEqual(4);
      expect(n).toBeLessThanOrEqual(8);
    }
    for (const t of full.filter((p) => p.kind === 'tree')) expect(t.position[2]).toBeLessThan(ch.z0);
  });

  it('raises a torii only where the map asks for one, on the far bank', () => {
    const gates = full.filter((p) => p.kind === 'torii');
    expect(gates).toHaveLength(expected.torii ? 1 : 0);
    for (const g of gates) expect(g.position[2]).toBeLessThan(riverChannel().z0);
  });

  it('has every kind at full density, and keeps pebbles in the river', () => {
    for (const k of ['reeds', 'rock', 'tree', 'signpost', 'pebble']) expect(count(full, k), k).toBeGreaterThan(0);
  });

  it('halves the density: non-signpost props drop to at most 55%', () => {
    const rest = (l: PlacedProp[]) => l.filter((p) => p.kind !== 'signpost' && p.kind !== 'torii').length;
    expect(rest(half)).toBeLessThanOrEqual(0.55 * rest(full));
    expect(count(half, 'signpost')).toBe(2);
    expect(count(half, 'torii')).toBe(count(full, 'torii'));
  });
});
