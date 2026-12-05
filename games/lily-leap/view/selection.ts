import type { GameState } from '@obg/engine';
import type { NodeId } from '@obg/components/boards/graph';
import { dieAvailable, legalPaths, type FrogColor, type LilyLeapG, type TakeDiePayload } from '../src';

export type Selection =
  | { kind: 'idle' }
  /** A die is picked: every path's destination is highlighted. */
  | { kind: 'die'; color: FrogColor; paths: NodeId[][] }
  /** Several paths share the clicked destination: the first node where they differ is highlighted. */
  | { kind: 'branch'; color: FrogColor; paths: NodeId[][] };

export type HighlightKind = 'destination' | 'branch' | 'path';

const IDLE: Selection = { kind: 'idle' };

/** The caller checks `canAct`; this only checks the game state. */
export function selectDie(view: GameState<LilyLeapG>, c: FrogColor): Selection {
  if (view.ctx.gameover || !dieAvailable(view, c)) return IDLE;
  const paths = legalPaths(view, c);
  if (paths.length === 0) return IDLE;
  return { kind: 'die', color: c, paths };
}

/** Paths grouped by their last node; the empty path (↩ bluff from the bank) is keyed ''. */
export function destinations(paths: NodeId[][]): Map<NodeId, NodeId[][]> {
  const out = new Map<NodeId, NodeId[][]>();
  for (const p of paths) {
    const key = p[p.length - 1] ?? '';
    const group = out.get(key);
    if (group) group.push(p);
    else out.set(key, [p]);
  }
  return out;
}

/** First index at which not all `paths` agree (paths are distinct, so one exists for 2+ paths). */
function forkIndex(paths: NodeId[][]): number {
  const first = paths[0] ?? [];
  for (let i = 0; i < first.length; i++) {
    if (paths.some((p) => p[i] !== first[i])) return i;
  }
  return first.length;
}

/** The distinct nodes at the fork, in path order. */
function forkNodes(paths: NodeId[][]): NodeId[] {
  const i = forkIndex(paths);
  return [...new Set(paths.map((p) => p[i]).filter((n): n is NodeId => n !== undefined))];
}

function narrow(color: FrogColor, paths: NodeId[][]): { sel: Selection; submit?: TakeDiePayload } {
  const only = paths.length === 1 ? paths[0] : undefined;
  if (only) return { sel: IDLE, submit: { color, path: [...only] } };
  return { sel: { kind: 'branch', color, paths } };
}

export function clickPad(sel: Selection, n: NodeId): { sel: Selection; submit?: TakeDiePayload } {
  if (sel.kind === 'idle') return { sel };
  if (sel.kind === 'die') {
    const group = n === '' ? undefined : destinations(sel.paths).get(n);
    return group ? narrow(sel.color, group) : { sel };
  }
  const i = forkIndex(sel.paths);
  const matching = sel.paths.filter((p) => p[i] === n);
  return matching.length > 0 ? narrow(sel.color, matching) : { sel };
}

/** Submits the ↩ bluff (no movement) when the selected die offers the empty path. */
export function confirmEmpty(sel: Selection): TakeDiePayload | undefined {
  if (sel.kind !== 'die' || !sel.paths.some((p) => p.length === 0)) return undefined;
  return { color: sel.color, path: [] };
}

export function highlights(sel: Selection): Map<NodeId, HighlightKind> {
  const out = new Map<NodeId, HighlightKind>();
  if (sel.kind === 'die') {
    for (const key of destinations(sel.paths).keys()) if (key !== '') out.set(key, 'destination');
  } else if (sel.kind === 'branch') {
    for (const n of forkNodes(sel.paths)) out.set(n, 'branch');
  }
  return out;
}
