import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { createAnimationQueue, type AnimationQueue } from './queue';

/** One queue per component instance, advanced every frame. */
export function useAnimationQueue(): AnimationQueue {
  const [queue] = useState(createAnimationQueue);
  useFrame((_, dt) => {
    queue.tick(dt);
  });
  return queue;
}
