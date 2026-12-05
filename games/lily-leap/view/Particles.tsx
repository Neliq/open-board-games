import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Group,
  type Material,
  type Mesh,
} from 'three';
import { mulberry32, useClockedFrame, useQuality } from '@obg/renderer';
import { FROG_COLORS } from '../src';
import { BURST_SECONDS, type Burst, type BurstKind } from './choreography';
import { FROG_HEX } from './Frog';
import { RIVER_Y } from './island';

/** Shared geometries and materials, built on first use. */
const cache = new Map<string, unknown>();
function shared<T>(key: string, make: () => T): T {
  let v = cache.get(key) as T | undefined;
  if (v === undefined) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

interface Particle {
  /** Start offset from the burst's origin. */
  p: [number, number, number];
  /** Velocity (or, for sparkles, nothing). */
  v: [number, number, number];
  size: number;
  /** Seconds after the burst starts that this particle appears. */
  delay: number;
  /** Seconds it lives once it appears. */
  life: number;
  spin: [number, number, number];
  phase: number;
  color: Color;
}

type CloudKind = Exclude<BurstKind, 'ripple' | 'wave'>;

const GRAVITY = 7;
const CONFETTI_COLORS = [...FROG_COLORS.map((c) => FROG_HEX[c]), '#ffd54a'];

function cloudGeometry(kind: CloudKind): BufferGeometry {
  switch (kind) {
    case 'splash':
    case 'bubbles':
      return shared('geo:drop', () => new IcosahedronGeometry(1, 0));
    case 'confetti':
      return shared('geo:confetti', () => new PlaneGeometry(1.6, 1));
    case 'sparkle':
      return shared('geo:sparkle', () => new OctahedronGeometry(1, 0));
  }
}

function cloudMaterial(kind: CloudKind): Material {
  switch (kind) {
    case 'splash':
      return shared('mat:splash', () => new MeshStandardMaterial({ color: '#dff7ff', roughness: 0.2, transparent: true, opacity: 0.85 }));
    case 'bubbles':
      return shared(
        'mat:bubbles',
        () => new MeshStandardMaterial({ color: '#e8fffb', roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }),
      );
    case 'confetti':
      // White base: each piece is tinted through its instance colour.
      return shared('mat:confetti', () => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: DoubleSide }));
    case 'sparkle':
      // Above 1, so bloom picks the sparkles up.
      return shared('mat:sparkle', () => new MeshBasicMaterial({ color: new Color(1.8, 1.45, 0.6), toneMapped: false }));
  }
}

/** Seeded particles of a burst; `count` already scaled for the quality tier. */
function makeParticles(kind: CloudKind, seed: number, count: number, originY: number): Particle[] {
  const rng = mulberry32(seed);
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const base = {
      spin: [rng() * 6 - 3, rng() * 6 - 3, rng() * 6 - 3] as [number, number, number],
      phase: rng() * Math.PI * 2,
      color: new Color('#ffffff'),
    };
    switch (kind) {
      case 'splash': {
        const out1 = 0.5 + rng() * 0.8;
        out.push({
          ...base,
          p: [Math.cos(a) * 0.35, 0.02, Math.sin(a) * 0.35],
          v: [Math.cos(a) * out1, 1.5 + rng() * 1.1, Math.sin(a) * out1],
          size: 0.035 + rng() * 0.03,
          delay: rng() * 0.05,
          life: 0.45 + rng() * 0.15,
        });
        break;
      }
      case 'bubbles': {
        const r = rng() * 0.6;
        out.push({
          ...base,
          // From the riverbed up to the waterline round the pad.
          p: [Math.cos(a) * r, RIVER_Y - originY - 0.05, Math.sin(a) * r],
          v: [0, 0.35 + rng() * 0.3, 0],
          size: 0.03 + rng() * 0.04,
          delay: rng() * 0.45,
          life: 0.25 + rng() * 0.2,
        });
        break;
      }
      case 'confetti': {
        const r = Math.sqrt(rng()) * 1.8;
        out.push({
          ...base,
          p: [Math.cos(a) * r, 2.6 + rng() * 1.8, Math.sin(a) * r],
          v: [(rng() - 0.5) * 0.3, -(0.9 + rng() * 0.6), (rng() - 0.5) * 0.3],
          size: 0.06 + rng() * 0.04,
          delay: rng() * 0.5,
          life: 1.6 + rng() * 0.3,
          color: new Color(CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)]!),
        });
        break;
      }
      case 'sparkle': {
        const r = 0.3 + rng() * 0.8;
        out.push({
          ...base,
          p: [Math.cos(a) * r, 0.25 + rng() * 1.1, Math.sin(a) * r],
          v: [0, 0, 0],
          size: 0.04 + rng() * 0.04,
          delay: rng() * 0.5,
          life: 0.35 + rng() * 0.15,
        });
        break;
      }
    }
  }
  return out;
}

