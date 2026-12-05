import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createRng, enumerateLegal, type GameState, type MoveDef, type MoveRequest } from '@obg/engine';
import { gemGuild } from '../definition';
import { chooseBotMove } from '../bot';
import type { GemGuildG } from '../state';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const botRng = (seed: number) => createRng({ kind: 'seeded', seed, cursor: 0 });
const moves = gemGuild.moves as Record<string, MoveDef<GemGuildG, unknown>>;

function step(s: GameState<GemGuildG>, move: MoveRequest): GameState<GemGuildG> {
  const r = applyMove(gemGuild, s, s.ctx.currentPlayer, move);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('gem guild bot', () => {
  it('picks a legal move from its own view, and enumerate lists only legal payloads', () => {
    let s = createMatch(gemGuild, { players: names(3), seed: 3 });
    const rng = botRng(11);
    for (let i = 0; i < 80 && !s.ctx.gameover; i++) {
      const p = s.ctx.currentPlayer;
      for (const [name, m] of Object.entries(moves)) {
        for (const payload of m.enumerate(s, p)) expect(m.isLegal!(s, p, payload), `${name} ${JSON.stringify(payload)}`).toBe(true);
      }
      const move = chooseBotMove(gemGuild.playerView!(s, p), p, rng);
      expect(enumerateLegal(gemGuild, s, p)).toContainEqual(move);
      s = step(s, move);
    }
  });

  it('is deterministic for the same seeds', () => {
    const s = createMatch(gemGuild, { players: names(3), seed: 5 });
    const a = chooseBotMove(s, s.ctx.currentPlayer, botRng(9));
    const b = chooseBotMove(s, s.ctx.currentPlayer, botRng(9));
    expect(a).toEqual(b);
  });

  it('buys when it can', () => {
    let s = createMatch(gemGuild, { players: names(2), seed: 8 });
    const rng = botRng(2);
    for (let i = 0; i < 40 && !s.ctx.gameover; i++) {
      const p = s.ctx.currentPlayer;
      const canBuy = enumerateLegal(gemGuild, s, p).some((m) => m.move === 'buy');
      const move = chooseBotMove(s, p, rng);
      if (canBuy) expect(move.move).toBe('buy');
      s = step(s, move);
    }
  });

  it('finishes full games within 300 turns for 30 seeds and 2 to 4 players', () => {
    for (let n = 2; n <= 4; n++) {
      for (let seed = 1; seed <= 30; seed++) {
        let s = createMatch(gemGuild, { players: names(n), seed });
        const rng = botRng(1_000_000 + seed);
        while (!s.ctx.gameover && s.ctx.turn <= 300) {
          const p = s.ctx.currentPlayer;
          s = step(s, chooseBotMove(gemGuild.playerView!(s, p), p, rng));
        }
        expect(s.ctx.gameover, `${n} players, seed ${seed}`).toBeTruthy();
        expect(s.ctx.turn).toBeLessThanOrEqual(300);
      }
    }
  }, 60_000);
});
