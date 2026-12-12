import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createRng, enumerateLegal, type GameState, type MoveDef, type MoveRequest } from '@obg/engine';
import { ids } from '../constants';
import { ironMeridian } from '../definition';
import { chooseBotMove } from '../bot';
import type { IronMeridianG } from '../state';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const botRng = (seed: number) => createRng({ kind: 'seeded', seed, cursor: 0 });
const moves = ironMeridian.moves as Record<string, MoveDef<IronMeridianG, unknown>>;

function step(s: GameState<IronMeridianG>, move: MoveRequest): GameState<IronMeridianG> {
  const r = applyMove(ironMeridian, s, s.ctx.currentPlayer, move);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('iron meridian bot', () => {
  it('picks a legal move from its own view, and enumerate lists only legal payloads', () => {
    let s = createMatch(ironMeridian, { players: names(3), seed: 3 });
    const rng = botRng(11);
    for (let i = 0; i < 120 && !s.ctx.gameover; i++) {
      const p = s.ctx.currentPlayer;
      for (const [name, m] of Object.entries(moves)) {
        for (const payload of m.enumerate(s, p)) expect(m.isLegal?.(s, p, payload) ?? true, `${name} ${JSON.stringify(payload)}`).toBe(true);
      }
      const move = chooseBotMove(ironMeridian.playerView!(s, p), p, rng);
      expect(enumerateLegal(ironMeridian, s, p)).toContainEqual(move);
      s = step(s, move);
    }
  });

  it('is deterministic for the same seeds, and keeps at least two tickets at the start', () => {
    const s = createMatch(ironMeridian, { players: names(3), seed: 5 });
    const a = chooseBotMove(s, 'p0', botRng(9));
    expect(chooseBotMove(s, 'p0', botRng(9))).toEqual(a);
    expect(a.move).toBe('keepTickets');
    expect(step(s, a).table.zones[ids.tickets('p0')]!.entities.length).toBeGreaterThanOrEqual(2);
  });

  it('finishes full games for 10 seeds and 2 to 5 players, laying most of its trains', () => {
    for (let n = 2; n <= 5; n++) {
      for (let seed = 1; seed <= 10; seed++) {
        let s = createMatch(ironMeridian, { players: names(n), seed });
        const rng = botRng(1_000_000 + seed);
        while (!s.ctx.gameover && s.ctx.turn <= 1500) {
          const p = s.ctx.currentPlayer;
          s = step(s, chooseBotMove(ironMeridian.playerView!(s, p), p, rng));
        }
        expect(s.ctx.gameover, `${n} players, seed ${seed}`).toBeTruthy();
        expect(Math.min(...Object.values(s.g.trains))).toBeLessThanOrEqual(2);
      }
    }
  }, 120_000);
});
