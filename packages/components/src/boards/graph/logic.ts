import { EngineError } from '@obg/engine';

export type NodeId = string;
export interface Hex {
  q: number;
  r: number;
}
export interface GraphNode {
  id: NodeId;
  hex: Hex;
  next: NodeId[];
  prev: NodeId[];
  back?: NodeId;
  tags: string[];
}
export interface GraphBoard {
  nodes: Record<NodeId, GraphNode>;
  start: NodeId;
  goal: NodeId;
}
export type Skip = (id: NodeId) => boolean;

function node(b: GraphBoard, id: NodeId): GraphNode {
  const n = b.nodes[id];
  if (!n) throw new EngineError(`Unknown node ${id}`);
  return n;
}

export function forwardPaths(b: GraphBoard, from: NodeId, steps: number, skip: Skip): NodeId[][] {
  if (steps <= 0) return [];
  const seen = new Set<string>();
  const out: NodeId[][] = [];
  const walk = (cur: NodeId, left: number, path: NodeId[]): void => {
    for (const nx of node(b, cur).next) {
      if (skip(nx)) {
        walk(nx, left, path);
        continue;
      }
      const p = [...path, nx];
      if (left === 1 || nx === b.goal) {
        const key = p.join('\u0000');
        if (!seen.has(key)) {
          seen.add(key);
          out.push(p);
        }
      } else {
        walk(nx, left - 1, p);
      }
    }
  };
  walk(from, steps, []);
  return out;
}

export function backwardTargets(b: GraphBoard, from: NodeId, skip: Skip): NodeId[] {
  const out: NodeId[] = [];
  const walk = (cur: NodeId): void => {
    for (const pv of node(b, cur).prev) {
      if (skip(pv)) walk(pv);
      else if (!out.includes(pv)) out.push(pv);
    }
  };
  walk(from);
  return out;
}

export function backTarget(b: GraphBoard, from: NodeId, skip: Skip): NodeId {
  let cur = from;
  do {
    const back = node(b, cur).back;
    if (back === undefined) throw new EngineError(`Node ${cur} has no back link`);
    cur = back;
  } while (skip(cur));
  return cur;
}

export function distanceToGoal(b: GraphBoard, from: NodeId, skip: Skip): number {
  // 0-1 BFS: entering a non-skipped node costs 1, a skipped node costs 0.
  const dist = new Map<NodeId, number>([[from, 0]]);
  const deque: NodeId[] = [from];
  while (deque.length > 0) {
    const cur = deque.shift() as NodeId;
    const d = dist.get(cur) as number;
    if (cur === b.goal) return d;
    for (const nx of node(b, cur).next) {
      const cost = skip(nx) ? 0 : 1;
      const nd = d + cost;
      if (nd < (dist.get(nx) ?? Infinity)) {
        dist.set(nx, nd);
        if (cost === 0) deque.unshift(nx);
        else deque.push(nx);
      }
    }
  }
  return dist.get(b.goal) ?? Infinity;
}

export function hexToPixel(h: Hex, size: number): { x: number; z: number } {
  return { x: size * Math.sqrt(3) * (h.q + h.r / 2), z: size * 1.5 * h.r };
}
