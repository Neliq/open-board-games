import { createContext } from 'react';
import type { NodeId } from '@obg/components/boards/graph';
import { PAD_BOB_SECONDS, padBob } from './choreography';

/**
 * Per-scene record of pads just landed on (node -> clocked impact time), and how bright the
 * Lotus glows during a celebration. Plain mutable state read every frame, so no re-renders:
 * the scene advances `now` on its clock (`tick`), animation steps call `hit` / set `lotusGlow`, and pads
 * read `offset`. `clear` (snap to rest) stops every bob and the glow at once.
 */
export class PadImpacts {
  now = 0;
  /** 0 (plain) to 1 (celebrating). */
  lotusGlow = 0;
  private readonly hits = new Map<NodeId, number>();

  tick(time: number): void {
    this.now = time;
  }

  hit(n: NodeId): void {
    this.hits.set(n, this.now);
  }

  /** How far the pad sits below its rest height right now (0 at rest). */
  offset(n: NodeId): number {
    const at = this.hits.get(n);
    if (at === undefined) return 0;
    const e = this.now - at;
    if (e >= PAD_BOB_SECONDS) {
      this.hits.delete(n);
      return 0;
    }
    return padBob(e);
  }

  clear(): void {
    this.hits.clear();
    this.lotusGlow = 0;
  }
}

/** Null outside a Lily Leap scene (e.g. a lone pad in a test): pads then never bob. */
export const PadImpactContext = createContext<PadImpacts | null>(null);
