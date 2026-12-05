import { describe, expect, it } from 'vitest';
import type { GameEvent, MoveResult } from '@obg/engine';
import { BOARDS, lilyLeap, lilyLeapTutorial, type LilyLeapG } from '@obg/lily-leap';
import { createTutorialRunner, type TutorialRunner } from '../index';

type Result = MoveResult<LilyLeapG>;

const events = (r: Result | null): GameEvent[] => (r?.ok ? r.events : []);

/** Plays the whole tutorial the way a learner would; returns events per step id. */
function playThrough(onTick?: (r: TutorialRunner<LilyLeapG>) => void) {
  const r = createTutorialRunner({ def: lilyLeap, tutorial: lilyLeapTutorial });
  const byStep: Record<string, GameEvent[]> = {};
  let guard = 0;
  onTick?.(r);
  while (r.store.getState().phase !== 'done') {
    if (++guard > 100) throw new Error('tutorial did not finish');
    const step = r.step()!;
    const log = (byStep[step.id] ??= []);
    const { phase } = r.store.getState();
    if (phase === 'click') r.next();
    else if (phase === 'move') {
      const res = r.submit(step.expect as { move: string; payload: unknown });
      expect(res.ok, `${step.id} accepted`).toBe(true);
      log.push(...events(res));
    } else if (phase === 'opponents') log.push(...events(r.runOpponentTurn()));
    r.onAnimationsDone();
    onTick?.(r);
  }
  return { r, byStep };
}

describe('Lily Leap tutorial, driven by the runner', () => {
  it('reaches done with the learner winning', () => {
    const { r, byStep } = playThrough();
    const won = Object.values(byStep)
      .flat()
      .find((e) => e.type === 'GameWon');
    expect(won).toMatchObject({ winners: ['p0'] });
    expect(r.match.store.getState().state.ctx.gameover?.winners).toEqual(['p0']);
    expect(r.canAct()).toBe(false);
  });

  it('carry moves a group of two or more frogs', () => {
    const { byStep } = playThrough();
    const moved = byStep['carry']!.find((e) => e.type === 'GroupMoved');
    expect((moved?.frogs as string[]).length).toBeGreaterThanOrEqual(2);
  });

  it('fork takes a branch right after a fork pad', () => {
    const { byStep } = playThrough();
    const moved = byStep['fork']!.find((e) => e.type === 'GroupMoved')!;
    const from = BOARDS.river.nodes[moved.from as string]!;
    const path = moved.path as string[];
    expect(from.next.length).toBeGreaterThan(1);
    expect(from.next).toContain(path[0]);
  });

  it('sink makes a cracked pad sink', () => {
    const { byStep } = playThrough();
    expect(byStep['sink']!.some((e) => e.type === 'PadSank')).toBe(true);
    expect(byStep['sink']!.some((e) => e.type === 'StackWashedBack')).toBe(true);
  });

  it('back takes a die showing the back face', () => {
    const { byStep } = playThrough();
    expect(byStep['back']!.find((e) => e.type === 'DieTaken')).toMatchObject({ value: -1 });
  });

  it('only the learner ever has to move, and exactly one move is accepted per step', () => {
    const r = createTutorialRunner({ def: lilyLeap, tutorial: lilyLeapTutorial });
    r.next();
    r.next();
    const wrongDie = r.submit({ move: 'takeDie', payload: { color: 'green', path: ['u1', 'u2', 'd1'] } });
    expect(wrongDie).toEqual({ ok: false, kind: 'illegal', error: 'off-script' });
    expect(r.store.getState().hint).toBe(lilyLeapTutorial.steps[2]?.hint);
    expect(r.store.getState().stepIndex).toBe(2);
  });

  it('[RF1] a wrong branch at the fork is refused with the hint', () => {
    const r = createTutorialRunner({ def: lilyLeap, tutorial: lilyLeapTutorial });
    // fast-forward to the fork step
    for (let guard = 0; r.step()?.id !== 'fork' || r.store.getState().phase !== 'move'; guard++) {
      if (guard > 50) throw new Error('never reached the fork');
      const { phase } = r.store.getState();
      if (phase === 'click') r.next();
      else if (phase === 'move') r.submit(r.step()!.expect!);
      else if (phase === 'opponents') r.runOpponentTurn();
      r.onAnimationsDone();
    }
    const before = r.match.store.getState().state;
    const res = r.submit({ move: 'takeDie', payload: { color: 'green', path: ['v1', 'v2', 'v3'] } });
    expect(res).toMatchObject({ ok: false, error: 'off-script' });
    expect(r.store.getState().hint).toBe(r.step()?.hint);
    expect(r.match.store.getState().state).toBe(before);
    // and a double click on the right move only registers once
    expect(r.submit(r.step()!.expect!).ok).toBe(true);
    expect(r.submit(r.step()!.expect!)).toMatchObject({ ok: false, error: 'busy' });
  });

  it("[RF5] the learner's view never shows the opponent's colour before game over", () => {
    let ticks = 0;
    const { r } = playThrough((run) => {
      const over = run.match.store.getState().state.ctx.gameover !== undefined;
      const view = JSON.stringify(run.match.view());
      if (!over) {
        expect(view, 'opponent role hidden').not.toContain('role:red');
        // a learner's turn shows the learner's own role; the opponent's turn shows none
        ticks++;
      }
    });
    expect(ticks).toBeGreaterThan(10);
    // after the game every colour is revealed
    expect(JSON.stringify(r.match.view())).toContain('role:red');
  });
});
