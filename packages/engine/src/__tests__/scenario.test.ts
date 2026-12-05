import { describe, expect, it } from 'vitest';
import { EngineError } from '../index';
import { createScenarioMatch, runScript } from '../scenario';
import { ticTacToe } from './tictactoe.fixture';

describe('scenarios', () => {
  it('forcedRolls makes rng forced, after setup', () => {
    const s = createScenarioMatch(ticTacToe, {
      id: 'f',
      players: ['a', 'b'],
      forcedRolls: [1, 2],
      setup(d) {
        d.g.marks = 5;
      },
    });
    expect(s.ctx.rng).toEqual({ kind: 'forced', values: [1, 2], cursor: 0, label: 'f' });
    expect(s.g.marks).toBe(5);
  });

  it('defaults to seeded rng', () => {
    const s = createScenarioMatch(ticTacToe, { id: 'x', players: ['a', 'b'] });
    expect(s.ctx.rng.kind).toBe('seeded');
  });

  it('runScript returns an entry per step and ends in gameover', () => {
    const first = createScenarioMatch(ticTacToe, { id: 'w', players: ['a', 'b'] }).ctx.currentPlayer;
    const other = first === 'a' ? 'b' : 'a';
    const cells = [0, 3, 1, 4, 2];
    const script = cells.map((cell, i) => ({
      player: i % 2 === 0 ? first : other,
      move: 'place',
      payload: { cell },
    }));
    const out = runScript(ticTacToe, { id: 'w', players: ['a', 'b'], script });
    expect(out).toHaveLength(5);
    expect(out.at(-1)?.state.ctx.gameover?.winners).toEqual([first]);
  });

  it('throws naming step index on illegal step', () => {
    const first = createScenarioMatch(ticTacToe, { id: 'bad', players: ['a', 'b'] }).ctx
      .currentPlayer;
    const other = first === 'a' ? 'b' : 'a';
    const script = [
      { player: first, move: 'place', payload: { cell: 0 } },
      { player: other, move: 'place', payload: { cell: 0 } },
    ];
    const run = () => runScript(ticTacToe, { id: 'bad', players: ['a', 'b'], script });
    expect(run).toThrow(EngineError);
    expect(run).toThrow(/step 1/);
    expect(run).toThrow(/bad/);
    expect(run).toThrow(/cell occupied/);
  });
});

describe('scenario maps', () => {
  it('passes the map through to createMatch', () => {
    const def = { ...ticTacToe, maps: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] };
    expect(createScenarioMatch(def, { id: 'm', players: ['a', 'b'], map: 'b' }).ctx.map).toBe('b');
  });
});
