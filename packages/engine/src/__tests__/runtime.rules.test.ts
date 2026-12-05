import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  applyMove,
  createMatch,
  createTable,
  defineGame,
  enumerateLegal,
  EngineError,
  type GameState,
} from '../index.js';
import { ticTacToe, type TttG } from './tictactoe.fixture.js';

describe('rejections leave input untouched', () => {
  it('occupied cell, wrong player, bad payload', () => {
    let s: GameState<TttG> = createMatch(ticTacToe, { players: ['A', 'B'], seed: 1 });
    const first = applyMove(ticTacToe, s, s.ctx.currentPlayer, { move: 'place', payload: { cell: 0 } });
    if (!first.ok) throw new Error(first.error);
    s = first.state;
    const snap = JSON.parse(JSON.stringify(s)) as GameState<TttG>;
    const { ctx, table } = s;
    const p = s.ctx.currentPlayer;
    const wrong = p === 'A' ? 'B' : 'A';
    const rs = [
      applyMove(ticTacToe, s, p, { move: 'place', payload: { cell: 0 } }),
      applyMove(ticTacToe, s, wrong, { move: 'place', payload: { cell: 5 } }),
      applyMove(ticTacToe, s, p, { move: 'place', payload: { cell: 'x' } }),
    ];
    for (const r of rs) expect(r.ok).toBe(false);
    expect(s).toEqual(snap);
    expect(s.ctx).toBe(ctx);
    expect(s.table).toBe(table);
  });
});

interface TG {
  n: number;
}
type TM = {
  roll: object;
  boom: object;
  quit: object;
  go: object;
  bad: object;
  ping: object;
  strict: object;
};
const noop = { payload: z.object({}), enumerate: () => [{}] };
const testDef = defineGame<TG, TM>({
  id: 'test',
  players: { min: 2, max: 2 },
  setup: () => ({ table: createTable(), g: { n: 0 } }),
  phases: { a: { moves: ['roll', 'boom', 'quit', 'go', 'bad', 'strict'] }, b: { moves: ['ping'] } },
  moves: {
    roll: {
      ...noop,
      apply(d, api) {
        d.g.n = api.rng.int(1, 1000);
      },
    },
    boom: {
      ...noop,
      apply(d) {
        d.g.n = 99;
        throw new EngineError('kaboom');
      },
    },
    quit: {
      ...noop,
      apply(_d, api) {
        api.emit({ type: 'Quit' });
        api.endGame({ winners: [api.player] });
        api.endTurn();
      },
    },
    go: {
      ...noop,
      apply(_d, api) {
        api.setPhase('b');
      },
    },
    bad: {
      ...noop,
      apply(_d, api) {
        api.setPhase('zzz');
      },
    },
    ping: { ...noop, apply() {} },
    strict: {
      ...noop,
      isLegal() {
        throw new EngineError('nope');
      },
      apply() {},
    },
  },
});
const tstart = (): GameState<TG> => createMatch(testDef, { players: ['A', 'B'], seed: 3 });
const tp = (s: GameState<TG>): string => s.ctx.currentPlayer;

describe('rng persistence', () => {
  it('draws in apply advance ctx.rng in the returned state only', () => {
    const s = tstart();
    const c0 = (s.ctx.rng as { cursor: number }).cursor;
    const r = applyMove(testDef, s, tp(s), { move: 'roll', payload: {} });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((r.state.ctx.rng as { cursor: number }).cursor).toBe(c0 + 1);
    expect((s.ctx.rng as { cursor: number }).cursor).toBe(c0);
    expect(s.g.n).toBe(0);
  });
});

describe('error handling', () => {
  it('EngineError from isLegal becomes ok:false', () => {
    const s = tstart();
    expect(applyMove(testDef, s, tp(s), { move: 'strict', payload: {} })).toEqual({
      ok: false,
      kind: 'illegal',
      error: 'nope',
    });
  });
  it('EngineError from apply becomes ok:false, input untouched', () => {
    const s = tstart();
    expect(applyMove(testDef, s, tp(s), { move: 'boom', payload: {} })).toEqual({
      ok: false,
      kind: 'engine',
      error: 'kaboom',
    });
    expect(s.g.n).toBe(0);
  });
});

describe('non-EngineError propagation', () => {
  const withMove = (patch: Partial<(typeof testDef.moves)['ping']>) =>
    defineGame<TG, TM>({
      ...testDef,
      phases: undefined,
      moves: { ...testDef.moves, ping: { ...testDef.moves.ping, ...patch } },
    });
  it('plain Error from isLegal propagates out of applyMove', () => {
    const d = withMove({
      isLegal() {
        throw new Error('bug');
      },
    });
    const s = createMatch(d, { players: ['A', 'B'], seed: 3 });
    expect(() => applyMove(d, s, tp(s), { move: 'ping', payload: {} })).toThrow('bug');
  });
  it('plain Error from apply propagates out of applyMove', () => {
    const d = withMove({
      apply() {
        throw new Error('bug');
      },
    });
    const s = createMatch(d, { players: ['A', 'B'], seed: 3 });
    expect(() => applyMove(d, s, tp(s), { move: 'ping', payload: {} })).toThrow('bug');
  });
  it('error from enumerate propagates out of enumerateLegal', () => {
    const d = withMove({
      enumerate() {
        throw new Error('enum bug');
      },
    });
    const s = createMatch(d, { players: ['A', 'B'], seed: 3 });
    expect(() => enumerateLegal(d, s, tp(s))).toThrow('enum bug');
  });
});

describe('phases', () => {
  it('starts in the first phase and gates moves', () => {
    const s = tstart();
    expect(s.ctx.phase).toBe('a');
    expect(applyMove(testDef, s, tp(s), { move: 'ping', payload: {} }).ok).toBe(false);
  });
  it('startPhase overrides the default', () => {
    const d = { ...testDef, startPhase: 'b' };
    const s = createMatch(d, { players: ['A', 'B'], seed: 3 });
    expect(s.ctx.phase).toBe('b');
    expect(applyMove(d, s, tp(s), { move: 'ping', payload: {} }).ok).toBe(true);
    expect(enumerateLegal(d, s, tp(s))).toEqual([{ move: 'ping', payload: {} }]);
  });
  it('setPhase switches the allowed moves', () => {
    const s = tstart();
    const r = applyMove(testDef, s, tp(s), { move: 'go', payload: {} });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.ctx.phase).toBe('b');
    expect(applyMove(testDef, r.state, tp(r.state), { move: 'ping', payload: {} }).ok).toBe(true);
    expect(applyMove(testDef, r.state, tp(r.state), { move: 'roll', payload: {} }).ok).toBe(false);
  });
  it('unknown phase is rejected', () => {
    const s = tstart();
    expect(applyMove(testDef, s, tp(s), { move: 'bad', payload: {} }).ok).toBe(false);
    expect(s.ctx.phase).toBe('a');
  });
});

describe('endGame via api', () => {
  it('ends the game without TurnEnded', () => {
    const s = tstart();
    const r = applyMove(testDef, s, tp(s), { move: 'quit', payload: {} });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.ctx.gameover).toEqual({ winners: [tp(s)] });
    expect(r.events.map((e) => e.type)).toEqual(['Quit']);
    expect(r.state.ctx.currentPlayer).toBe(tp(s));
    expect(r.state.ctx.turn).toBe(1);
  });
});
