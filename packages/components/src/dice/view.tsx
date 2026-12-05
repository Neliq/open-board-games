import { useFrame } from '@react-three/fiber';
import { Pickable, type Vec3 } from '@obg/renderer';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Euler, Quaternion, type Group } from 'three';
import { faceLabel, faceUpRotation } from './faces';

const SPIN_SECONDS = 0.6;
const textureCache = new Map<string, CanvasTexture | null>();

/** Lazily drawn face texture; null where no canvas exists (node tests, SSR). */
function faceTexture(label: string, color: string): CanvasTexture | null {
  const key = `${label}|${color}`;
  const hit = textureCache.get(key);
  if (hit !== undefined) return hit;
  let tex: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 84px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 64, 70);
      tex = new CanvasTexture(canvas);
    }
  }
  textureCache.set(key, tex);
  return tex;
}

// BoxGeometry material order is +X,-X,+Y,-Y,+Z,-Z; our face order is +Y,-Y,+X,-X,+Z,-Z.
const MATERIAL_TO_FACE = [2, 3, 0, 1, 4, 5] as const;

export function Die(p: {
  faces: readonly number[];
  faceIndex: number;
  color: string;
  position: Vec3;
  rolling?: boolean;
  highlighted?: boolean;
  onPick?(): void;
  size?: number;
}) {
  const { faces, faceIndex, color, position, rolling = false, highlighted = false, onPick, size = 0.8 } = p;
  const group = useRef<Group>(null);
  const spun = useRef<number | null>(null);
  const target = useMemo(
    () => new Quaternion().setFromEuler(new Euler(...faceUpRotation(faceIndex), 'XYZ')),
    [faceIndex],
  );

  useEffect(() => {
    spun.current = rolling ? 0 : null;
    if (!rolling && group.current) group.current.quaternion.copy(target);
  }, [rolling, target]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (spun.current !== null) {
      spun.current += dt;
      if (spun.current < SPIN_SECONDS) {
        g.rotation.x += dt * 14;
        g.rotation.z += dt * 11;
        return;
      }
    }
    g.quaternion.slerp(target, 1 - Math.exp(-14 * dt));
  });

  return (
    <group position={[position[0], position[1], position[2]]}>
      <Pickable enabled={onPick !== undefined} highlighted={highlighted} onPick={() => onPick?.()}>
        <group ref={group} quaternion={target}>
          <mesh castShadow>
            <boxGeometry args={[size, size, size]} />
            {MATERIAL_TO_FACE.map((faceIdx, m) => {
              const tex = faceTexture(faceLabel(faces[faceIdx] ?? 0), color);
              return (
                <meshStandardMaterial
                  key={m}
                  attach={`material-${m}`}
                  color={tex ? '#ffffff' : color}
                  map={tex}
                />
              );
            })}
          </mesh>
        </group>
      </Pickable>
    </group>
  );
}
