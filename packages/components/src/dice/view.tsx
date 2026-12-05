import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Pickable, type Vec3 } from '@obg/renderer';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Euler, Quaternion, SRGBColorSpace, type Group } from 'three';
import { faceLabel, faceUpRotation } from './faces';

const SPIN_X = 14;
const SPIN_Z = 11;
/** Exponential approach rate towards the face-up orientation (1/s). */
const SETTLE_RATE = 9;
const TEX = 256;
const textureCache = new Map<string, CanvasTexture | null>();

function newCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

function glyphFont(ctx: CanvasRenderingContext2D) {
  ctx.font = 'bold 205px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}

/**
 * Lazily drawn face texture; null where no canvas exists (node tests, SSR). The numeral is carved:
 * a dark groove outline, a light rim catching the lower edge, a bright numeral and a dark inner
 * shadow along its upper-left edge, so it stays high-contrast on every colour.
 */
function faceTexture(label: string, color: string): CanvasTexture | null {
  const key = `${label}|${color}`;
  const hit = textureCache.get(key);
  if (hit !== undefined) return hit;
  let tex: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const main = newCanvas();
    const layer = newCanvas();
    const shade = newCanvas();
    if (main && layer && shade) {
      const { ctx } = main;
      const cx = TEX / 2;
      const cy = TEX / 2 + 10;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, TEX, TEX);
      glyphFont(ctx);
      // Groove: a dark outline around the glyph, then a light rim on its lower-right edge.
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 14;
      ctx.strokeText(label, cx, cy);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText(label, cx + 5, cy + 5);
      // Numeral with an inner shadow: dark everywhere except the glyph shifted down-right.
      glyphFont(layer.ctx);
      layer.ctx.fillStyle = '#ffffff';
      layer.ctx.fillText(label, cx, cy);
      shade.ctx.fillStyle = 'rgba(0,0,0,0.5)';
      shade.ctx.fillRect(0, 0, TEX, TEX);
      glyphFont(shade.ctx);
      shade.ctx.globalCompositeOperation = 'destination-out';
      shade.ctx.fillStyle = '#000000';
      shade.ctx.fillText(label, cx + 7, cy + 7);
      layer.ctx.globalCompositeOperation = 'source-atop';
      layer.ctx.drawImage(shade.canvas, 0, 0);
      ctx.drawImage(layer.canvas, 0, 0);
      tex = new CanvasTexture(main.canvas);
      tex.colorSpace = SRGBColorSpace;
      tex.anisotropy = 4;
    }
  }
  textureCache.set(key, tex);
  return tex;
}

/** Face planes, in our face order +Y, -Y, +X, -X, +Z, -Z: the rotation that turns a +Z plane to face outwards. */
const FACE_PLANES: ReadonlyArray<{ rot: [number, number, number]; offset: Vec3 }> = [
  { rot: [-Math.PI / 2, 0, 0], offset: [0, 1, 0] },
  { rot: [Math.PI / 2, 0, 0], offset: [0, -1, 0] },
  { rot: [0, Math.PI / 2, 0], offset: [1, 0, 0] },
  { rot: [0, -Math.PI / 2, 0], offset: [-1, 0, 0] },
  { rot: [0, 0, 0], offset: [0, 0, 1] },
  { rot: [0, Math.PI, 0], offset: [0, 0, -1] },
];

export function Die(p: {
  faces: readonly number[];
  faceIndex: number;
  color: string;
  position: Vec3;
  rolling?: boolean;
  /** When false the die snaps to the face-up orientation for `faceIndex` with no tween or spin. */
  settle?: boolean;
  highlighted?: boolean;
  onPick?(): void;
  size?: number;
}) {
  const {
    faces,
    faceIndex,
    color,
    position,
    rolling = false,
    settle = true,
    highlighted = false,
    onPick,
    size = 0.8,
  } = p;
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
    if (!settle) {
      g.quaternion.copy(target);
      return;
    }
    if (rolling) {
      g.rotation.x += dt * SPIN_X;
      g.rotation.z += dt * SPIN_Z;
      return;
    }
    if (g.quaternion.angleTo(target) < 1e-4) return;
    g.quaternion.slerp(target, 1 - Math.exp(-SETTLE_RATE * dt));
  });

  const plate = size * 0.78;
  const lift = size / 2 + size * 0.004;
  return (
    <group position={[position[0], position[1], position[2]]}>
      <Pickable enabled={onPick !== undefined} highlighted={highlighted} onPick={() => onPick?.()}>
        <group ref={group} name="die-body">
          <RoundedBox args={[size, size, size]} radius={size * 0.1} smoothness={4} castShadow>
            <meshStandardMaterial color={color} roughness={0.4} />
          </RoundedBox>
          {FACE_PLANES.map((fp, i) => {
            const tex = faceTexture(faceLabel(faces[i] ?? 0), color);
            return (
              <mesh
                key={i}
                rotation={fp.rot}
                position={[fp.offset[0] * lift, fp.offset[1] * lift, fp.offset[2] * lift]}
              >
                <planeGeometry args={[plate, plate]} />
                <meshStandardMaterial color={tex ? '#ffffff' : color} map={tex} roughness={0.4} />
              </mesh>
            );
          })}
        </group>
      </Pickable>
    </group>
  );
}
