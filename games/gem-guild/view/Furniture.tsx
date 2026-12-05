import { useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SphereGeometry,
  type Mesh,
  type PointLight,
} from 'three';
import { mulberry32, qualityProfile, useClockedFrame, useQuality, useReducedMotion, type Vec3 } from '@obg/renderer';
import { LEVELS, MARKET_SIZE } from '../src';
import { speckle, woodGrain } from './faces';
import { MARKET, NOBLE, SURFACE_Y, deckBase, noblePose, slotPose, tableBounds, type Layout } from './layout';
import { SlotMark } from './pieces';
import { TABLE } from './theme';

const TOP_THICKNESS = 0.4;

/** A rounded mat `SURFACE_Y` thick, its corners at (x0, z0) and (x1, z1), lying on the table top. */
function matGeometry(x0: number, z0: number, x1: number, z1: number, r = 0.18): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(x0 + r, -z1);
  s.lineTo(x1 - r, -z1);
  s.quadraticCurveTo(x1, -z1, x1, -z1 + r);
  s.lineTo(x1, -z0 - r);
  s.quadraticCurveTo(x1, -z0, x1 - r, -z0);
  s.lineTo(x0 + r, -z0);
  s.quadraticCurveTo(x0, -z0, x0, -z0 - r);
  s.lineTo(x0, -z1 + r);
  s.quadraticCurveTo(x0, -z1, x0 + r, -z1);
  const g = new ExtrudeGeometry(s, { depth: SURFACE_Y, bevelEnabled: false, curveSegments: 6 });
  // Shape y runs along -z; the extrusion becomes the mat's thickness.
  g.rotateX(-Math.PI / 2);
  // Texture tiles every two units.
  const uv = g.attributes['uv']!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
  return g;
}

/** Made on first use (the textures need a document) and shared by every canvas. */
function lazy<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}
const feltMaterial = lazy(() => new MeshStandardMaterial({ color: '#ffffff', map: speckle('felt', TABLE.felt, '#2a6d55', '#174634'), roughness: 1 }));
const leatherMaterial = lazy(() => new MeshStandardMaterial({ color: '#ffffff', map: speckle('leather', TABLE.leather, '#6c3a2f', '#47201a'), roughness: 0.75 }));
const woodMaterial = lazy(() => {
  const map = woodGrain();
  map?.repeat.set(2.5, 2);
  return new MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.55 });
});
const edgeMaterial = new MeshStandardMaterial({ color: TABLE.edge, roughness: 0.6 });

/** The current player's leather blotter (drawn inside the area group, so it slides with it). */
export function LeatherMat(p: { rect: readonly [number, number, number, number] }) {
  const [x0, z0, x1, z1] = p.rect;
  const geo = useMemo(() => matGeometry(x0, z0, x1, z1, 0.3), [x0, z0, x1, z1]);
  return <mesh name="leather" geometry={geo} material={leatherMaterial()} receiveShadow />;
}

