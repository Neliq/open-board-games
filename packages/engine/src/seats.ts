import type { GameState } from './game';
import type { Rng } from './rng';
import type { MoveRequest } from './runtime';
import type { PlayerId } from './types';

export type SeatKind = 'human' | 'bot';

/** One player slot at the table: who sits there and whether a person or a bot plays it. */
export interface Seat {
  id: PlayerId;
  name: string;
  kind: SeatKind;
}

/** Picks a bot seat's move from that seat's own view of the game. */
export type BotFn<G> = (s: GameState<G>, player: PlayerId, rng: Rng) => MoveRequest;
