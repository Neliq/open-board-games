/** Vertical offset of the piece at `index` in a stack (0 = bottom). */
export function stackOffset(index: number, pieceHeight: number): number {
  return index * pieceHeight;
}
