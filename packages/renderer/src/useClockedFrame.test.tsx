import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import { AnimationClockProvider } from './AnimationClock';
import { useClockedFrame } from './useClockedFrame';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ onFrame }: { onFrame(time: number): void }) {
  useClockedFrame(onFrame);
  return null;
}

function tracker() {
  const out = { time: 0, calls: 0 };
  return {
    out,
    onFrame: (time: number) => {
      out.time = time;
      out.calls++;
    },
  };
}

describe('useClockedFrame', () => {
  it('accumulates time under the default clock', async () => {
    const { out, onFrame } = tracker();
    const r = await ReactThreeTestRenderer.create(<Probe onFrame={onFrame} />);
    await r.advanceFrames(10, 0.1);
    expect(out.calls).toBeGreaterThan(0);
    expect(out.time).toBeGreaterThan(0.5);
    await r.unmount();
  });
  it('stays at zero while the clock is paused', async () => {
    const { out, onFrame } = tracker();
    const r = await ReactThreeTestRenderer.create(
      <AnimationClockProvider value={{ paused: true, timeScale: 1 }}>
        <Probe onFrame={onFrame} />
      </AnimationClockProvider>,
    );
    await r.advanceFrames(10, 0.1);
    expect(out.calls).toBeGreaterThan(0);
    expect(out.time).toBe(0);
    await r.unmount();
  });
  it('scales with timeScale', async () => {
    const { out, onFrame } = tracker();
    const r = await ReactThreeTestRenderer.create(
      <AnimationClockProvider value={{ paused: false, timeScale: 2 }}>
        <Probe onFrame={onFrame} />
      </AnimationClockProvider>,
    );
    await r.advanceFrames(10, 0.1);
    expect(out.time).toBeGreaterThan(1.5);
    await r.unmount();
  });
});
