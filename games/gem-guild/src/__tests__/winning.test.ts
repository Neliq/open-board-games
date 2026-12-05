import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, type GameState, type MoveResult, type PlayerId } from '@obg/engine';
import { gemGuild } from '../definition';
import { prestigeOf } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { GemGuildG } from '../state';

type S = GameState<GemGuildG>;

const table = (a: Arrangement, players: PlayerId[] = ['p0', 'p1']): S =>
  createScenarioMatch<GemGuildG>(gemGuild, { id: 'winning', players, seed: 1, setup: (d) => arrange(d, a) });
const play = (s: S, move: string, payload: unknown) => applyMove(gemGuild, s, s.ctx.currentPlayer, { move, payload });
const ok = (r: MoveResult<GemGuildG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const takeThree = (s: S) => ok(play(s, 'takeGems', { gems: ['white', 'blue', 'green'] }));

describe('last round', () => {
  // 5 + 4 + 2 + 1 + 1 = 13 prestige, with 3 white and 2 blue bonuses.
  const THIRTEEN = ['card:3:15', 'card:3:6', 'card:2:20', 'card:2:1', 'card:1:35'];
  // card:2:17 is worth 2 and costs 3 black + 3 blue: 3 black + 1 blue with those bonuses.
  const nearly = (players: PlayerId[], current: PlayerId, lastRound = false) =>
    table(
      {
        market: { 'market:2:2': 'card:2:17' },
        tableau: { [current]: THIRTEEN },
        tokens: { [current]: { black: 3, blue: 1 } },
        current,
        lastRound,
      },
      players,
    );
  const reach15 = (s: S) => ok(play(s, 'buy', { card: 'card:2:17' }));

  it('starts when a player reaches 15 and ends after the last seat has played', () => {
    const r = reach15(nearly(['p0', 'p1', 'p2'], 'p0'));
    expect(prestigeOf(r.state, 'p0')).toBe(15);
    expect(r.state.g.lastRound).toBe(true);
    expect(r.events).toContainEqual({ type: 'LastRound', player: 'p0' });
    expect(r.state.ctx.gameover).toBeUndefined();
    const r1 = takeThree(r.state);
    expect(r1.events.map((e) => e.type)).toEqual(['GemsTaken', 'TurnEnded']);
    expect(r1.state.ctx.currentPlayer).toBe('p2');
    const r2 = takeThree(r1.state);
    expect(r2.events).toEqual([
      { type: 'GemsTaken', player: 'p2', gems: ['white', 'blue', 'green'] },
      { type: 'GameWon', winners: ['p0'], reason: 'points' },
    ]);
    expect(r2.state.ctx.gameover).toEqual({ winners: ['p0'], reason: 'points' });
    expect(play(r2.state, 'pass', {})).toEqual({ ok: false, kind: 'illegal', error: 'game over' });
  });

  it('lets only the later seats play when a middle seat reaches 15', () => {
    const r = reach15(nearly(['p0', 'p1', 'p2'], 'p1'));
    expect(r.state.ctx.currentPlayer).toBe('p2');
    expect(takeThree(r.state).state.ctx.gameover).toEqual({ winners: ['p1'], reason: 'points' });
  });

  it('ends at once when the last seat reaches 15', () => {
    const r = reach15(nearly(['p0', 'p1'], 'p1'));
    expect(r.events.map((e) => e.type)).toEqual(['CardBought', 'CardDealt', 'LastRound', 'GameWon']);
    expect(r.state.ctx.gameover).toEqual({ winners: ['p1'], reason: 'points' });
  });

  it('is announced only once', () => {
    const r = reach15(nearly(['p0', 'p1', 'p2'], 'p1', true));
    expect(r.events.map((e) => e.type)).not.toContain('LastRound');
    expect(r.state.ctx.currentPlayer).toBe('p2');
  });
});

describe('winner', () => {
  // The last seat plays the final turn of the last round.
  const finalTurn = (tableau: Arrangement['tableau'], visited?: Arrangement['visited']) =>
    takeThree(table({ tableau, visited, lastRound: true, current: 'p1' })).state.ctx.gameover;

  it('is the player with the most prestige, nobles included', () => {
    // p0: 5 + 4 + 4 and a noble = 16; p1: 5 + 5 + 5 = 15.
    expect(
      finalTurn({ p0: ['card:3:15', 'card:3:5', 'card:3:10'], p1: ['card:3:16', 'card:3:17', 'card:3:18'] }, { p0: ['noble:1'] }),
    ).toEqual({ winners: ['p0'], reason: 'points' });
  });

  it('on a tie, is the player with the fewest bought cards', () => {
    // 15 each: p0 in four cards, p1 in three.
    expect(
      finalTurn({ p0: ['card:3:15', 'card:3:5', 'card:3:10', 'card:2:10'], p1: ['card:3:16', 'card:3:17', 'card:3:18'] }),
    ).toEqual({ winners: ['p1'], reason: 'fewest-cards' });
  });

  it('is shared when prestige and cards are both tied', () => {
    expect(
      finalTurn({
        p0: ['card:3:15', 'card:3:5', 'card:3:10', 'card:2:10'],
        p1: ['card:3:16', 'card:3:6', 'card:3:11', 'card:2:11'],
      }),
    ).toEqual({ winners: ['p0', 'p1'], reason: 'shared' });
  });
});
