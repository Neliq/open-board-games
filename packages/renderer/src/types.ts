import type { ComponentType } from 'react';
import type { BotFn, Seat } from '@obg/client';
import type { GameDefinition, GameEvent, GameManifest, GameState, MoveRequest, PlayerId } from '@obg/engine';

export interface GameViewProps<G> {
  view: GameState<G>;
  pending: { events: GameEvent[]; next: GameState<G> } | null;
  canAct: boolean;
  onMove(r: MoveRequest): void;
  onAnimationsDone(): void;
}

export interface GameClientModule<G> {
  manifest: GameManifest;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  bot?: BotFn<G>;
  Table: ComponentType<GameViewProps<G>>;
  Overlay?: ComponentType<{ view: GameState<G>; seats: Seat[]; peekFor?(p: PlayerId): GameState<G> }>;
}
