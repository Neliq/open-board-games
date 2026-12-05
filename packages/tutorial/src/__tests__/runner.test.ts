import { describe, expect, it } from 'vitest';
import { createScenarioMatch, validateTutorial } from '@obg/engine';
import { createTutorialRunner, strings, type Tutorial } from '../index';
import { ticTacToe, type TttG } from './tictactoe.fixture';

const place = (cell: number) => ({ move: 'place', payload: { cell } });

const tutorial: Tutorial<TttG> = {
  gameId: 'tictactoe',
  title: 'Tic-tac-toe',
  learner: 'a',
  scenario: {
    id: 'ttt-tutorial',
    players: ['a', 'b'],
    seed: 1,
    setup(d) {
      d.ctx.currentPlayer = 'a';
    },
  },
  steps: [
    { id: 'intro', coach: 'Welcome', continue: 'click' },
    {
      id: 'one',
      coach: 'Take a corner',
      expect: place(0),
      hint: 'Take the top-left corner',
      opponentMoves: [{ player: 'b', ...place(4) }],
    },
    {
      id: 'two',
      coach: 'Take the next one',
      expect: place(1),
      opponentMoves: [{ player: 'b', ...place(8) }],
    },
    { id: 'three', coach: 'Finish the row', expect: place(2), hint: 'Top-right corner' },
  ],
  finish: { title: 'Done', body: 'Nice' },
};

const make = () => createTutorialRunner({ def: ticTacToe, tutorial });
const start = () => createScenarioMatch(ticTacToe, tutorial.scenario);

describe('tutorial fixture', () => {
  it('is valid', () => expect(validateTutorial(ticTacToe, tutorial)).toEqual([]));
});