const COUNTS: Record<CloudKind, number> = { splash: 10, bubbles: 9, confetti: 72, sparkle: 14 };

const dummy = new Object3D();

/** Places every particle of a cloud at burst time `e` (clocked seconds); hidden ones get scale 0. */
function poseCloud(mesh: InstancedMesh, kind: CloudKind, parts: Particle[], e: number): void {
  parts.forEach((q, i) => {
    const local = e - q.delay;
    let s = 0;
    if (local >= 0 && local < q.life) {
      const u = local / q.life;
      let [x, y, z] = q.p;
      switch (kind) {
        case 'splash':
          x += q.v[0] * local;
          y += q.v[1] * local - 0.5 * GRAVITY * local * local;
          z += q.v[2] * local;
          s = q.size * (1 - u * 0.6);
          break;
        case 'bubbles':
          x += Math.sin(local * 9 + q.phase) * 0.03;
          y += q.v[1] * local;
          s = q.size * (u < 0.85 ? 1 : (1 - u) / 0.15);
          break;
        case 'confetti':
          x += q.v[0] * local + Math.sin(local * 3 + q.phase) * 0.25;
          y += q.v[1] * local;
          z += q.v[2] * local + Math.cos(local * 2.6 + q.phase) * 0.2;
          s = q.size * (u < 0.8 ? 1 : (1 - u) / 0.2);
          break;
        case 'sparkle':
          s = q.size * Math.sin(Math.PI * u);
          break;
      }
      dummy.position.set(x, y, z);
      dummy.rotation.set(q.spin[0] * local + q.phase, q.spin[1] * local, q.spin[2] * local);
    } else {
      dummy.position.set(0, 0, 0);
    }
    dummy.scale.setScalar(Math.max(0, s));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}

function Cloud(p: { burst: Burst; kind: CloudKind; elapsed: { current: number } }) {
  const { burst, kind, elapsed } = p;
  const tier = useQuality();
  const count = tier === 'high' ? COUNTS[kind] : Math.ceil(COUNTS[kind] / 2);
  const parts = useMemo(() => makeParticles(kind, burst.seed, count, burst.at[1]), [kind, burst.seed, count, burst.at]);
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    if (kind === 'confetti') {
      parts.forEach((q, i) => m.setColorAt(i, q.color));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    poseCloud(m, kind, parts, elapsed.current);
  }, [kind, parts, elapsed]);
  useClockedFrame(() => {
    if (mesh.current) poseCloud(mesh.current, kind, parts, elapsed.current);
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[cloudGeometry(kind), cloudMaterial(kind), count]}
      frustumCulled={false}
      castShadow={kind === 'confetti'}
    />
  );
}

const rippleGeo = () =>
  shared('geo:ripple', () => {
    const g = new RingGeometry(0.92, 1, 32);
    g.rotateX(-Math.PI / 2);
    return g;
  });
const waveGeo = () =>
  shared('geo:wave', () => {
    // A low half-ring crest, its open side facing back the way it travels from.
    const g = new TorusGeometry(0.75, 0.07, 6, 16, Math.PI);
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.PI / 2);
    g.scale(1, 1.6, 1);
    return g;
  });