const brass = new MeshStandardMaterial({ color: TABLE.brass, roughness: 0.35, metalness: 0.8 });
const glass = new MeshStandardMaterial({ color: '#f5e6c8', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
const oil = new MeshStandardMaterial({ color: '#c7862c', roughness: 0.1, transparent: true, opacity: 0.6 });
const flameMat = new MeshBasicMaterial({ color: new Color(2.4, 1.5, 0.55), toneMapped: false });
const inkMat = new MeshStandardMaterial({ color: '#1d2230', roughness: 0.15, metalness: 0.2 });
const quillMat = new MeshStandardMaterial({ color: '#f1ebe0', roughness: 0.9, flatShading: true });
const BOOKS = [
  { cover: '#6b2433', w: 1.5, d: 1.1, h: 0.22 },
  { cover: '#264a3a', w: 1.35, d: 1.0, h: 0.18 },
  { cover: '#3b2d52', w: 1.2, d: 0.9, h: 0.16 },
].map((b, i, all) => ({
  ...b,
  // Each book rests on the ones below it.
  y: all.slice(0, i).reduce((h, x) => h + x.h, 0) + b.h / 2,
  mat: new MeshStandardMaterial({ color: b.cover, roughness: 0.7 }),
}));
const pages = new MeshStandardMaterial({ color: '#efe3c6', roughness: 0.9 });
const unitBox = new BoxGeometry(1, 1, 1);
const unitCylinder = new CylinderGeometry(1, 1, 1, 24);
const flameGeo = new ConeGeometry(0.05, 0.18, 10);
const fontGeo = new SphereGeometry(0.24, 20, 12);
const quillGeo = new ConeGeometry(0.05, 1.1, 5);

/** The oil lamp at the back corner: its flame lights the table and, on the high tier, flickers (steady under reduced motion). */
function Lamp(p: { at: Vec3; flicker: boolean }) {
  const light = useRef<PointLight>(null);
  const flame = useRef<Mesh>(null);
  const reduced = useReducedMotion();
  useClockedFrame((t) => {
    if (!p.flicker || reduced) return;
    const k = 1 + 0.06 * Math.sin(t * 13.1) + 0.04 * Math.sin(t * 7.3 + 1.2) + 0.03 * Math.sin(t * 23.7);
    if (light.current) light.current.intensity = LAMP_INTENSITY * k;
    flame.current?.scale.set(1, k, 1);
  });
  return (
    <group name="lamp" position={p.at}>
      <mesh geometry={unitCylinder} material={brass} scale={[0.36, 0.1, 0.36]} position={[0, 0.05, 0]} castShadow receiveShadow />
      <mesh geometry={unitCylinder} material={brass} scale={[0.06, 0.45, 0.06]} position={[0, 0.32, 0]} castShadow />
      <mesh geometry={fontGeo} material={oil} scale={[1, 0.75, 1]} position={[0, 0.66, 0]} castShadow />
      <mesh geometry={unitCylinder} material={brass} scale={[0.13, 0.08, 0.13]} position={[0, 0.86, 0]} />
      <mesh ref={flame} geometry={flameGeo} material={flameMat} position={[0, 1.0, 0]} />
      <mesh geometry={unitCylinder} material={glass} scale={[0.14, 0.55, 0.14]} position={[0, 1.17, 0]} />
      <pointLight ref={light} color="#ffb766" intensity={LAMP_INTENSITY} distance={22} decay={1.6} position={[0, 1.05, 0]} />
    </group>
  );
}
const LAMP_INTENSITY = 6.5;

/** An inkwell with a quill standing in it. */
function Inkwell(p: { at: Vec3 }) {
  return (
    <group name="inkwell" position={p.at}>
      <mesh geometry={unitCylinder} material={inkMat} scale={[0.22, 0.26, 0.22]} position={[0, 0.13, 0]} castShadow />
      <mesh geometry={unitCylinder} material={brass} scale={[0.12, 0.05, 0.12]} position={[0, 0.28, 0]} />
      <mesh geometry={quillGeo} material={quillMat} position={[0.12, 0.72, -0.05]} rotation={[0.2, 0, -0.35]} castShadow />
    </group>
  );
}

/** A short stack of ledgers. */
function Ledgers(p: { at: Vec3; turn: number }) {
  return (
    <group name="ledgers" position={p.at} rotation={[0, p.turn, 0]}>
      {BOOKS.map((b, i) => (
        <group key={i} position={[0.05 * i, b.y, -0.04 * i]} rotation={[0, 0.12 * i, 0]}>
          <mesh geometry={unitBox} material={b.mat} scale={[b.w, b.h, b.d]} castShadow receiveShadow />
          <mesh geometry={unitBox} material={pages} scale={[b.w - 0.08, b.h - 0.05, b.d + 0.005]} position={[0.04, 0, 0]} />
        </group>
      ))}
    </group>
  );
}

const moteGeo = new IcosahedronGeometry(0.012, 0);
const moteMat = new MeshBasicMaterial({ color: new Color(1.25, 1.0, 0.7), toneMapped: false, transparent: true, opacity: 0.35, depthWrite: false });
const MOTES = 36;

/** Dust drifting in the lamplight (high tier only); a pure function of the clocked time. */
function Dust(p: { around: Vec3 }) {
  const reduced = useReducedMotion();
  const mesh = useRef<InstancedMesh>(null);
  const seeds = useMemo(() => {
    const rng = mulberry32(0xd057);
    // Close round the lamp and low over the table, so none drift against the dark room like stars.
    return Array.from({ length: MOTES }, () => ({ x: (rng() - 0.5) * 3, z: (rng() - 0.5) * 2.6, y: 0.3 + rng() * 1.4, s: 0.05 + rng() * 0.08, ph: rng() * Math.PI * 2 }));
  }, []);
  const dummy = useMemo(() => new Object3D(), []);
  useClockedFrame((t) => {
    const m = mesh.current;
    if (!m) return;
    const s = t * (reduced ? 0.2 : 1);
    seeds.forEach((q, i) => {
      dummy.position.set(p.around[0] + q.x + Math.sin(s * q.s * 3 + q.ph) * 0.4, q.y + Math.sin(s * q.s * 2 + q.ph * 2) * 0.3, p.around[2] + q.z + Math.cos(s * q.s * 2.5 + q.ph) * 0.4);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh name="dust" ref={mesh} args={[moteGeo, moteMat, MOTES]} frustumCulled={false} />;
}

/**
 * The merchant's table: a walnut top, green baize under the market and the supply with inlaid
 * slot outlines, an oil lamp, an inkwell and ledgers. Props thin out on the lite and diagram
 * tiers; the flame flickers and dust drifts only on the high tier.
 */
export function Furniture(p: { layout: Layout }) {
  const { layout } = p;
  const tier = useQuality();
  const profile = qualityProfile(tier);
  const portrait = layout.orientation === 'portrait';
  const { min, max } = tableBounds(layout);
  const top = { x0: min[0] - 1.7, x1: max[0] + 1.7, z0: min[2] - 1.5, z1: max[2] + 1.3 };
  // Baize under the nobles, the market and the supply.
  const sx = layout.supply.map(([x]) => x);
  const sz = layout.supply.map(([, z]) => z);
  const n0 = noblePose(0, LEVELS.length + 2).at;
  const felt = {
    x0: Math.min(MARKET.x0, n0[0] - NOBLE.w / 2, ...sx) - 0.45,
    x1: Math.max(MARKET.x1, -n0[0] + NOBLE.w / 2, ...sx) + 0.45,
    z0: n0[2] - NOBLE.w / 2 - 0.4,
    z1: Math.max(MARKET.z1, ...sz) + 0.45,
  };
  const feltGeo = useMemo(() => matGeometry(felt.x0, felt.z0, felt.x1, felt.z1), [felt.x0, felt.z0, felt.x1, felt.z1]);
  const w = top.x1 - top.x0;
  const d = top.z1 - top.z0;
  const cx = (top.x0 + top.x1) / 2;
  const cz = (top.z0 + top.z1) / 2;
  return (
    <group name="furniture">
      <mesh geometry={unitBox} material={woodMaterial()} scale={[w, TOP_THICKNESS, d]} position={[cx, -TOP_THICKNESS / 2, cz]} receiveShadow />
      <mesh geometry={unitBox} material={edgeMaterial} scale={[w + 0.3, TOP_THICKNESS * 0.6, d + 0.3]} position={[cx, -TOP_THICKNESS * 0.75, cz]} />
      <mesh name="felt" geometry={feltGeo} material={feltMaterial()} receiveShadow />
      {LEVELS.flatMap((l) => [
        <SlotMark key={`deck:${l}`} at={deckBase(l)} />,
        ...Array.from({ length: MARKET_SIZE }, (_, i) => <SlotMark key={`${l}:${i}`} at={slotPose(l, i).at} />),
      ])}
      {/* The back left corner sits under the HUD: the lamp lights from the back right. */}
      <Lamp at={[top.x1 - 0.9, 0, top.z0 + 0.9]} flicker={tier === 'high'} />
      {/* Portrait has no room at the sides: the ledgers go behind the nobles and the inkwell stays home. */}
      {!portrait && profile.propDensity === 1 && <Inkwell at={[top.x1 - 0.9, 0, top.z1 - 1.3]} />}
      <Ledgers at={portrait ? [top.x0 + 1.0, 0, felt.z0 - 0.45] : [top.x0 + 1.2, 0, (top.z0 + top.z1) / 2 + 0.4]} turn={portrait ? 0.15 : 0.3} />
      {profile.ambient && tier === 'high' && <Dust around={[top.x1 - 2.4, 0, top.z0 + 2.2]} />}
    </group>
  );
}
