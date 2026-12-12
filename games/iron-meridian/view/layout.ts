import type { PlayerId } from '@obg/engine';
import type { Vec3 } from '@obg/renderer';
import { CITIES, type Route } from '../src';
import { LIVERIES } from './theme';

/** World units per map grid unit; the map is 100 × 64 grid units, centred on the origin. */
export const SCALE = 0.2;
export const MAP_W = 100;
export const MAP_H = 64;
export const BOARD_W = MAP_W * SCALE;
export const BOARD_D = MAP_H * SCALE;
/** Height of the board's top surface. */
export const BOARD_TOP = 0.12;
/** Gap kept clear around each city at both ends of a route, in world units. */
const CITY_GAP = 0.34;
/** Sideways offset of each track of a double route. */
const TWIN_OFFSET = 0.13;

export const toWorld = (x: number, y: number): [number, number] => [(x - MAP_W / 2) * SCALE, (y - MAP_H / 2) * SCALE];

export const cityAt = (id: string): Vec3 => {
  const c = CITIES[id]!;
  const [x, z] = toWorld(c.x, c.y);
  return [x, BOARD_TOP, z];
};

/** One space of a route: its centre, the yaw that lines a box up with the route, and its length. */
export interface Space {
  at: Vec3;
  yaw: number;
  len: number;
}

/** The spaces of a route, evenly spread between its cities (double routes run side by side). */
export function spacesOf(r: Route): Space[] {
  const [ax, , az] = cityAt(r.a);
  const [bx, , bz] = cityAt(r.b);
  const dx = bx - ax;
  const dz = bz - az;
  const d = Math.hypot(dx, dz);
  const ux = dx / d;
  const uz = dz / d;
  // The lower route id of a pair goes left of travel, its twin right; both judged from a to b sorted.
  const flip = r.a > r.b ? -1 : 1;
  const side = r.twin === undefined ? 0 : (r.id < r.twin ? 1 : -1) * TWIN_OFFSET * flip;
  const ox = -uz * side;
  const oz = ux * side;
  const usable = d - 2 * CITY_GAP;
  const step = usable / r.length;
  const yaw = Math.atan2(-dz, dx);
  return Array.from({ length: r.length }, (_, i) => {
    const t = CITY_GAP + step * (i + 0.5);
    return { at: [ax + ux * t + ox, BOARD_TOP, az + uz * t + oz] as Vec3, yaw, len: step * 0.86 };
  });
}

/** A seat's livery. */
export const liveryOf = (players: readonly PlayerId[], p: PlayerId) => LIVERIES[Math.max(0, players.indexOf(p)) % LIVERIES.length]!;
