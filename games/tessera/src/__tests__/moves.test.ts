import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createRng, enumerateLegal, type GameState } from '@obg/engine';
import { chooseBotMove } from '../bot';
import { tessera } from '../definition';
import { cellsOf, openings, placements, scoreOf, squaresOf } from '../queries';
import type { PlacePayload, TesseraG } from '../state';

const place = (s: GameState<TesseraG>, pl: PlacePayload, player = s.ctx.currentPlayer) => applyMove(tessera, s, player, { move: 'place', payload: pl });

/** Plays `pl`, failing the test if it is refused. */
function play(s: GameState<TesseraG>, pl: PlacePayload): GameState<TesseraG> {
  const r = place(s, pl);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('setup', () => {
  it('gives two players a 14-square court with opposite corners', () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    expect(s.g.size).toBe(14);
    expect(s.g.start).toEqual({ a: [0, 0], b: [13, 13] });
    expect(s.ctx.currentPlayer).toBe('a');
    expect(s.g.hand.a).toHaveLength(21);
  });

  it('gives three and four players a 20-square court, one corner each clockwise', () => {
    expect(createMatch(tessera, { players: ['a', 'b', 'c'], seed: 1 }).g.start).toEqual({ a: [0, 0], b: [19, 0], c: [19, 19] });
    const s = createMatch(tessera, { players: ['a', 'b', 'c', 'd'], seed: 1 });
    expect(s.g.size).toBe(20);
    expect(s.g.start.d).toEqual([0, 19]);
  });
});

describe('placing tiles', () => {
  const s0 = createMatch(tessera, { players: ['a', 'b'], seed: 1 });

  it('the first tile must cover your corner', () => {
    expect(place(s0, { piece: 'tet-o', orient: 0, x: 1, y: 1 })).toMatchObject({ ok: false, error: 'your first tile must cover your corner' });
    const s = play(s0, { piece: 'tet-o', orient: 0, x: 0, y: 0 });
    expect(squaresOf(s.g, 'a')).toBe(4);
    expect(s.g.hand.a).not.toContain('tet-o');
    expect(s.ctx.currentPlayer).toBe('b');
  });

  it('refuses tiles off the board, on taken squares, or not in the tray', () => {
    expect(place(s0, { piece: 'tet-i', orient: 0, x: -1, y: 0 })).toMatchObject({ ok: false, error: 'the tile must lie on the board' });
    const s = play(play(s0, { piece: 'tet-o', orient: 0, x: 0, y: 0 }), { piece: 'mono', orient: 0, x: 13, y: 13 });
    expect(place(s, { piece: 'tet-o', orient: 0, x: 2, y: 2 })).toMatchObject({ ok: false, error: 'that tile is not in your tray' });
    expect(place(s, { piece: 'mono', orient: 0, x: 1, y: 1 })).toMatchObject({ ok: false, error: 'those squares are taken' });
  });

  it('later tiles must meet your own at a corner and never along an edge', () => {
    let s = play(play(s0, { piece: 'tet-o', orient: 0, x: 0, y: 0 }), { piece: 'mono', orient: 0, x: 13, y: 13 });
    expect(place(s, { piece: 'mono', orient: 0, x: 2, y: 0 })).toMatchObject({ ok: false, error: 'your tiles may not touch along an edge' });
    expect(place(s, { piece: 'mono', orient: 0, x: 3, y: 3 })).toMatchObject({ ok: false, error: 'the tile must touch one of yours at a corner' });
    s = play(s, { piece: 'mono', orient: 0, x: 2, y: 2 });
    expect(squaresOf(s.g, 'a')).toBe(5);
  });

  it('a tile may touch a rival’s tile along an edge', () => {
    // A 4-square court: a sets a bend in the top-left corner, then b's first tile reaches up beside it.
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    const g: TesseraG = { ...s.g, size: 4, board: Array(16).fill(null), start: { a: [0, 0], b: [3, 3] } };
    let t: GameState<TesseraG> = { ...s, g };
    t = play(t, { piece: 'tri-v', orient: 0, x: 0, y: 0 });
    // b's first tile covers (3,3); among its options are ones lying against a's (1,1) along an edge.
    const besideA = placements(t.g, 'b').find((pl) => cellsOf(pl).some(([x, y]) => (x === 1 && y === 2) || (x === 2 && y === 1)));
    expect(besideA).toBeDefined();
    t = play(t, besideA!);
    expect(t.g.board.filter((o) => o === 'b').length).toBeGreaterThan(0);
  });

  it('openings are your bare squares that meet you only at a corner', () => {
    const s = play(s0, { piece: 'tet-o', orient: 0, x: 0, y: 0 });
    expect(openings(s.g, 'a')).toEqual([[2, 2]]);
    expect(openings(s.g, 'b')).toEqual([[13, 13]]);
  });

  it('enumerates exactly the legal placements, each once', () => {
    const legal = enumerateLegal(tessera, s0, 'a');
    const keys = legal.map((m) => JSON.stringify(m.payload));
    expect(new Set(keys).size).toBe(keys.length);
    expect(legal.every((m) => place(s0, m.payload as PlacePayload).ok)).toBe(true);
    // Every tile but the cross can cover the corner.
    const pieces = new Set(legal.map((m) => (m.payload as PlacePayload).piece));
    expect(pieces.size).toBe(20);
    expect(pieces.has('pen-x')).toBe(false);
  });
});

describe('turns, blocked players and the end', () => {
  it('skips a player who can set nothing, and ends when nobody can', () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    // A tiny court: a fills it in one go, b has no room at all.
    const g: TesseraG = { ...s.g, size: 2, board: Array(4).fill(null), start: { a: [0, 0], b: [1, 1] } };
    const r = place({ ...s, g }, { piece: 'tet-o', orient: 0, x: 0, y: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events.map((e) => e.type)).toEqual(['TilePlaced', 'PlayerOut', 'PlayerOut', 'GameWon']);
    expect(r.state.g.out).toEqual(['b', 'a']);
    expect(r.state.ctx.gameover).toEqual({ winners: ['a'], reason: 'points' });
  });

  it('scores a point a square, plus 10 for setting every tile', () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    expect(scoreOf(s.g, 'a')).toBe(0);
    expect(scoreOf({ ...s.g, hand: { ...s.g.hand, a: ['mono'] } }, 'a')).toBe(88);
    expect(scoreOf({ ...s.g, hand: { ...s.g.hand, a: [] } }, 'a')).toBe(99);
  });

  it.each([2, 3, 4])('%i bots play a whole game to its end', (n) => {
    const players = ['a', 'b', 'c', 'd'].slice(0, n);
    let s = createMatch(tessera, { players, seed: 11 });
    const rng = createRng({ kind: 'seeded', seed: 5, cursor: 0 });
    let moves = 0;
    while (!s.ctx.gameover) {
      const p = s.ctx.currentPlayer;
      expect(placements(s.g, p).length).toBeGreaterThan(0);
      const r = applyMove(tessera, s, p, chooseBotMove(s, p, rng));
      if (!r.ok) throw new Error(r.error);
      s = r.state;
      moves++;
    }
    expect(moves).toBeLessThanOrEqual(21 * n);
    expect([...s.g.out].sort()).toEqual([...players].sort());
    // Bots should cover a good share of their squares.
    for (const p of players) expect(squaresOf(s.g, p)).toBeGreaterThan(40);
  });
});
