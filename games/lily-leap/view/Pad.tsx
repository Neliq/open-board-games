import { createContext, useContext, useRef } from 'react';
import type { Group } from 'three';
import { hexToPixel } from '@obg/components/boards/graph';
import type { PadProps } from '@obg/components/boards/graph/view';
import { useClockedFrame } from '@obg/renderer';
import { BOARD } from '../src';
import { Dock } from './Dock';
import { Lotus } from './Lotus';
import { PadBody } from './PadBody';
import { PadImpactContext } from './padImpact';

/** True while the tutorial coaches the river bank (the dock glows even though it is no destination). */
export const CoachedBankContext = createContext(false);

/**
 * A lily pad on a mossy stepping stone. The bank (`BOARD.start`) is drawn as the plank dock and the
 * goal as the Golden Lotus; both still sit inside the node's pick target. Pads (and the Lotus) dip
 * briefly when a frog lands on them.
 */
export function LilyPad(p: PadProps) {
  const { node, size, cracked, highlight } = p;
  const coached = useContext(CoachedBankContext);
  const impacts = useContext(PadImpactContext);
  const bob = useRef<Group>(null);
  useClockedFrame(() => {
    const g = bob.current;
    if (g) g.position.y = impacts?.offset(node.id) ?? 0;
  });
  if (node.id === BOARD.start) {
    // The dock is modelled in table coordinates; this group sits at the bank node.
    const { x, z } = hexToPixel(node.hex, size);
    return (
      <group position={[-x, 0, -z]}>
        <Dock highlighted={highlight !== undefined || coached} />
      </group>
    );
  }
  return (
    <group ref={bob} name="pad-bob">
      {node.id === BOARD.goal ? (
        <Lotus highlight={highlight} />
      ) : (
        <group scale={[size, 1, size]}>
          <PadBody seed={node.id} highlight={highlight} cracked={cracked} flowers />
        </group>
      )}
    </group>
  );
}
