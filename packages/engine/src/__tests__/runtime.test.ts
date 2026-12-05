import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, enumerateLegal, EngineError, type GameState } from '../index';
import { ticTacToe, type TttG } from './tictactoe.fixture';

const start = (): GameState<TttG> => createMatch(ticTacToe, { players: ['A', 'B'], seed: 1 });
const other = (s: GameState<TttG>): string => (s.ctx.currentPlayer === 'A' ? 'B' : 'A');

function play(s: GameState<TttG>, cell: number): GameState<TttG> {
  const r = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell } });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('createMatch', () => {
  it('picks a deterministic first player for seed 1', () => {
    const a = start();
    const b = start();
    expect(a.ctx.currentPlayer).toBe(b.ctx.currentPlayer);
    expect(['A', 'B']).toContain(a.ctx.currentPlayer);
    expect(a.ctx.turn).toBe(1);
    expect(a.ctx.phase).toBe('main');
    expect((a.ctx.rng as { cursor: number }).cursor).toBeGreaterThan(0);
  });
  it('returns a deeply frozen state', () => {
    const s = start();
    expect(Object.isFrozen(s)).toBe(true);
    expect(Object.isFrozen(s.table.zones['cell:0'])).toBe(true);
    expect(Object.isFrozen(s.ctx.rng)).toBe(true);
    expect(() => {
      (s.ctx as { turn: number }).turn = 99;
    }).toThrow();
  });
  it('rejects wrong player counts', () => {
    expect(() => createMatch(ticTacToe, { players: ['A', 'B', 'C'], seed: 1 })).toThrow(EngineError);
  });
});

describe('applyMove', () => {
  it('applies a legal move, emits TurnEnded, switches player', () => {
    const s = start();
    const p = s.ctx.currentPlayer;
    const r = applyMove(ticTacToe, s, p, { move: 'place', payload: { cell: 4 } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events.map((e) => e.type)).toEqual(['Placed', 'TurnEnded']);
    expect(r.events[1]).toEqual({ type: 'TurnEnded', player: p });
    expect(r.state.ctx.currentPlayer).toBe(other(s));
    expect(r.state.ctx.turn).toBe(2);
    expect(s.table.zones['cell:4']!.entities).toHaveLength(0);
  });
  it('rejects an occupied cell and leaves state untouched', () => {
    const s = play(start(), 0);
    const r = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell: 0 } });
    expect(r).toEqual({ ok: false, kind: 'illegal', error: 'cell occupied' });
  });
  it('rejects the wrong player', () => {
    const s = start();
    const r = applyMove(ticTacToe, s, other(s), { move: 'place', payload: { cell: 0 } });
    expect(r).toEqual({ ok: false, kind: 'illegal', error: 'not your turn' });
  });
  it('rejects bad payloads and unknown moves', () => {
    const s = start();
    const r = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell: 'x' } });
    expect(r.ok).toBe(false);
    const u = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'nope', payload: {} });
    expect(u.ok).toBe(false);
  });
  it('ends the game on three in a row and rejects further moves', () => {
    let s = start();
    const x = s.ctx.currentPlayer;
    for (const cell of [0, 3, 1, 4, 2]) s = play(s, cell);
    expect(s.ctx.gameover).toEqual({ winners: [x] });
    const r = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell: 8 } });
    expect(r).toEqual({ ok: false, kind: 'illegal', error: 'game over' });
    expect(enumerateLegal(ticTacToe, s, s.ctx.currentPlayer)).toEqual([]);
  });
  it('detects a draw', () => {
    let s = start();
    for (const cell of [0, 1, 2, 4, 3, 5, 7, 6, 8]) s = play(s, cell);
    expect(s.ctx.gameover).toEqual({ winners: [], reason: 'draw' });
  });
});

describe('enumerateLegal', () => {
  it('returns 9 requests on an empty board', () => {
    const s = start();
    const moves = enumerateLegal(ticTacToe, s, s.ctx.currentPlayer);
    expect(moves).toHaveLength(9);
    expect(moves[0]).toEqual({ move: 'place', payload: { cell: 0 } });
  });
  it('returns nothing for the non-current player', () => {
    const s = start();
    expect(enumerateLegal(ticTacToe, s, other(s))).toEqual([]);
  });
});

describe('rejection kinds', () => {
  it('marks rule rejections as illegal', () => {
    const s = start();
    const bad = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell: 'x' } });
    const unknown = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'nope', payload: {} });
    expect(bad).toMatchObject({ ok: false, kind: 'illegal' });
    expect(unknown).toMatchObject({ ok: false, kind: 'illegal' });
  });
  it('marks engine faults raised inside apply as engine', () => {
    const s = start();
    const forced = {
      ...s,
      ctx: { ...s.ctx, rng: { kind: 'forced' as const, values: [], cursor: 0 } },
    };
    const def = {
      ...ticTacToe,
      moves: {
        place: {
          ...ticTacToe.moves.place,
          apply: (_d: unknown, api: { rng: { int(a: number, b: number): number } }) => {
            api.rng.int(1, 6);
          },
        },
      },
    } as unknown as typeof ticTacToe;
    const r = applyMove(def, forced, forced.ctx.currentPlayer, { move: 'place', payload: { cell: 0 } });
    expect(r).toMatchObject({ ok: false, kind: 'engine' });
    if (!r.ok) expect(r.error).toMatch(/exhausted/);
  });
});

describe('maps', () => {
  const seen: Array<string | undefined> = [];
  const mapped = {
    ...ticTacToe,
    maps: [
      { id: 'pond', name: 'Pond' },
      { id: 'sakura', name: 'Sakura' },
    ],
    setup(a: Parameters<typeof ticTacToe.setup>[0]) {
      seen.push(a.map);
      return ticTacToe.setup(a);
    },
  };
  const make = (map?: string) => createMatch(mapped, { players: ['A', 'B'], seed: 1, map });

  it('defaults to the first map and passes it to setup', () => {
    seen.length = 0;
    expect(make().ctx.map).toBe('pond');
    expect(seen).toEqual(['pond']);
  });
  it('honours an explicit map', () => {
    seen.length = 0;
    expect(make('sakura').ctx.map).toBe('sakura');
    expect(seen).toEqual(['sakura']);
  });
  it('rejects an unknown map', () => {
    expect(() => make('lava')).toThrow(EngineError);
    expect(() => make('lava')).toThrow(/lava/);
  });
  it('rejects a map for a game without maps, and leaves ctx.map absent otherwise', () => {
    expect(() => createMatch(ticTacToe, { players: ['A', 'B'], seed: 1, map: 'pond' })).toThrow(EngineError);
    expect('map' in start().ctx).toBe(false);
  });
});
