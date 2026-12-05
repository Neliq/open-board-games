/**
 * Minimal structural seat shape. Structurally identical to `Seat` from `@obg/engine`, which is
 * assignable to it; defined here so `@obg/ui` need not depend on the engine package (HUD stays presentational).
 */
export interface HudSeat {
  id: string;
  name: string;
  kind: 'human' | 'bot';
}
