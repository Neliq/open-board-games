import { useFrame } from '@react-three/fiber';
import { useContext, useState } from 'react';
import { AnimationClockContext } from '../AnimationClock';
import { clockedDelta } from '../clock';
import { createAnimationQueue, type AnimationQueue } from './queue';

/** One queue per component instance, advanced every frame by the (pausable) animation clock. */
export function useAnimationQueue(): AnimationQueue {
  const [queue] = useState(createAnimationQueue);
  const clock = useContext(AnimationClockContext);
  useFrame((_, dt) => {
    queue.tick(clockedDelta(clock, dt));
  });
  return queue;
}
