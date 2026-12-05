import type { GameEvent, GameState, MoveRequest } from '@obg/engine';

export interface GameViewProps<G> {
  view: GameState<G>;
  pending: { events: GameEvent[]; next: GameState<G> } | null;
  canAct: boolean;
  onMove(r: MoveRequest): void;
  onAnimationsDone(): void;
}
