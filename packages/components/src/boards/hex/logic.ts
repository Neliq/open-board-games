export interface Hex {
  q: number;
  r: number;
}
export type HexKey = string;
export type CornerId = string;
export type EdgeId = string;

export const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function hexKey(h: Hex): HexKey {
  return `${h.q},${h.r}`;
}
export function parseHex(k: HexKey): Hex {
  const [q, r] = k.split(',').map(Number);
  return { q: q!, r: r! };
}

function add(h: Hex, d: Hex): Hex {
  return { q: h.q + d.q, r: h.r + d.r };
}
function dir(i: number): Hex {
  return DIRECTIONS[((i % 6) + 6) % 6]!;
}

export function neighbors(h: Hex): Hex[] {
  return DIRECTIONS.map((d) => add(h, d));
}

export function hexDistance(a: Hex, b: Hex): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export interface HexBoard {
  tiles: HexKey[];
  corners: Record<CornerId, { hexes: HexKey[]; edges: EdgeId[]; adjacent: CornerId[] }>;
  edges: Record<EdgeId, { corners: [CornerId, CornerId]; hexes: HexKey[] }>;
}

function cornerId(...hs: Hex[]): CornerId {
  return `c:${hs.map(hexKey).sort().join('|')}`;
}
function edgeId(a: Hex, b: Hex): EdgeId {
  return `e:${[hexKey(a), hexKey(b)].sort().join('|')}`;
}

/** Corner i is shared by h, h+DIRECTIONS[i] and h+DIRECTIONS[i+1]. */
export function cornersOf(h: Hex): CornerId[] {
  return DIRECTIONS.map((_, i) => cornerId(h, add(h, dir(i)), add(h, dir(i + 1))));
}
/** Edge i is shared by h and h+DIRECTIONS[i]. */
export function edgesOf(h: Hex): EdgeId[] {
  return DIRECTIONS.map((d) => edgeId(h, add(h, d)));
}

export function buildHexBoard(tiles: Hex[]): HexBoard {
  const board: HexBoard = { tiles: tiles.map(hexKey), corners: {}, edges: {} };
  for (const h of tiles) {
    const key = hexKey(h);
    const cs = cornersOf(h);
    for (const c of cs) {
      (board.corners[c] ??= { hexes: [], edges: [], adjacent: [] }).hexes.push(key);
    }
    edgesOf(h).forEach((e, i) => {
      const existing = board.edges[e];
      if (existing) {
        existing.hexes.push(key);
        return;
      }
      // Edge i runs between corner i-1 and corner i of the hex.
      board.edges[e] = { corners: [cs[(i + 5) % 6]!, cs[i]!], hexes: [key] };
    });
  }
  for (const [e, edge] of Object.entries(board.edges)) {
    const [a, b] = edge.corners;
    board.corners[a]!.edges.push(e);
    board.corners[a]!.adjacent.push(b);
    board.corners[b]!.edges.push(e);
    board.corners[b]!.adjacent.push(a);
  }
  return board;
}

/** Pointy-top layout. */
export function hexToPixel(h: Hex, size: number): { x: number; z: number } {
  return { x: size * Math.sqrt(3) * (h.q + h.r / 2), z: size * 1.5 * h.r };
}

export function cornerToPixel(c: CornerId, size: number): { x: number; z: number } {
  const ps = c
    .slice(2)
    .split('|')
    .map((k) => hexToPixel(parseHex(k), size));
  return {
    x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
    z: ps.reduce((s, p) => s + p.z, 0) / ps.length,
  };
}
