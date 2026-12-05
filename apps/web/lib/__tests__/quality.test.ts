import { afterEach, describe, expect, it, vi } from 'vitest';
import { readQualityChoice, writeQualityChoice } from '../quality';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('quality choice storage', () => {
  it('defaults to auto and round-trips under obg:quality', () => {
    expect(readQualityChoice()).toBe('auto');
    writeQualityChoice('lite');
    expect(readQualityChoice()).toBe('lite');
    expect(localStorage.getItem('obg:quality')).toBe('lite');
  });

  it('ignores an unknown stored value', () => {
    localStorage.setItem('obg:quality', 'ultra');
    expect(readQualityChoice()).toBe('auto');
  });

  it('never throws when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(readQualityChoice()).toBe('auto');
    expect(() => writeQualityChoice('high')).not.toThrow();
  });
});
