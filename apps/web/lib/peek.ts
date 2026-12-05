import type { PlayerId, Seat } from '@obg/engine';

/**
 * Whether the in-game Peek control may be offered. With exactly one human there is no
 * hand-off and nobody else can look at the device, so they may peek at any time (including
 * during bot turns). With two or more humans, only the current human holding the device, i.e.
 * after the hand-off is confirmed (`viewer` is that seat, not `'spectator'`).
 */
export function canPeek(seats: Seat[], viewer: PlayerId | 'spectator', current: PlayerId): boolean {
  const humans = seats.filter((s) => s.kind === 'human');
  if (humans.length === 1) return true;
  return humans.length > 1 && viewer === current;
}
