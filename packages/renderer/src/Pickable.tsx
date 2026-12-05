import { useEffect, useState, type ReactNode } from 'react';

/**
 * A click whose pointer travelled further than this (px, pointerdown to click) ended a camera
 * drag, not a pick. R3F fires `onClick` on whatever was under the pointer at pointerdown and
 * release regardless of movement, so an orbit drag over a highlighted pad would commit a move.
 */
export const PICK_MAX_DRAG_PX = 4;

export function Pickable(p: { enabled: boolean; highlighted?: boolean; onPick(): void; children: ReactNode }) {
  const { enabled, highlighted = false, onPick, children } = p;
  const [hovered, setHovered] = useState(false);
  const active = enabled && hovered;

  useEffect(() => {
    if (!active) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [active]);

  return (
    <group
      onClick={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        if ((e.delta ?? 0) > PICK_MAX_DRAG_PX) return;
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
      {enabled && (highlighted || hovered) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.55, 0.7, 32]} />
          <meshBasicMaterial color={hovered ? '#ffffff' : '#ffd54a'} transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}
