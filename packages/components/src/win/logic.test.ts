import { describe, expect, it } from 'vitest';
import { createTable } from '@obg/engine';
import type { GameState } from '@obg/engine';
import { anyOf } from './logic.js';
import type { EndCondition } from './logic.js';

const s = { table: createTable(), g: {}, ctx: {} } as unknown as GameState<object>;

describe('win', () => {
  it('anyOf returns the first defined result', () => {
    const none: EndCondition<object> = () => undefined;
    const a: EndCondition<object> = () => ({ winners: ['p1'] });
    const b: EndCondition<object> = () => ({ winners: ['p2'] });
    expect(anyOf(none, a, b)(s)).toEqual({ winners: ['p1'] });
    expect(anyOf(none, none)(s)).toBeUndefined();
    expect(anyOf<object>()(s)).toBeUndefined();
  });
});
