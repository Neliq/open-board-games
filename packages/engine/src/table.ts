import type { Entity, EntityId, Position, Table, Zone, ZoneId } from './types.js';

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineError';
  }
}

export function createTable(): Table {
  return { entities: {}, zones: {} };
}

function getZone(t: Table, id: ZoneId): Zone {
  const z = t.zones[id];
  if (!z) throw new EngineError(`Unknown zone: ${id}`);
  return z;
}

function insert(z: Zone, ids: EntityId[], at: Position): void {
  if (at === 'top') z.entities.push(...ids);
  else if (at === 'bottom') z.entities.splice(0, 0, ...ids);
  else z.entities.splice(Math.max(0, Math.min(at, z.entities.length)), 0, ...ids);
}

export function addZone(t: Table, z: Omit<Zone, 'entities'> & { entities?: EntityId[] }): void {
  if (t.zones[z.id]) throw new EngineError(`Duplicate zone: ${z.id}`);
  t.zones[z.id] = { ...z, entities: z.entities ? [...z.entities] : [] };
}

export function addEntity(t: Table, e: Entity, zone: ZoneId, at: Position = 'top'): void {
  if (t.entities[e.id]) throw new EngineError(`Duplicate entity: ${e.id}`);
  const z = getZone(t, zone);
  t.entities[e.id] = e;
  insert(z, [e.id], at);
}

export function zoneOf(t: Table, id: EntityId): ZoneId {
  for (const z of Object.values(t.zones)) {
    if (z.entities.includes(id)) return z.id;
  }
  throw new EngineError(`Entity not in any zone: ${id}`);
}

export function moveEntities(t: Table, ids: EntityId[], to: ZoneId, at: Position = 'top'): void {
  const dest = getZone(t, to);
  const sources = ids.map((id) => getZone(t, zoneOf(t, id)));
  sources.forEach((src, i) => {
    const idx = src.entities.indexOf(ids[i] as EntityId);
    src.entities.splice(idx, 1);
  });
  insert(dest, ids, at);
}

export function entitiesIn(t: Table, zone: ZoneId): Entity[] {
  return getZone(t, zone).entities.map((id) => {
    const e = t.entities[id];
    if (!e) throw new EngineError(`Dangling entity id in zone ${zone}: ${id}`);
    return e;
  });
}
