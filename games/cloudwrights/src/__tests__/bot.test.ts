import { describe, expect, it } from 'vitest';
import { total } from '@obg/components/resources';
import {
  actorOf,
  applyMove,
  createMatch,
  createRng,
  createScenarioMatch,
  enumerateLegal,
  type GameState,
  type MoveRequest,
  type MoveResult,
} from '@obg/engine';
import { chooseBotMove } from '../bot';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { holdLimit } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import { simulate } from '../scripts/simulate';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const seats = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const botRng = (seed: number) => createRng({ kind: 'seeded', seed, cursor: 0 });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r.state;
};
const table = (a: Arrangement, players = ['p0', 'p1', 'p2']): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'bot',
    players,
    seed: 5,
    setup: (d) => arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a }),
  });

/** A corner touching a core tile with a free neighbour, for a lone camp. */
const CAMP = Object.keys(BOARD.corners).find((c) => BOARD.corners[c]!.hexes.includes('0,0'))!;

describe('bot plays legal moves to a finish', () => {
  // Seeds 1–30 with 2, 3 and 4 seats.
  const games = Array.from({ length: 30 }, (_, i) => ({ seed: i + 1, players: 2 + (i % 3) }));

  it('only ever picks a move enumerateLegal lists', () => {
    for (const { seed, players } of games) {
      let s = createMatch(cloudwrights, { players: seats(players), seed });
      const rng = botRng(seed);
      for (let n = 0; n < 4000 && !s.ctx.gameover; n++) {
        const p = actorOf(s.ctx);
        const m = chooseBotMove(s, p, rng);
        expect(enumerateLegal(cloudwrights, s, p)).toContainEqual(m);
        s = ok(applyMove(cloudwrights, s, p, m));
      }
      expect(s.ctx.gameover).toBeDefined();
    }
  }, 30_000);

  it('wins every game within 600 turns, at 10–22 own turns per player on average', () => {
    let own = 0;
    for (const { seed, players } of games) {
      const r = simulate({ players, seed });
      expect(r.winner, `seed ${seed}, ${players} players`).not.toBeNull();
      expect(r.turns).toBeLessThanOrEqual(600);
      // Turns after the opening placements (2 per seat), per player.
      own += (r.turns - 2 * players) / players;
    }
    const average = own / games.length;
    expect(average).toBeGreaterThanOrEqual(10);
    expect(average).toBeLessThanOrEqual(22);
  }, 30_000);

  it('reports no winner when the turn cap runs out', () => {
    expect(simulate({ players: 3, seed: 1, maxTurns: 10 })).toEqual({ winner: null, turns: 10 });
  });
});

describe('bot answers', () => {
  // p1 owns a camp and saves for a village (2 stone, 2 grain, 1 crystal).
  const offerFrom = (p1: object, give: object, want: object) =>
    ok(
      applyMove(
        cloudwrights,
        table({ hands: { p0: { crystal: 1, timber: 1 }, p1: p1 as never }, buildings: { [CAMP]: { owner: 'p1', kind: 'camp' } } }),
        'p0',
        { move: 'offer', payload: { give, want, to: 'p1' } },
      ),
    );

  it('accepts an offer that makes a village affordable', () => {
    const s = offerFrom({ stone: 2, grain: 2, timber: 1 }, { crystal: 1 }, { timber: 1 });
    expect(chooseBotMove(s, 'p1', botRng(1))).toEqual({ move: 'answer', payload: { accept: true } });
  });

  it('declines an offer that takes its last stone while saving for a village', () => {
    const s = offerFrom({ stone: 1, grain: 2 }, { crystal: 1 }, { stone: 1 });
    expect(chooseBotMove(s, 'p1', botRng(1))).toEqual({ move: 'answer', payload: { accept: false } });
  });

  it('discards exactly the excess, legally, when ending its turn over the limit', () => {
    let s = table({ hands: { p0: { timber: 6, grain: 5, stone: 4 } } });
    const rng = botRng(3);
    let last: MoveRequest | undefined;
    for (let n = 0; n < 50 && s.ctx.currentPlayer === 'p0'; n++) {
      const p = actorOf(s.ctx);
      last = chooseBotMove(s, p, rng);
      expect(enumerateLegal(cloudwrights, s, p)).toContainEqual(last);
      if (last.move === 'endTurn') {
        const before = total(s.g.hands.p0 ?? {});
        s = ok(applyMove(cloudwrights, s, p, last));
        expect(total(s.g.hands.p0 ?? {})).toBe(Math.min(before, holdLimit(s, 'p0')));
        break;
      }
      s = ok(applyMove(cloudwrights, s, p, last));
    }
    expect(last?.move).toBe('endTurn');
    expect((last?.payload as { discard?: object }).discard).toBeDefined();
  });

  it('pays a levy with a legal resource', () => {
    const s = ok(
      applyMove(
        cloudwrights,
        table({ hands: { p1: { timber: 2, crystal: 1 }, p2: { gold: 1 } }, cards: { p0: ['card:levy:0'] } }),
        'p0',
        { move: 'playEvent', payload: { card: 'card:levy:0' } },
      ),
    );
    expect(actorOf(s.ctx)).toBe('p1');
    const m = chooseBotMove(s, 'p1', botRng(2));
    expect(m.move).toBe('levyGive');
    expect(enumerateLegal(cloudwrights, s, 'p1')).toContainEqual(m);
    expect(m).toEqual({ move: 'levyGive', payload: { resource: 'timber' } });
  });
});

describe('bot ignores hidden information', () => {
  it('picks the same move from the full state and from its own view', () => {
    const states: S[] = [];
    // Five states from each of four games, every 13th move from the first rolls on.
    for (const seed of [7, 8, 9, 10]) {
      let s = createMatch(cloudwrights, { players: seats(2 + (seed % 3)), seed });
      const rng = botRng(seed);
      for (let n = 1, taken = 0; !s.ctx.gameover && taken < 5; n++) {
        const p = actorOf(s.ctx);
        if (n % 13 === 0 && s.ctx.phase !== 'setup') {
          states.push(s);
          taken++;
        }
        s = ok(applyMove(cloudwrights, s, p, chooseBotMove(s, p, rng)));
      }
    }
    expect(states).toHaveLength(20);
    for (const [i, s] of states.entries()) {
      const p = actorOf(s.ctx);
      const view = cloudwrights.playerView!(s, p);
      expect(chooseBotMove(view, p, botRng(i))).toEqual(chooseBotMove(s, p, botRng(i)));
    }
  });
});
