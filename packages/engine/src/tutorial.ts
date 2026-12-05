import type { GameDefinition } from './game';
import type { Vec3 } from './rulebook';
import { applyMove, type MoveRequest } from './runtime';
import { createScenarioMatch, type Scenario } from './scenario';
import type { PlayerId } from './types';

export interface ScriptedMove {
  player: PlayerId;
  move: string;
  payload: unknown;
}

export interface TutorialStep {
  id: string;
  /** markdown */
  coach: string;
  camera?: { position: Vec3; target: Vec3 };
  /** Entity ids, or `ui:<data-tutorial-id>` for interface elements. */
  highlight?: string[];
  /** The one move accepted (deep-equal, key order ignored). */
  expect?: { move: string; payload: unknown };
  /** Shown when another move is tried. */
  hint?: string;
  /** Played after this step's move or click, before the next step. */
  opponentMoves?: ScriptedMove[];
  continue?: 'click';
}

export interface Tutorial<G> {
  gameId: string;
  title: string;
  learner: PlayerId;
  scenario: Scenario<G>;
  steps: TutorialStep[];
  finish: { title: string; body: string };
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => deepEqual(x, b[i]))
    );
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  const rb = b as Record<string, unknown>;
  const ra = a as Record<string, unknown>;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(rb, k) && deepEqual(ra[k], rb[k]));
}

/** True when `req` is the move `expect` names (payloads deep-equal, key order ignored). */
export function movesMatch(req: MoveRequest, expect: { move: string; payload: unknown }): boolean {
  return req.move === expect.move && deepEqual(req.payload, expect.payload);
}

/**
 * Replays every step headlessly from the scenario and returns human-readable problems;
 * an empty list means the tutorial is playable.
 */
export function validateTutorial<G>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>,
  t: Tutorial<G>,
): string[] {
  const errors: string[] = [];
  let state = createScenarioMatch(def, t.scenario);
  let broken = false;

  for (const step of t.steps) {
    if ((step.expect !== undefined) === (step.continue === 'click')) {
      errors.push(`step ${step.id}: needs exactly one of expect / continue`);
    }
    if (broken) continue;

    if (step.expect) {
      if (state.ctx.currentPlayer !== t.learner) {
        errors.push(`step ${step.id}: not the learner's turn`);
        broken = true;
        continue;
      }
      const r = applyMove(def, state, t.learner, step.expect);
      if (!r.ok) {
        errors.push(`step ${step.id}: expected move rejected: ${r.error}`);
        broken = true;
        continue;
      }
      state = r.state;
    }

    const opp = step.opponentMoves ?? [];
    for (let i = 0; i < opp.length; i++) {
      const m = opp[i]!;
      const r = applyMove(def, state, m.player, { move: m.move, payload: m.payload });
      if (!r.ok) {
        errors.push(`step ${step.id}: opponent move ${i} rejected: ${r.error}`);
        broken = true;
        break;
      }
      state = r.state;
    }
  }
  return errors;
}
