export interface AnimationClock {
  paused: boolean;
  timeScale: number;
}

export const DEFAULT_CLOCK: AnimationClock = { paused: false, timeScale: 1 };

/** The animation delta (seconds) after applying the clock: 0 while paused, else scaled. */
export function clockedDelta(c: AnimationClock, dt: number): number {
  return c.paused ? 0 : dt * c.timeScale;
}
