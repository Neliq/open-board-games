import { describe, expect, it } from 'vitest';
import type { Seat } from '@obg/engine';
import { needsHandoff } from '../handoff';

const h = (id: string): Seat => ({ id, name: id, kind: 'human' });
const b = (id: string): Seat => ({ id, name: id, kind: 'bot' });

describe('needsHandoff', () => {
  it('is false with a single human', () => {
    const seats = [h('a'), b('b'), b('c')];
    expect(needsHandoff(seats, null, 'a')).toBe(false);
    expect(needsHandoff(seats, 'a', 'a')).toBe(false);
  });

  it('is false when the same human plays again', () => {
    expect(needsHandoff([h('a'), h('b')], 'a', 'a')).toBe(false);
  });

  it('is false when a bot is next', () => {
    expect(needsHandoff([h('a'), h('b'), b('c')], 'a', 'c')).toBe(false);
  });

  it('is true for the first human at game start with 2+ humans', () => {
    expect(needsHandoff([h('a'), h('b')], null, 'a')).toBe(true);
  });

  it('is true when the human to move changes', () => {
    expect(needsHandoff([h('a'), h('b'), h('c')], 'a', 'b')).toBe(true);
  });
});
