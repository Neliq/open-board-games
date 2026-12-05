import type { PlayerId } from '@obg/engine';
import type { ShapeId } from './shapes';

/** Board sides by player count: a tighter court for two. */
export const BOARD_SIZE: Record<number, number> = { 2: 14, 3: 20, 4: 20 };
/** Extra points for setting every tile of your set. */
export const ALL_SET_BONUS = 10;

/** Game-specific state. The board is plain data: tiles never move once set, so no table entities are needed. */
export interface TesseraG {
  /** Squares per side. */
  size: number;
  /** Row by row (`y * size + x`): who owns each square, or null while it is bare. */
  board: (PlayerId | null)[];
  /** Tiles each player has not set yet, in tray order. */
  hand: Record<PlayerId, ShapeId[]>;
  /** The corner square each player's first tile must cover. */
  start: Record<PlayerId, [number, number]>;
  /** Players who can set no more tiles; their turns are skipped. */
  out: PlayerId[];
}

/** The `place` payload: a tile from the mover's tray, its orientation (0-7) and the board square of its top-left bounding corner. */
export interface PlacePayload {
  piece: ShapeId;
  orient: number;
  x: number;
  y: number;
}
