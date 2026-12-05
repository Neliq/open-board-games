'use client';

import { View } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Component, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/** Renders nothing if its subtree throws (e.g. WebGL context creation fails). */
class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

let probed: boolean | undefined;

/** Test hook: forget the cached WebGL probe result. */
export function __resetWebglProbe(): void {
  probed = undefined;
}

/**
 * Whether a WebGL context can be created. Probed once per page, and the probe context is released
 * straight away: browsers cap live contexts and evict the oldest, which would be the real table.
 */
function webglAvailable(): boolean {
  if (probed !== undefined) return probed;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    probed = Boolean(gl);
    (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    probed ??= false;
  }
  return probed;
}

const CANVAS_STYLE = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
} as const;

/**
 * The canvas of `mode="panel"`: a full-viewport fixed layer portalled to `document.body` (so no
 * transformed ancestor, such as a sliding dialog, can displace it), clipped to the host's box.
 *
 * drei's `<View>` treats the canvas as starting at the viewport origin (it hides views whose
 * left/top exceed the canvas width/height), so a canvas that merely covers a panel would never draw.
 */
function PanelLayer(p: { host: RefObject<HTMLElement | null>; children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let last = '';
    const sync = () => {
      const host = p.host.current;
      const el = layer.current;
      if (host && el) {
        const r = host.getBoundingClientRect();
        const clip = `inset(${Math.max(r.top, 0)}px ${Math.max(window.innerWidth - r.right, 0)}px ${Math.max(window.innerHeight - r.bottom, 0)}px ${Math.max(r.left, 0)}px)`;
        if (clip !== last) {
          last = clip;
          el.style.clipPath = clip;
        }
      }
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [p.host]);
  return createPortal(
    <div
      ref={layer}
      style={{ position: 'fixed', inset: 0, zIndex: 100, pointerEvents: 'none', clipPath: 'inset(0 0 100% 0)' }}
    >
      {p.children}
    </div>,
    document.body,
  );
}

/**
 * Hosts every `RuleDiagram` below it on ONE WebGL canvas (drei `<View>` + `<View.Port />`).
 *
 * - `mode: 'fixed'` (default, the rules page): the canvas covers the visible viewport, above the
 *   page, with `pointer-events: none` so it never blocks clicks or scrolling. Views follow their
 *   boxes as the page scrolls.
 * - `mode: 'panel'` (a scrolling panel such as the in-game Sheet): the same full-viewport canvas,
 *   but portalled to `document.body` and clipped to this host's box. Use it when an ancestor has a
 *   CSS transform (an animating dialog), which would make `position: fixed` resolve against that
 *   ancestor, and when the visible area is smaller than the viewport. Give the host a fixed size
 *   (e.g. `flex-1 min-h-0`) with the scrolling element inside it.
 *
 * DOM events are re-routed to the host element (`eventSource`), so the canvas can stay
 * click-through. Without WebGL the children still render; only the diagrams stay blank.
 */
export function DiagramHost(p: { children: ReactNode; className?: string; mode?: 'fixed' | 'panel' }) {
  const { mode = 'fixed' } = p;
  const container = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState(false);
  useEffect(() => {
    // Browser-only capability probe (kept out of render so SSR/hydration match).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebgl(webglAvailable());
  }, []);
  const canvas = webgl ? (
    <CanvasBoundary>
      <Canvas
        shadows
        dpr={[1, 2]}
        eventSource={container as RefObject<HTMLElement>}
        style={mode === 'fixed' ? { ...CANVAS_STYLE, position: 'fixed', zIndex: 10 } : CANVAS_STYLE}
      >
        <View.Port />
      </Canvas>
    </CanvasBoundary>
  ) : null;
  return (
    <div ref={container} className={p.className} style={{ position: 'relative' }}>
      {p.children}
      {mode === 'panel' ? canvas && <PanelLayer host={container}>{canvas}</PanelLayer> : canvas}
    </div>
  );
}
