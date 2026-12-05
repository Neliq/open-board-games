import { cornerToPixel, hexToPixel, parseHex, type CornerId, type EdgeId, type HexKey } from '@obg/components/boards/hex';
import type { Vec3 } from '@obg/renderer';
import { BOARD } from '../src';

/** Centre to corner of a hex, in world units. */
export const TILE_SIZE = 1.5;
/** Centre to centre of neighbouring tiles. */
export const TILE_WIDTH = TILE_SIZE * Math.sqrt(3);
/** Islands are drawn a little smaller than their hexes, so cracks of sky show between them. */
export const ISLAND_RADIUS = TILE_SIZE * 0.92;
export const GROUND_Y = 0;

export interface Point {
  x: number;
  y: number;
  z: number;
}
/** An edge's midpoint and the yaw that turns a piece's local x axis along it. */
export interface EdgePoint extends Point {
  angle: number;
}

export const toVec = (p: Point): Vec3 => [p.x, p.y, p.z];

/** The centre of a tile's top. */
export function tileWorld(k: HexKey): Point {
  const { x, z } = hexToPixel(parseHex(k), TILE_SIZE);
  return { x, y: GROUND_Y, z };
}

/** Where three tiles meet: camps and villages stand here. */
export function cornerWorld(c: CornerId): Point {
  const { x, z } = cornerToPixel(c, TILE_SIZE);
  return { x, y: GROUND_Y, z };
}

/** The midpoint of the side two tiles share (bridges lie along it), from the edge id's two hexes. */
export function edgeWorld(e: EdgeId): EdgePoint {
  const [a, b] = e
    .slice(2)
    .split('|')
    .map((k) => hexToPixel(parseHex(k), TILE_SIZE)) as [{ x: number; z: number }, { x: number; z: number }];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // The side runs across the line between the two centres: along (-dz, dx).
  return { x: (a.x + b.x) / 2, y: GROUND_Y, z: (a.z + b.z) / 2, angle: Math.atan2(-dx, -dz) };
}

/** How high the storm cloud hangs over its tile, and where it waits while off the map. */
export const STORM_HEIGHT = 2.2;
export const OFF_MAP: Vec3 = [-12.5, 5, -10];

export function stormWorld(k: HexKey | null): Vec3 {
  if (k === null) return OFF_MAP;
  const t = tileWorld(k);
  return [t.x, STORM_HEIGHT, t.z];
}

/** The floating dice tray, in open sky off the archipelago's front right. */
export const TRAY = { center: [5.75, -0.3, 5.1] as Vec3, radius: 0.95, floor: 0.08 };
export const DIE_SIZE = 0.42;

/** Where die `i` rests in the tray (its centre). */
export function dieSpot(i: 0 | 1): Vec3 {
  const [x, y, z] = TRAY.center;
  return [x + (i === 0 ? -0.3 : 0.3), y + TRAY.floor + DIE_SIZE / 2, z + (i === 0 ? -0.08 : 0.1)];
}

/** The middle of the archipelago, a little above the tops: where goods of a player with no buildings gather. */
export const BOARD_CENTRE: Vec3 = (() => {
  const ps = BOARD.tiles.map(tileWorld);
  return [ps.reduce((s, p) => s + p.x, 0) / ps.length, 0.6, ps.reduce((s, p) => s + p.z, 0) / ps.length];
})();

/**
 * The points the cameras keep in view: the archipelago's outline (its outer corners) from under the
 * island rims up to the tops of pieces standing there, and the rim of the dice tray.
 */
export function silhouette(): Vec3[] {
  const outline = Object.entries(BOARD.corners)
    .filter(([, c]) => c.hexes.length < 3)
    .map(([id]) => cornerWorld(id));
  const [tx, ty, tz] = TRAY.center;
  const tray = Array.from({ length: 8 }, (_, i): Vec3 => [tx + Math.cos((i * Math.PI) / 4) * TRAY.radius, ty, tz + Math.sin((i * Math.PI) / 4) * TRAY.radius]);
  return [...outline.flatMap((p): Vec3[] => [[p.x, -0.6, p.z], [p.x, 1, p.z]]), ...tray];
}
