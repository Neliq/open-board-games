import { EngineError, moveEntities, zoneOf } from '@obg/engine';
import type { EntityId, Table, ZoneId } from '@obg/engine';

/** `entity` and everything above it in `zone`, ordered bottom to top. */
export function groupFrom(t: Table, zone: ZoneId, entity: EntityId): EntityId[] {
  const z = t.zones[zone];
  if (!z) throw new EngineError(`Unknown zone: ${zone}`);
  const idx = z.entities.indexOf(entity);
  if (idx < 0) throw new EngineError(`Entity ${entity} not in zone ${zone}`);
  return z.entities.slice(idx);
}

/** Moves `group` onto the top of `to`, keeping its order. */
export function moveGroup(t: Table, group: EntityId[], to: ZoneId): void {
  moveEntities(t, group, to, 'top');
}

/** Index of `entity` within its zone; 0 is the bottom. */
export function heightOf(t: Table, entity: EntityId): number {
  const zone = t.zones[zoneOf(t, entity)];
  return (zone?.entities ?? []).indexOf(entity);
}
