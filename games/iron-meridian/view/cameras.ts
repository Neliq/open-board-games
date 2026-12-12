import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset, Vec3 } from '@obg/renderer';
import { BOARD_D, BOARD_W } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Where on screen (normalized device coordinates) the board must fit, clear of the HUD and the panel. */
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

/** The closest camera at `elevation` degrees (looking towards -z) that shows the whole board inside `frame`. */
function fitCamera(elevation: number, aspect: number, frame: Frame): CameraPreset {
  const hx = BOARD_W / 2 + 0.3;
  const hz = BOARD_D / 2 + 0.3;
  const points: Vec3[] = [];
  for (const x of [-hx, hx]) for (const z of [-hz, hz]) points.push([x, 0.3, z]);
  const e = rad(elevation);
  const at = (sx: number, sz: number, d: number): CameraPreset => ({ target: [sx, 0, sz], position: [sx, Math.sin(e) * d, sz + Math.cos(e) * d] });
  let best: CameraPreset | null = null;
  let bestD = Infinity;
  for (let sx = -hx / 2; sx <= hx / 2 + 1e-9; sx += hx / 10) {
    for (let sz = -hz / 2; sz <= hz / 2 + 1e-9; sz += hz / 10) {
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
function fitWidthAt(preset: CameraPreset, aspect: number): number {
  const d = Math.hypot(...preset.position.map((v, i) => v - preset.target[i]!));
  return (2 * d * Math.tan(rad(FOV / 2)) * aspect) / 1.12;
}

const LANDSCAPE_ASPECT = 1.6;
const PORTRAIT_ASPECT = 390 / 844;

/** Landscape: the ledger keeps the top left, the action panel the bottom. */
export const CAMERA_LANDSCAPE: CameraPreset = fitCamera(58, LANDSCAPE_ASPECT, { left: -0.62, right: 0.97, bottom: -0.4, top: 0.95 });
export const LANDSCAPE_FIT_WIDTH = fitWidthAt(CAMERA_LANDSCAPE, LANDSCAPE_ASPECT);
/** Portrait: steeper, between the ledger on top and the panel below. */
export const CAMERA_PORTRAIT: CameraPreset = fitCamera(75, PORTRAIT_ASPECT, { left: -0.98, right: 0.98, bottom: -0.35, top: 0.55 });
export const PORTRAIT_FIT_WIDTH = fitWidthAt(CAMERA_PORTRAIT, PORTRAIT_ASPECT);
/** Rulebook diagrams (16:9 boxes, no HUD). */
export const CAMERA_DIAGRAM: CameraPreset = fitCamera(58, 16 / 9, { left: -0.94, right: 0.94, bottom: -0.94, top: 0.94 });
export const DIAGRAM_FIT_WIDTH = fitWidthAt(CAMERA_DIAGRAM, 16 / 9);
