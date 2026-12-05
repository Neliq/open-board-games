import type { PlayerId } from '@obg/engine';

export type SeatKind = 'human' | 'bot';
export interface Seat {
  id: PlayerId;
  name: string;
  kind: SeatKind;
}

/**
 * A hand-off screen is needed only when `next` is a human seat, at least two human
 * seats share the device, and `next` is not the human who played last
 * (`lastHuman === null` at game start, so the first human gets one).
 */
export function needsHandoff(seats: Seat[], lastHuman: PlayerId | null, next: PlayerId): boolean {
  const humans = seats.filter((s) => s.kind === 'human');
  if (humans.length < 2) return false;
  if (!humans.some((s) => s.id === next)) return false;
  return next !== lastHuman;
}
