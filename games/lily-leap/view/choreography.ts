import { Quaternion, Vector3 } from 'three';
import { mulberry32, type Vec3 } from '@obg/renderer';

/** A sin² window: 0 outside [a, b], rising to 1 in the middle. */
function bump(t: number, a: number, b: number): number {
  if (t <= a || t >= b) return 0;
  const s = Math.sin((Math.PI * (t - a)) / (b - a));
  return s * s;
}

/**
 * Squash and stretch over a hop (t in [0, 1], the step's raw time): a crouch before take-off,
 * a stretch through the top of the arc and a squash on landing. `sx` is the width on both
 * horizontal axes, so `sx * sx * sy` is 1 (volume kept). Exactly at rest at both ends.
 */
export function squash(t: number): { sx: number; sy: number } {
  if (t <= 0 || t >= 1) return { sx: 1, sy: 1 };
  const sy = 1 - 0.16 * bump(t, 0, 0.2) + 0.18 * bump(t, 0.22, 0.72) - 0.17 * bump(t, 0.78, 1);
  return { sx: 1 / Math.sqrt(sy), sy };
}

const Y = new Vector3(0, 1, 0);

/**
 * A hand-keyframed die tumble: a seeded spin about a tilted axis that unwinds onto `target`.
 * Exactly `target` at t = 1 (a new quaternion; `target` is not touched).
 */
export function tumble(t: number, seed: number, target: Quaternion): Quaternion {
  if (t >= 1) return target.clone();
  const rng = mulberry32(seed);
  const axis = new Vector3(rng() - 0.5, 0.35 + rng() * 0.3, rng() - 0.5).normalize();
  const turns = 1.5 + Math.floor(rng() * 2) * 0.5; // 1.5 or 2 turns, so dice differ
  const sign = rng() < 0.5 ? -1 : 1;
  const yaw = (rng() - 0.5) * Math.PI;
  const u = Math.max(0, t);
  const left = Math.pow(1 - u, 3); // ease-out: fast off the tray, settling at the end
  const spin = new Quaternion().setFromAxisAngle(axis, sign * turns * 2 * Math.PI * left);
  const twist = new Quaternion().setFromAxisAngle(Y, yaw * left);
  return twist.multiply(spin).multiply(target);
}

/** Seconds the i-th frog of a moving group (0 = the one that jumps) trails the jumper. */
export function riderDelay(i: number): number {
  return 0.035 * Math.min(Math.max(0, i), 3);
}

/** A rider's tilt (radians) at its own hop time u: a wobble that dies out by landing. */
export function riderWobble(u: number, i: number): number {
  if (u <= 0 || u >= 1 || i === 0) return 0;
  return 0.22 * Math.sin(u * 4 * Math.PI) * (1 - u) * (1 - u);
}

/** A small dip and spring back for a pad landed on, `e` seconds after the impact; 0 when done. */
export const PAD_BOB_SECONDS = 0.45;
export function padBob(e: number): number {
  if (e <= 0 || e >= PAD_BOB_SECONDS) return 0;
  const u = e / PAD_BOB_SECONDS;
  return -0.06 * Math.sin(u * 2 * Math.PI) * (1 - u);
}

export type BurstKind = 'splash' | 'ripple' | 'bubbles' | 'wave' | 'confetti' | 'sparkle';

/** A one-shot particle effect; `to` is where a travelling one (the wave) heads. */
export type Burst = { id: number; kind: BurstKind; at: Vec3; seed: number; to?: Vec3 };

/** How long each burst plays, in clocked seconds. */
export const BURST_SECONDS: Record<BurstKind, number> = {
  splash: 0.6,
  ripple: 0.9,
  bubbles: 0.8,
  wave: 0.6,
  confetti: 2.4,
  sparkle: 1.0,
};
