import { describe, expect, it } from 'vitest';
import { movesMatch, validateTutorial, type Tutorial } from '../tutorial';
import { ticTacToe, type TttG } from './tictactoe.fixture';

// The learner is pinned to 'a', who moves first.
const tutorial = (steps: Tutorial<TttG>['steps']): Tutorial<TttG> => ({
  gameId: 'tictactoe',
  title: 'T',
  learner: 'a',
  scenario: {
    id: 't',
    players: ['a', 'b'],
    seed: 1,
    setup(d) {
      d.ctx.currentPlayer = 'a';
    },
  },
  steps,
  finish: { title: 'Done', body: 'Well played' },
});

describe('movesMatch', () => {
  it('ignores key order, compares deeply', () => {
    expect(
      movesMatch(
        { move: 'm', payload: { a: 1, b: [1, { c: 2, d: 3 }] } },
        { move: 'm', payload: { b: [1, { d: 3, c: 2 }], a: 1 } },
      ),
    ).toBe(true);
  });
  it('rejects a different move, payload or array order', () => {
    expect(movesMatch({ move: 'm', payload: { a: 1 } }, { move: 'n', payload: { a: 1 } })).toBe(false);
    expect(movesMatch({ move: 'm', payload: { a: 1 } }, { move: 'm', payload: { a: 2 } })).toBe(false);
    expect(movesMatch({ move: 'm', payload: [1, 2] }, { move: 'm', payload: [2, 1] })).toBe(false);
  });
});

describe('validateTutorial', () => {
  it('accepts a legal expect with one opponent move', () => {
    const t = tutorial([
      {
        id: 's0',
        coach: 'c',
        expect: { move: 'place', payload: { cell: 0 } },
        hint: 'h',
        opponentMoves: [{ player: 'b', move: 'place', payload: { cell: 4 } }],
      },
      { id: 's1', coach: 'c', expect: { move: 'place', payload: { cell: 1 } }, hint: 'h' },
    ]);
    expect(validateTutorial(ticTacToe, t)).toEqual([]);
  });
  it('reports a rejected expected move', () => {
    const t = tutorial([
      { id: 's1', coach: 'c', expect: { move: 'place', payload: { cell: 99 } }, hint: 'h' },
    ]);
    expect(validateTutorial(ticTacToe, t)[0]).toMatch(/^step s1: expected move rejected: .+/);
  });
  it('reports a rejected opponent move', () => {
    const t = tutorial([
      {
        id: 's0',
        coach: 'c',
        expect: { move: 'place', payload: { cell: 0 } },
        hint: 'h',
        opponentMoves: [{ player: 'b', move: 'place', payload: { cell: 0 } }],
      },
    ]);
    expect(validateTutorial(ticTacToe, t)[0]).toMatch(/^step s0: opponent move 0 rejected: .+/);
  });
  it("reports a step that is not the learner's turn", () => {
    const t = tutorial([
      { id: 's0', coach: 'c', expect: { move: 'place', payload: { cell: 0 } }, hint: 'h' },
      { id: 's1', coach: 'c', expect: { move: 'place', payload: { cell: 1 } }, hint: 'h' },
    ]);
    expect(validateTutorial(ticTacToe, t)).toEqual(["step s1: not the learner's turn"]);
  });
  it('requires exactly one of expect / continue', () => {
    const both = tutorial([
      { id: 'x', coach: 'c', continue: 'click', expect: { move: 'place', payload: { cell: 0 } } },
    ]);
    expect(validateTutorial(ticTacToe, both)).toEqual(['step x: needs exactly one of expect / continue']);
    const neither = tutorial([{ id: 'y', coach: 'c' }]);
    expect(validateTutorial(ticTacToe, neither)).toEqual(['step y: needs exactly one of expect / continue']);
  });
});
