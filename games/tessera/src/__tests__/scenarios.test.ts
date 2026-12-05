import { describe, expect, it } from 'vitest';
import { createScenarioMatch, runScript, type GameEvent } from '@obg/engine';
import { tessera } from '../definition';
import { canPlace, isFirstTile, openings, scoreOf, squaresLeft, squaresOf } from '../queries';
import { tesseraScenarios, type TesseraScenarioId } from '../scenarios';

const run = (id: TesseraScenarioId) => runScript(tessera, tesseraScenarios[id]);
const evts = (id: TesseraScenarioId): GameEvent[] => run(id).flatMap((s) => s.events);
const final = (id: TesseraScenarioId) => run(id).at(-1)!.state;
const start = (id: TesseraScenarioId) => createScenarioMatch(tessera, tesseraScenarios[id]);

describe('tessera scenarios', () => {
  it('every scenario builds and its whole script is legal', () => {
    for (const id of Object.keys(tesseraScenarios) as TesseraScenarioId[]) expect(() => run(id), id).not.toThrow();
  });

  it('use the scenario players and at most 3 moves', () => {
    for (const [id, sc] of Object.entries(tesseraScenarios)) {
      expect(sc.players).toEqual(['p0', 'p1']);
      expect(sc.script?.length ?? 0).toBeLessThanOrEqual(3);
      if (id !== 'setup') expect(sc.script?.length ?? 0, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('setup is a bare 14-square court', () => {
    const s = start('setup');
    expect(s.g.size).toBe(14);
    expect(s.g.board.every((o) => o === null)).toBe(true);
  });

  it('first-tiles covers both corners', () => {
    const s = final('first-tiles');
    expect(s.g.board[0]).toBe('p0');
    expect(s.g.board[14 * 14 - 1]).toBe('p1');
  });

  it('corners starts after one tile each and adds a corner-touching T for both', () => {
    const s0 = start('corners');
    expect(isFirstTile(s0.g, 'p0')).toBe(false);
    expect(s0.g.hand.p0).not.toContain('pen-v');
    expect(openings(s0.g, 'p0')).toContainEqual([3, 3]);
    const s = final('corners');
    expect(squaresOf(s.g, 'p0')).toBe(9);
    expect(squaresOf(s.g, 'p1')).toBe(9);
  });

  it('the board squares agree with the trays in the late-game scenarios', () => {
    for (const id of ['blocked', 'end'] as const) {
      const s = start(id);
      for (const p of ['p0', 'p1']) expect(squaresOf(s.g, p), `${id} ${p}`).toBe(89 - squaresLeft(s.g, p));
    }
  });

  it('blocked: the second seat is out and the first plays again', () => {
    // The second seat boxed itself in with its own last tile; it is found out when its turn comes.
    expect(canPlace(start('blocked').g, 'p1')).toBe(false);
    expect(evts('blocked').map((e) => e.type)).toEqual(['TilePlaced', 'PlayerOut', 'TurnEnded']);
    const s = final('blocked');
    expect(s.g.out).toEqual(['p1']);
    expect(s.ctx.currentPlayer).toBe('p0');
  });

  it('end: the last tile goes down and the first seat wins 67 to 57', () => {
    expect(evts('end').map((e) => e.type)).toEqual(['TilePlaced', 'PlayerOut', 'GameWon']);
    const s = final('end');
    expect(s.ctx.gameover).toEqual({ winners: ['p0'], reason: 'points' });
    expect([scoreOf(s.g, 'p0'), scoreOf(s.g, 'p1')]).toEqual([67, 57]);
  });
});
