export interface AnimStep {
  /** Seconds, >= 0. */
  duration: number;
  /** `t` in [0, 1]. */
  run(t: number): void;
  done?(): void;
}

export interface AnimationQueue {
  push(...s: AnimStep[]): void;
  tick(dt: number): void;
  busy(): boolean;
  clear(): void;
  onIdle(cb: () => void): () => void;
}

export function createAnimationQueue(): AnimationQueue {
  let steps: AnimStep[] = [];
  let elapsed = 0;
  const idleCbs = new Set<() => void>();

  return {
    push(...s) {
      steps.push(...s);
    },
    tick(dt) {
      if (steps.length === 0) return;
      let remaining = elapsed + Math.max(0, dt);
      while (steps.length > 0) {
        const step = steps[0]!;
        if (step.duration > 0 && remaining < step.duration) {
          elapsed = remaining;
          step.run(remaining / step.duration);
          return;
        }
        remaining -= step.duration;
        steps.shift();
        step.run(1);
        step.done?.();
      }
      elapsed = 0;
      for (const cb of [...idleCbs]) cb();
    },
    busy: () => steps.length > 0,
    clear() {
      steps = [];
      elapsed = 0;
    },
    onIdle(cb) {
      idleCbs.add(cb);
      return () => {
        idleCbs.delete(cb);
      };
    },
  };
}
