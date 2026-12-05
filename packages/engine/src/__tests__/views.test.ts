import { describe, expect, it } from 'vitest';
import { addEntity, addZone, createTable, type GameState } from '../index.js';
import { redactForViewer } from '../views.js';

function make(): GameState<{ n: number }> {
  const table = createTable();
  addZone(table, { id: 'hand:a', ordered: true, visibility: 'owner', owner: 'a' });
  addZone(table, { id: 'deck', ordered: true, visibility: 'hidden' });
  addZone(table, { id: 'board', ordered: false, visibility: 'public' });
  addEntity(table, { id: 'c1', type: 'card', owner: 'a', props: { secret: 'XYZZY-one' } }, 'hand:a');
  addEntity(table, { id: 'c2', type: 'card', props: { secret: 'PLUGH-two' } }, 'deck');
  addEntity(table, { id: 'c3', type: 'card', props: { secret: 'open-three' } }, 'board');
  return {
    table,
    g: { n: 1 },
    ctx: {
      players: ['a', 'b'],
      currentPlayer: 'a',
      turn: 1,
      phase: 'main',
      rng: { kind: 'seeded', seed: 0, cursor: 0 },
    },
  };
}

describe('redactForViewer', () => {
  it('shows owner zone to owner', () => {
    const s = make();
    const v = redactForViewer(s, 'a');
    expect(v.table.entities['c1']).toEqual(s.table.entities['c1']);
    expect(v.table.entities['c2']?.type).toBe('hidden');
  });

  it.each(['b', 'spectator'] as const)('hides owner zone from %s', (viewer) => {
    const s = make();
    const v = redactForViewer(s, viewer);
    expect(v.table.entities['c1']).toEqual({ id: 'c1', type: 'hidden', props: {} });
    expect(v.table.entities['c3']).toEqual(s.table.entities['c3']);
    expect(v.table.zones['hand:a']?.entities).toEqual(['c1']);
    const json = JSON.stringify(v);
    expect(json).not.toContain('XYZZY-one');
    expect(json).not.toContain('PLUGH-two');
    expect(json).toContain('open-three');
  });

  it('does not mutate input', () => {
    const s = make();
    const before = JSON.stringify(s);
    redactForViewer(s, 'b');
    expect(JSON.stringify(s)).toBe(before);
  });
});
