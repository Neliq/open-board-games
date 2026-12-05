import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScenarioMatch, runScript, type Scenario } from '@obg/engine';
import { arrange, lilyLeap, lilyLeapScenarios, type LilyLeapG } from '@obg/lily-leap';
import { LOOP_TIMING, useScriptLoop } from '../useScriptLoop';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const scenario = lilyLeapScenarios['carry-stack'];
const setup = (paused = false) =>
  renderHook(({ paused }) => useScriptLoop({ def: lilyLeap, scenario, paused }), { initialProps: { paused } });
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

/** Spectator views by committed-step count, computed independently of the hook. */
function views() {
  const states = [createScenarioMatch(lilyLeap, scenario), ...runScript(lilyLeap, scenario).map((s) => s.state)];
  return states.map((s) => lilyLeap.playerView!(s, 'spectator'));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useScriptLoop', () => {
  it('shows the initial view, offers step 0 after startMs, commits it, then loops', () => {
    const r = setup();
    const [initial, after] = views();
    expect(r.result.current.view).toEqual(initial);
    expect(r.result.current.pending).toBeNull();
    advance(LOOP_TIMING.startMs - 1);
    expect(r.result.current.pending).toBeNull();
    advance(1);
    expect(r.result.current.pending?.events.map((e) => e.type)).toContain('GroupMoved');
    expect(r.result.current.pending?.next).toEqual(after);
    expect(r.result.current.view).toEqual(initial);
    act(() => r.result.current.onAnimationsDone());
    expect(r.result.current.pending).toBeNull();
    expect(r.result.current.view).toEqual(after);
    // last step committed: after endMs it returns to the initial state and loops
    advance(LOOP_TIMING.endMs - 1);
    expect(r.result.current.view).toEqual(after);
    advance(1);
    expect(r.result.current.view).toEqual(initial);
    expect(r.result.current.pending).toBeNull();
    advance(LOOP_TIMING.startMs);
    expect(r.result.current.pending).not.toBeNull();
  });

  it('waits gapMs between steps of a multi-step script', () => {
    const two: Scenario<LilyLeapG> = {
      ...scenario,
      id: 'two-steps',
      setup: (d) => arrange(d, { roles: { p0: 'green', p1: 'red' }, current: 'p0', dice: { blue: 1, green: 1 } }),
      script: [
        { player: 'p0', move: 'takeDie', payload: { color: 'blue', path: ['a1'] } },
        { player: 'p1', move: 'takeDie', payload: { color: 'green', path: ['a1'] } },
      ],
    };
    const r = renderHook(() => useScriptLoop({ def: lilyLeap, scenario: two, paused: false }));
    advance(LOOP_TIMING.startMs);
    act(() => r.result.current.onAnimationsDone());
    expect(r.result.current.pending).toBeNull();
    advance(LOOP_TIMING.gapMs - 1);
    expect(r.result.current.pending).toBeNull();
    advance(1);
    expect(r.result.current.pending).not.toBeNull();
    act(() => r.result.current.onAnimationsDone());
    advance(LOOP_TIMING.gapMs + LOOP_TIMING.endMs); // no step offered after the last one
    expect(r.result.current.pending).toBeNull();
    expect(r.result.current.view).toEqual(
      lilyLeap.playerView!(createScenarioMatch(lilyLeap, two), 'spectator'),
    );
  });

  it('[RF3] runs no timer while paused and resumes after unpausing', () => {
    const r = setup(true);
    advance(10_000);
    expect(r.result.current.pending).toBeNull();
    r.rerender({ paused: false });
    advance(LOOP_TIMING.startMs);
    expect(r.result.current.pending).not.toBeNull();
  });

  it('[RF3] pausing while a step is offered keeps it offered, and the commit still works', () => {
    const r = setup();
    advance(LOOP_TIMING.startMs);
    r.rerender({ paused: true });
    advance(10_000);
    expect(r.result.current.pending).not.toBeNull();
    r.rerender({ paused: false });
    act(() => r.result.current.onAnimationsDone());
    expect(r.result.current.pending).toBeNull();
  });

  it('[RF3] a stale onAnimationsDone while nothing is pending is a no-op', () => {
    const r = setup();
    const done = r.result.current.onAnimationsDone;
    act(() => done()); // nothing offered yet
    advance(LOOP_TIMING.startMs);
    expect(r.result.current.pending).not.toBeNull();
    act(() => done());
    act(() => done()); // a second call after the commit must not skip anything
    expect(r.result.current.view).toEqual(views()[1]);
    advance(LOOP_TIMING.endMs);
    expect(r.result.current.view).toEqual(views()[0]);
  });

  it('[RF5] only ever exposes the spectator view', () => {
    const r = setup();
    const hiddenOnly = (v: ReturnType<typeof views>[number]) =>
      (v.table.zones['secret:p0']?.entities ?? []).every((id) => id.startsWith('hidden:'));
    expect(hiddenOnly(r.result.current.view)).toBe(true);
    advance(LOOP_TIMING.startMs);
    expect(hiddenOnly(r.result.current.pending!.next)).toBe(true);
    act(() => r.result.current.onAnimationsDone());
    expect(hiddenOnly(r.result.current.view)).toBe(true);
  });

  it('shows the static initial state for an empty script', () => {
    const empty = { ...scenario, script: [] };
    const r = renderHook(() => useScriptLoop({ def: lilyLeap, scenario: empty, paused: false }));
    advance(60_000);
    expect(r.result.current.pending).toBeNull();
  });
});
