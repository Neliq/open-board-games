import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, type Group } from 'three';
import { mulberry32, useClockedFrame, useQuality, type Vec3 } from '@obg/renderer';
import { TOKENS } from '../src';
import { TOKEN_HEX } from './theme';

export type BurstKind = 'sparkle' | 'confetti';

/** A one-shot particle effect started by an animation step. */
export type Burst = { id: number; kind: BurstKind; at: Vec3; seed: number };

/** How long each burst plays, in clocked seconds. */
export const BURST_SECONDS: Record<BurstKind, number> = { sparkle: 1, confetti: 2.6 };

const COUNTS: Record<BurstKind, number> = { sparkle: 16, confetti: 90 };
const GEOMETRY = { sparkle: new OctahedronGeometry(1, 0), confetti: new PlaneGeometry(1.6, 1) };
const MATERIAL = {
  // Above 1, so bloom picks the sparkles up.
  sparkle: new MeshBasicMaterial({ color: new Color(1.9, 1.5, 0.6), toneMapped: false }),
  // White base: each piece is tinted through its instance colour.
  confetti: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: DoubleSide }),
};
const CONFETTI_COLORS = TOKENS.map((t) => new Color(TOKEN_HEX[t]));

interface Particle {
  p: Vec3;
  v: Vec3;
  size: number;
  delay: number;
  life: number;
  spin: Vec3;
  phase: number;
  color: Color;
}

function makeParticles(kind: BurstKind, seed: number, count: number): Particle[] {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, (): Particle => {
    const a = rng() * Math.PI * 2;
    const spin: Vec3 = [rng() * 6 - 3, rng() * 6 - 3, rng() * 6 - 3];
    const phase = rng() * Math.PI * 2;
    if (kind === 'sparkle') {
      const r = 0.25 + rng() * 0.75;
      return { p: [Math.cos(a) * r, 0.15 + rng() * 0.9, Math.sin(a) * r], v: [0, 0.4, 0], size: 0.035 + rng() * 0.035, delay: rng() * 0.45, life: 0.35 + rng() * 0.2, spin, phase, color: CONFETTI_COLORS[5]! };
    }
    const r = Math.sqrt(rng()) * 4.2;
    return {
      p: [Math.cos(a) * r, 3 + rng() * 2, Math.sin(a) * r],
      v: [(rng() - 0.5) * 0.3, -(1.1 + rng() * 0.7), (rng() - 0.5) * 0.3],
      size: 0.07 + rng() * 0.05,
      delay: rng() * 0.6,
      life: 1.7 + rng() * 0.3,
      spin,
      phase,
      color: CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)]!,
    };
  });
}

const dummy = new Object3D();

/** Places every particle at burst time `e`; ones not yet born or already gone get scale 0. */
function pose(mesh: InstancedMesh, kind: BurstKind, parts: Particle[], e: number): void {
  parts.forEach((q, i) => {
    const local = e - q.delay;
    let s = 0;
    dummy.position.set(0, 0, 0);
    if (local >= 0 && local < q.life) {
      const u = local / q.life;
      const [x, y, z] = q.p;
      if (kind === 'sparkle') {
        dummy.position.set(x, y + q.v[1] * local, z);
        s = q.size * Math.sin(Math.PI * u);
      } else {
        dummy.position.set(x + q.v[0] * local + Math.sin(local * 3 + q.phase) * 0.25, y + q.v[1] * local, z + q.v[2] * local + Math.cos(local * 2.6 + q.phase) * 0.2);
        s = q.size * (u < 0.8 ? 1 : (1 - u) / 0.2);
      }
      dummy.rotation.set(q.spin[0] * local + q.phase, q.spin[1] * local, q.spin[2] * local);
    }
    dummy.scale.setScalar(Math.max(0, s));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function BurstView(p: { burst: Burst; onDone(id: number): void }) {
  const { burst, onDone } = p;
  const tier = useQuality();
  const count = tier === 'high' ? COUNTS[burst.kind] : Math.ceil(COUNTS[burst.kind] / 2);
  const parts = useMemo(() => makeParticles(burst.kind, burst.seed, count), [burst.kind, burst.seed, count]);
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh>(null);
  const elapsed = useRef(0);
  const finished = useRef(false);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    if (burst.kind === 'confetti') {
      parts.forEach((q, i) => m.setColorAt(i, q.color));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    pose(m, burst.kind, parts, elapsed.current);
  }, [burst.kind, parts]);
  // Clocked: a paused clock (an off-screen rulebook diagram) freezes the burst where it is.
  useClockedFrame((_, dt) => {
    elapsed.current += dt;
    if (mesh.current) pose(mesh.current, burst.kind, parts, elapsed.current);
    if (!finished.current && elapsed.current >= BURST_SECONDS[burst.kind]) {
      finished.current = true;
      if (group.current) group.current.visible = false;
      onDone(burst.id);
    }
  });
  return (
    <group ref={group} name={`burst:${burst.kind}:${burst.id}`} position={burst.at}>
      <instancedMesh ref={mesh} args={[GEOMETRY[burst.kind], MATERIAL[burst.kind], count]} frustumCulled={false} castShadow={burst.kind === 'confetti'} />
    </group>
  );
}

/** One-shot sparkles (a card or noble lands, the last round) and the closing confetti. */
export function Particles(p: { bursts: readonly Burst[]; onDone(id: number): void }) {
  return (
    <group name="particles">
      {p.bursts.map((b) => (
        <BurstView key={b.id} burst={b} onDone={p.onDone} />
      ))}
    </group>
  );
}
