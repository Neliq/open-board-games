import { describe, expect, it } from 'vitest';
import { EngineError } from '@obg/engine';
import {
  backTarget,
  backwardTargets,
  distanceToGoal,
  forwardPaths,
  hexToPixel,
} from './logic.js';
import type { GraphBoard, GraphNode } from './logic.js';

const n = (id: string, next: string[], prev: string[], back?: string): GraphNode => ({
  id,
  hex: { q: 0, r: 0 },
  next,
  prev,
  tags: [],
  ...(back === undefined ? {} : { back }),
});

const board: GraphBoard = {
  start: 'S',
  goal: 'G',
  nodes: {
    S: n('S', ['a'], []),
    a: n('a', ['b1', 'c1'], ['S'], 'S'),
    b1: n('b1', ['m'], ['a'], 'a'),
    c1: n('c1', ['c2'], ['a'], 'a'),
    c2: n('c2', ['m'], ['c1'], 'c1'),
    m: n('m', ['G'], ['b1', 'c2'], 'b1'),
    G: n('G', [], ['m'], 'm'),
  },
};
const none = () => false;

describe('graph board', () => {
  it('forwardPaths', () => {
    expect(forwardPaths(board, 'S', 2, none)).toEqual([['a', 'b1'], ['a', 'c1']]);
    expect(forwardPaths(board, 'a', 2, none)).toEqual([['b1', 'm'], ['c1', 'c2']]);
    expect(forwardPaths(board, 'a', 1, (id) => id === 'b1')).toEqual([['m'], ['c1']]);
    expect(forwardPaths(board, 'm', 3, none)).toEqual([['G']]);
    expect(forwardPaths(board, 'a', 0, none)).toEqual([]);
  });
  it('backwardTargets', () => {
    expect(backwardTargets(board, 'm', none)).toEqual(['b1', 'c2']);
    expect(backwardTargets(board, 'm', (id) => id === 'c2')).toEqual(['b1', 'c1']);
    expect(backwardTargets(board, 'S', none)).toEqual([]);
  });
  it('backTarget', () => {
    expect(backTarget(board, 'm', none)).toBe('b1');
    expect(backTarget(board, 'm', (id) => id === 'b1')).toBe('a');
    expect(() => backTarget(board, 'S', none)).toThrow(EngineError);
  });
  it('distanceToGoal', () => {
    expect(distanceToGoal(board, 'S', none)).toBe(4);
    expect(distanceToGoal(board, 'G', none)).toBe(0);
    expect(distanceToGoal(board, 'S', (id) => id === 'b1')).toBe(3);
  });
  it('hexToPixel', () => {
    const p = hexToPixel({ q: 1, r: 1 }, 2);
    expect(p.x).toBeCloseTo(2 * Math.sqrt(3) * 1.5);
    expect(p.z).toBeCloseTo(3);
  });
});