/** Two expanding rings at the waterline, fading as they spread. */
function Ripple(p: { burst: Burst; elapsed: { current: number } }) {
  const { burst, elapsed } = p;
  const rings = useRef<(Mesh | null)[]>([]);
  const mats = useMemo(
    () => [0, 1].map(() => new MeshBasicMaterial({ color: '#effffc', transparent: true, opacity: 0, depthWrite: false })),
    [],
  );
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useClockedFrame(() => {
    const life = BURST_SECONDS.ripple;
    mats.forEach((m, i) => {
      const u = (elapsed.current - i * 0.18) / (life - 0.18);
      const ring = rings.current[i];
      if (!ring) return;
      const on = u > 0 && u < 1;
      ring.visible = on;
      if (!on) return;
      ring.scale.setScalar(0.5 + 1.1 * u);
      m.opacity = 0.7 * (1 - u);
    });
  });
  const y = RIVER_Y - burst.at[1] + 0.02;
  return (
    <>
      {mats.map((m, i) => (
        <mesh
          key={i}
          ref={(r) => {
            rings.current[i] = r;
          }}
          geometry={rippleGeo()}
          material={m}
          position={[0, y, 0]}
          visible={false}
          renderOrder={4}
        />
      ))}
    </>
  );
}

/** A small crest that runs from the burst's origin to `to` (the wash-back), rising and falling. */
function Wave(p: { burst: Burst; elapsed: { current: number } }) {
  const { burst, elapsed } = p;
  const crest = useRef<Mesh>(null);
  const mat = useMemo(
    () => new MeshStandardMaterial({ color: '#e6fbff', roughness: 0.3, transparent: true, opacity: 0, depthWrite: false }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const to = burst.to ?? burst.at;
  const d: [number, number] = [to[0] - burst.at[0], to[2] - burst.at[2]];
  const heading = Math.atan2(-d[1], d[0]);
  useClockedFrame(() => {
    const m = crest.current;
    if (!m) return;
    const u = Math.min(1, elapsed.current / BURST_SECONDS.wave);
    const on = u < 1;
    m.visible = on;
    if (!on) return;
    m.position.set(d[0] * u, RIVER_Y - burst.at[1] + 0.02, d[1] * u);
    const rise = Math.sin(Math.PI * u);
    m.scale.set(0.7 + 0.3 * u, 0.3 + rise, 0.7 + 0.3 * u);
    (m.material as MeshStandardMaterial).opacity = 0.8 * rise;
  });
  return <mesh ref={crest} geometry={waveGeo()} material={mat} rotation={[0, heading, 0]} visible={false} renderOrder={4} />;
}

function BurstView(p: { burst: Burst; onDone?(id: number): void }) {
  const { burst, onDone } = p;
  const group = useRef<Group>(null);
  const elapsed = useRef(0);
  const finished = useRef(false);
  // Clocked: a paused clock (an off-screen rulebook diagram) freezes the burst where it is.
  useClockedFrame((_, dt) => {
    elapsed.current += dt;
    if (!finished.current && elapsed.current >= BURST_SECONDS[burst.kind]) {
      finished.current = true;
      if (group.current) group.current.visible = false;
      onDone?.(burst.id);
    }
  });
  const body =
    burst.kind === 'ripple' ? (
      <Ripple burst={burst} elapsed={elapsed} />
    ) : burst.kind === 'wave' ? (
      <Wave burst={burst} elapsed={elapsed} />
    ) : (
      <Cloud burst={burst} kind={burst.kind} elapsed={elapsed} />
    );
  return (
    <group ref={group} name={`burst:${burst.kind}:${burst.id}`} position={burst.at}>
      {body}
    </group>
  );
}

/** One-shot particle effects (splashes, ripples, bubbles, the wash wave, confetti, sparkles). */
export function Particles(p: { bursts: readonly Burst[]; onDone?(id: number): void }) {
  return (
    <group name="particles">
      {p.bursts.map((b) => (
        <BurstView key={b.id} burst={b} {...(p.onDone ? { onDone: p.onDone } : {})} />
      ))}
    </group>
  );
}
