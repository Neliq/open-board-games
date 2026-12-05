import { useFrame } from '@react-three/fiber';
import { useContext, useRef } from 'react';
import { AnimationClockContext } from './AnimationClock';
import { clockedDelta } from './clock';

/**
 * `useFrame` driven by the animation clock: `dt` is the clocked delta (0 while paused) and `time`
 * the clocked seconds accumulated since mount, so a paused clock freezes everything.
 */
export function useClockedFrame(cb: (time: number, dt: number) => void): void {
  const clock = useContext(AnimationClockContext);
  const time = useRef(0);
  useFrame((_, rawDt) => {
    const dt = clockedDelta(clock, rawDt);
    time.current += dt;
    cb(time.current, dt);
  });
}
