import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset, Vec3 } from '@obg/renderer';
import { silhouette } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Where on screen (normalized device coordinates) the archipelago must fit, clear of the HUD and the action panel. */
interface Frame {
  left: number;
  right: number;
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
    return v.x >= frame.left && v.x <= frame.right && v.y >= frame.bottom && v.y <= frame.top;
  });
}

/**
 * The closest camera at `elevation` (degrees, looking towards -z) that shows the whole archipelago
 * inside `frame` at `aspect`; the aim slides in x and z so the islands sit where the frame has room.
 */
export function fitCamera(elevation: number, aspect: number, frame: Frame): CameraPreset {
  const points = silhouette();
  const xs0 = points.map((p) => p[0]);
  const zs0 = points.map((p) => p[2]);
  const e = rad(elevation);
  const cx = (Math.min(...xs0) + Math.max(...xs0)) / 2;
  const cz = (Math.min(...zs0) + Math.max(...zs0)) / 2;
  const at = (sx: number, sz: number, d: number): CameraPreset => ({
    target: [cx + sx, 0, cz + sz],
    position: [cx + sx, Math.sin(e) * d, cz + sz + Math.cos(e) * d],
  });
  // A symmetric frame keeps the aim centred in x.
  const xs = frame.left === -frame.right ? [0] : Array.from({ length: 9 }, (_, i) => -4 + i);
  let best: CameraPreset | null = null;
  let bestD = Infinity;
  for (const sx of xs) {
    for (let sz = -3; sz <= 3.001; sz += 0.25) {
      // Backing off only ever shrinks the islands towards the aim point, so bisect the distance.
      let lo = 2;
      let hi = 150;
      if (!fits(at(sx, sz, hi), aspect, points, frame)) continue;
      while (hi - lo > 0.05) {
        const mid = (lo + hi) / 2;
        if (fits(at(sx, sz, mid), aspect, points, frame)) hi = mid;
        else lo = mid;
      }
      if (hi < bestD) {
        bestD = hi;
        best = at(sx, sz, hi);
      }
    }
  }
  return best ?? at(0, 0, 30);
}

/** The width that, fitted at `aspect`, keeps the camera exactly where `preset` is (`fitWidth` uses a 1.12 margin). */
function fitWidthAt(preset: CameraPreset, aspect: number): number {
  const d = Math.hypot(...preset.position.map((v, i) => v - preset.target[i]!));
  return (2 * d * Math.tan(rad(FOV / 2)) * aspect) / 1.12;
}

/** Reference viewports: 1280×800 and 390×844. */
export const LANDSCAPE_ASPECT = 1.6;
export const PORTRAIT_ASPECT = 390 / 844;

/** Landscape: from the front and above; the players' panel at the top left and the action bar stay clear. */
export const CAMERA_LANDSCAPE: CameraPreset = fitCamera(50, LANDSCAPE_ASPECT, { left: -0.48, right: 0.96, bottom: -0.7, top: 0.92 });
/** Narrower landscape viewports back off until this width fits. */
export const LANDSCAPE_FIT_WIDTH = fitWidthAt(CAMERA_LANDSCAPE, LANDSCAPE_ASPECT);

/** Portrait: steeper, between the players' panel at the top and the action bar. */
export const CAMERA_PORTRAIT: CameraPreset = fitCamera(60, PORTRAIT_ASPECT, { left: -0.97, right: 0.97, bottom: -0.62, top: 0.38 });
export const PORTRAIT_FIT_WIDTH = fitWidthAt(CAMERA_PORTRAIT, PORTRAIT_ASPECT);

/** Rulebook diagrams (16:9 boxes, no HUD): the whole archipelago, evenly framed. */
export const CAMERA_DIAGRAM: CameraPreset = fitCamera(50, 16 / 9, { left: -0.95, right: 0.95, bottom: -0.92, top: 0.92 });
export const DIAGRAM_FIT_WIDTH = fitWidthAt(CAMERA_DIAGRAM, 16 / 9);
