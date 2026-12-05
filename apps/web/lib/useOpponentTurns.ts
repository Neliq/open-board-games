import { useEffect } from 'react';
import type { TutorialRunner, TutorialState } from '@obg/tutorial';

/** Pause before a scripted opponent plays, so the learner can follow the table. */
export const OPPONENT_DELAY_MS = 700;

/**
 * Plays the tutorial's scripted opponent moves: `OPPONENT_DELAY_MS` after the phase becomes
 * 'opponents' with nothing animating. The timer is cleared on any change, restart and unmount.
 */
export function useOpponentTurns<G>(runner: TutorialRunner<G>, tut: TutorialState, animating: boolean): void {
  const { phase, run } = tut;
  useEffect(() => {
    if (phase !== 'opponents' || animating) return;
    const timer = setTimeout(() => runner.runOpponentTurn(), OPPONENT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [phase, run, animating, runner]);
}
