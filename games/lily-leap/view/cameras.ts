import { fitWidth, type CameraPreset, type Vec3 } from '@obg/renderer';
import { ISLAND_SEED, islandOutline } from './island';
import { tableBounds } from './layout';

const FOV = 40;
const rad = (deg: number) => (deg * Math.PI) / 180;

const BOUNDS = tableBounds();
const TARGET: Vec3 = [(BOUNDS.min[0] + BOUNDS.max[0]) / 2, 0, (BOUNDS.min[2] + BOUNDS.max[2]) / 2];
const OUTLINE = islandOutline(ISLAND_SEED);
const ISLAND_WIDTH = Math.max(...OUTLINE.map((p) => p[0])) - Math.min(...OUTLINE.map((p) => p[0]));

/** Reference aspect (16:10) the landscape camera is fitted for. */
export const LANDSCAPE_ASPECT = 1.6;

/** Landscape: the whole island from the front and above, with a little sea around it. */
export const CAMERA_LANDSCAPE: CameraPreset = (() => {
  const e = rad(42);
  const near: CameraPreset = {
    target: TARGET,
    position: [TARGET[0], Math.sin(e) * 10, TARGET[2] + Math.cos(e) * 10],
  };
  return fitWidth(near, ISLAND_WIDTH, LANDSCAPE_ASPECT, FOV, 1.02);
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
