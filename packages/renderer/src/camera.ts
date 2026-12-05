import type { Vec3 } from './animation/tween';

export interface CameraPreset {
  position: Vec3;
  target: Vec3;
}

/** Three-quarter overview from above and in front of the bounds. */
export function overviewPreset(bounds: { min: Vec3; max: Vec3 }): CameraPreset {
  const { min, max } = bounds;
  const target: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const span = Math.max(max[0] - min[0], max[2] - min[2], 1);
  const position: Vec3 = [target[0], max[1] + span * 0.9 + 2, target[2] + span * 0.75];
  return { position, target };
}

/**
 * Moves the camera back along its view ray (target unchanged) until a `width` (world units,
 * across the target) fits the horizontal field of view of a viewport with this `aspect` and
 * vertical `fovDeg`, with a `margin` for the parts nearer the camera. Never moves closer.
 */
export function fitWidth(p: CameraPreset, width: number, aspect: number, fovDeg: number, margin = 1.12): CameraPreset {
  const d = p.position.map((v, i) => v - p.target[i]!) as [number, number, number];
  const dist = Math.hypot(...d);
  const tanHalfH = Math.tan((fovDeg * Math.PI) / 360) * aspect;
  const needed = (margin * width) / 2 / tanHalfH;
  if (!(aspect > 0) || dist === 0 || needed <= dist) return p;
  const k = needed / dist;
  return { position: [p.target[0] + d[0] * k, p.target[1] + d[1] * k, p.target[2] + d[2] * k], target: p.target };
}

/** The farthest the orbit controls may go: never closer to the table than the fitted preset needs, plus slack. */
export function maxOrbitDistance(fitted: CameraPreset, floor = 40): number {
  const d = Math.hypot(...fitted.position.map((v, i) => v - fitted.target[i]!));
  return Math.max(floor, d * 1.25);
}

/** Flat numeric form of a preset; use as effect deps so a re-created but equal preset is a no-op. */
export function presetValues(p: CameraPreset): [number, number, number, number, number, number] {
  return [p.position[0], p.position[1], p.position[2], p.target[0], p.target[1], p.target[2]];
}

export function samePreset(a: CameraPreset, b: CameraPreset): boolean {
  const x = presetValues(a);
  const y = presetValues(b);
  return x.every((v, i) => v === y[i]);
}

export interface AppliedCamera {
  base: CameraPreset;
  fitted: CameraPreset;
}

/**
 * How the camera should react to a (re)computed preset. A changed base (focus change) always
 * eases, even after the user orbited; a pure refit (viewport resize) eases only if the user has
 * not orbited, so a resize never yanks a camera the user placed. All comparisons are by value.
 */
export function cameraMoveKind(
  prev: AppliedCamera | null,
  next: AppliedCamera,
  userOrbited: boolean,
): 'snap' | 'ease' | 'none' {
  if (!prev) return 'snap';
  if (!samePreset(prev.base, next.base)) return 'ease';
  if (!samePreset(prev.fitted, next.fitted)) return userOrbited ? 'none' : 'ease';
  return 'none';
}