describe('createTutorialRunner', () => {
  it('starts on the first step, waiting for a click', () => {
    const r = make();
    expect(r.store.getState()).toEqual({ stepIndex: 0, phase: 'click', hint: null, run: 0 });
    expect(r.step()?.id).toBe('intro');
    expect(r.canAct()).toBe(false);
  });

  it('a click step moves on to the next step', () => {
    const r = make();
    r.next();
    expect(r.store.getState()).toMatchObject({ stepIndex: 1, phase: 'move' });
    expect(r.canAct()).toBe(true);
  });

  it('next() is ignored outside click steps', () => {
    const r = make();
    r.next();
    r.next();
    expect(r.store.getState().stepIndex).toBe(1);
  });

  it('[RF1] off-script move: refused with the hint, nothing changes', () => {
    const r = make();
    r.next();
    const before = r.match.store.getState().state;
    const res = r.submit(place(5));
    expect(res).toEqual({ ok: false, kind: 'illegal', error: 'off-script' });
    expect(r.store.getState().hint).toBe('Take the top-left corner');
    expect(r.store.getState().stepIndex).toBe(1);
    expect(r.store.getState().phase).toBe('move');
    expect(r.match.store.getState().state).toBe(before);
    expect(r.match.store.getState().pending).toBeNull();
  });

  it('falls back to the generic hint when the step has none', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    r.onAnimationsDone();
    r.runOpponentTurn();
    r.onAnimationsDone();
    r.submit(place(7));
    expect(r.store.getState().hint).toBe(strings.offScript);
  });

  it('the hint clears when the step is solved', () => {
    const r = make();
    r.next();
    r.submit(place(5));
    expect(r.submit(place(0)).ok).toBe(true);
    expect(r.store.getState().hint).toBeNull();
  });

  it('[RF1] busy: a second submit is refused until animations are done', () => {
    const r = make();
    r.next();
    expect(r.submit(place(0)).ok).toBe(true);
    expect(r.store.getState().phase).toBe('animating');
    expect(r.canAct()).toBe(false);
    expect(r.submit(place(0))).toEqual({ ok: false, kind: 'illegal', error: 'busy' });
    expect(r.store.getState().stepIndex).toBe(1);
    expect(r.store.getState().hint).toBeNull();
  });

  it('[RF1] opponents only play after the animation', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    expect(r.runOpponentTurn()).toBeNull();
    r.onAnimationsDone();
    expect(r.store.getState().phase).toBe('opponents');
    const res = r.runOpponentTurn();
    expect(res?.ok).toBe(true);
    // The scripted move is animating; a second call plays nothing.
    expect(r.runOpponentTurn()).toBeNull();
    r.onAnimationsDone();
    expect(r.store.getState()).toMatchObject({ stepIndex: 2, phase: 'move' });
  });

  it('[RF1] no double advance', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    r.onAnimationsDone();
    const idx = r.store.getState().stepIndex;
    r.onAnimationsDone();
    r.onAnimationsDone();
    expect(r.store.getState().stepIndex).toBe(idx);
    expect(r.store.getState().phase).toBe('opponents');
  });

  it('onAnimationsDone does nothing while nothing is pending', () => {
    const r = make();
    r.onAnimationsDone();
    expect(r.store.getState()).toEqual({ stepIndex: 0, phase: 'click', hint: null, run: 0 });
    r.next();
    r.onAnimationsDone();
    expect(r.store.getState()).toMatchObject({ stepIndex: 1, phase: 'move' });
  });

  it('plays through to done and finishes the game', () => {
    const r = make();
    r.next();
    for (const cell of [0, 1]) {
      expect(r.submit(place(cell)).ok).toBe(true);
      r.onAnimationsDone();
      expect(r.runOpponentTurn()?.ok).toBe(true);
      r.onAnimationsDone();
    }
    expect(r.submit(place(2)).ok).toBe(true);
    r.onAnimationsDone();
    expect(r.store.getState().phase).toBe('done');
    expect(r.step()).toBeUndefined();
    expect(r.match.store.getState().state.ctx.gameover?.winners).toEqual(['a']);
    expect(r.canAct()).toBe(false);
  });

  it('[RF2] restart mid-animation snaps to the scenario start; stale callbacks are ignored', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    expect(r.store.getState().phase).toBe('animating');
    r.restart();
    expect(r.match.store.getState().state).toEqual(start());
    expect(r.match.store.getState().pending).toBeNull();
    expect(r.store.getState()).toEqual({ stepIndex: 0, phase: 'click', hint: null, run: 1 });
    r.onAnimationsDone();
    expect(r.store.getState().stepIndex).toBe(0);
    expect(r.runOpponentTurn()).toBeNull();
    // the restarted run plays normally
    r.next();
    expect(r.submit(place(0)).ok).toBe(true);
  });

  it('[RF2] a stale onAnimationsDone(run) from a cancelled run cannot finish the new run', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    const oldRun = r.store.getState().run;
    r.restart();
    r.next();
    expect(r.submit(place(0)).ok).toBe(true);
    expect(r.store.getState().phase).toBe('animating');
    r.onAnimationsDone(oldRun);
    expect(r.store.getState().phase).toBe('animating');
    expect(r.match.store.getState().pending).not.toBeNull();
    r.onAnimationsDone(r.store.getState().run);
    expect(r.store.getState().phase).toBe('opponents');
    expect(r.match.store.getState().pending).toBeNull();
  });

  it('[RF2] restart mid-opponent-turn drops the queued opponent moves', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    r.onAnimationsDone();
    r.runOpponentTurn();
    r.restart();
    r.next();
    r.submit(place(0));
    r.onAnimationsDone();
    // exactly one scripted move (b: cell 4), not a leftover from the old run
    expect(r.runOpponentTurn()?.ok).toBe(true);
    r.onAnimationsDone();
    expect(r.runOpponentTurn()).toBeNull();
    expect(r.store.getState().stepIndex).toBe(2);
  });

  it('skip ends the tutorial and ignores later callbacks', () => {
    const r = make();
    r.next();
    r.submit(place(0));
    r.skip();
    expect(r.store.getState().phase).toBe('done');
    r.onAnimationsDone();
    expect(r.store.getState().phase).toBe('done');
    expect(r.canAct()).toBe(false);
    expect(r.match.store.getState().pending).toBeNull();
    expect(r.submit(place(1))).toEqual({ ok: false, kind: 'illegal', error: 'busy' });
  });

  it('the learner sits alone, so there is never a hand-off screen', () => {
    const r = make();
    expect(r.match.store.getState().handoff).toBeNull();
    r.next();
    r.submit(place(0));
    r.onAnimationsDone();
    expect(r.match.store.getState().handoff).toBeNull();
    r.runOpponentTurn();
    r.onAnimationsDone();
    expect(r.match.store.getState().handoff).toBeNull();
    expect(r.canAct()).toBe(true);
  });
});
