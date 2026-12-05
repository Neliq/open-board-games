'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createScenarioMatch,
  runScript,
  type GameDefinition,
  type GameEvent,
  type GameState,
  type Scenario,
} from '@obg/engine';

/** Pauses (ms) of a looping diagram: before the first step, between steps, after the last. */
export const LOOP_TIMING = { startMs: 700, gapMs: 400, endMs: 1600 } as const;

export interface ScriptLoop<G> {
  /** The committed state, as the spectator sees it. */
  view: GameState<G>;
  /** The step on offer, to be animated; `null` between steps. */
  pending: { events: GameEvent[]; next: GameState<G> } | null;
  /** Commit the offered step. A no-op when nothing is on offer. */
  onAnimationsDone(): void;
}

interface Cursor {
  /** Number of committed steps (0 = initial state). */
  k: number;
  /** Whether step `k` is currently on offer. */
  offered: boolean;
}

const START: Cursor = { k: 0, offered: false };

/**
 * Replays a scenario through the real engine as an endless loop. Every state it hands out passes
 * through `def.playerView(…, 'spectator')`, so a diagram can never show a seat's secret.
 */
export function useScriptLoop<G>(o: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  scenario: Scenario<G>;
  paused: boolean;
}): ScriptLoop<G> {
  const { def, scenario, paused } = o;
  const script = useMemo(() => {
    const spectate = (s: GameState<G>) => (def.playerView ? def.playerView(s, 'spectator') : s);
    const steps = runScript(def, scenario);
    return {
      views: [spectate(createScenarioMatch(def, scenario)), ...steps.map((s) => spectate(s.state))],
      events: steps.map((s) => s.events),
    };
  }, [def, scenario]);
  const total = script.events.length;

  const [cursor, setCursor] = useState<{ scenario: Scenario<G>; c: Cursor }>({ scenario, c: START });
  // A different scenario starts over (derived during render, so no frame shows a stale cursor).
  const c = cursor.scenario === scenario ? cursor.c : START;
  if (cursor.scenario !== scenario) setCursor({ scenario, c: START });

  useEffect(() => {
    if (paused || total === 0 || c.offered) return;
    const wait = c.k === 0 ? LOOP_TIMING.startMs : c.k < total ? LOOP_TIMING.gapMs : LOOP_TIMING.endMs;
    const id = setTimeout(() => {
      setCursor((s) =>
        s.scenario !== scenario || s.c.k !== c.k || s.c.offered
          ? s
          : { scenario, c: c.k >= total ? START : { k: c.k, offered: true } },
      );
    }, wait);
    return () => clearTimeout(id);
  }, [paused, total, c.k, c.offered, scenario]);

  const onAnimationsDone = useCallback(() => {
    setCursor((s) => (s.scenario === scenario && s.c.offered ? { scenario, c: { k: s.c.k + 1, offered: false } } : s));
  }, [scenario]);

  const view = script.views[c.k] ?? script.views[0]!;
  // Stable identity per offer, so a Scene that keys an effect on `pending` starts each step once.
  const pending = useMemo(() => {
    const next = script.views[c.k + 1];
    const events = script.events[c.k];
    return c.offered && next && events ? { events, next } : null;
  }, [script, c.k, c.offered]);
  return { view, pending, onAnimationsDone };
}
