import { describe, expect, it } from 'vitest';
import { createMatch } from '@obg/engine';
import { oriented, tessera, type ShapeId } from '../../src';
import { camerasFor } from '../cameras';
import { cellAt, cellCenter, grabCell } from '../layout';
import { IDLE, flip, ghost, ghostOf, hover, pickPiece, playable, rotate } from '../selection';

const s0 = createMatch(tessera, { players: ['a', 'b'], seed: 1 });

describe('floor layout', () => {
  it('maps squares to world points and back', () => {
    for (const size of [14, 20]) {
      for (const [x, y] of [[0, 0], [size - 1, 0], [3, 7], [size - 1, size - 1]] as const) {
        const [wx, , wz] = cellCenter(size, x, y);
        expect(cellAt(size, wx, wz)).toEqual([x, y]);
      }
      expect(cellAt(size, -size, 0)).toBeNull();
    }
  });

  it('grabs a tile by one of its own squares, near its middle', () => {
    expect(grabCell('mono', 0)).toEqual([0, 0]);
    expect(grabCell('pen-x', 0)).toEqual([1, 1]);
    for (const piece of ['pen-l', 'tet-s', 'pen-w'] as ShapeId[]) {
      for (let o = 0; o < 8; o++) expect(oriented(piece, o)).toContainEqual(grabCell(piece, o));
    }
  });

  it('fits a camera for both floor sizes', () => {
    for (const size of [14, 20]) {
      const c = camerasFor(size);
      expect(c.landscape.position[1]).toBeGreaterThan(0);
      expect(c.portraitFit).toBeGreaterThan(0);
    }
    expect(camerasFor(20).landscape.position[1]).toBeGreaterThan(camerasFor(14).landscape.position[1]);
  });
});

describe('the tile in hand', () => {
  it('picks up, puts back, turns and flips', () => {
    let sel = pickPiece(IDLE, 'tet-l');
    expect(sel.piece).toBe('tet-l');
    sel = flip(rotate(sel));
    expect(sel.orient).toBe(5);
    expect(pickPiece(sel, 'tet-l').piece).toBeNull();
    expect(pickPiece(sel, 'duo')).toMatchObject({ piece: 'duo', orient: 5 });
  });

  it('hangs centred on the aimed square and says whether it may go down', () => {
    expect(ghostOf(IDLE)).toBeNull();
    const sel = hover(pickPiece(IDLE, 'tet-o'), [0, 0]);
    expect(ghostOf(sel)).toEqual({ piece: 'tet-o', orient: 0, x: 0, y: 0 });
    expect(ghost(s0, 'a', sel)?.problem).toBe(true);
    const far = ghost(s0, 'a', hover(sel, [5, 5]));
    expect(far?.problem).toBe('your first tile must cover your corner');
    expect(far?.cells).toHaveLength(4);
  });

  it('knows which tiles fit somewhere: every one but the cross at the start', () => {
    const fits = playable(s0, 'a');
    expect(fits.size).toBe(20);
    expect(fits.has('pen-x')).toBe(false);
  });
});
