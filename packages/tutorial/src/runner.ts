import { createLocalMatch, type LocalMatch } from '@obg/client';
import {
  createScenarioMatch,
  movesMatch,
  type BotFn,
  type GameDefinition,
  type MoveRequest,
  type MoveResult,
  type ScriptedMove,
  type Seat,
  type Tutorial,
  type TutorialStep,
} from '@obg/engine';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { strings } from './strings.en';

/**
 * - `move`: waiting for the learner's expected move.
 * - `click`: waiting for "Next" on a click step.
 * - `animating`: the learner's move is playing; call `onAnimationsDone` when it ends.
 * - `opponents`: scripted opponent moves are due (`runOpponentTurn`) or playing.
 * - `done`: finished or skipped.
 */
export type TutorialPhase = 'move' | 'click' | 'animating' | 'opponents' | 'done';

export interface TutorialState {
  stepIndex: number;
  phase: TutorialPhase;
  hint: string | null;
  /** Bumped by restart() and skip(); views key their table on it so stale animations are dropped. */
  run: number;
}

export interface TutorialRunner<G> {
  match: LocalMatch<G>;
  store: StoreApi<TutorialState>;
  step(): TutorialStep | undefined;
  /** phase === 'move' && match.canAct() */
  canAct(): boolean;
  submit(req: MoveRequest): MoveResult<G>;
  /** Continue past a 'click' step. */
  next(): void;
  /** `run` is the run the finished animation belonged to; a stale one (before a restart or skip) is ignored. */
  onAnimationsDone(run?: number): void;
  /** Plays the next scripted opponent move (the 'opponents' phase, nothing pending). */
  runOpponentTurn(): MoveResult<G> | null;
  restart(): void;
  skip(): void;
}

const BUSY = { ok: false, kind: 'illegal', error: 'busy' } as const;
const OFF_SCRIPT = { ok: false, kind: 'illegal', error: 'off-script' } as const;

export function createTutorialRunner<G>(o: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  tutorial: Tutorial<G>;
}): TutorialRunner<G> {
  const { def, tutorial } = o;
  const steps = tutorial.steps;

  const seats: Seat[] = tutorial.scenario.players.map((id) => ({
    id,
    name: id,
    kind: id === tutorial.learner ? 'human' : 'bot',
  }));

  /** Opponent moves still to play for the step in progress. */
  let queue: ScriptedMove[] = [];

  const bot: BotFn<G> = (_s, player) => {
    const next = queue.shift();
    if (!next || next.player !== player) {
      throw new Error(`Tutorial ${tutorial.gameId}: no scripted move for ${player}`);
    }
    return { move: next.move, payload: next.payload };
  };

  const match = createLocalMatch<G>({
    def,
    seats,
    seed: tutorial.scenario.seed ?? 0,
    bot,
    animate: true,
    initial: createScenarioMatch(def, tutorial.scenario),
  });

  const phaseFor = (index: number): TutorialPhase => {
    const s = steps[index];
    if (!s) return 'done';
    return s.expect ? 'move' : 'click';
  };

  const store = createStore<TutorialState>(() => ({
    stepIndex: 0,
    phase: phaseFor(0),
    hint: null,
    run: 0,
  }));

  const set = (patch: Partial<TutorialState>) => store.setState(patch);
  const step = () => steps[store.getState().stepIndex];

  /** Moves to the next step, or to 'done' after the last step or at game over. */
  function nextStep() {
    const index = store.getState().stepIndex + 1;
    const over = match.store.getState().state.ctx.gameover !== undefined;
    if (over || index >= steps.length) set({ stepIndex: steps.length, phase: 'done', hint: null });
    else set({ stepIndex: index, phase: phaseFor(index), hint: null });
  }

  /** The step's own move or click is finished: opponents next, else the next step. */
  function afterStep() {
    if (queue.length > 0) set({ phase: 'opponents', hint: null });
    else nextStep();
  }

  return {
    match,
    store,
    step,
    canAct: () => store.getState().phase === 'move' && match.canAct(),
    submit(req) {
      if (store.getState().phase !== 'move') return BUSY;
      const current = step();
      if (!current?.expect || !movesMatch(req, current.expect)) {
        set({ hint: current?.hint ?? strings.offScript });
        return OFF_SCRIPT;
      }
      const res = match.submit(req);
      if (!res.ok) return res;
      queue = [...(current.opponentMoves ?? [])];
      set({ phase: 'animating', hint: null });
      return res;
    },
    next() {
      const current = step();
      if (store.getState().phase !== 'click' || !current) return;
      queue = [...(current.opponentMoves ?? [])];
      afterStep();
    },
    onAnimationsDone(run) {
      const { phase, run: current } = store.getState();
      if (run !== undefined && run !== current) return;
      if (phase !== 'animating' && phase !== 'opponents') return;
      if (!match.store.getState().pending) return;
      match.finishAnimation();
      afterStep();
    },
    runOpponentTurn() {
      if (store.getState().phase !== 'opponents') return null;
      return match.runBotTurn();
    },
    restart() {
      queue = [];
      match.reset();
      set({ stepIndex: 0, phase: phaseFor(0), hint: null, run: store.getState().run + 1 });
    },
    skip() {
      queue = [];
      match.finishAnimation();
      set({ phase: 'done', hint: null, run: store.getState().run + 1 });
    },
  };
}
