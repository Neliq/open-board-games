import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { AnimationClockProvider } from './AnimationClock';
import { useAnimationQueue } from './animation/useAnimationQueue';
import type { AnimationQueue } from './animation/queue';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ onQueue }: { onQueue(q: AnimationQueue): void }) {
  onQueue(useAnimationQueue());
  return null;
}

describe('useAnimationQueue with a paused AnimationClockProvider', () => {
  it('leaves a pushed step un-run while paused, and runs it once unpaused', async () => {
    let queue!: AnimationQueue;
    const run = vi.fn();
    const done = vi.fn();
    const tree = (paused: boolean) => (
      <AnimationClockProvider value={{ paused, timeScale: 1 }}>
        <Probe onQueue={(q) => (queue = q)} />
      </AnimationClockProvider>
    );
    const renderer = await ReactThreeTestRenderer.create(tree(true));
    queue.push({ duration: 0.5, run, done });
    await renderer.advanceFrames(10, 0.1);
    expect(done).not.toHaveBeenCalled();
    expect(run.mock.calls.every(([t]) => t === 0)).toBe(true); // held at the start, never advanced
    expect(queue.busy()).toBe(true);

    await renderer.update(tree(false));
    await renderer.advanceFrames(10, 0.1);
    expect(run).toHaveBeenCalledWith(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(queue.busy()).toBe(false);
    await renderer.unmount();
  });
});
