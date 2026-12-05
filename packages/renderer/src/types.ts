import type { GameEvent, GameState, MoveRequest } from '@obg/engine';
import type { CameraPreset } from './camera';

export interface GameViewProps<G> {
  view: GameState<G>;
  pending: { events: GameEvent[]; next: GameState<G> } | null;
  canAct: boolean;
  onMove(r: MoveRequest): void;
  onAnimationsDone(): void;
  /** Overrides the game's own camera (rulebook diagrams, tutorial focus). */
  focus?: CameraPreset;
  /** Entity ids to glow (tutorial coaching, rulebook callouts). */
  highlight?: readonly string[];
  /** Quality tier of the canvas this view renders in (also available via `useQuality`). */
  quality?: 'high' | 'lite';
  /** The canvas cannot keep up (effects failed, frame rate collapsed): the host should drop to lite. */
  onQualityDecline?(): void;
}
