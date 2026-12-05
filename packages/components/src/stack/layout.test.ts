import { describe, expect, it } from 'vitest';
import { stackOffset } from './layout';

describe('stackOffset', () => {
  it('stacks upward from zero', () => {
    expect(stackOffset(0, 0.3)).toBe(0);
    expect(stackOffset(2, 0.3)).toBeCloseTo(0.6);
  });
});
