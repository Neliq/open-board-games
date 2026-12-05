import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  actorOf,
  applyMove,
  createMatch,
  createTable,
  defineGame,
  enumerateLegal,
  type GameState,
} from '../index';

interface G {
  replies: string[];
  askMoves: string[];
}
const empty = z.object({});
const game = defineGame<G, { ask: { to: string[]; moves?: string[] }; askEnd: { to: string[] }; reply: object; pass: object; bad: object }>({
  id: 'awaiting-test',
  players: { min: 3, max: 3 },
  phases: { main: { moves: ['ask', 'askEnd', 'pass'] } },
  turnOrder: { first: (p) => p[0]!, next: (ctx) => ctx.players[(ctx.players.indexOf(ctx.currentPlayer) + 1) % ctx.players.length]! },
  setup: () => ({ table: createTable(), g: { replies: [], askMoves: [] } }),
  moves: {
    ask: {
      payload: z.object({ to: z.array(z.string()), moves: z.array(z.string()).optional() }),
      enumerate: () => [],
      apply: (_d, api) => api.awaitAnswers(api.payload.to, api.payload.moves ?? ['reply']),
    },
    askEnd: {
      payload: z.object({ to: z.array(z.string()) }),
      enumerate: () => [],
      apply: (_d, api) => {
        api.awaitAnswers(api.payload.to, ['reply']);
        api.endTurn();
      },
    },
    reply: {
      payload: empty,
      enumerate: () => [{}],
      apply: (d, api) => {
        d.g.replies.push(api.player);
      },
    },
    pass: { payload: empty, enumerate: () => [{}], apply: (_d, api) => api.endTurn() },
    bad: { payload: empty, enumerate: () => [{}], apply: (_d, api) => api.endTurn() },
  },
});

const start = (): GameState<G> => createMatch(game, { players: ['a', 'b', 'c'], seed: 1 });
function must(s: GameState<G>, p: string, move: string, payload: unknown = {}): GameState<G> {
  const r = applyMove(game, s, p, { move, payload });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('awaiting answers', () => {
  it('after ask, only the first awaited player may act, and only awaited moves', () => {
    const s = must(start(), 'a', 'ask', { to: ['b', 'c'] });
    expect(actorOf(s.ctx)).toBe('b');
    expect(applyMove(game, s, 'a', { move: 'pass', payload: {} })).toMatchObject({ ok: false, error: 'not your turn' });
    expect(applyMove(game, s, 'c', { move: 'reply', payload: {} })).toMatchObject({ ok: false, error: 'not your turn' });
    expect(enumerateLegal(game, s, 'b')).toEqual([{ move: 'reply', payload: {} }]);
    expect(enumerateLegal(game, s, 'a')).toEqual([]);
    expect(applyMove(game, s, 'b', { move: 'pass', payload: {} })).toMatchObject({ ok: false, kind: 'illegal' });
  });
  it('answers pop the queue in order, then the active player acts again', () => {
    let s = must(start(), 'a', 'ask', { to: ['b', 'c'] });
    s = must(s, 'b', 'reply');
    expect(actorOf(s.ctx)).toBe('c');
    s = must(s, 'c', 'reply');
    expect(s.ctx.awaiting).toBeUndefined();
    expect(actorOf(s.ctx)).toBe('a');
    expect(s.g.replies).toEqual(['b', 'c']);
    expect(s.ctx.turn).toBe(1);
  });
  it('awaitAnswers with no players changes nothing', () => {
    const s = must(start(), 'a', 'ask', { to: [] });
    expect(s.ctx.awaiting).toBeUndefined();
  });
  it('awaitAnswers rejects the current player and duplicates', () => {
    expect(applyMove(game, start(), 'a', { move: 'ask', payload: { to: ['a'] } })).toMatchObject({ ok: false, kind: 'engine' });
    expect(applyMove(game, start(), 'a', { move: 'ask', payload: { to: ['b', 'b'] } })).toMatchObject({ ok: false, kind: 'engine' });
  });
  it('an awaited move may not end the turn', () => {
    const s = must(start(), 'a', 'ask', { to: ['b'], moves: ['bad'] });
    expect(applyMove(game, s, 'b', { move: 'bad', payload: {} })).toMatchObject({ ok: false, kind: 'engine' });
  });
  it('awaited moves are allowed even if the phase does not list them', () => {
    const s = must(start(), 'a', 'ask', { to: ['b'] });
    expect(game.phases!.main!.moves).not.toContain('reply');
    expect(applyMove(game, s, 'b', { move: 'reply', payload: {} }).ok).toBe(true);
  });
  it('a move that awaits answers and ends the turn is an engine error', () => {
    expect(applyMove(game, start(), 'a', { move: 'askEnd', payload: { to: ['b'] } })).toMatchObject({ ok: false, kind: 'engine' });
    expect(applyMove(game, start(), 'a', { move: 'askEnd', payload: { to: [] } }).ok).toBe(true);
  });
  it('awaitAnswers rejects an empty or unknown moves list', () => {
    expect(applyMove(game, start(), 'a', { move: 'ask', payload: { to: ['b'], moves: [] } })).toMatchObject({ ok: false, kind: 'engine' });
    expect(applyMove(game, start(), 'a', { move: 'ask', payload: { to: ['b'], moves: ['nope'] } })).toMatchObject({ ok: false, kind: 'engine' });
  });
});
