import { afterEach, describe, expect, it, vi } from 'vitest';
import { isTutorialDone, markTutorialDone } from '../progress';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('tutorial progress', () => {
  it('remembers a finished tutorial under obg:tutorial:<id>', () => {
    expect(isTutorialDone('lily-leap')).toBe(false);
    markTutorialDone('lily-leap');
    expect(isTutorialDone('lily-leap')).toBe(true);
    expect(localStorage.getItem('obg:tutorial:lily-leap')).not.toBeNull();
    expect(isTutorialDone('other')).toBe(false);
  });

  it('[RF5] never throws when storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => markTutorialDone('lily-leap')).not.toThrow();
    expect(() => isTutorialDone('lily-leap')).not.toThrow();
    expect(isTutorialDone('lily-leap')).toBe(false);
  });
});
