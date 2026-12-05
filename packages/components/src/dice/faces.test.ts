import { describe, expect, it } from 'vitest';
import { faceLabel, faceUpRotation } from './faces';

type V = [number, number, number];
const normals: V[] = [
  [0, 1, 0],
  [0, -1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const rx = ([x, y, z]: V, a: number): V => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const ry = ([x, y, z]: V, a: number): V => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rz = ([x, y, z]: V, a: number): V => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
// three.js Euler 'XYZ': matrix = Rx * Ry * Rz, so Z is applied first.
const applyXYZ = (v: V, [a, b, c]: [number, number, number]): V => rx(ry(rz(v, c), b), a);

describe('faceUpRotation', () => {
  it.each([0, 1, 2, 3, 4, 5])('face %i ends up pointing +Y', (i) => {
    const out = applyXYZ(normals[i]!, faceUpRotation(i));
    expect(out[0]).toBeCloseTo(0);
    expect(out[1]).toBeCloseTo(1);
    expect(out[2]).toBeCloseTo(0);
  });
});

describe('faceLabel', () => {
  it('labels the back face with an arrow and others with the number', () => {
    expect(faceLabel(-1)).toBe('↩');
    expect(faceLabel(3)).toBe('3');
  });
});
