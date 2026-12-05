/**
 * Minimal structural seat shape. Structurally identical to `Seat` from `@obg/client`, which is
 * assignable to it; defined here so `@obg/ui` stays free of a dependency on the client package.
 */
export interface HudSeat {
  id: string;
  name: string;
  kind: 'human' | 'bot';
}
