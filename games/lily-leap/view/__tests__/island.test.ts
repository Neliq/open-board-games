import { describe, expect, it } from 'vitest';
import { BOARDS, FROG_COLORS } from '../../src';
import { ISLAND_SEED, TRAY, DOCK, islandOutline, riverChannel, type Vec2 } from '../island';
import { PAD_SIZE, bankSlot, padPosition, poolSlot } from '../layout';

function inside(poly: Vec2[], [px, pz]: Vec2): boolean {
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

const xz = (v: readonly number[]): Vec2 => [v[0]!, v[2]!];

describe('islandOutline', () => {
  it('is deterministic for a seed and has at least 32 points', () => {
    const a = islandOutline(ISLAND_SEED);
    expect(a).toEqual(islandOutline(ISLAND_SEED));
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(islandOutline(ISLAND_SEED + 1)).not.toEqual(a);
  });

  it.each(Object.entries(BOARDS))('encloses every %s pad, bank slot, pool slot and dock corner with at least 1.0 to spare', (_id, board) => {
    const outline = islandOutline(ISLAND_SEED);
    const points: [string, Vec2][] = [
      ...Object.keys(board.nodes).map((n): [string, Vec2] => [`pad ${n}`, xz(padPosition(board, n))]),
      ...FROG_COLORS.map((c): [string, Vec2] => [`bank ${c}`, xz(bankSlot(c))]),
      ...[0, 1, 2, 3, 4].map((i): [string, Vec2] => [`pool ${i}`, xz(poolSlot(i, 5))]),
      ['dock x0z0', [DOCK.x0, DOCK.z0]],
      ['dock x1z0', [DOCK.x1, DOCK.z0]],
      ['dock x0z1', [DOCK.x0, DOCK.z1]],
      ['dock x1z1', [DOCK.x1, DOCK.z1]],
    ];
    for (const [name, p] of points) {
      expect(inside(outline, p), `${name} inside`).toBe(true);
      expect(edgeDistance(outline, p), `${name} margin`).toBeGreaterThanOrEqual(1.0);
    }
  });
});

describe('riverChannel', () => {
  it.each(Object.entries(BOARDS))('holds every %s pad but the bank with at least a pad radius to spare', (_id, board) => {
    const r = riverChannel();
    for (const n of Object.keys(board.nodes)) {
      if (n === board.start) continue;
      const [x, , z] = padPosition(board, n);
      const room = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z);
      expect(room, n).toBeGreaterThanOrEqual(PAD_SIZE);
    }
    expect(r.radius).toBeGreaterThan(0);
  });
});

describe('tray', () => {
  it('holds every pool slot', () => {
    const [cx, , cz] = TRAY.center;
    for (let i = 0; i < 5; i++) {
      const [x, , z] = poolSlot(i, 5);
      expect(Math.abs(x - cx)).toBeLessThanOrEqual(TRAY.width / 2);
      expect(Math.abs(z - cz)).toBeLessThanOrEqual(TRAY.depth / 2);
    }
  });
});
