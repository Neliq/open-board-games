import { describe, expect, it } from 'vitest';
import { detectQuality, qualityProfile, resolveQuality } from './quality';

describe('detectQuality', () => {
  it('is lite on a weak phone', () => {
    expect(detectQuality({ cores: 4, memoryGb: 2, screenWidth: 390, dpr: 3 })).toBe('lite');
  });
  it('is high on a strong desktop', () => {
    expect(detectQuality({ cores: 8, memoryGb: 8, screenWidth: 1440, dpr: 2 })).toBe('high');
  });
  it('defaults missing hints to high', () => {
    expect(detectQuality({ screenWidth: 1280, dpr: 1 })).toBe('high');
  });
  it('is lite for a small high-dpi screen alone', () => {
    expect(detectQuality({ screenWidth: 390, dpr: 3 })).toBe('lite');
  });
});

describe('resolveQuality', () => {
  it('lets an explicit choice win and auto follow detection', () => {
    expect(resolveQuality('lite', 'high')).toBe('lite');
    expect(resolveQuality('high', 'lite')).toBe('high');
    expect(resolveQuality('auto', 'lite')).toBe('lite');
  });
});

describe('qualityProfile', () => {
  it('lite', () => {
    expect(qualityProfile('lite')).toEqual({
      post: false,
      shadowMap: 1024,
      propDensity: 0.5,
      ambient: true,
      simpleWater: true,
    });
  });
  it('diagram has no post and no ambient life', () => {
    expect(qualityProfile('diagram').ambient).toBe(false);
    expect(qualityProfile('diagram').post).toBe(false);
  });
  it('high', () => {
    expect(qualityProfile('high')).toEqual({
      post: true,
      shadowMap: 2048,
      propDensity: 1,
      ambient: true,
      simpleWater: false,
    });
  });
});
