import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset, Vec3 } from '@obg/renderer';
import { LANDSCAPE, PORTRAIT, tableBounds, type Layout } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Where on screen (normalized device coordinates) the table must fit, clear of the HUD. */
interface Frame {
  /** Largest |x|. */
  x: number;
  bottom: number;
  top: number;
}

/** Whether every point projects inside `frame` seen through `preset`. */
function fits(preset: CameraPreset, aspect: number, points: Vec3[], frame: Frame): boolean {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 400);
  cam.position.set(...preset.position);
  cam.lookAt(...preset.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const v = new Vector3();
  return points.every(([x, y, z]) => {
    v.set(x, y, z).project(cam);
    return Math.abs(v.x) <= frame.x && v.y >= frame.bottom && v.y <= frame.top;
  });
}

/**
 * The closest camera at `elevation` (degrees, looking towards -z) that shows the whole table
 * inside `frame` at `aspect`; the aim slides along z so the table sits where the frame has room.
 */
export function fitCamera(l: Layout, elevation: number, aspect: number, frame: Frame): CameraPreset {
  const { min, max } = tableBounds(l);
  const points: Vec3[] = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) points.push([x, y, z]);
  const e = rad(elevation);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const at = (shift: number, d: number): CameraPreset => ({
    target: [cx, 0, cz + shift],
    position: [cx, Math.sin(e) * d, cz + shift + Math.cos(e) * d],
  });
  let best: CameraPreset | null = null;
  let bestD = Infinity;
  for (let shift = -3; shift <= 3.001; shift += 0.1) {
    // Backing off only ever shrinks the table towards the aim point, so bisect the distance.
    let lo = 2;
    let hi = 150;
    if (!fits(at(shift, hi), aspect, points, frame)) continue;
    while (hi - lo > 0.01) {
      const mid = (lo + hi) / 2;
      if (fits(at(shift, mid), aspect, points, frame)) hi = mid;
      else lo = mid;
    }
    if (hi < bestD) {
      bestD = hi;
      best = at(Math.round(shift * 10) / 10, hi);
    }
  }
  return best ?? at(0, 30);
}

/** The width that, fitted at `aspect`, keeps the camera exactly where `preset` is (`fitWidth` uses a 1.12 margin). */
function fitWidthAt(preset: CameraPreset, aspect: number): number {
  const d = Math.hypot(...preset.position.map((v, i) => v - preset.target[i]!));
  return (2 * d * Math.tan(rad(FOV / 2)) * aspect) / 1.12;
}

/** Reference viewports: 1280×800 and 390×844. */
export const LANDSCAPE_ASPECT = 1.6;
export const PORTRAIT_ASPECT = 390 / 844;

/** Landscape: from the front and above; the HUD's top-left corner and the action strip at the bottom stay clear. */
export const CAMERA_LANDSCAPE: CameraPreset = fitCamera(LANDSCAPE, 52, LANDSCAPE_ASPECT, { x: 0.95, bottom: -0.74, top: 0.9 });
/** Narrower landscape viewports back off until this width fits. */
export const LANDSCAPE_FIT_WIDTH = fitWidthAt(CAMERA_LANDSCAPE, LANDSCAPE_ASPECT);

/** Portrait: steeper, the table running up the screen between the HUD at the top and the action strip. */
export const CAMERA_PORTRAIT: CameraPreset = fitCamera(PORTRAIT, 62, PORTRAIT_ASPECT, { x: 0.97, bottom: -0.74, top: 0.5 });
export const PORTRAIT_FIT_WIDTH = fitWidthAt(CAMERA_PORTRAIT, PORTRAIT_ASPECT);

/** Rulebook diagrams (16:9 boxes, no HUD): the landscape table, evenly framed. */
export const CAMERA_DIAGRAM: CameraPreset = fitCamera(LANDSCAPE, 52, 16 / 9, { x: 0.95, bottom: -0.92, top: 0.92 });
export const DIAGRAM_FIT_WIDTH = fitWidthAt(CAMERA_DIAGRAM, 16 / 9);
