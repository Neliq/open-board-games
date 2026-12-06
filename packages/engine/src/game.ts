import type { z } from 'zod';
import type { Rng, RngState } from './rng';
import type { PlayerId, Table } from './types';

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
  /** Resolved map id; present only when the game defines `maps`. */
  map?: string;
  gameover?: GameOver;
  /** Other players who must answer, in order, before the active player acts again. */
  awaiting?: { players: PlayerId[]; moves: string[] };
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
  /** Hand the turn to `players` in order; only `moves` are legal for them. Empty list is a no-op. */
  awaitAnswers(players: PlayerId[], moves: string[]): void;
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
/** A selectable board layout; ids are stable, names are for display. */
export interface GameMap {
  id: string;
  name: string;
}
export interface GameDefinition<G, M extends Record<string, unknown>> {
  id: string;
  players: { min: number; max: number };
  /** Selectable maps; the first is the default. */
  maps?: readonly GameMap[];
  /** `map` is the resolved map id, undefined when the game has no maps. */
  setup(a: { players: PlayerId[]; rng: Rng; map?: string }): { table: Table; g: G };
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
  /** Same as `GameDefinition.maps`; the first is the default. */
  maps?: readonly GameMap[];
}

export function defineGame<G, M extends Record<string, unknown>>(
  d: GameDefinition<G, M>,
): GameDefinition<G, M> {
  return d;
}
