import { freeze, produce } from 'immer';
import type { Ctx, GameDefinition, GameEvent, GameOver, GameState, MoveApi } from './game';
import { createRng, type RngState } from './rng';
import { EngineError } from './table';
import { turnOrder } from './turn-order';
import type { PlayerId } from './types';

export type MoveRequest = { move: string; payload: unknown };
export type MoveResult<G> =
  | { ok: true; state: GameState<G>; events: GameEvent[] }
  /**
   * `kind: 'illegal'` = the request was rejected by the rules (turn, phase, schema, isLegal);
   * `kind: 'engine'` = an engine fault surfaced while applying (e.g. RNG exhaustion, unknown phase).
   */
  | { ok: false; kind: 'illegal' | 'engine'; error: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDef<G> = GameDefinition<G, any>;

/** The player who must act now: the first awaited player, else the current player. */
export function actorOf(ctx: Ctx): PlayerId {
  return ctx.awaiting?.players[0] ?? ctx.currentPlayer;
}

function orderOf<G>(def: AnyDef<G>) {
  return def.turnOrder ?? turnOrder.clockwise();
}

function initialPhase<G>(def: AnyDef<G>): string {
  return def.startPhase ?? Object.keys(def.phases ?? {})[0] ?? 'main';
}

function allowedMoves<G>(def: AnyDef<G>, ctxOrPhase: Ctx | string): string[] {
  if (typeof ctxOrPhase !== 'string' && ctxOrPhase.awaiting) return ctxOrPhase.awaiting.moves;
  const phase = typeof ctxOrPhase === 'string' ? ctxOrPhase : ctxOrPhase.phase;
  const p = def.phases?.[phase];
  return p ? (p.moves as string[]) : Object.keys(def.moves);
}

export function createMatch<G>(
  def: AnyDef<G>,
  o: { players: PlayerId[]; seed: number; map?: string },
): GameState<G> {
  const { players, seed } = o;
  const map = o.map ?? def.maps?.[0]?.id;
  if (o.map !== undefined && !def.maps?.some((m) => m.id === o.map)) {
    throw new EngineError(
      def.maps?.length
        ? `${def.id} has no map "${o.map}" (maps: ${def.maps.map((m) => m.id).join(', ')})`
        : `${def.id} has no maps, got map "${o.map}"`,
    );
  }
  if (players.length < def.players.min || players.length > def.players.max) {
    throw new EngineError(
      `${def.id} requires ${def.players.min}-${def.players.max} players, got ${players.length}`,
    );
  }
  if (new Set(players).size !== players.length) throw new EngineError('Duplicate player ids');
  const rngState: RngState = { kind: 'seeded', seed, cursor: 0 };
  const rng = createRng(rngState);
  const { table, g } = def.setup({ players: [...players], rng, map });
  const currentPlayer = orderOf(def).first([...players], rng);
  return freeze(
    {
      table,
      g,
      ctx: {
        players: [...players],
        currentPlayer,
        turn: 1,
        phase: initialPhase(def),
        rng: rngState,
        ...(map !== undefined ? { map } : {}),
      },
    },
    true,
  );
}

export function applyMove<G>(
  def: AnyDef<G>,
  s: GameState<G>,
  player: PlayerId,
  req: MoveRequest,
): MoveResult<G> {
  if (s.ctx.gameover) return { ok: false, kind: 'illegal', error: 'game over' };
  if (player !== actorOf(s.ctx)) return { ok: false, kind: 'illegal', error: 'not your turn' };
  const moveDef = Object.hasOwn(def.moves, req.move) ? def.moves[req.move] : undefined;
  if (!moveDef) return { ok: false, kind: 'illegal', error: `unknown move: ${req.move}` };
  if (!allowedMoves(def, s.ctx).includes(req.move)) {
    return {
      ok: false,
      kind: 'illegal',
      error: s.ctx.awaiting
        ? `move ${req.move} not allowed while awaiting answers`
        : `move ${req.move} not allowed in phase ${s.ctx.phase}`,
    };
  }
  const parsed = moveDef.payload.safeParse(req.payload);
  if (!parsed.success) return { ok: false, kind: 'illegal', error: `invalid payload: ${parsed.error.message}` };
  const payload = parsed.data;
  if (moveDef.isLegal) {
    let legal: true | string;
    try {
      legal = moveDef.isLegal(s, player, payload);
    } catch (e) {
      if (e instanceof EngineError) return { ok: false, kind: 'illegal', error: e.message };
      throw e;
    }
    if (legal !== true) return { ok: false, kind: 'illegal', error: legal };
  }

  const events: GameEvent[] = [];
  try {
    const next = produce(s, (draft) => {
      let endTurnRequested = false;
      let gameOver: GameOver | undefined;
      let newPhase: string | undefined;
      let awaitRequest: { players: PlayerId[]; moves: string[] } | undefined;
      const answering = draft.ctx.awaiting !== undefined;
      const api: MoveApi<unknown> = {
        player,
        payload,
        rng: createRng(draft.ctx.rng),
        emit: (e) => {
          events.push(e);
        },
        awaitAnswers: (players, moves) => {
          if (answering) throw new EngineError('cannot await answers while answering');
          if (players.length === 0) return;
          if (moves.length === 0) throw new EngineError('awaitAnswers needs at least one move');
          for (const m of moves) {
            if (!Object.hasOwn(def.moves, m)) throw new EngineError(`unknown awaited move: ${m}`);
          }
          if (new Set(players).size !== players.length) throw new EngineError('duplicate awaited players');
          for (const p of players) {
            if (p === draft.ctx.currentPlayer) throw new EngineError('cannot await the current player');
            if (!draft.ctx.players.includes(p)) throw new EngineError(`unknown awaited player: ${p}`);
          }
          awaitRequest = { players: [...players], moves: [...moves] };
        },
        endTurn: () => {
          if (answering) throw new EngineError('an awaited move cannot end the turn');
          endTurnRequested = true;
        },
        setPhase: (p) => {
          newPhase = p;
        },
        endGame: (go) => {
          gameOver = go;
        },
      };
      moveDef.apply(draft as GameState<G>, api);
      if (draft.ctx.awaiting) {
        draft.ctx.awaiting.players.shift();
        if (draft.ctx.awaiting.players.length === 0) delete draft.ctx.awaiting;
      }
      if (awaitRequest) draft.ctx.awaiting = awaitRequest;
      if (awaitRequest && endTurnRequested) throw new EngineError('a move cannot await answers and end the turn');
      if (newPhase !== undefined) {
        if (def.phases && !Object.hasOwn(def.phases, newPhase)) {
          throw new EngineError(`Unknown phase: ${newPhase}`);
        }
        draft.ctx.phase = newPhase;
      }
      gameOver ??= def.endIf?.(draft as GameState<G>);
      if (gameOver) {
        draft.ctx.gameover = gameOver;
        return;
      }
      if (endTurnRequested) {
        draft.ctx.currentPlayer = orderOf(def).next(draft.ctx);
        draft.ctx.turn++;
        events.push({ type: 'TurnEnded', player });
      }
    });
    return { ok: true, state: next, events };
  } catch (e) {
    if (e instanceof EngineError) return { ok: false, kind: 'engine', error: e.message };
    throw e;
  }
}

export function enumerateLegal<G>(
  def: AnyDef<G>,
  s: GameState<G>,
  player: PlayerId,
): MoveRequest[] {
  if (s.ctx.gameover || player !== actorOf(s.ctx)) return [];
  const out: MoveRequest[] = [];
  for (const name of allowedMoves(def, s.ctx)) {
    const m = def.moves[name];
    if (!m) continue;
    for (const payload of m.enumerate(s, player)) {
      if (!m.isLegal || m.isLegal(s, player, payload) === true) out.push({ move: name, payload });
    }
  }
  return out;
}
