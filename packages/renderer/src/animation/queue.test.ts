import { describe, expect, it, vi } from 'vitest';
import { createAnimationQueue } from './queue';

function step(duration: number) {
  const run = vi.fn<(t: number) => void>();
  const done = vi.fn();
  return { duration, run, done };
}

describe('animation queue', () => {
  it('carries leftover dt into the next step', () => {
    const q = createAnimationQueue();
    const s1 = step(0.5);
    const s2 = step(0.5);
    q.push(s1, s2);
    q.tick(0.75);
    expect(s1.run).toHaveBeenLastCalledWith(1);
    expect(s1.done).toHaveBeenCalledTimes(1);
    expect(s2.run).toHaveBeenLastCalledWith(0.5);
    expect(s2.done).not.toHaveBeenCalled();
    expect(q.busy()).toBe(true);
  });

  it('calls done exactly once', () => {
    const q = createAnimationQueue();
    const s = step(0.5);
    q.push(s);
    q.tick(0.5);
    q.tick(0.5);
    q.tick(0.5);
    expect(s.done).toHaveBeenCalledTimes(1);
    expect(q.busy()).toBe(false);
  });

  it('completes zero-duration steps on tick(0)', () => {
    const q = createAnimationQueue();
    const s = step(0);
    q.push(s);
    expect(q.busy()).toBe(true);
    q.tick(0);
    expect(s.run).toHaveBeenLastCalledWith(1);
    expect(s.done).toHaveBeenCalledTimes(1);
    expect(q.busy()).toBe(false);
  });

  it('fires onIdle once per drain', () => {
    const q = createAnimationQueue();
    const idle = vi.fn();
    q.onIdle(idle);
    q.push(step(0.5));
    q.tick(0.25);
    expect(idle).not.toHaveBeenCalled();
    q.tick(0.25);
    expect(idle).toHaveBeenCalledTimes(1);
    q.tick(1);
    expect(idle).toHaveBeenCalledTimes(1);
    q.push(step(0.1));
    q.tick(0.1);
    expect(idle).toHaveBeenCalledTimes(2);
  });

  it('onIdle unsubscribe works', () => {
    const q = createAnimationQueue();
    const idle = vi.fn();
    const off = q.onIdle(idle);
    off();
    q.push(step(0));
    q.tick(0);
    expect(idle).not.toHaveBeenCalled();
  });

  it('clear drops pending steps without done', () => {
    const q = createAnimationQueue();
    const s = step(1);
    q.push(s);
    q.tick(0.5);
    q.clear();
    q.tick(1);
    expect(s.done).not.toHaveBeenCalled();
    expect(q.busy()).toBe(false);
  });

  it('keeps queues independent', () => {
    const a = createAnimationQueue();
    const b = createAnimationQueue();
    const s = step(1);
    a.push(s);
    b.tick(5);
    expect(a.busy()).toBe(true);
    expect(b.busy()).toBe(false);
    expect(s.run).not.toHaveBeenCalled();
  });
});
