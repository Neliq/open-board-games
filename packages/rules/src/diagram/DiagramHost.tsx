'use client';

import { View } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useRef, type ReactNode, type RefObject } from 'react';

/**
 * Hosts every `RuleDiagram` below it on ONE WebGL canvas (drei `<View>` + `<View.Port />`).
 *
 * - `mode: 'fixed'` (default, the rules page): the canvas covers the visible viewport, above the
 *   page, with `pointer-events: none` so it never blocks clicks or scrolling. Views follow their
 *   boxes as the page scrolls.
 * - `mode: 'absolute'` (a scrolling panel such as the in-game Sheet): the canvas covers this
 *   host's own box instead of the viewport. Use it when an ancestor has a CSS transform (an
 *   animating dialog), which would make `position: fixed` resolve against that ancestor. Put the
 *   host around the whole scrolling content; it is `position: relative`.
 *
 * DOM events are re-routed to the host element (`eventSource`), so the canvas can stay
 * click-through.
 */
export function DiagramHost(p: { children: ReactNode; className?: string; mode?: 'fixed' | 'absolute' }) {
  const { mode = 'fixed' } = p;
  const container = useRef<HTMLDivElement>(null);
  return (
    <div ref={container} className={p.className} style={{ position: 'relative' }}>
      {p.children}
      <Canvas
        shadows
        dpr={[1, 2]}
        eventSource={container as RefObject<HTMLElement>}
        style={{
          position: mode === 'fixed' ? 'fixed' : 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <View.Port />
      </Canvas>
    </div>
  );
}
