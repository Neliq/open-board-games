import { produce } from 'immer';
import type { GameDefinition, GameEvent, GameState } from './game.js';
import { applyMove, createMatch } from './runtime.js';
import { EngineError } from './table.js';
import type { PlayerId } from './types.js';

export interface Scenario<G> {
  id: string;
  players: PlayerId[];
  /** default 0 */
  seed?: number;
  /** Runs after def.setup, before forcing. */
  setup?(draft: GameState<G>): void;
  /** If present, ctx.rng becomes forced after setup. */
  forcedRolls?: number[];
  script?: Array<{ player: PlayerId; move: string; payload: unknown }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDef<G> = GameDefinition<G, any>;

export function createScenarioMatch<G>(def: AnyDef<G>, sc: Scenario<G>): GameState<G> {
  const base = createMatch(def, { players: sc.players, seed: sc.seed ?? 0 });
  return produce(base, (draft) => {
    sc.setup?.(draft as GameState<G>);
    if (sc.forcedRolls) {
      draft.ctx.rng = { kind: 'forced', values: [...sc.forcedRolls], cursor: 0, label: sc.id };
    }
  });
}

export function runScript<G>(
  def: AnyDef<G>,
  sc: Scenario<G>,
): Array<{ state: GameState<G>; events: GameEvent[] }> {
  let state = createScenarioMatch(def, sc);
  const out: Array<{ state: GameState<G>; events: GameEvent[] }> = [];
  (sc.script ?? []).forEach((step, i) => {
    const r = applyMove(def, state, step.player, { move: step.move, payload: step.payload });
    if (!r.ok) {
      throw new EngineError(
        `Scenario ${sc.id}: step ${i} (${step.player} ${step.move}) rejected: ${r.error}`,
      );
    }
    state = r.state;
    out.push({ state: r.state, events: r.events });
  });
  return out;
}
