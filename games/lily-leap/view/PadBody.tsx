import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  BoxGeometry,
  DoubleSide,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  TorusGeometry,
  type Group,
  type Material,
} from 'three';
import { hashSeed, mulberry32, qualityProfile, useClockedFrame, useQuality, useReducedMotion } from '@obg/renderer';
import { RIVER_Y } from './island';
import { PAD_SURFACE, STONE_TOP, flowerGeometry, padGeometry, stoneGeometry } from './flora';

export type PadHighlight = 'destination' | 'branch' | 'path' | undefined;

const HIGHLIGHT_COLORS = { destination: '#ffd54a', branch: '#4ad0ff', path: '#7dff8a' } as const;

/** Drift of the pad's leaf (the stone stays put): up and down by this much, and turning by this many degrees. */
export const DRIFT_BOB = 0.03;
export const DRIFT_TURN_DEG = 2;

const cache = new Map<string, unknown>();
/** One instance per key for the whole app: ~22 pads share their geometries and materials. */
function shared<T>(key: string, make: () => T): T {
  let v = cache.get(key) as T | undefined;
  if (v === undefined) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

const kindKey = (k: PadHighlight) => k ?? 'none';

const stoneMaterial = () =>
  shared('stoneMat', () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
const padMaterial = (k: PadHighlight) =>
  shared(
    `padMat:${kindKey(k)}`,
    () =>
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        side: DoubleSide,
        emissive: k ? HIGHLIGHT_COLORS[k] : '#000000',
        emissiveIntensity: k ? 0.25 : 0,
      }),
  );
/** The glowing outline round a highlighted stone. */
const rimMaterial = (k: Exclude<PadHighlight, undefined>): Material =>
  shared(
    `rimMat:${k}`,
    () =>
      new MeshStandardMaterial({
        color: HIGHLIGHT_COLORS[k],
        emissive: HIGHLIGHT_COLORS[k],
        emissiveIntensity: 1.6,
        roughness: 0.5,
      }),
  );
const rimGeometry = () =>
  shared('rimGeo', () => {
    // A hexagonal tube hugging the stone's top edge (vertices turned to match the stone's).
    const g = new TorusGeometry(0.9, 0.05, 4, 6);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.PI / 6);
    g.translate(0, STONE_TOP + 0.01, 0);
    return g;
  });
const foamGeometry = () =>
  shared('foamGeo', () => {
    const g = new RingGeometry(0.94, 1.06, 6, 1, Math.PI / 6);
    g.rotateX(-Math.PI / 2);
    g.translate(0, RIVER_Y + 0.012, 0);
    return g;
  });
const foamMaterial = () =>
  shared(
    'foamMat',
    () => new MeshBasicMaterial({ color: '#e9fffb', transparent: true, opacity: 0.4, depthWrite: false, side: DoubleSide }),
  );
const crackMaterial = () => shared('crackMat', () => new MeshBasicMaterial({ color: '#1d1a12' }));
const chipMaterial = () => shared('chipMat', () => new MeshStandardMaterial({ color: '#4a4d46', roughness: 1, flatShading: true }));
const crackSegment = () => shared('crackSeg', () => new BoxGeometry(1, 0.012, 0.06));
const chipGeometry = () => shared('chipGeo', () => new BoxGeometry(0.24, 0.1, 0.2));

interface Segment {
  x: number;
  z: number;
  len: number;
  yaw: number;
}

/** A jagged crack running across the pad, plus one side branch. Deterministic for a seed. */
function crackSegments(rng: () => number): Segment[] {
  const out: Segment[] = [];
  const walk = (x0: number, z0: number, heading: number, steps: number) => {
    let x = x0;
    let z = z0;
    for (let i = 0; i < steps; i++) {
      const h = heading + (rng() - 0.5) * 1.1;
      const len = 0.18 + rng() * 0.12;
      const nx = x + Math.cos(h) * len;
      const nz = z + Math.sin(h) * len;
      out.push({ x: (x + nx) / 2, z: (z + nz) / 2, len: len + 0.04, yaw: -h });
      x = nx;
      z = nz;
    }
  };
  const start = rng() * Math.PI * 2;
  const heading = start + Math.PI + (rng() - 0.5) * 0.6;
  const [mx, mz] = [Math.cos(start) * 0.5, Math.sin(start) * 0.5];
  walk(mx, mz, heading, 5);
  walk(mx + Math.cos(heading) * 0.45, mz + Math.sin(heading) * 0.45, heading + (rng() < 0.5 ? 1 : -1) * 1.0, 2);
  return out;
}

