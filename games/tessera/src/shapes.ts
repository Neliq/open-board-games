/** A square of a tile as `[x, y]`: x runs right, y runs down the board. */
export type Cell = readonly [number, number];

/**
 * The 21 tiles every player owns: each shape of one to five squares joined edge to edge, counted
 * once whatever way it is turned or flipped. Cells are listed in a base orientation.
 */
export const SHAPES = {
  mono: [[0, 0]],
  duo: [[0, 0], [1, 0]],
  'tri-i': [[0, 0], [1, 0], [2, 0]],
  'tri-v': [[0, 0], [0, 1], [1, 1]],
  'tet-i': [[0, 0], [1, 0], [2, 0], [3, 0]],
  'tet-l': [[0, 0], [0, 1], [0, 2], [1, 2]],
  'tet-t': [[0, 0], [1, 0], [2, 0], [1, 1]],
  'tet-s': [[1, 0], [2, 0], [0, 1], [1, 1]],
  'tet-o': [[0, 0], [1, 0], [0, 1], [1, 1]],
  'pen-f': [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  'pen-i': [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
  'pen-l': [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],
  'pen-n': [[1, 0], [1, 1], [0, 2], [1, 2], [0, 3]],
  'pen-p': [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]],
  'pen-t': [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
  'pen-u': [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
  'pen-v': [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
  'pen-w': [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],
  'pen-x': [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  'pen-y': [[1, 0], [0, 1], [1, 1], [1, 2], [1, 3]],
  'pen-z': [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
} as const satisfies Record<string, readonly Cell[]>;

export type ShapeId = keyof typeof SHAPES;
/** Every tile, smallest first: the order a player's tray shows them in. */
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[];

/** Squares in a tile. */
export const sizeOf = (shape: ShapeId): number => SHAPES[shape].length;

/** Squares in a full set of tiles (89). */
export const SET_SQUARES = SHAPE_IDS.reduce((n, s) => n + sizeOf(s), 0);

/** Orientations are 0-7: turned a quarter clockwise `o % 4` times, then mirrored left-right when `o >= 4`. */
export const ORIENTS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** `cells` shifted so the smallest x and y are 0, sorted row by row. */
export function normalize(cells: readonly Cell[]): Cell[] {
  const mx = Math.min(...cells.map((c) => c[0]));
  const my = Math.min(...cells.map((c) => c[1]));
  return cells.map(([x, y]) => [x - mx, y - my] as Cell).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

const cache = new Map<string, Cell[]>();

/** A tile's squares in orientation `o`, with its top-left bounding corner at 0, 0. */
export function oriented(shape: ShapeId, o: number): Cell[] {
  const key = `${shape}|${o}`;
  let out = cache.get(key);
  if (!out) {
    let cells: Cell[] = SHAPES[shape].map(([x, y]) => [x, y] as Cell);
    for (let i = 0; i < o % 4; i++) cells = cells.map(([x, y]) => [-y, x] as Cell);
    if (o >= 4) cells = cells.map(([x, y]) => [-x, y] as Cell);
    out = normalize(cells);
    cache.set(key, out);
  }
  return out;
}

export const cellsKey = (cells: readonly Cell[]): string => cells.map((c) => c.join(',')).join(' ');

/** The orientations of a tile that look different, lowest number first (1 for the single square, 8 for most pentominoes). */
export function distinctOrients(shape: ShapeId): number[] {
  const seen = new Set<string>();
  return ORIENTS.filter((o) => {
    const k = cellsKey(oriented(shape, o));
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Orientation `o` turned a quarter clockwise. */
export const rotateOrient = (o: number): number => (o >= 4 ? 4 + ((o + 3) % 4) : (o + 1) % 4);
/** Orientation `o` mirrored left-right. */
export const flipOrient = (o: number): number => (o >= 4 ? o - 4 : o + 4);
