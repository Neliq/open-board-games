import { PerspectiveCamera, Vector3 } from 'three';
import type { CameraPreset, Vec3 } from '@obg/renderer';
import { ISLAND_SEED, islandOutline } from './island';
import { BOARD } from '../src';
import { padPosition, tableBounds } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

const BOUNDS = tableBounds();
const TARGET: Vec3 = [(BOUNDS.min[0] + BOUNDS.max[0]) / 2, 0, (BOUNDS.min[2] + BOUNDS.max[2]) / 2];
const OUTLINE = islandOutline(ISLAND_SEED);

/** Largest |x| in normalized device coordinates among the island outline's points seen through `preset`. */
export function outlineExtentNdc(preset: CameraPreset, aspect: number): number {
  const cam = new PerspectiveCamera(FOV, aspect, 0.1, 400);
  cam.position.set(...preset.position);
  cam.lookAt(...preset.target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return Math.max(...OUTLINE.map(([x, z]) => Math.abs(new Vector3(x, 0, z).project(cam).x)));
}

/** Reference aspect (16:10) the landscape camera is fitted for. */
export const LANDSCAPE_ASPECT = 1.6;

/** Landscape: the whole island from the front and above, with a little sea around it. */
export const CAMERA_LANDSCAPE: CameraPreset = (() => {
  const e = rad(42);
  const at = (d: number): CameraPreset => ({
    target: TARGET,
    position: [TARGET[0], Math.sin(e) * d, TARGET[2] + Math.cos(e) * d],
  });
  // Back off until the island's widest projected point (its near edge) leaves a thin band of sea.
  let d = 15;
  while (d < 120 && outlineExtentNdc(at(d), LANDSCAPE_ASPECT) > 0.93) d += 0.25;
  return at(d);
})();

/** Width (across the camera) the portrait view must hold: the table's depth, dock to tray. */
export const PORTRAIT_FIT_WIDTH = BOUNDS.max[2] - BOUNDS.min[2] + 1;

/**
 * Portrait: the camera stands behind the bank looking down the river, so it runs up the screen
 * (dock at the bottom, Lotus at the top) and the dice get the full width of the phone.
 */
export const CAMERA_PORTRAIT: CameraPreset = (() => {
  const e = rad(40);
  const d = 27;
  // Aimed a little toward the dock so the river sits clear of the HUD at the bottom of the screen.
  const target: Vec3 = [TARGET[0] - 3, 0, TARGET[2]];
  return { target, position: [target[0] - Math.cos(e) * d, Math.sin(e) * d, target[2]] };
})();

/**
 * The celebration's close-up: in front of and a little above the Golden Lotus, looking down at the
 * winners on it. Taken through the camera override, so it is not width-fitted.
 */
export const LOTUS_CAMERA: CameraPreset = (() => {
  const [x, , z] = padPosition(BOARD.goal);
  return { target: [x - 0.4, 0.6, z], position: [x - 2.6, 4.6, z + 6.2] };
})();
