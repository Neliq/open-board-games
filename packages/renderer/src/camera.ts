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
