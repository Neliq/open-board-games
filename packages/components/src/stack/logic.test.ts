import { describe, expect, it } from 'vitest';
import { EngineError, addEntity, addZone, createTable } from '@obg/engine';
import type { Table } from '@obg/engine';
import { groupFrom, heightOf, moveGroup } from './logic.js';

function setup(): Table {
  const t = createTable();
  addZone(t, { id: 'src', ordered: true, visibility: 'public' });
  addZone(t, { id: 'dst', ordered: true, visibility: 'public' });
  for (const id of ['a', 'b', 'c']) addEntity(t, { id, type: 't', props: {} }, 'src');
  addEntity(t, { id: 'x', type: 't', props: {} }, 'dst');
  return t;
}

describe('stack', () => {
  it('groupFrom returns entity and everything above', () => {
    expect(groupFrom(setup(), 'src', 'b')).toEqual(['b', 'c']);
    expect(groupFrom(setup(), 'src', 'a')).toEqual(['a', 'b', 'c']);
  });
  it('groupFrom throws if entity not in zone', () => {
    expect(() => groupFrom(setup(), 'dst', 'b')).toThrow(EngineError);
  });
  it('moveGroup puts group on top keeping order', () => {
    const t = setup();
    moveGroup(t, ['b', 'c'], 'dst');
    expect(t.zones['dst']?.entities).toEqual(['x', 'b', 'c']);
    expect(t.zones['src']?.entities).toEqual(['a']);
  });
  it('heightOf is index from bottom', () => {
    const t = setup();
    expect(heightOf(t, 'a')).toBe(0);
    expect(heightOf(t, 'c')).toBe(2);
    expect(heightOf(t, 'x')).toBe(0);
  });
});
