import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Fog,
  type Group,
  type InstancedMesh,
} from 'three';
import { mulberry32, qualityProfile, useClockedFrame, useQuality, useReducedMotion } from '@obg/renderer';
import { islandGeometry } from './Islands';
import { BOARD_CENTRE, STORM_HEIGHT, TRAY } from './layout';
import { band, matte, merge, paint, roughen, shared } from './mesh';
import { ROCK, SKY, STORM_HEX, WOOD } from './theme';

const DOME = 150;

/** The sky dome: deep blue far below, paling up to a warm band at the horizon, deepening blue overhead. */
const domeGeometry = () =>
  shared('geo:dome', () => {
    const [deep, below, horizon, low, zenith] = [SKY.deep, SKY.below, SKY.horizon, SKY.low, SKY.zenith].map((c) => new Color(c)) as [Color, Color, Color, Color, Color];
    const mix = (a: Color, b: Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));
    return paint(new SphereGeometry(DOME, 32, 20), (_x, y) => {
      const h = y / DOME;
      if (h < -0.3) return mix(deep, below, (h + 0.9) / 0.6);
      if (h < 0.02) return mix(below, horizon, (h + 0.3) / 0.32);
      if (h < 0.24) return mix(horizon, low, (h - 0.02) / 0.22);
      return mix(low, zenith, (h - 0.24) / 0.6);
    });
  });
const domeMaterial = () => shared('mat:dome', () => new MeshBasicMaterial({ vertexColors: true, side: BackSide, depthWrite: false, fog: false }));

/** Banks of cloud far below the islands, each a heap of puffs; the whole sea turns very slowly on the high tier. */
function cloudSea(density: 1 | 0.5): BufferGeometry {
  return shared(`geo:sea:${density}`, () => {
    const rng = mulberry32(2024);
    const puffs: BufferGeometry[] = [];
    for (let b = 0; b < (density === 1 ? 30 : 15); b++) {
      const a = rng() * Math.PI * 2;
      const d = 4 + Math.sqrt(rng()) * 42;
      const [cx, cy, cz] = [Math.cos(a) * d, -9.5 - rng() * 2.5, Math.sin(a) * d];
      for (let j = 0, n = 4 + Math.floor(rng() * 4); j < n; j++) {
        const s = 1.1 + rng() * 1.5;
        puffs.push(new IcosahedronGeometry(1, 1).scale(s * 1.2, s * 0.62, s).translate(cx + (rng() - 0.5) * 5, cy + (rng() - 0.3) * 0.9, cz + (rng() - 0.5) * 3.2));
      }
    }
    return merge(puffs.map((g) => paint(g, band(['#ffffff', '#f6f9fd', '#cddff2'], -7.5, -12.5))));
  });
}

/** A few still wisps around the edges, never between the camera and the islands. */
const wisps = () =>
  shared('geo:wisps', () => {
    const rng = mulberry32(4048);
    const puffs: BufferGeometry[] = [];
    for (let i = 0; i < 200 && puffs.length < 10; i++) {
      const a = rng() * Math.PI * 2;
      const d = 17 + rng() * 14;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (z > -3 && Math.abs(x) < 18) continue;
      const s = 0.7 + rng() * 0.7;
      const y = -3.6 + rng() * 2.6;
      puffs.push(paint(new IcosahedronGeometry(1, 1).scale(s * 1.6, s * 0.5, s), band(['#ffffff', '#dfe9f6'], s * 0.5, -s * 0.5)).translate(x, y, z));
    }
    return merge(puffs);
  });
const seaMaterial = () =>
  shared('mat:sea', () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.3 }));

const ISLETS: { at: [number, number, number]; scale: number; kind: 'forest' | 'fields' | 'quarry' }[] = [
  { at: [-24, -2, -11], scale: 0.42, kind: 'forest' },
  { at: [-23, -2.4, -4], scale: 0.32, kind: 'fields' },
  { at: [15, -0.6, -17], scale: 0.5, kind: 'forest' },
  { at: [22, -1.8, -5], scale: 0.36, kind: 'quarry' },
  { at: [2, 0.6, -24], scale: 0.38, kind: 'fields' },
];

/**
 * Haze in the colour of the sky below, starting just past the islands whatever the camera's
 * distance (phones back it off a long way), so the far cloud banks melt into the sky.
 */
function Haze() {
  const ref = useRef<Fog>(null);
  useFrame(({ camera }) => {
    const fog = ref.current;
    if (!fog) return;
    const d = camera.position.length();
    fog.near = d + 8;
    fog.far = d + 75;
  });
  return <fog ref={ref} attach="fog" args={[SKY.below, 30, 110]} />;
}

