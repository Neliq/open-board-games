export type Vec3 = readonly [number, number, number];

export const ease = {
  linear: (t: number): number => t,
  inOutCubic: (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Straight-line interpolation with a parabolic lift: y += 4*height*t*(1-t). */
export function hopArc(a: Vec3, b: Vec3, t: number, height: number): Vec3 {
  const [x, y, z] = lerp3(a, b, t);
  return [x, y + 4 * height * t * (1 - t), z];
}
