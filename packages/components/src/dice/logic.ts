import { EngineError } from '@obg/engine';
import type { Entity, EntityId, Rng, Table } from '@obg/engine';

export interface DieProps {
  faces: number[];
  faceIndex: number;
  [k: string]: unknown;
}

export function dieValue(e: Entity<DieProps>): number {
  const v = e.props.faces[e.props.faceIndex];
  if (v === undefined) throw new EngineError(`Die ${e.id} has invalid faceIndex ${e.props.faceIndex}`);
  return v;
}

/** Rolls each die (sets its faceIndex) and returns the resulting values by id. */
export function rollDice(t: Table, ids: EntityId[], rng: Rng): Record<EntityId, number> {
  const out: Record<EntityId, number> = {};
  for (const id of ids) {
    const e = t.entities[id] as Entity<DieProps> | undefined;
    if (!e) throw new EngineError(`Unknown die: ${id}`);
    e.props.faceIndex = rng.int(0, e.props.faces.length - 1);
    out[id] = dieValue(e);
  }
  return out;
}
