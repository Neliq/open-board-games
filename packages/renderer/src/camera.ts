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

/** Flat numeric form of a preset; use as effect deps so a re-created but equal preset is a no-op. */
export function presetValues(p: CameraPreset): [number, number, number, number, number, number] {
  return [p.position[0], p.position[1], p.position[2], p.target[0], p.target[1], p.target[2]];
}

export function samePreset(a: CameraPreset, b: CameraPreset): boolean {
  const x = presetValues(a);
  const y = presetValues(b);
  return x.every((v, i) => v === y[i]);
}
