import { describe, expect, it } from 'vitest';
import {
  EngineError,
  addEntity,
  addZone,
  createTable,
  entitiesIn,
  moveEntities,
  zoneOf,
} from '../table.js';
import type { Entity, Table } from '../types.js';

const ent = (id: string): Entity => ({ id, type: 't', props: {} });

function setup(): Table {
  const t = createTable();
  addZone(t, { id: 'z1', ordered: true, visibility: 'public' });
  addZone(t, { id: 'z2', ordered: true, visibility: 'public' });
  addEntity(t, ent('a'), 'z1');
  addEntity(t, ent('b'), 'z1');
  addEntity(t, ent('c'), 'z2');
  return t;
}

describe('table', () => {
  it('addEntity puts entity in zone', () => {
    const t = setup();
    expect(t.zones['z1']?.entities).toEqual(['a', 'b']);
    expect(t.entities['a']?.id).toBe('a');
    expect(zoneOf(t, 'a')).toBe('z1');
  });

  it('moveEntities moves to top preserving given order', () => {
    const t = setup();
    moveEntities(t, ['a', 'b'], 'z2');
    expect(t.zones['z1']?.entities).toEqual([]);
    expect(t.zones['z2']?.entities).toEqual(['c', 'a', 'b']);
    expect(entitiesIn(t, 'z2').map((e) => e.id)).toEqual(['c', 'a', 'b']);
  });

  it("at: 'bottom' prepends", () => {
    const t = setup();
    moveEntities(t, ['a', 'b'], 'z2', 'bottom');
    expect(t.zones['z2']?.entities).toEqual(['a', 'b', 'c']);
  });

  it('numeric position inserts at index', () => {
    const t = setup();
    moveEntities(t, ['a', 'b'], 'z2', 1);
    expect(t.zones['z2']?.entities).toEqual(['c', 'a', 'b']);
    addEntity(t, ent('d'), 'z2', 0);
    expect(t.zones['z2']?.entities[0]).toBe('d');
  });

  it('zoneOf unknown id throws EngineError', () => {
    expect(() => zoneOf(setup(), 'nope')).toThrow(EngineError);
  });

  it('addZone duplicate throws', () => {
    const t = setup();
    expect(() => addZone(t, { id: 'z1', ordered: true, visibility: 'public' })).toThrow(EngineError);
  });

  it('addEntity duplicate throws', () => {
    const t = setup();
    expect(() => addEntity(t, ent('a'), 'z2')).toThrow(EngineError);
  });

  it('misuse throws', () => {
    const t = setup();
    expect(() => addEntity(t, ent('x'), 'missing')).toThrow(EngineError);
    expect(() => moveEntities(t, ['a'], 'missing')).toThrow(EngineError);
    expect(() => moveEntities(t, ['ghost'], 'z2')).toThrow(EngineError);
    expect(() => entitiesIn(t, 'missing')).toThrow(EngineError);
  });
});