export interface PadBodyProps {
  /** Seeds the notch, flower and crack, so a pad always looks the same. */
  seed: string;
  highlight: PadHighlight;
  cracked?: boolean;
  /** Lets some pads carry a small flower. */
  flowers?: boolean;
  /** Stone and pad are drawn this much wider; the Lotus is a bigger pad. */
  scale?: number;
  /** Extra things sitting on the pad; they drift with it. */
  children?: ReactNode;
}

/** A low mossy hex stepping stone with a notched lily pad on top, a foam ring at the waterline. */
export function PadBody(p: PadBodyProps) {
  const { seed, highlight, cracked = false, flowers = false, scale = 1, children } = p;
  const tier = useQuality();
  const reduced = useReducedMotion();
  const drift = qualityProfile(tier).ambient && !reduced;
  const leaf = useRef<Group>(null);

  const look = useMemo(() => {
    const rng = mulberry32(hashSeed(seed));
    return {
      notch: rng() * Math.PI * 2,
      phase: rng() * Math.PI * 2,
      phase2: rng() * Math.PI * 2,
      wantsFlower: rng() < 0.22,
      flowerAt: rng() * Math.PI * 2,
      flowerSpin: rng() * Math.PI * 2,
      cracks: cracked ? crackSegments(rng) : [],
      chipCorner: Math.floor(rng() * 6),
    };
  }, [seed, cracked]);
  const { notch, phase, phase2, wantsFlower, flowerAt, flowerSpin, cracks, chipCorner } = look;

  useClockedFrame((t) => {
    const g = leaf.current;
    if (!g || !drift) return;
    g.position.y = Math.sin(t * 0.9 + phase) * DRIFT_BOB;
    g.rotation.y = Math.sin(t * 0.55 + phase2) * MathUtils.degToRad(DRIFT_TURN_DEG);
  });
  // Calm again when drift is switched off (diagram tier, reduced motion).
  useEffect(() => {
    const g = leaf.current;
    if (g && !drift) {
      g.position.y = 0;
      g.rotation.y = 0;
    }
  }, [drift]);

  const chipAngle = (chipCorner * Math.PI) / 3;
  return (
    <group name="pad-body">
      <group scale={[scale, 1, scale]}>
        <mesh geometry={stoneGeometry()} material={stoneMaterial()} castShadow receiveShadow />
        {cracked && (
          <mesh
            geometry={chipGeometry()}
            material={chipMaterial()}
            position={[Math.sin(chipAngle) * 0.74, STONE_TOP - 0.035, Math.cos(chipAngle) * 0.74]}
            rotation={[0, chipAngle, 0.2]}
          />
        )}
        {highlight && <mesh name="pad-rim" geometry={rimGeometry()} material={rimMaterial(highlight)} />}
        <mesh geometry={foamGeometry()} material={foamMaterial()} renderOrder={3} />
      </group>
      <group ref={leaf} name="pad-leaf">
        <group scale={[scale, 1, scale]} rotation={[0, notch, 0]}>
          <mesh geometry={padGeometry()} material={padMaterial(highlight)} castShadow receiveShadow />
        </group>
        {cracks.map((c, i) => (
          <mesh
            key={i}
            geometry={crackSegment()}
            material={crackMaterial()}
            position={[c.x, PAD_SURFACE + 0.008, c.z]}
            rotation={[0, c.yaw, 0]}
            scale={[c.len, 1, 1]}
          />
        ))}
        {flowers && wantsFlower && !cracked && (
          <mesh
            geometry={flowerGeometry()}
            material={flowerMaterial()}
            position={[Math.cos(flowerAt) * 0.34, PAD_SURFACE, Math.sin(flowerAt) * 0.34]}
            rotation={[0, flowerSpin, 0]}
            scale={0.5}
            castShadow
          />
        )}
        {children}
      </group>
    </group>
  );
}

export const flowerMaterial = () =>
  shared('flowerMat', () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }));
