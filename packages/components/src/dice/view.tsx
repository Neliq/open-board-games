import { useFrame } from '@react-three/fiber';
import { Pickable, type Vec3 } from '@obg/renderer';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Euler, Quaternion, SRGBColorSpace, type Group } from 'three';
import { faceLabel, faceUpRotation } from './faces';

const SPIN_X = 14;
const SPIN_Z = 11;
/** Exponential approach rate towards the face-up orientation (1/s). */
const SETTLE_RATE = 9;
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
      tex.colorSpace = SRGBColorSpace;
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
  const placed = useRef(false);
  const target = useMemo(
    () => new Quaternion().setFromEuler(new Euler(...faceUpRotation(faceIndex), 'XYZ')),
    [faceIndex],
  );

  // Orientation is not a controlled prop: it is set once on mount, then animated in useFrame
  // (spin while rolling, slerp to the face-up target otherwise) so face changes tween instead of snap.
  useLayoutEffect(() => {
    if (placed.current || !group.current) return;
    group.current.quaternion.copy(target);
    placed.current = true;
  }, [target]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (rolling) {
      g.rotation.x += dt * SPIN_X;
      g.rotation.z += dt * SPIN_Z;
      return;
    }
    if (g.quaternion.angleTo(target) < 1e-4) return;
    g.quaternion.slerp(target, 1 - Math.exp(-SETTLE_RATE * dt));
  });

  return (
    <group position={[position[0], position[1], position[2]]}>
      <Pickable enabled={onPick !== undefined} highlighted={highlighted} onPick={() => onPick?.()}>
        <group ref={group}>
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
