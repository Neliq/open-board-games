import { describe, expect, it } from 'vitest';
import { hexDistance, hexKey, neighbors } from '@obg/components/boards/hex';
import { ARCHIPELAGO, BOARD } from '../map';

const all = [...ARCHIPELAGO.core, ...ARCHIPELAGO.frontier];
const keys = new Set(all.map(hexKey));
const origin = { q: 0, r: 0 };

describe('archipelago map', () => {
  it('has 21 distinct hexes: 7 core and 14 frontier', () => {
    expect(ARCHIPELAGO.core).toHaveLength(7);
    expect(ARCHIPELAGO.frontier).toHaveLength(14);
    expect(keys.size).toBe(21);
    expect(BOARD.tiles).toHaveLength(21);
  });

  it('the core is the centre and its six neighbours', () => {
    expect(new Set(ARCHIPELAGO.core.map(hexKey))).toEqual(new Set([origin, ...neighbors(origin)].map(hexKey)));
  });

  it('every frontier hex touches another hex of the map', () => {
    for (const h of ARCHIPELAGO.frontier) {
      expect(neighbors(h).some((n) => keys.has(hexKey(n))), hexKey(h)).toBe(true);
    }
  });

  it('is connected', () => {
    const seen = new Set([hexKey(origin)]);
    const queue = [origin];
    while (queue.length > 0) {
      for (const n of neighbors(queue.pop()!)) {
        const k = hexKey(n);
        if (keys.has(k) && !seen.has(k)) {
          seen.add(k);
          queue.push(n);
        }
      }
    }
    expect(seen.size).toBe(21);
  });

  it('reaches no further than distance 3 and leaves open-sky gaps', () => {
    expect(Math.max(...all.map((h) => hexDistance(h, origin)))).toBe(3);
    for (const gap of ['2,-2', '-2,0', '0,2']) expect(keys.has(gap)).toBe(false);
  });
});
