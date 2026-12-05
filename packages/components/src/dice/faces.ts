/** Cube face indices: 0..5 = +Y, -Y, +X, -X, +Z, -Z. */
const HALF_PI = Math.PI / 2;

const FACE_UP: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0, 0],
  [Math.PI, 0, 0],
  [0, 0, HALF_PI],
  [0, 0, -HALF_PI],
  [-HALF_PI, 0, 0],
  [HALF_PI, 0, 0],
];

/** Euler XYZ rotation that brings the face `faceIndex` to point +Y. */
export function faceUpRotation(faceIndex: number): [number, number, number] {
  const r = FACE_UP[faceIndex];
  if (!r) throw new Error(`Invalid face index ${faceIndex}`);
  return [r[0], r[1], r[2]];
}

export function faceLabel(value: number): string {
  return value === -1 ? '↩' : String(value);
}
