import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset, Vec3 } from '@obg/renderer';
import { halfSpan } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Where on screen (normalized device coordinates) the floor must fit, clear of the HUD and the tray. */
interface Frame {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

function fits(preset: CameraPreset, aspect: number, points: Vec3[], f: Frame): boolean {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 400);
  cam.position.set(...preset.position);
  cam.lookAt(...preset.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const v = new Vector3();
  return points.every(([x, y, z]) => {
    v.set(x, y, z).project(cam);
    return v.x >= f.left && v.x <= f.right && v.y >= f.bottom && v.y <= f.top;
  });
}

/**
 * The closest camera at `elevation` degrees (looking towards -z) that shows the whole floor of
 * `size` squares inside `frame`; the aim slides in x and z so the floor sits where the frame has room.
 */
export function fitCamera(size: number, elevation: number, aspect: number, frame: Frame): CameraPreset {
  const h = halfSpan(size);
  const points: Vec3[] = [];
  for (const x of [-h, h]) for (const z of [-h, h]) for (const y of [0, 0.3]) points.push([x, y, z]);
  const e = rad(elevation);
  const at = (sx: number, sz: number, d: number): CameraPreset => ({
    target: [sx, 0, sz],
    position: [sx, Math.sin(e) * d, sz + Math.cos(e) * d],
  });
  let best: CameraPreset | null = null;
  let bestD = Infinity;
  const step = h / 10;
  for (let sx = -h / 2; sx <= h / 2 + 1e-9; sx += step) {
    for (let sz = -h / 2; sz <= h / 2 + 1e-9; sz += step) {
      let lo = 2;
      let hi = 200;
      if (!fits(at(sx, sz, hi), aspect, points, frame)) continue;
      while (hi - lo > 0.02) {
        const mid = (lo + hi) / 2;
        if (fits(at(sx, sz, mid), aspect, points, frame)) hi = mid;
        else lo = mid;
      }
      if (hi < bestD) {
        bestD = hi;
        best = at(Math.round(sx * 100) / 100, Math.round(sz * 100) / 100, hi);
      }
    }
  }
  return best ?? at(0, 0, 40);
}

/** The width that, fitted at `aspect`, keeps the camera exactly where `preset` is (`fitWidth` uses a 1.12 margin). */
export function fitWidthAt(preset: CameraPreset, aspect: number): number {
  const d = Math.hypot(...preset.position.map((v, i) => v - preset.target[i]!));
  return (2 * d * Math.tan(rad(FOV / 2)) * aspect) / 1.12;
}

/** Reference viewports: 1280×800 and 390×844. */
export const LANDSCAPE_ASPECT = 1.6;
export const PORTRAIT_ASPECT = 390 / 844;

export interface Cameras {
  landscape: CameraPreset;
  landscapeFit: number;
  portrait: CameraPreset;
  portraitFit: number;
}

const cache = new Map<number, Cameras>();

/**
 * Cameras for a floor of `size` squares. Landscape keeps the ledger (top left) and the tray (bottom)
 * clear; portrait looks down more steeply between the ledger on top and the tray below.
 */
export function camerasFor(size: number): Cameras {
  let c = cache.get(size);
  if (!c) {
    const landscape = fitCamera(size, 62, LANDSCAPE_ASPECT, { left: -0.55, right: 0.97, bottom: -0.62, top: 0.95 });
    const portrait = fitCamera(size, 72, PORTRAIT_ASPECT, { left: -0.97, right: 0.97, bottom: -0.45, top: 0.6 });
    c = { landscape, landscapeFit: fitWidthAt(landscape, LANDSCAPE_ASPECT), portrait, portraitFit: fitWidthAt(portrait, PORTRAIT_ASPECT) };
    cache.set(size, c);
  }
  return c;
}

/** Rulebook diagrams (16:9 boxes, no HUD): the two-player floor, evenly framed. */
export const CAMERA_DIAGRAM: CameraPreset = fitCamera(14, 58, 16 / 9, { left: -0.92, right: 0.92, bottom: -0.92, top: 0.92 });
export const DIAGRAM_FIT_WIDTH = fitWidthAt(CAMERA_DIAGRAM, 16 / 9);
