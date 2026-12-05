import { describe, expect, it } from 'vitest';
import { BOARDS } from '../../src';
import { CAMERA_LANDSCAPE, CAMERA_PORTRAIT, LANDSCAPE_ASPECT, PORTRAIT_FIT_WIDTH, outlineExtentNdc } from '../cameras';
import { padPosition, tableBounds } from '../layout';

describe('cameras', () => {
  it('looks at the table from the front and above in landscape', () => {
    const { position, target } = CAMERA_LANDSCAPE;
    expect(position[2]).toBeGreaterThan(target[2]);
    expect(position[1]).toBeGreaterThan(5);
    expect(position[0]).toBeCloseTo(target[0]);
  });

  it('shows the whole island at 16:10 with a band of sea on both sides', () => {
    const extent = outlineExtentNdc(CAMERA_LANDSCAPE, LANDSCAPE_ASPECT);
    expect(extent).toBeLessThan(0.97);
    expect(extent).toBeGreaterThan(0.8);
  });

  it('runs the river up the screen in portrait: camera behind the bank, looking toward the lotus', () => {
    const { position, target } = CAMERA_PORTRAIT;
    expect(position[0]).toBeLessThan(padPosition(BOARDS.river, 'bank')[0]);
    expect(target[0]).toBeLessThan(padPosition(BOARDS.river, 'lotus')[0]);
    expect(position[2]).toBeCloseTo(target[2]);
    expect(position[1]).toBeGreaterThan(0);
  });

  it('asks the portrait fit to hold the table depth, not its length', () => {
    const { min, max } = tableBounds();
    expect(PORTRAIT_FIT_WIDTH).toBeGreaterThanOrEqual(max[2] - min[2]);
    expect(PORTRAIT_FIT_WIDTH).toBeLessThan(max[0] - min[0]);
  });
});