export function Sky() {
  const profile = qualityProfile(useQuality());
  const reduced = useReducedMotion();
  const sea = useRef<Group>(null);
  useClockedFrame((t) => {
    if (sea.current && profile.ambient) sea.current.rotation.y = t * (reduced ? 0.002 : 0.008);
  });
  const [cx, , cz] = BOARD_CENTRE;
  return (
    <>
      {/* The fog belongs to the scene itself, so it sits outside the sky's group. */}
      <Haze />
      <group name="sky">
        <mesh geometry={domeGeometry()} material={domeMaterial()} renderOrder={-100} />
        <group ref={sea} position={[cx, 0, cz]}>
          <mesh geometry={cloudSea(profile.propDensity)} material={seaMaterial()} receiveShadow />
        </group>
        <mesh geometry={wisps()} material={seaMaterial()} position={[cx, 0, cz]} />
        {ISLETS.map((it, i) => (
          <mesh key={i} geometry={islandGeometry(`islet:${i}`, it.kind)} material={matte()} position={it.at} scale={it.scale} />
        ))}
      </group>
    </>
  );
}

const stormGeometry = () =>
  shared('geo:storm', () => {
    const rng = mulberry32(77);
    const puffs: BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rng() * 0.4;
      const d = i < 3 ? rng() * 0.25 : 0.4 + rng() * 0.42;
      const s = 0.32 + rng() * 0.2;
      puffs.push(new IcosahedronGeometry(1, 1).scale(s * 1.1, s * 0.7, s).translate(Math.cos(a) * d, rng() * 0.26 + (i < 3 ? 0.16 : 0), Math.sin(a) * d));
    }
    return merge(puffs.map((g) => paint(g, band([STORM_HEX.cloud, STORM_HEX.cloud, STORM_HEX.belly], 0.55, -0.25))));
  });
const stormMaterial = () => shared('mat:storm', () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
const RAIN = { drops: 48, top: -0.12, fall: STORM_HEIGHT - 0.25, radius: 0.8 };
const rainGeometry = () => shared('geo:rain', () => new BoxGeometry(0.016, 0.36, 0.016));
const rainMaterial = () => shared('mat:rain', () => new MeshBasicMaterial({ color: STORM_HEX.rain, transparent: true, opacity: 0.85, depthWrite: false }));
const shadowGeometry = () => shared('geo:storm-shadow', () => new CircleGeometry(1.05, 6, Math.PI / 6).rotateX(-Math.PI / 2));
const shadowMaterial = () => shared('mat:storm-shadow', () => new MeshBasicMaterial({ color: '#1d2233', transparent: true, opacity: 0.28, depthWrite: false }));

/** The storm: a dark cloud with rain falling onto its island, which lies in its shadow. Placed by the scene. */
export function StormCloud() {
  const rain = useRef<InstancedMesh>(null);
  const reduced = useReducedMotion();
  const ambient = qualityProfile(useQuality()).ambient;
  const drops = useMemo(() => {
    const rng = mulberry32(91);
    return Array.from({ length: RAIN.drops }, () => {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * RAIN.radius;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, phase: rng(), speed: 0.9 + rng() * 0.5 };
    });
  }, []);
  const dummy = useMemo(() => new Object3D(), []);
  const place = (t: number) => {
    const mesh = rain.current;
    if (!mesh) return;
    drops.forEach((d, i) => {
      const k = (d.phase + t * d.speed) % 1;
      dummy.position.set(d.x, RAIN.top - k * RAIN.fall, d.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => place(0));
  useClockedFrame((t) => {
    if (ambient && !reduced) place(t);
  });
  return (
    <>
      <mesh geometry={stormGeometry()} material={stormMaterial()} castShadow />
      <instancedMesh ref={rain} args={[rainGeometry(), rainMaterial(), RAIN.drops]} frustumCulled={false} />
      <mesh geometry={shadowGeometry()} material={shadowMaterial()} position={[0, -STORM_HEIGHT + 0.035, 0]} renderOrder={1} />
    </>
  );
}

/** The dice tray: a stone dish lined with felt on its own little floating rock. */
const trayGeometry = () =>
  shared('geo:tray', () =>
    merge([
      paint(roughen(new ConeGeometry(0.82, 1.15, 8, 2).rotateX(Math.PI).translate(0, -0.08 - 0.575, 0), 31, 0.09, [1, 0.4, 1]), band([ROCK.soil, ROCK.rock, ROCK.deep], -0.08, -1.25)),
      paint(new CylinderGeometry(TRAY.radius + 0.03, TRAY.radius - 0.05, 0.16, 12), '#b9b2a4'),
      paint(new CylinderGeometry(TRAY.radius - 0.15, TRAY.radius - 0.15, 0.012, 24).translate(0, TRAY.floor, 0), '#2f5584'),
      paint(new TorusGeometry(TRAY.radius - 0.07, 0.06, 6, 24).rotateX(Math.PI / 2).translate(0, TRAY.floor + 0.02, 0), WOOD.deck),
    ]),
  );

export function DiceTray() {
  return <mesh name="dice-tray" geometry={trayGeometry()} material={matte()} position={TRAY.center} castShadow receiveShadow />;
}
