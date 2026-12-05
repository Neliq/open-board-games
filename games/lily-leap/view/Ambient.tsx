import { useMemo, useRef } from 'react';
import { CircleGeometry, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry, Group, type Mesh } from 'three';
import { mulberry32, qualityProfile, useClockedFrame, useQuality, useReducedMotion } from '@obg/renderer';
import { ISLAND_SEED, riverChannel } from './island';
import { useLilyMap } from './theme';

const DRAGONFLIES = 2;
/** Reduced motion keeps the creatures drifting, but at this fraction of the pace and without wing beats. */
const CALM = 0.2;

const petalGeo = new CircleGeometry(0.07, 5);
// Shared by every canvas, one per petal colour.
const petalMats = new Map<string, MeshStandardMaterial>();
const petalMat = (color: string) => {
  let m = petalMats.get(color);
  if (!m) petalMats.set(color, (m = new MeshStandardMaterial({ color, roughness: 0.8, side: DoubleSide, flatShading: true })));
  return m;
};
const bodyGeo = new SphereGeometry(0.05, 6, 4);
const wingGeo = new SphereGeometry(0.09, 6, 4);
const bodyMat = new MeshStandardMaterial({ color: '#2f8fd0', roughness: 0.5, flatShading: true });
const wingMat = new MeshStandardMaterial({ color: '#dff6ff', roughness: 0.3, transparent: true, opacity: 0.65, flatShading: true });

interface PetalSeed {
  /** Where along its fall it starts, 0..1. */
  phase: number;
  /** Falls per second. */
  rate: number;
  z: number;
  sway: number;
  spin: number;
}
interface FlySeed {
  cx: number;
  cz: number;
  ax: number;
  az: number;
  y: number;
  speed: number;
  phase: number;
}

const frac = (v: number) => v - Math.floor(v);

/**
 * Petals that drift down the river from the Lotus's side and dragonflies that patrol the far bank.
 * Everything is a pure function of the clocked time (so a paused clock freezes it) and of the
 * island seed. Under reduced motion it all slows right down and the wings stop beating.
 */
export function Ambient() {
  const tier = useQuality();
  // Lite phones skip the creatures too: they are the cheapest thing to drop.
  if (!qualityProfile(tier).ambient || tier !== 'high') return null;
  return <Creatures />;
}

function Creatures() {
  const ch = riverChannel();
  const reduced = useReducedMotion();
  const { colors, count } = useLilyMap().theme.petals;
  const { petals, flies } = useMemo(() => {
    const rng = mulberry32(ISLAND_SEED + 404);
    const petals: PetalSeed[] = Array.from({ length: count }, () => ({
      phase: rng(),
      rate: 0.012 + rng() * 0.01,
      z: ch.z0 - 1.6 + rng() * (ch.z1 - ch.z0 + 2.6),
      sway: 0.3 + rng() * 0.5,
      spin: 0.8 + rng() * 1.6,
    }));
    const flies: FlySeed[] = Array.from({ length: DRAGONFLIES }, (_, i) => ({
      // Each patrols its own stretch of the far bank, just outside the river.
      cx: ch.x0 + (i + 0.5) * ((ch.x1 - ch.x0) / DRAGONFLIES),
      cz: ch.z0 - 1.1,
      ax: 3.2 + rng() * 1.5,
      az: 0.55 + rng() * 0.3,
      y: 1.1 + rng() * 0.5,
      speed: 0.35 + rng() * 0.2,
      phase: rng() * Math.PI * 2,
    }));
    return { petals, flies };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Petal `i` takes colour `i % colors.length` and is instance `floor(i / colors.length)` of that batch.
  const petalMeshes = useRef<(InstancedMesh | null)[]>([]);
  const flyRefs = useRef<(Group | null)[]>([]);
  const wingRefs = useRef<(Mesh | null)[]>([]);
  const dummy = useMemo(() => new Object3D(), []);
  const pace = reduced ? CALM : 1;
  const span = ch.x1 - ch.x0 + 4;

  useClockedFrame((t) => {
    const s = t * pace;
    petals.forEach((p, i) => {
      const mesh = petalMeshes.current[i % colors.length];
      if (!mesh) return;
      const k = frac(p.phase + s * p.rate * 10);
      dummy.position.set(ch.x0 - 2 + k * span, 1.8 - k * 1.5 + Math.sin(s * 1.3 + i) * 0.08, p.z + Math.sin(s * 0.7 + i * 2) * p.sway);
      dummy.rotation.set(s * p.spin, s * p.spin * 0.6, i);
      // Fades in and out at the ends of its run, so the wrap is never seen.
      dummy.scale.setScalar(Math.min(1, Math.sin(Math.PI * k) * 4));
      dummy.updateMatrix();
      mesh.setMatrixAt(Math.floor(i / colors.length), dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    });
    flies.forEach((f, i) => {
      const g = flyRefs.current[i];
      if (!g) return;
      const a = f.phase + s * f.speed;
      g.position.set(f.cx + Math.sin(a) * f.ax, f.y + Math.sin(a * 2.3) * 0.12, f.cz + Math.sin(a * 2) * f.az);
      // Heads along its path.
      g.rotation.y = Math.atan2(-Math.cos(a * 2) * 2 * f.az, Math.cos(a) * f.ax);
      const flap = reduced ? 0 : Math.sin(t * 60 + i) * 0.5;
      wingRefs.current.slice(i * 2, i * 2 + 2).forEach((w, j) => w && (w.rotation.x = (j ? -1 : 1) * flap));
    });
  });

  return (
    <group name="ambient">
      {colors.map((c, ci) => (
        <instancedMesh
          key={c}
          ref={(m) => void (petalMeshes.current[ci] = m)}
          args={[petalGeo, petalMat(c), Math.ceil((count - ci) / colors.length)]}
          frustumCulled={false}
        />
      ))}
      {flies.map((f, i) => (
        <group key={i} ref={(g) => void (flyRefs.current[i] = g)} position={[f.cx, f.y, f.cz]} scale={1.8}>
          <mesh geometry={bodyGeo} material={bodyMat} scale={[3, 0.8, 0.8]} />
          {[1, -1].map((side, j) => (
            <mesh
              key={side}
              ref={(m) => void (wingRefs.current[i * 2 + j] = m)}
              geometry={wingGeo}
              material={wingMat}
              position={[0.04, 0.05, side * 0.1]}
              scale={[1, 0.12, 1.6]}
            />
          ))}
        </group>
      ))}
    </group>
  );
}
