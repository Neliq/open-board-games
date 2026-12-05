import { describe, expect, it } from 'vitest';
import { clockedDelta } from './clock';

describe('clockedDelta', () => {
  it('is zero when paused', () => {
    expect(clockedDelta({ paused: true, timeScale: 1 }, 0.016)).toBe(0);
  });
  it('scales the delta', () => {
    expect(clockedDelta({ paused: false, timeScale: 2 }, 0.016)).toBeCloseTo(0.032);
  });
});
