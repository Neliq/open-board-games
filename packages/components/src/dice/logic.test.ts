import { describe, expect, it } from 'vitest';
import { EngineError, addEntity, addZone, createRng, createTable } from '@obg/engine';
import type { Entity } from '@obg/engine';
import { dieValue, rollDice } from './logic.js';
import type { DieProps } from './logic.js';

const faces = [1, 1, 2, 2, 3, -1];
const die = (id: string, faceIndex = 0): Entity<DieProps> => ({
  id,
  type: 'die',
  props: { faces, faceIndex },
});

describe('dice', () => {
  it('dieValue reads the current face', () => {
    expect(dieValue(die('d', 4))).toBe(3);
  });
  it('rollDice sets faceIndex and returns values', () => {
    const t = createTable();
    addZone(t, { id: 'z', ordered: false, visibility: 'public' });
    addEntity(t, die('d1'), 'z');
    addEntity(t, die('d2'), 'z');
    const rng = createRng({ kind: 'forced', values: [5, 0], cursor: 0 });
    const out = rollDice(t, ['d1', 'd2'], rng);
    expect(out).toEqual({ d1: -1, d2: 1 });
    expect((t.entities['d1'] as Entity<DieProps>).props.faceIndex).toBe(5);
    expect((t.entities['d2'] as Entity<DieProps>).props.faceIndex).toBe(0);
  });
  it('rollDice throws on unknown die', () => {
    const t = createTable();
    const rng = createRng({ kind: 'forced', values: [0], cursor: 0 });
    expect(() => rollDice(t, ['nope'], rng)).toThrow(EngineError);
  });
});
