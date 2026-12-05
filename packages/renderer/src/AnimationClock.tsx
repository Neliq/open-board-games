'use client';

import { createContext, type ReactNode } from 'react';
import { DEFAULT_CLOCK, type AnimationClock } from './clock';

export const AnimationClockContext = createContext<AnimationClock>(DEFAULT_CLOCK);

/** Pause or scale every `useAnimationQueue` below this provider (e.g. an off-screen diagram). */
export function AnimationClockProvider(p: { value: AnimationClock; children: ReactNode }) {
  return <AnimationClockContext.Provider value={p.value}>{p.children}</AnimationClockContext.Provider>;
}
