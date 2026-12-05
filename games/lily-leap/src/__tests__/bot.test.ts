import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createRng, enumerateLegal, type GameState } from '@obg/engine';
import { lilyLeap } from '../definition';
import { LILY_LEAP_MAPS } from '../board';
import { chooseBotMove } from '../bot';
import type { LilyLeapG } from '../state';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const botRng = (seed: number) => createRng({ kind: 'seeded', seed, cursor: 0 });

describe('lily leap bot', () => {
  it('always picks a legal move', () => {
    let s: GameState<LilyLeapG> = createMatch(lilyLeap, { players: names(4), seed: 3 });
    const rng = botRng(11);
    for (let i = 0; i < 40 && !s.ctx.gameover; i++) {
      const p = s.ctx.currentPlayer;
      const move = chooseBotMove(s, p, rng);
      expect(enumerateLegal(lilyLeap, s, p)).toContainEqual(move);
      const r = applyMove(lilyLeap, s, p, move);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  });

  it('is deterministic for the same seeds', () => {
    const s = createMatch(lilyLeap, { players: names(3), seed: 5 });
    const a = chooseBotMove(s, s.ctx.currentPlayer, botRng(9));
    const b = chooseBotMove(s, s.ctx.currentPlayer, botRng(9));
    expect(a).toEqual(b);
  });

  it.each(LILY_LEAP_MAPS.map((m) => m.id))('finishes full bot games on %s within 200 turns for seeds 1..50', (map) => {
    for (let seed = 1; seed <= 50; seed++) {
      const n = 2 + ((seed - 1) % 4);
      let s: GameState<LilyLeapG> = createMatch(lilyLeap, { players: names(n), seed, map });
      const rng = botRng(1_000_000 + seed);
      while (!s.ctx.gameover && s.ctx.turn < 200) {
        const p = s.ctx.currentPlayer;
        const r = applyMove(lilyLeap, s, p, chooseBotMove(s, p, rng));
        if (!r.ok) throw new Error(r.error);
        s = r.state;
      }
      expect(s.ctx.gameover, `seed ${seed}`).toBeTruthy();
    }
  });
});
