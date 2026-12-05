import { EngineError, type PlayerId } from '@obg/engine';
import { SET_SQUARES, distinctOrients, oriented, sizeOf, type Cell, type ShapeId } from './shapes';
import { ALL_SET_BONUS, type PlacePayload, type TesseraG } from './state';

// Read-only queries; they work on plain states, Immer drafts and player views alike.

const EDGES: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONALS: Cell[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export const inBounds = (g: TesseraG, x: number, y: number): boolean => x >= 0 && y >= 0 && x < g.size && y < g.size;

/** Who owns a square (null when bare or off the board). */
export const ownerAt = (g: TesseraG, x: number, y: number): PlayerId | null => (inBounds(g, x, y) ? (g.board[y * g.size + x] ?? null) : null);

export function handOf(g: TesseraG, p: PlayerId): readonly ShapeId[] {
  const h = g.hand[p];
  if (!h) throw new EngineError(`Unknown player: ${p}`);
  return h;
}

/** True until the player has set a tile: the first must cover their corner. */
export const isFirstTile = (g: TesseraG, p: PlayerId): boolean => !g.board.includes(p);

/** The board squares a placement would cover. */
export const cellsOf = (pl: PlacePayload): Cell[] => oriented(pl.piece, pl.orient).map(([cx, cy]) => [pl.x + cx, pl.y + cy] as Cell);

const touchesOwn = (g: TesseraG, p: PlayerId, [x, y]: Cell, dirs: Cell[]) => dirs.some(([dx, dy]) => ownerAt(g, x + dx, y + dy) === p);

/** Whether a bare square could take one of `p`'s tiles next: it meets `p` at a corner and nowhere along an edge. */
function isOpening(g: TesseraG, p: PlayerId, c: Cell): boolean {
  return ownerAt(g, c[0], c[1]) === null && inBounds(g, c[0], c[1]) && !touchesOwn(g, p, c, EDGES) && touchesOwn(g, p, c, DIAGONALS);
}

/**
 * The squares where `p`'s next tile can start: their corner before the first tile, then every bare
 * square that touches one of their tiles corner to corner and none edge to edge.
 */
export function openings(g: TesseraG, p: PlayerId): Cell[] {
  if (isFirstTile(g, p)) {
    const s = g.start[p];
    if (!s) throw new EngineError(`Unknown player: ${p}`);
    return ownerAt(g, s[0], s[1]) === null ? [s] : [];
  }
  const out: Cell[] = [];
  for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) if (isOpening(g, p, [x, y])) out.push([x, y]);
  return out;
}

/** Why `p` may not make this placement, or true when they may. */
export function placementProblem(g: TesseraG, p: PlayerId, pl: PlacePayload): true | string {
  if (!handOf(g, p).includes(pl.piece)) return 'that tile is not in your tray';
  const cells = cellsOf(pl);
  if (cells.some(([x, y]) => !inBounds(g, x, y))) return 'the tile must lie on the board';
  if (cells.some(([x, y]) => ownerAt(g, x, y) !== null)) return 'those squares are taken';
  if (cells.some((c) => touchesOwn(g, p, c, EDGES))) return 'your tiles may not touch along an edge';
  if (isFirstTile(g, p)) {
    const [sx, sy] = g.start[p]!;
    return cells.some(([x, y]) => x === sx && y === sy) ? true : 'your first tile must cover your corner';
  }
  return cells.some((c) => touchesOwn(g, p, c, DIAGONALS)) ? true : 'the tile must touch one of yours at a corner';
}

/**
 * Every legal placement for `p` (or the first one found when `firstOnly`): each tile in each
 * distinct orientation, with each of its squares laid on each opening.
 */
export function placements(g: TesseraG, p: PlayerId, firstOnly = false): PlacePayload[] {
  const starts = openings(g, p);
  const out: PlacePayload[] = [];
  if (starts.length === 0) return out;
  const seen = new Set<string>();
  for (const piece of handOf(g, p)) {
    for (const orient of distinctOrients(piece)) {
      const cells = oriented(piece, orient);
      for (const [ax, ay] of starts) {
        for (const [cx, cy] of cells) {
          const pl = { piece, orient, x: ax - cx, y: ay - cy };
          const key = `${piece}|${orient}|${pl.x}|${pl.y}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (placementProblem(g, p, pl) === true) {
            out.push(pl);
            if (firstOnly) return out;
          }
        }
      }
    }
  }
  return out;
}

export const canPlace = (g: TesseraG, p: PlayerId): boolean => placements(g, p, true).length > 0;

/** Squares of the board `p` owns. */
export const squaresOf = (g: TesseraG, p: PlayerId): number => g.board.reduce((n, o) => (o === p ? n + 1 : n), 0);

/** Squares still in `p`'s tray. */
export const squaresLeft = (g: TesseraG, p: PlayerId): number => handOf(g, p).reduce((n, s) => n + sizeOf(s), 0);

/** One point per square set, plus the bonus for setting every tile. */
export const scoreOf = (g: TesseraG, p: PlayerId): number =>
  SET_SQUARES - squaresLeft(g, p) + (handOf(g, p).length === 0 ? ALL_SET_BONUS : 0);
