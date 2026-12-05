import type { GameManifest } from '@obg/engine';
import { LILY_LEAP_MAPS } from './board';

export const lilyLeapManifest: GameManifest = {
  id: 'lily-leap',
  name: 'Lily Leap',
  tagline: 'Race, stack and bluff your frog across a sinking lily river.',
  players: { min: 2, max: 5 },
  minutes: 15,
  accent: '#3f9d5a',
  maps: LILY_LEAP_MAPS,
};
