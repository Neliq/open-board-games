import type { PlayerId } from '@obg/engine';
import type { NodeId } from '@obg/components/boards/graph';

export const FROG_COLORS = ['green', 'blue', 'yellow', 'red', 'purple'] as const;
export type FrogColor = (typeof FROG_COLORS)[number];

export const DIE_FACES = [1, 1, 2, 2, 3, -1] as const;
export const BACK = -1;
export const SINK_ON_LANDING = 2;
export const REROLL_WHEN_POOL_SIZE = 2;

export const ids = {
  frog: (c: FrogColor) => `frog:${c}`,
  die: (c: FrogColor) => `die:${c}`,
  role: (c: FrogColor) => `role:${c}`,
  pad: (n: NodeId) => `pad:${n}`,
  secret: (p: PlayerId) => `secret:${p}`,
  BANK: 'bank',
  POOL: 'pool',
  USED: 'used',
  UNUSED_ROLES: 'roles:unused',
};
