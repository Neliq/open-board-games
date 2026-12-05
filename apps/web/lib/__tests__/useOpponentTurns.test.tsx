import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { TutorialRunner, TutorialState } from '@obg/tutorial';
import { OPPONENT_DELAY_MS, useOpponentTurns } from '../useOpponentTurns';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const fake = () => {
  const runOpponentTurn = vi.fn(() => null);
  return { runner: { runOpponentTurn } as unknown as TutorialRunner<unknown>, runOpponentTurn };
};
const st = (phase: TutorialState['phase'], run = 0): TutorialState => ({ stepIndex: 1, phase, hint: null, run });

describe('useOpponentTurns', () => {
  it('plays the opponent after the delay when phase is opponents and nothing animates', () => {
    const { runner, runOpponentTurn } = fake();
    renderHook(() => useOpponentTurns(runner, st('opponents'), false));
    act(() => void vi.advanceTimersByTime(OPPONENT_DELAY_MS - 1));
    expect(runOpponentTurn).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(runOpponentTurn).toHaveBeenCalledTimes(1);
  });

  it('does nothing in other phases or while animating', () => {
    const { runner, runOpponentTurn } = fake();
    renderHook(() => useOpponentTurns(runner, st('move'), false));
    renderHook(() => useOpponentTurns(runner, st('opponents'), true));
    act(() => void vi.advanceTimersByTime(5000));
    expect(runOpponentTurn).not.toHaveBeenCalled();
  });

  it('clears the timer on restart (run changes) and on unmount', () => {
    const { runner, runOpponentTurn } = fake();
    const { rerender, unmount } = renderHook((p: { t: TutorialState }) => useOpponentTurns(runner, p.t, false), {
      initialProps: { t: st('opponents') },
    });
    rerender({ t: st('move', 1) });
    act(() => void vi.advanceTimersByTime(5000));
    expect(runOpponentTurn).not.toHaveBeenCalled();
    rerender({ t: st('opponents', 1) });
    unmount();
    act(() => void vi.advanceTimersByTime(5000));
    expect(runOpponentTurn).not.toHaveBeenCalled();
  });
});
