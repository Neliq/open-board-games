import type { NodeId } from '@obg/components/boards/graph';
import type { FrogColor } from './constants';

export interface LilyLeapG {
  landings: Record<NodeId, number>;
  sunk: NodeId[];
  lastMover?: FrogColor;
}
