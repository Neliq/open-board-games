import { describe, expect, it } from 'vitest';
import { distanceToGoal, type GraphBoard } from '@obg/components/boards/graph';
import { createMatch } from '@obg/engine';
import { BOARDS, LILY_LEAP_MAPS, boardFor, isCracked } from '../board';
import { lilyLeap } from '../definition';
import { lilyLeapManifest } from '../manifest';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
] as const;

const cases: [string, GraphBoard, { pads: number; distance: number; first: string }][] = [
  ['river', BOARDS.river, { pads: 20, distance: 14, first: 'a1' }],
  ['sakura', BOARDS.sakura, { pads: 22, distance: 13, first: 's1' }],
];

describe.each(cases)('%s board', (_id, board, expected) => {
  const nodes = Object.values(board.nodes);

  it('has its pads between bank and lotus', () => {
    expect(nodes.filter((n) => n.id !== 'bank' && n.id !== 'lotus')).toHaveLength(expected.pads);
    expect(board.start).toBe('bank');
    expect(board.goal).toBe('lotus');
  });

  it('next and prev are inverse', () => {
    for (const n of nodes) {
      for (const nx of n.next) expect(board.nodes[nx]?.prev).toContain(n.id);
      for (const pv of n.prev) expect(board.nodes[pv]?.next).toContain(n.id);
    }
    expect(board.nodes['bank']?.prev).toEqual([]);
    expect(board.nodes['lotus']?.next).toEqual([]);
  });

  it('hexes are unique, every link joins adjacent hexes, and the river runs bank (0,0) to lotus (12,0)', () => {
    const keys = nodes.map((n) => `${n.hex.q},${n.hex.r}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const n of nodes) {
      expect(Math.abs(n.hex.r)).toBeLessThanOrEqual(1);
      for (const nx of n.next) {
        const m = board.nodes[nx]!;
        expect(DIRS.some(([a, b]) => a === m.hex.q - n.hex.q && b === m.hex.r - n.hex.r)).toBe(true);
      }
    }
    expect(board.nodes['bank']?.hex).toEqual({ q: 0, r: 0 });
    expect(board.nodes['lotus']?.hex).toEqual({ q: 12, r: 0 });
  });

  it('every pad is reachable from the bank and reaches the lotus', () => {
    for (const n of nodes) expect(distanceToGoal(board, n.id, () => false), n.id).toBeLessThan(Infinity);
    expect(distanceToGoal(board, 'bank', () => false)).toBe(expected.distance);
  });

  it('cracked pads sink back onto a safe, single-entry pad', () => {
    const cracked = nodes.filter((n) => isCracked(board, n.id));
    expect(cracked).toHaveLength(4);
    for (const n of cracked) {
      expect(n.id).not.toBe(expected.first);
      expect(n.prev.length).toBeLessThanOrEqual(1);
      expect(n.back).toBeDefined();
      expect(n.back).not.toBe('bank');
      expect(isCracked(board, n.back!)).toBe(false);
    }
  });

  it('every pad but the bank has a back link to one of its predecessors', () => {
    for (const n of nodes) {
      if (n.id === 'bank') expect(n.back).toBeUndefined();
      else expect(n.prev).toContain(n.back);
    }
  });
});

describe('maps', () => {
  it('river back links at merges', () => {
    expect(BOARDS.river.nodes['c1']?.back).toBe('x3');
    expect(BOARDS.river.nodes['d1']?.back).toBe('u2');
  });

  it('sakura splits three ways after the first pad', () => {
    expect(BOARDS.sakura.nodes['s1']?.next).toEqual(['t1', 's2', 'w1']);
    expect(BOARDS.sakura.nodes['m1']?.back).toBe('s3');
  });

  it('the manifest and the definition list the same maps, river first', () => {
    expect(lilyLeapManifest.maps).toEqual(LILY_LEAP_MAPS);
    expect(lilyLeap.maps).toEqual(LILY_LEAP_MAPS);
    expect(LILY_LEAP_MAPS[0].id).toBe('river');
  });

  it('boardFor defaults to the river and rejects unknown maps', () => {
    expect(boardFor()).toBe(BOARDS.river);
    expect(() => boardFor('moon')).toThrow(/Unknown Lily Leap map/);
  });

  it('a sakura match has a pad zone for every sakura pad and none of the river ones', () => {
    const s = createMatch(lilyLeap, { players: ['p1', 'p2'], seed: 1, map: 'sakura' });
    expect(s.ctx.map).toBe('sakura');
    for (const id of Object.keys(BOARDS.sakura.nodes)) if (id !== 'bank') expect(s.table.zones[`pad:${id}`]).toBeDefined();
    expect(s.table.zones['pad:a1']).toBeUndefined();
  });
});
