import type { z } from 'zod';
import type { Rng, RngState } from './rng.js';
import type { PlayerId, Table } from './types.js';

export interface GameEvent {
  type: string;
  [k: string]: unknown;
}
export interface GameOver {
  winners: PlayerId[];
  reason?: string;
}
export interface Ctx {
  players: PlayerId[];
  currentPlayer: PlayerId;
  turn: number;
  phase: string;
  rng: RngState;
  gameover?: GameOver;
}
export interface GameState<G> {
  table: Table;
  g: G;
  ctx: Ctx;
}
export interface MoveApi<P> {
  player: PlayerId;
  payload: P;
  rng: Rng;
  emit(e: GameEvent): void;
  endTurn(): void;
  setPhase(p: string): void;
  endGame(o: GameOver): void;
}
export interface MoveDef<G, P> {
  payload: z.ZodType<P>;
  /** Returns true if legal, otherwise a reason string. */
  isLegal?(s: GameState<G>, player: PlayerId, payload: P): true | string;
  enumerate(s: GameState<G>, player: PlayerId): P[];
  /** `draft` is an Immer draft. */
  apply(draft: GameState<G>, api: MoveApi<P>): void;
}
export interface TurnOrder {
  first(players: PlayerId[], rng: Rng): PlayerId;
  next(ctx: Ctx): PlayerId;
}
export interface GameDefinition<G, M extends Record<string, unknown>> {
  id: string;
  players: { min: number; max: number };
  setup(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: G };
  moves: { [K in keyof M]: MoveDef<G, M[K]> };
  /** Default: a single phase 'main' allowing all moves. */
  phases?: Record<string, { moves: (keyof M)[] }>;
  startPhase?: string;
  /** Default: clockwise. */
  turnOrder?: TurnOrder;
  /** Checked after every move. */
  endIf?(s: GameState<G>): GameOver | undefined;
  playerView?(s: GameState<G>, viewer: PlayerId | 'spectator'): GameState<G>;
}

/** Static catalogue entry describing a game; pure data, usable by generic UI. */
export interface GameManifest {
  id: string;
  name: string;
  tagline: string;
  players: { min: number; max: number };
  minutes: number;
  accent: string;
}

export function defineGame<G, M extends Record<string, unknown>>(
  d: GameDefinition<G, M>,
): GameDefinition<G, M> {
  return d;
}
