import type { Vec3 } from '@obg/renderer';
import { oriented, type Cell, type ShapeId } from '../src';

/** World units per square. */
export const CELL = 1;
/** Height of a laid tile's top above the floor. */
export const TILE_HEIGHT = 0.16;
/** Stone border around the squares, in squares. */
export const BORDER = 0.7;

/** The world position of a square's centre on a floor of `size` squares (the floor is centred on the origin). */
export function cellCenter(size: number, x: number, y: number): Vec3 {
  const o = ((size - 1) / 2) * CELL;
  return [x * CELL - o, 0, y * CELL - o];
}

/** The square under a world point, or null off the floor. */
export function cellAt(size: number, wx: number, wz: number): Cell | null {
  const o = (size / 2) * CELL;
  const x = Math.floor((wx + o) / CELL);
  const y = Math.floor((wz + o) / CELL);
  return x >= 0 && y >= 0 && x < size && y < size ? [x, y] : null;
}

/** Half the floor's side including the border, in world units. */
export const halfSpan = (size: number): number => (size / 2 + BORDER) * CELL;

/**
 * The square of an oriented tile that sits under the pointer: the one nearest the tile's middle,
 * so a tile hangs centred on the cursor whichever way it is turned.
 */
export function grabCell(piece: ShapeId, orient: number): Cell {
  const cells = oriented(piece, orient);
  const mx = cells.reduce((n, c) => n + c[0], 0) / cells.length;
  const my = cells.reduce((n, c) => n + c[1], 0) / cells.length;
  let best = cells[0]!;
  let bestD = Infinity;
  for (const c of cells) {
    const d = (c[0] - mx) ** 2 + (c[1] - my) ** 2;
    if (d < bestD - 1e-9) [best, bestD] = [c, d];
  }
  return best;
}

/** Small deterministic noise in [-1, 1] per square, for the stone's tone. */
export function squareNoise(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
}
