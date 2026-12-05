import { describe, expect, it } from 'vitest';
import { EngineError, createRng } from '@obg/engine';
import type { RngState } from '@obg/engine';
import { assignRoles } from './logic.js';

const state = (): RngState => ({ kind: 'seeded', seed: 7, cursor: 0 });

describe('assignRoles', () => {
  it('gives distinct roles, deterministic per seed', () => {
    const players = ['p1', 'p2', 'p3'];
    const roles = ['r', 'g', 'b', 'y'] as const;
    const a = assignRoles(players, roles, createRng(state()));
    const b = assignRoles(players, roles, createRng(state()));
    expect(a).toEqual(b);
    expect(new Set(Object.values(a)).size).toBe(3);
    expect(Object.keys(a).sort()).toEqual(players);
  });
  it('throws when too few roles', () => {
    expect(() => assignRoles(['p1', 'p2'], ['x'], createRng(state()))).toThrow(EngineError);
  });
});
