import { mulberry32 } from '@obg/renderer';

/**
 * Pure, seeded idle-motion curves for the frogs. Everything is a function of (seed, time), so the
 * motion is deterministic, needs no per-frame state, and freezes whenever the clocked time does.
 */

/** Blink slots are 4 s wide; the blink starts 0..2 s into its slot, so starts are 2..6 s apart. */
const BLINK_SLOT = 4;
const BLINK_SPREAD = 2;
const BLINK_LEN = 0.14;

/** Puff slots are 11 s wide; the puff starts 0..3 s into its slot, so starts are 8..14 s apart. */
const PUFF_SLOT = 11;
const PUFF_SPREAD = 3;
const PUFF_LEN = 1.3;

/** Seeded offset of the event in slot `k`, in [0, 1). */
function slotRandom(seed: number, k: number, salt: number): number {
  const rnd = mulberry32((seed ^ Math.imul(k + 1, 0x9e3779b1) ^ salt) >>> 0);
  rnd();
  return rnd();
}

/** Progress in [0, 1) through an event of `len` seconds in a slot of the given width, or -1 if none is running. */
function eventPhase(seed: number, time: number, slot: number, spread: number, len: number, salt: number): number {
  if (time < 0) return -1;
  const k = Math.floor(time / slot);
  const start = k * slot + slotRandom(seed, k, salt) * spread;
  const local = time - start;
  return local >= 0 && local < len ? local / len : -1;
}

/** Eyelid closure in [0, 1]: 0 open, 1 shut. A blink lasts well under 0.15 s, every 2 to 6 s. */
export function blinkAt(seed: number, time: number): number {
  const p = eventPhase(seed, time, BLINK_SLOT, BLINK_SPREAD, BLINK_LEN, 0x1b);
  return p < 0 ? 0 : Math.sin(p * Math.PI);
}

/** Body y-scale in [0.97, 1.03]: a slow breath, with a per-seed rate and phase. */
export function breath(seed: number, time: number): number {
  const rnd = mulberry32(seed);
  const period = 2.6 + rnd() * 1.6;
  const phase = rnd() * Math.PI * 2;
  return 1 + 0.03 * Math.sin((time / period) * Math.PI * 2 + phase);
}

/** Throat puff in [0, 1], a smooth swell every 8 to 14 s. */
export function puffAt(seed: number, time: number): number {
  const p = eventPhase(seed, time, PUFF_SLOT, PUFF_SPREAD, PUFF_LEN, 0x7e);
  if (p < 0) return 0;
  const s = Math.sin(p * Math.PI);
  return s * s;
}
