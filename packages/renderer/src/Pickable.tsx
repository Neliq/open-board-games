import { useThree } from '@react-three/fiber';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * A click whose pointer travelled further than this (px, pointerdown to click) ended a camera
 * drag, not a pick. R3F fires `onClick` on whatever was under the pointer at pointerdown and
 * release regardless of movement, so an orbit drag over a highlighted pad would commit a move.
 */
export const PICK_MAX_DRAG_PX = 4;
/** Touch and pen contacts wobble more than a mouse, so a finger tap gets a wider allowance. */
export const PICK_MAX_DRAG_PX_TOUCH = 10;

/** The drag allowance (px) for a pointer type; unknown types are treated as a mouse. */
export function pickMaxDrag(pointerType: string | undefined): number {
  return pointerType === 'touch' || pointerType === 'pen' ? PICK_MAX_DRAG_PX_TOUCH : PICK_MAX_DRAG_PX;
}

function setCursor(el: HTMLElement, value: string): void {
  el.style.cursor = value;
}

export function Pickable(p: { enabled: boolean; highlighted?: boolean; onPick(): void; children: ReactNode }) {
  const { enabled, highlighted = false, onPick, children } = p;
  const [hovered, setHovered] = useState(false);
  const active = enabled && hovered;

  // The cursor belongs to this canvas, not the page: several canvases/views may share a document.
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    if (!active) return;
    const el = gl.domElement;
    setCursor(el, 'pointer');
    return () => {
      setCursor(el, '');
    };
  }, [active, gl]);

  return (
    <group
      onClick={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        if ((e.delta ?? 0) > pickMaxDrag((e.nativeEvent as { pointerType?: string } | undefined)?.pointerType)) return;
        onPick();
      }}
      onPointerOver={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {children}
      {(highlighted || (enabled && hovered)) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.55, 0.7, 32]} />
          <meshBasicMaterial color={hovered ? '#ffffff' : '#ffd54a'} transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}
