import { describe, expect, it } from 'vitest';
import { overviewPreset } from './camera';

describe('overviewPreset', () => {
  it('targets the bounds center from above', () => {
    const p = overviewPreset({ min: [-4, 0, -2], max: [6, 1, 8] });
    expect(p.target).toEqual([1, 0.5, 3]);
    expect(p.position[1]).toBeGreaterThan(1);
  });
});
