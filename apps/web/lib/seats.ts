import type { Seat, SeatKind } from '@obg/engine';
import { strings } from './strings.en';

export interface SeatConfig {
  name: string;
  kind: SeatKind;
}

/** `n` human seats named "Player 1".."Player n". */
export function defaultSeats(n: number): SeatConfig[] {
  return Array.from({ length: n }, (_, i) => ({ name: strings.setup.defaultName(i + 1), kind: 'human' }));
}

/** Checks the count and names (trimmed, non-empty, unique) and assigns ids `p1..pn`. */
export function validateSeats(
  s: SeatConfig[],
  players: { min: number; max: number },
): { ok: true; seats: Seat[] } | { ok: false; error: string } {
  if (s.length < players.min || s.length > players.max) {
    return { ok: false, error: strings.setup.errorCount(players.min, players.max) };
  }
  const names = s.map((seat) => seat.name.trim());
  if (names.some((n) => n === '')) return { ok: false, error: strings.setup.errorEmptyName };
  if (new Set(names.map((n) => n.toLocaleLowerCase())).size !== names.length) {
    return { ok: false, error: strings.setup.errorDuplicateName };
  }
  return { ok: true, seats: s.map((seat, i) => ({ id: `p${i + 1}`, name: names[i]!, kind: seat.kind })) };
}

/** A random unsigned 32-bit integer. */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

/** The integer in `?seed=`, or a random 32-bit seed when it is missing or not an integer. */
export function parseSeed(q: string | null): number {
  if (q !== null && /^\s*-?\d+\s*$/.test(q)) {
    const n = Number(q);
    if (Number.isSafeInteger(n)) return n;
  }
  return randomSeed();
}
