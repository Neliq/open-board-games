import { EngineError, type GameMap } from '@obg/engine';
import type { GraphBoard, GraphNode, Hex, NodeId } from '@obg/components/boards/graph';

/** Every map starts on the bank and ends on the Golden Lotus, 12 hexes downstream. */
export const START: NodeId = 'bank';
export const GOAL: NodeId = 'lotus';

interface MapLayout {
  /** Downstream links per node (axial hexes; the river flows +q, side channels sit on r = ±1). */
  links: Record<NodeId, NodeId[]>;
  hex: Record<NodeId, Hex>;
  /** Where ↩ goes from a node where channels meet (default: its first predecessor). */
  mergeBack: Record<NodeId, NodeId>;
  cracked: NodeId[];
}

// Lily River (the classic map):
//   x channel  r=-1: x1(4,-1) x2(5,-1) x3(6,-1)       u channel r=-1: u1(8,-1) u2(9,-1)
//   main       r= 0: bank..a3 (0..3,0)  c1(6,0) c2(7,0)  d1(9,0) d2(10,0) d3(11,0) lotus(12,0)
//   y channel  r=+1: y1(3,1) y2(4,1) y3(5,1) y4(6,1)   v channel r=+1: v1(7,1) v2(8,1) v3(9,1)
const RIVER: MapLayout = {
  links: {
    bank: ['a1'],
    a1: ['a2'],
    a2: ['a3'],
    a3: ['x1', 'y1'],
    x1: ['x2'],
    x2: ['x3'],
    x3: ['c1'],
    y1: ['y2'],
    y2: ['y3'],
    y3: ['y4'],
    y4: ['c1'],
    c1: ['c2'],
    c2: ['u1', 'v1'],
    u1: ['u2'],
    u2: ['d1'],
    v1: ['v2'],
    v2: ['v3'],
    v3: ['d1'],
    d1: ['d2'],
    d2: ['d3'],
    d3: ['lotus'],
    lotus: [],
  },
  hex: {
    bank: { q: 0, r: 0 },
    a1: { q: 1, r: 0 },
    a2: { q: 2, r: 0 },
    a3: { q: 3, r: 0 },
    x1: { q: 4, r: -1 },
    x2: { q: 5, r: -1 },
    x3: { q: 6, r: -1 },
    y1: { q: 3, r: 1 },
    y2: { q: 4, r: 1 },
    y3: { q: 5, r: 1 },
    y4: { q: 6, r: 1 },
    c1: { q: 6, r: 0 },
    c2: { q: 7, r: 0 },
    u1: { q: 8, r: -1 },
    u2: { q: 9, r: -1 },
    v1: { q: 7, r: 1 },
    v2: { q: 8, r: 1 },
    v3: { q: 9, r: 1 },
    d1: { q: 9, r: 0 },
    d2: { q: 10, r: 0 },
    d3: { q: 11, r: 0 },
    lotus: { q: 12, r: 0 },
  },
  mergeBack: { c1: 'x3', d1: 'u2' },
  cracked: ['a2', 'y3', 'u1', 'd2'],
};

// Sakura Pond: a three-way split right after the bank (short middle, longer sides), then a
// two-way split before the long run to the Lotus.
//   t channel  r=-1: t1(2,-1) t2(3,-1) t3(4,-1)            k channel r=-1: k1(6,-1) k2(7,-1) k3(8,-1)
//   main       r= 0: bank(0,0) s1(1,0) s2(2,0) s3(3,0) m1(4,0) m2(5,0)   j1(8,0)..j4(11,0) lotus(12,0)
//   w channel  r=+1: w1(1,1) w2(2,1) w3(3,1) w4(4,1)       l channel r=+1: l1(5,1) l2(6,1) l3(7,1)
const SAKURA: MapLayout = {
  links: {
    bank: ['s1'],
    s1: ['t1', 's2', 'w1'],
    t1: ['t2'],
    t2: ['t3'],
    t3: ['m1'],
    s2: ['s3'],
    s3: ['m1'],
    w1: ['w2'],
    w2: ['w3'],
    w3: ['w4'],
    w4: ['m1'],
    m1: ['m2'],
    m2: ['k1', 'l1'],
    k1: ['k2'],
    k2: ['k3'],
    k3: ['j1'],
    l1: ['l2'],
    l2: ['l3'],
    l3: ['j1'],
    j1: ['j2'],
    j2: ['j3'],
    j3: ['j4'],
    j4: ['lotus'],
    lotus: [],
  },
  hex: {
    bank: { q: 0, r: 0 },
    s1: { q: 1, r: 0 },
    t1: { q: 2, r: -1 },
    t2: { q: 3, r: -1 },
    t3: { q: 4, r: -1 },
    s2: { q: 2, r: 0 },
    s3: { q: 3, r: 0 },
    w1: { q: 1, r: 1 },
    w2: { q: 2, r: 1 },
    w3: { q: 3, r: 1 },
    w4: { q: 4, r: 1 },
    m1: { q: 4, r: 0 },
    m2: { q: 5, r: 0 },
    k1: { q: 6, r: -1 },
    k2: { q: 7, r: -1 },
    k3: { q: 8, r: -1 },
    l1: { q: 5, r: 1 },
    l2: { q: 6, r: 1 },
    l3: { q: 7, r: 1 },
    j1: { q: 8, r: 0 },
    j2: { q: 9, r: 0 },
    j3: { q: 10, r: 0 },
    j4: { q: 11, r: 0 },
    lotus: { q: 12, r: 0 },
  },
  mergeBack: { m1: 's3', j1: 'k3' },
  cracked: ['s3', 'w2', 'k2', 'j3'],
};

function build(m: MapLayout): GraphBoard {
  const cracked = new Set(m.cracked);
  const nodes: Record<NodeId, GraphNode> = {};
  for (const [id, next] of Object.entries(m.links)) {
    const tags: string[] = [];
    if (id === START) tags.push('bank');
    if (id === GOAL) tags.push('lotus');
    if (cracked.has(id)) tags.push('cracked');
    nodes[id] = { id, hex: m.hex[id] as Hex, next: [...next], prev: [], tags };
  }
  for (const [id, next] of Object.entries(m.links)) {
    for (const nx of next) (nodes[nx] as GraphNode).prev.push(id);
  }
  for (const n of Object.values(nodes)) {
    if (n.id === START) continue;
    n.back = m.mergeBack[n.id] ?? n.prev[0];
  }
  return { nodes, start: START, goal: GOAL };
}

/** The maps Lily Leap can be played on; the first is the default. */
export const LILY_LEAP_MAPS = [
  { id: 'river', name: 'Lily River' },
  { id: 'sakura', name: 'Sakura Pond' },
] as const satisfies readonly GameMap[];
export type LilyLeapMapId = (typeof LILY_LEAP_MAPS)[number]['id'];

export const BOARDS: Record<LilyLeapMapId, GraphBoard> = { river: build(RIVER), sakura: build(SAKURA) };

/** The board of `map` (the default map when omitted). */
export function boardFor(map?: string): GraphBoard {
  const id = map ?? LILY_LEAP_MAPS[0].id;
  if (!Object.hasOwn(BOARDS, id)) throw new EngineError(`Unknown Lily Leap map: ${id}`);
  return BOARDS[id as LilyLeapMapId];
}

/** The board a match is played on. */
export function boardOf(s: { ctx: { map?: string } }): GraphBoard {
  return boardFor(s.ctx.map);
}

export function isCracked(board: GraphBoard, n: NodeId): boolean {
  return board.nodes[n]?.tags.includes('cracked') ?? false;
}
