import { describe, expect, it } from 'vitest';
import { ORIENTS, SET_SQUARES, SHAPE_IDS, cellsKey, distinctOrients, flipOrient, oriented, rotateOrient, sizeOf, type Cell } from '../shapes';

const connected = (cells: Cell[]) => {
  const set = new Set(cells.map((c) => c.join(',')));
  const seen = new Set([cells[0]!.join(',')]);
  const todo = [cells[0]!];
  while (todo.length > 0) {
    const [x, y] = todo.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx!},${y + dy!}`;
      if (set.has(k) && !seen.has(k)) {
        seen.add(k);
        todo.push([x + dx!, y + dy!]);
      }
    }
  }
  return seen.size === cells.length;
};

describe('tile set', () => {
  it('has one of each shape of 1 to 5 squares: 1, 1, 2, 5 and 12 of them, 89 squares', () => {
    const bySize = [1, 2, 3, 4, 5].map((n) => SHAPE_IDS.filter((s) => sizeOf(s) === n).length);
    expect(bySize).toEqual([1, 1, 2, 5, 12]);
    expect(SET_SQUARES).toBe(89);
  });

  it('every tile is joined edge to edge, and no two are the same shape turned or flipped', () => {
    const canon = SHAPE_IDS.map((s) => {
      expect(connected(oriented(s, 0)), s).toBe(true);
      return ORIENTS.map((o) => cellsKey(oriented(s, o))).sort()[0];
    });
    expect(new Set(canon).size).toBe(21);
  });

  it('counts the distinct orientations of each tile', () => {
    expect(distinctOrients('mono')).toEqual([0]);
    expect(distinctOrients('duo')).toHaveLength(2);
    expect(distinctOrients('tet-o')).toHaveLength(1);
    expect(distinctOrients('pen-x')).toHaveLength(1);
    expect(distinctOrients('tet-s')).toHaveLength(4);
    expect(distinctOrients('pen-f')).toHaveLength(8);
  });

  it('rotate and flip move between orientations the way the cells turn', () => {
    for (const s of SHAPE_IDS) {
      for (const o of ORIENTS) {
        const turned = oriented(s, o).map(([x, y]) => [-y, x] as Cell);
        const mx = Math.min(...turned.map((c) => c[0]));
        const my = Math.min(...turned.map((c) => c[1]));
        const norm = turned.map(([x, y]) => [x - mx, y - my] as Cell).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
        expect(cellsKey(oriented(s, rotateOrient(o))), `${s} ${o}`).toBe(cellsKey(norm));
        expect(flipOrient(flipOrient(o))).toBe(o);
      }
      expect(rotateOrient(rotateOrient(rotateOrient(rotateOrient(5))))).toBe(5);
    }
  });
});
