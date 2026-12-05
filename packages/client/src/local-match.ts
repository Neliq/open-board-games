import {
  actorOf,
  applyMove,
  createMatch,
  createRng,
  redactForViewer,
  type BotFn,
  type GameDefinition,
  type GameEvent,
  type GameState,
  type MoveRequest,
  type MoveResult,
  type PlayerId,
  type RngState,
  type Seat,
} from '@obg/engine';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { needsHandoff } from './handoff';

export interface LocalMatchState<G> {
  /** Full authoritative state (never render this directly). */
  state: GameState<G>;
  /** Move applied by the engine but still being animated. */
  pending: { events: GameEvent[]; next: GameState<G> } | null;
  /** Whose view the UI may render. */
  viewer: PlayerId | 'spectator';
  /** Seat waiting for "tap to continue". */
  handoff: PlayerId | null;
  lastError: string | null;
  seats: Seat[];
}

export interface LocalMatch<G> {
  store: StoreApi<LocalMatchState<G>>;
  view(): GameState<G>;
  viewFor(p: PlayerId): GameState<G>;
  canAct(): boolean;
  submit(req: MoveRequest): MoveResult<G>;
  finishAnimation(): void;
  confirmHandoff(): void;
  runBotTurn(): MoveResult<G> | null;
  restart(seed: number): void;
  /** Back to the start state (`initial`, or the original seeded match); drops any pending batch. */
  reset(): void;
}

const BUSY = { ok: false, kind: 'illegal', error: 'busy' } as const;

export function createLocalMatch<G>(o: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  seats: Seat[];
  seed: number;
  /** Map id for every createMatch (initial, reset, restart); default the game's first map. */
  map?: string;
  bot?: BotFn<G>;
  animate?: boolean;
  /** Start state; replaces createMatch(def, {players, seed, map}). */
  initial?: GameState<G>;
  /** Show hand-off screens between human seats (default true); false = always view as the actor. */
  handoff?: boolean;
}): LocalMatch<G> {
  const { def, seats, bot } = o;
  const animate = o.animate ?? true;
  const handoffs = o.handoff ?? true;
  const players = seats.map((s) => s.id);
  const start = (seed: number) => createMatch(def, { players, seed, map: o.map });
  const seatOf = (p: PlayerId) => seats.find((s) => s.id === p);

  let lastHuman: PlayerId | null = null;
  let botRng: RngState = { kind: 'seeded', seed: o.seed ^ 0x5eed, cursor: 0 };

  const viewOf = (s: GameState<G>, viewer: PlayerId | 'spectator'): GameState<G> =>
    def.playerView ? def.playerView(s, viewer) : redactForViewer(s, viewer);

  /** Viewer/handoff for a freshly committed state; updates `lastHuman`. */
  function turnInfo(s: GameState<G>): Pick<LocalMatchState<G>, 'viewer' | 'handoff'> {
    if (s.ctx.gameover) return { viewer: 'spectator', handoff: null };
    const cur = actorOf(s.ctx);
    if (seatOf(cur)?.kind !== 'human') return { viewer: 'spectator', handoff: null };
    if (!handoffs) {
      lastHuman = cur;
      return { viewer: cur, handoff: null };
    }
    if (needsHandoff(seats, lastHuman, cur)) return { viewer: 'spectator', handoff: cur };
    lastHuman = cur;
    return { viewer: cur, handoff: null };
  }

  const initial = o.initial ?? start(o.seed);
  const store = createStore<LocalMatchState<G>>(() => ({
    state: initial,
    pending: null,
    lastError: null,
    seats,
    ...turnInfo(initial),
  }));

  function commit(next: GameState<G>) {
    store.setState({ state: next, pending: null, lastError: null, ...turnInfo(next) });
  }

  function apply(player: PlayerId, req: MoveRequest): MoveResult<G> {
    const res = applyMove(def, store.getState().state, player, req);
    if (!res.ok) {
      store.setState({ lastError: res.error });
      return res;
    }
    if (animate) store.setState({ pending: { events: res.events, next: res.state }, lastError: null });
    else commit(res.state);
    return res;
  }

  function canAct(): boolean {
    const st = store.getState();
    if (st.pending || st.handoff || st.state.ctx.gameover) return false;
    return seatOf(actorOf(st.state.ctx))?.kind === 'human';
  }

  return {
    store,
    view: () => {
      const st = store.getState();
      return viewOf(st.state, st.viewer);
    },
    viewFor: (p) => viewOf(store.getState().state, p),
    canAct,
    submit(req) {
      if (!canAct()) return BUSY;
      return apply(actorOf(store.getState().state.ctx), req);
    },
    finishAnimation() {
      const { pending } = store.getState();
      if (pending) commit(pending.next);
    },
    confirmHandoff() {
      const { handoff } = store.getState();
      if (!handoff) return;
      lastHuman = handoff;
      store.setState({ viewer: handoff, handoff: null });
    },
    runBotTurn() {
      const st = store.getState();
      if (!bot || st.pending || st.state.ctx.gameover) return null;
      const cur = actorOf(st.state.ctx);
      if (seatOf(cur)?.kind !== 'bot') return null;
      return apply(cur, bot(st.state, cur, createRng(botRng)));
    },
    reset() {
      lastHuman = null;
      botRng = { kind: 'seeded', seed: o.seed ^ 0x5eed, cursor: 0 };
      const first = o.initial ?? start(o.seed);
      store.setState({ state: first, pending: null, lastError: null, ...turnInfo(first) });
    },
    restart(seed) {
      lastHuman = null;
      botRng = { kind: 'seeded', seed: seed ^ 0x5eed, cursor: 0 };
      const next = start(seed);
      store.setState({ state: next, pending: null, lastError: null, ...turnInfo(next) });
    },
  };
}
