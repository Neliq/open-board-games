import { EngineError } from './table.js';

export type RngState =
  | { kind: 'seeded'; seed: number; cursor: number }
  | { kind: 'forced'; values: number[]; cursor: number; label?: string }
  /** Placeholder in player views: carries no seed/cursor and cannot draw. */
  | { kind: 'redacted' };

export interface Rng {
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

/** Pure hash of (seed, cursor) with a murmur3-style finalizer, so adjacent seeds are independent. */
function mix(seed: number, cursor: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(cursor + 1, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h | 0;
}

function mulberry32(a: number): number {
  let t = (a + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Creates an Rng over `state`; advances `state.cursor` in place (pass a draft). */
export function createRng(state: RngState): Rng {
  const int = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
      throw new EngineError(`Invalid RNG range: [${min}, ${max}]`);
    }
    if (state.kind === 'redacted') {
      throw new EngineError('Cannot draw from a redacted RNG (player views are not playable state)');
    }
    if (state.kind === 'seeded') {
      const r = mulberry32(mix(state.seed, state.cursor));
      state.cursor++;
      return min + Math.floor(r * (max - min + 1));
    }
    const label = state.label ? ` (${state.label})` : '';
    if (state.cursor >= state.values.length) {
      throw new EngineError(`Forced RNG exhausted at cursor ${state.cursor}${label}`);
    }
    const v = state.values[state.cursor]!;
    state.cursor++;
    if (!Number.isInteger(v) || v < min || v > max) {
      throw new EngineError(
        `Forced RNG value ${v} outside [${min}, ${max}] at cursor ${state.cursor - 1}${label}`,
      );
    }
    return v;
  };
  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new EngineError('Cannot pick from empty list');
    return items[int(0, items.length - 1)]!;
  };
  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  return { int, pick, shuffle };
}
