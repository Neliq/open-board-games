import type { GraphBoard, GraphNode, Hex, NodeId } from '@obg/components/boards/graph';

// Layout (axial q,r; river flows +q; forks split to r-1 / r+1):
//   x channel  r=-1: x1(4,-1) x2(5,-1) x3(6,-1)       u channel r=-1: u1(8,-1) u2(9,-1)
//   main       r= 0: bank..a3 (0..3,0)  c1(6,0) c2(7,0)  d1(9,0) d2(10,0) d3(11,0) lotus(12,0)
//   y channel  r=+1: y1(3,1) y2(4,1) y3(5,1) y4(6,1)   v channel r=+1: v1(7,1) v2(8,1) v3(9,1)
const LINKS: Record<NodeId, NodeId[]> = {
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
};

const HEX: Record<NodeId, Hex> = {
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
};

const MERGE_BACK: Record<NodeId, NodeId> = { c1: 'x3', d1: 'u2' };

export const CRACKED: ReadonlySet<NodeId> = new Set(['a2', 'y3', 'u1', 'd2']);

function build(): Record<NodeId, GraphNode> {
  const nodes: Record<NodeId, GraphNode> = {};
  for (const [id, next] of Object.entries(LINKS)) {
    const tags: string[] = [];
    if (id === 'bank') tags.push('bank');
    if (id === 'lotus') tags.push('lotus');
    if (CRACKED.has(id)) tags.push('cracked');
    nodes[id] = { id, hex: HEX[id] as Hex, next: [...next], prev: [], tags };
  }
  for (const [id, next] of Object.entries(LINKS)) {
    for (const nx of next) (nodes[nx] as GraphNode).prev.push(id);
  }
  for (const n of Object.values(nodes)) {
    if (n.id === 'bank') continue;
    n.back = MERGE_BACK[n.id] ?? n.prev[0];
  }
  return nodes;
}

export const BOARD: GraphBoard = { nodes: build(), start: 'bank', goal: 'lotus' };
