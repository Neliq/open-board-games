import type { RouteColor } from './constants';

/**
 * The realm of Meridia: an original map. Cities sit on a 100 × 64 grid (x east, y south);
 * routes run straight between them.
 */
export interface City {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface Route {
  id: string;
  a: string;
  b: string;
  length: number;
  color: RouteColor;
  /** Tunnels can cost more: cards are turned over as they are claimed. */
  tunnel: boolean;
  /** Ferry: this many of its spaces need an engine (wild card). */
  ferry: number;
  /** The other track of a double route, if any. */
  twin?: string;
}

const CITY_LIST: [string, string, number, number][] = [
  ['skerry', 'Skerry', 5, 9],
  ['halvard', 'Halvard', 15, 4],
  ['frostmere', 'Frostmere', 31, 5],
  ['kelvane', 'Kelvane', 47, 7],
  ['norhaven', 'Norhaven', 63, 4],
  ['isbrekk', 'Isbrekk', 80, 7],
  ['vargstad', 'Vargstad', 95, 11],
  ['ashford', 'Ashford', 21, 16],
  ['corvel', 'Corvel', 36, 17],
  ['duskwater', 'Duskwater', 51, 17],
  ['elmrow', 'Elmrow', 67, 15],
  ['gallowmere', 'Gallowmere', 84, 19],
  ['brightspire', 'Brightspire', 10, 27],
  ['thornwick', 'Thornwick', 27, 27],
  ['highcrag', 'Highcrag', 42, 28],
  ['ironpass', 'Ironpass', 56, 27],
  ['lindqvist', 'Lindqvist', 71, 26],
  ['oskarne', 'Oskarne', 89, 29],
  ['saline', 'Port Saline', 5, 39],
  ['quarrow', 'Quarrow', 19, 38],
  ['redmarsh', 'Redmarsh', 34, 39],
  ['stonehollow', 'Stonehollow', 48, 38],
  ['tallow', 'Tallow', 62, 39],
  ['umberlee', 'Umberlee', 77, 37],
  ['valecross', 'Valecross', 94, 41],
  ['westmoor', 'Westmoor', 12, 50],
  ['yarrow', 'Yarrow', 26, 51],
  ['zephyr', 'Zephyr Bay', 40, 52],
  ['amberlight', 'Amberlight', 55, 50],
  ['copperton', 'Copperton', 69, 51],
  ['dunmore', 'Dunmore', 83, 50],
  ['eastreach', 'Eastreach', 96, 53],
  ['sunhold', 'Sunhold', 30, 62],
  ['coralis', 'Coralis', 60, 62],
  ['pearlmouth', 'Pearlmouth', 87, 62],
];

/** [a, b, length, colour, kind] — kind: 't' tunnel, 'f<n>' ferry with n engines. */
type RouteSpec = [string, string, number, RouteColor, string?];
const ROUTE_LIST: RouteSpec[] = [
  // The northern isles and the frozen coast.
  ['skerry', 'halvard', 2, 'gray', 'f1'],
  ['skerry', 'ashford', 4, 'gray', 'f1'],
  ['skerry', 'brightspire', 4, 'gray', 'f2'],
  ['halvard', 'frostmere', 3, 'gray', 'f1'],
  ['halvard', 'ashford', 3, 'blue'],
  ['frostmere', 'kelvane', 4, 'white'],
  ['frostmere', 'ashford', 3, 'red'],
  ['frostmere', 'corvel', 3, 'purple', 't'],
  ['kelvane', 'norhaven', 4, 'orange'],
  ['kelvane', 'corvel', 3, 'gray'],
  ['kelvane', 'duskwater', 2, 'yellow'],
  ['kelvane', 'duskwater', 2, 'black'],
  ['norhaven', 'isbrekk', 4, 'green'],
  ['norhaven', 'elmrow', 3, 'gray', 't'],
  ['norhaven', 'duskwater', 4, 'red'],
  ['isbrekk', 'vargstad', 3, 'gray', 'f1'],
  ['isbrekk', 'elmrow', 4, 'purple'],
  ['isbrekk', 'gallowmere', 3, 'white', 't'],
  ['vargstad', 'gallowmere', 3, 'blue'],
  ['vargstad', 'oskarne', 6, 'gray', 'f2'],
  // The middle lands.
  ['ashford', 'corvel', 3, 'green'],
  ['ashford', 'corvel', 3, 'orange'],
  ['ashford', 'brightspire', 3, 'yellow'],
  ['ashford', 'thornwick', 2, 'gray'],
  ['corvel', 'duskwater', 3, 'blue'],
  ['corvel', 'thornwick', 3, 'black'],
  ['corvel', 'highcrag', 3, 'red', 't'],
  ['duskwater', 'elmrow', 4, 'white'],
  ['duskwater', 'highcrag', 3, 'gray', 't'],
  ['duskwater', 'ironpass', 2, 'green', 't'],
  ['duskwater', 'ironpass', 2, 'purple', 't'],
  ['elmrow', 'gallowmere', 4, 'black'],
  ['elmrow', 'ironpass', 4, 'orange'],
  ['elmrow', 'lindqvist', 2, 'yellow'],
  ['gallowmere', 'lindqvist', 3, 'red'],
  ['gallowmere', 'oskarne', 2, 'gray'],
  ['brightspire', 'thornwick', 4, 'purple'],
  ['brightspire', 'saline', 3, 'green'],
  ['brightspire', 'quarrow', 3, 'gray'],
  ['thornwick', 'highcrag', 3, 'yellow'],
  ['thornwick', 'quarrow', 3, 'blue'],
  ['thornwick', 'redmarsh', 3, 'white'],
  ['highcrag', 'ironpass', 3, 'black', 't'],
  ['highcrag', 'redmarsh', 3, 'orange', 't'],
  ['highcrag', 'stonehollow', 2, 'gray', 't'],
  ['ironpass', 'lindqvist', 3, 'blue'],
  ['ironpass', 'stonehollow', 3, 'red', 't'],
  ['ironpass', 'tallow', 3, 'white', 't'],
  ['lindqvist', 'oskarne', 4, 'green'],
  ['lindqvist', 'tallow', 3, 'purple'],
  ['lindqvist', 'umberlee', 3, 'gray'],
  ['oskarne', 'umberlee', 3, 'black'],
  ['oskarne', 'valecross', 3, 'orange'],
  ['oskarne', 'valecross', 3, 'yellow'],
  // The south.
  ['saline', 'quarrow', 3, 'red'],
  ['saline', 'westmoor', 3, 'gray', 'f1'],
  ['quarrow', 'redmarsh', 3, 'purple'],
  ['quarrow', 'westmoor', 3, 'orange'],
  ['quarrow', 'yarrow', 3, 'gray'],
  ['redmarsh', 'stonehollow', 3, 'green'],
  ['redmarsh', 'yarrow', 3, 'black'],
  ['redmarsh', 'zephyr', 3, 'yellow'],
  ['stonehollow', 'tallow', 3, 'gray'],
  ['stonehollow', 'zephyr', 4, 'blue'],
  ['stonehollow', 'amberlight', 3, 'purple'],
  ['tallow', 'umberlee', 3, 'yellow'],
  ['tallow', 'amberlight', 3, 'black'],
  ['tallow', 'copperton', 3, 'green'],
  ['umberlee', 'valecross', 4, 'white'],
  ['umberlee', 'copperton', 4, 'red'],
  ['umberlee', 'dunmore', 3, 'blue'],
  ['valecross', 'dunmore', 3, 'gray'],
  ['valecross', 'eastreach', 3, 'purple', 't'],
  ['westmoor', 'yarrow', 3, 'white'],
  ['westmoor', 'sunhold', 6, 'gray', 'f2'],
  ['yarrow', 'zephyr', 3, 'gray'],
  ['yarrow', 'sunhold', 3, 'gray', 'f1'],
  ['zephyr', 'amberlight', 3, 'red'],
  ['zephyr', 'amberlight', 3, 'white'],
  ['zephyr', 'sunhold', 3, 'gray', 'f1'],
  ['amberlight', 'copperton', 3, 'orange'],
  ['amberlight', 'coralis', 3, 'gray', 'f1'],
  ['copperton', 'dunmore', 3, 'gray'],
  ['copperton', 'coralis', 3, 'gray', 'f1'],
  ['dunmore', 'eastreach', 3, 'green'],
  ['dunmore', 'pearlmouth', 3, 'gray', 'f1'],
  ['eastreach', 'pearlmouth', 3, 'gray', 'f1'],
  ['sunhold', 'coralis', 8, 'gray', 'f2'],
  ['coralis', 'pearlmouth', 6, 'gray', 'f2'],
];

export const CITIES: Readonly<Record<string, City>> = Object.fromEntries(
  CITY_LIST.map(([id, name, x, y]) => [id, { id, name, x, y }]),
);

function buildRoutes(): Record<string, Route> {
  const out: Record<string, Route> = {};
  const byPair = new Map<string, string>();
  ROUTE_LIST.forEach(([a, b, length, color, kind], i) => {
    const id = `r${i}`;
    const route: Route = {
      id,
      a,
      b,
      length,
      color,
      tunnel: kind === 't',
      ferry: kind?.startsWith('f') ? Number(kind.slice(1)) : 0,
    };
    const pair = [a, b].sort().join('|');
    const twin = byPair.get(pair);
    if (twin !== undefined) {
      route.twin = twin;
      out[twin]!.twin = id;
    } else byPair.set(pair, id);
    out[id] = route;
  });
  return out;
}

/** Every route by id (`r<n>`); the two tracks of a double route name each other as `twin`. */
export const ROUTES: Readonly<Record<string, Route>> = buildRoutes();
export const ROUTE_IDS: readonly string[] = Object.keys(ROUTES);

/** The routes touching a city. */
export const routesAt = (city: string): Route[] => Object.values(ROUTES).filter((r) => r.a === city || r.b === city);

/** The other end of a route. */
export const otherEnd = (r: Route, city: string): string => (r.a === city ? r.b : r.a);

/** The route between two cities (of a colour, for a double route). */
export function routeBetween(a: string, b: string, color?: RouteColor): string {
  const r = Object.values(ROUTES).find((x) => ((x.a === a && x.b === b) || (x.a === b && x.b === a)) && (color === undefined || x.color === color));
  if (!r) throw new Error(`No ${color ?? ''} route ${a}–${b}`);
  return r.id;
}
