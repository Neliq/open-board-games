import { EngineError, moveEntities, zoneOf } from '@obg/engine';
import type { Entity, GameState, MoveApi, Table } from '@obg/engine';
import { dieValue, type DieProps } from '@obg/components/dice';
import { groupFrom, moveGroup } from '@obg/components/stack';
import { backwardTargets, forwardPaths, type NodeId } from '@obg/components/boards/graph';
import { START, boardOf } from './board';
import { BACK, ids, type FrogColor } from './constants';
import type { LilyLeapG } from './state';

/** Path of nodes traversed; [] = no movement (↩ taken by a frog on the bank). */
export type TakeDiePayload = { color: FrogColor; path: NodeId[] };

const PAD_PREFIX = 'pad:';

/** 'bank' | pad node | 'lotus' */
export function frogNode(t: Table, c: FrogColor): NodeId {
  const zone = zoneOf(t, ids.frog(c));
  if (zone === ids.BANK) return START;
  if (zone.startsWith(PAD_PREFIX)) return zone.slice(PAD_PREFIX.length);
  throw new EngineError(`Frog ${c} is not on the river (zone ${zone})`);
}

function dieOf(t: Table, c: FrogColor): Entity<DieProps> {
  const e = t.entities[ids.die(c)];
  if (!e) throw new EngineError(`Unknown die: ${c}`);
  return e as Entity<DieProps>;
}

/** Every path the frog of color `c` may take with its die's current value. */
export function legalPaths(s: GameState<LilyLeapG>, c: FrogColor): NodeId[][] {
  const sunk = new Set(s.g.sunk);
  const isSunk = (n: NodeId) => sunk.has(n);
  const from = frogNode(s.table, c);
  const v = dieValue(dieOf(s.table, c));
  const board = boardOf(s);
  if (v === BACK) {
    if (from === START) return [[]];
    return backwardTargets(board, from, isSunk).map((n) => [n]);
  }
  return forwardPaths(board, from, v, isSunk);
}

export function dieAvailable(s: GameState<LilyLeapG>, c: FrogColor): boolean {
  return s.table.zones[ids.POOL]?.entities.includes(ids.die(c)) ?? false;
}

function samePath(a: NodeId[], b: NodeId[]): boolean {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

export function isTakeDieLegal(s: GameState<LilyLeapG>, p: TakeDiePayload): true | string {
  if (!dieAvailable(s, p.color)) return 'die not available';
  if (!legalPaths(s, p.color).some((path) => samePath(path, p.path))) return 'illegal path';
  return true;
}

/** Every die in the pool × every legal path for its frog. */
export function enumerateTakeDie(s: GameState<LilyLeapG>): TakeDiePayload[] {
  const out: TakeDiePayload[] = [];
  for (const id of s.table.zones[ids.POOL]?.entities ?? []) {
    const color = (s.table.entities[id]?.props as { color?: FrogColor } | undefined)?.color;
    if (!color) continue;
    for (const path of legalPaths(s, color)) out.push({ color, path });
  }
  return out;
}

/**
 * Takes the die, moves its frog (with riders) along `path`, emits DieTaken/GroupMoved and sets
 * g.lastMover. Returns the destination node (the origin when nothing moved). Does not end the turn.
 */
export function applyTakeDie(draft: GameState<LilyLeapG>, api: MoveApi<TakeDiePayload>): NodeId {
  const { color, path } = api.payload;
  const t = draft.table;
  const value = dieValue(dieOf(t, color));
  moveEntities(t, [ids.die(color)], ids.USED);
  api.emit({ type: 'DieTaken', color, value });
  draft.g.lastMover = color;

  const from = frogNode(t, color);
  const dest = path[path.length - 1];
  if (dest === undefined) return from;

  const frog = ids.frog(color);
  const group = from === START ? [frog] : groupFrom(t, ids.pad(from), frog);
  if (dest === START) moveEntities(t, group, ids.BANK);
  else moveGroup(t, group, ids.pad(dest));
  api.emit({ type: 'GroupMoved', frogs: [...group], from, path: [...path] });
  return dest;
}
