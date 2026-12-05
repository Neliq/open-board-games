import type { GameState, MoveRequest, PlayerId } from '@obg/engine';
import { cellsOf, flipOrient, placementProblem, placements, rotateOrient, type Cell, type PlacePayload, type ShapeId, type TesseraG } from '../src';
import { grabCell } from './layout';

/** The tile in hand: which one, how it is turned, and the square it hangs over (if any). */
export interface Selection {
  piece: ShapeId | null;
  orient: number;
  /** The square under the pointer (or last tapped), which the tile's grab square covers. */
  at: Cell | null;
}

export const IDLE: Selection = { piece: null, orient: 0, at: null };

/** Picks up a tile from the tray (or puts it back when it is already in hand); its turn is kept. */
export const pickPiece = (sel: Selection, piece: ShapeId): Selection =>
  sel.piece === piece ? { ...sel, piece: null } : { ...sel, piece };

export const rotate = (sel: Selection): Selection => ({ ...sel, orient: rotateOrient(sel.orient) });
export const flip = (sel: Selection): Selection => ({ ...sel, orient: flipOrient(sel.orient) });
export const hover = (sel: Selection, at: Cell | null): Selection =>
  sel.at?.[0] === at?.[0] && sel.at?.[1] === at?.[1] ? sel : { ...sel, at };

/** The placement the tile in hand would make where it hangs, or null with nothing in hand or off the floor. */
export function ghostOf(sel: Selection): PlacePayload | null {
  if (!sel.piece || !sel.at) return null;
  const [gx, gy] = grabCell(sel.piece, sel.orient);
  return { piece: sel.piece, orient: sel.orient, x: sel.at[0] - gx, y: sel.at[1] - gy };
}

export interface Ghost {
  payload: PlacePayload;
  /** Squares it covers; some may be off the floor. */
  cells: Cell[];
  /** True when it may go down, otherwise the reason it may not. */
  problem: true | string;
}

export function ghost(view: GameState<TesseraG>, player: PlayerId, sel: Selection): Ghost | null {
  const payload = ghostOf(sel);
  if (!payload) return null;
  return { payload, cells: cellsOf(payload), problem: placementProblem(view.g, player, payload) };
}

export const placeMove = (payload: PlacePayload): MoveRequest => ({ move: 'place', payload });

/** Tiles of the player's tray that fit somewhere on the floor right now. */
export function playable(view: GameState<TesseraG>, player: PlayerId): Set<ShapeId> {
  return new Set(placements(view.g, player).map((pl) => pl.piece));
}

/** Whether two squares are the same. */
export const sameCell = (a: Cell | null, b: Cell | null): boolean => a !== null && b !== null && a[0] === b[0] && a[1] === b[1];
