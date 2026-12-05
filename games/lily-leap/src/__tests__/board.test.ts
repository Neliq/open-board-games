import { describe, expect, it } from 'vitest';
import { distanceToGoal } from '@obg/components/boards/graph';
import { BOARD, CRACKED } from '../board';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
] as const;
const nodes = Object.values(BOARD.nodes);

describe('lily leap board', () => {
  it('has 20 pads excluding bank and lotus', () => {
    expect(nodes.filter((n) => n.id !== 'bank' && n.id !== 'lotus')).toHaveLength(20);
    expect(BOARD.start).toBe('bank');
    expect(BOARD.goal).toBe('lotus');
  });

  it('next and prev are inverse', () => {
    for (const n of nodes) {
      for (const nx of n.next) expect(BOARD.nodes[nx]?.prev).toContain(n.id);
      for (const pv of n.prev) expect(BOARD.nodes[pv]?.next).toContain(n.id);
    }
    expect(BOARD.nodes['bank']?.prev).toEqual([]);
    expect(BOARD.nodes['lotus']?.next).toEqual([]);
  });

  it('hexes are unique and every link joins adjacent hexes', () => {
    const keys = nodes.map((n) => `${n.hex.q},${n.hex.r}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const n of nodes) {
      for (const nx of n.next) {
        const m = BOARD.nodes[nx]!;
        const dq = m.hex.q - n.hex.q;
        const dr = m.hex.r - n.hex.r;
        expect(DIRS.some(([a, b]) => a === dq && b === dr)).toBe(true);
      }
    }
  });

  it('distance bank to lotus is 14', () => {
    expect(distanceToGoal(BOARD, 'bank', () => false)).toBe(14);
  });

  it('cracked layout constraints', () => {
    const tagged = new Set(nodes.filter((n) => n.tags.includes('cracked')).map((n) => n.id));
    expect(tagged).toEqual(new Set(CRACKED));
    for (const id of CRACKED) {
      const n = BOARD.nodes[id]!;
      expect(id).not.toBe('a1');
      expect(n.prev.length).toBeLessThanOrEqual(1);
      expect(n.back).toBeDefined();
      expect(n.back).not.toBe('bank');
      expect(CRACKED.has(n.back!)).toBe(false);
    }
  });

  it('back links', () => {
    expect(BOARD.nodes['a1']?.back).toBe('bank');
    expect(BOARD.nodes['c1']?.back).toBe('x3');
    expect(BOARD.nodes['d1']?.back).toBe('u2');
    expect(BOARD.nodes['lotus']?.back).toBe('d3');
    expect(BOARD.nodes['bank']?.back).toBeUndefined();
  });
});
