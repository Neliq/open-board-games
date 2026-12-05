import { useEffect, useState, type ReactNode } from 'react';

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
