import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { mulberry32, qualityProfile, useQuality } from '@obg/renderer';
import { ISLAND_SEED } from './island';
import { placeProps, type PlacedProp } from './props';
import { useLilyMap } from './theme';

// Geometry and materials are built once and shared by every canvas (a rulebook page holds many).
const std = (color: string, extra: { roughness?: number } = {}) =>
  new MeshStandardMaterial({ color, roughness: extra.roughness ?? 0.9, flatShading: true });

const bladeGeo = new ConeGeometry(0.035, 1, 4).translate(0, 0.5, 0);
const cattailGeo = new CylinderGeometry(0.05, 0.05, 0.2, 6);
const rockGeo = new DodecahedronGeometry(1, 0);
const treeTrunkGeo = new CylinderGeometry(0.07, 0.1, 0.5, 6);
const treeCones = [0, 1, 2].map((i) => new ConeGeometry(0.55 - i * 0.13, 0.6, 7));
const blossomGeo = new DodecahedronGeometry(0.42, 0);
const cherryTrunkGeo = new CylinderGeometry(0.06, 0.11, 0.9, 6);
const cherryBranchGeo = new CylinderGeometry(0.035, 0.05, 0.55, 5);
const pillarGeo = new CylinderGeometry(0.09, 0.11, 2.1, 8);
const lintelGeo = new BoxGeometry(2.5, 0.16, 0.22);
const tieGeo = new BoxGeometry(2.0, 0.11, 0.14);
const postGeo = new BoxGeometry(0.08, 0.9, 0.08);
const boardGeo = new BoxGeometry(0.5, 0.13, 0.04);

const MAT = {
  reed: std('#ffffff'),
  cattail: std('#ffffff'),
  rock: std('#ffffff'),
  pebble: std('#ffffff'),
  trunk: std('#7a5133'),
  leaves: ['#3f8a46', '#4c9a4f', '#5aa857'].map((c) => std(c)),
  cherryTrunk: std('#5a3a33'),
  blossom: ['#f7a8c6', '#ffc3d9', '#ffdbe8'].map((c) => std(c, { roughness: 0.8 })),
  vermilion: std('#d8432f', { roughness: 0.7 }),
  lacquer: std('#2b2226', { roughness: 0.6 }),
  post: std('#a0703f'),
  board: std('#c99a5b'),
};
const REED_COLORS = ['#6f9a3e', '#86ac4a'].map((c) => new Color(c));
const ROCK_COLORS = ['#9aa1a0', '#858c86'].map((c) => new Color(c));
const CATTAIL = new Color('#7a4a2a');
const PEBBLE_COLORS = ['#a9b0ab', '#8d948e', '#b9b3a4'].map((c) => new Color(c));

interface Item {
  x: number;
  y: number;
  z: number;
  /** Euler angles, then per-axis scale. */
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  color: Color;
}

/** One `InstancedMesh` filled from `items` (per-instance matrices and colours; all static). */
function Batch(p: { geometry: BoxGeometry | ConeGeometry | CylinderGeometry | DodecahedronGeometry; material: MeshStandardMaterial; items: Item[]; cast?: boolean; receive?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    p.items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.rotation.set(it.rx, it.ry, it.rz);
      o.scale.set(it.sx, it.sy, it.sz);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, it.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [p.items]);
  if (p.items.length === 0) return null;
  return (
    <instancedMesh
      // A new instance count needs a new buffer.
      key={p.items.length}
      ref={ref}
      args={[p.geometry, p.material, p.items.length]}
      castShadow={p.cast ?? false}
      receiveShadow={p.receive ?? false}
    />
  );
}

const pick = <T,>(rng: () => number, list: T[]): T => list[Math.floor(rng() * list.length)]!;

/** Expands the placed props into per-instance transforms; each cluster's blades come from its own seeded stream. */
function buildItems(props: PlacedProp[]) {
  const blades: Item[] = [];
  const cattails: Item[] = [];
  const rocks: Item[] = [];
  const pebbles: Item[] = [];
  props.forEach((pr, i) => {
    const [x, y, z] = pr.position;
    const rng = mulberry32(ISLAND_SEED * 1000 + i);
    if (pr.kind === 'reeds') {
      const n = 5 + Math.floor(rng() * 3);
      for (let b = 0; b < n; b++) {
        const h = (0.7 + rng() * 0.7) * pr.scale;
        const bx = x + (rng() - 0.5) * 0.5;
        const bz = z + (rng() - 0.5) * 0.5;
        blades.push({ x: bx, y, z: bz, rx: 0, ry: 0, rz: (rng() - 0.5) * 0.25, sx: 1, sy: h, sz: 1, color: pick(rng, REED_COLORS) });
        if (rng() > 0.55) cattails.push({ x: bx, y: y + h * 0.85, z: bz, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, color: CATTAIL });
      }
    } else if (pr.kind === 'rock') {
      const s = pr.scale;
      rocks.push({ x, y: y + s * 0.4, z, rx: rng() * 3, ry: pr.rotation, rz: rng() * 3, sx: s, sy: s * 0.6, sz: s, color: pick(rng, ROCK_COLORS) });
    } else if (pr.kind === 'pebble') {
      const s = 0.12 * pr.scale;
      pebbles.push({ x, y: y + s * 0.4, z, rx: rng() * 3, ry: pr.rotation, rz: rng() * 3, sx: s, sy: s * 0.6, sz: s, color: pick(rng, PEBBLE_COLORS) });
    }
  });
  return { blades, cattails, rocks, pebbles };
}

function Tree(p: { prop: PlacedProp }) {
  const { prop } = p;
  const s = prop.scale;
  return (
    <group position={prop.position} rotation={[0, prop.rotation, 0]} scale={s}>
      <mesh geometry={treeTrunkGeo} material={MAT.trunk} position={[0, 0.25, 0]} castShadow />
      {treeCones.map((geo, i) => (
        <mesh key={i} geometry={geo} material={MAT.leaves[i]!} position={[0, 0.6 + i * 0.32, 0]} castShadow />
      ))}
    </group>
  );
}

/** Blossom clouds on a crooked trunk; each tree's clouds sit where its own seed puts them. */
function CherryTree(p: { prop: PlacedProp; index: number }) {
  const { prop } = p;
  const clouds = useMemo(() => {
    const rng = mulberry32(ISLAND_SEED * 7919 + p.index);
    return Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + rng() * 0.8;
      const r = i === 0 ? 0 : 0.32 + rng() * 0.18;
      return { x: Math.cos(a) * r, y: 1.05 + rng() * 0.35 + (i === 0 ? 0.25 : 0), z: Math.sin(a) * r, s: 0.75 + rng() * 0.45, m: i % 3 };
    });
  }, [p.index]);
  return (
    <group position={prop.position} rotation={[0, prop.rotation, 0]} scale={prop.scale}>
      <mesh geometry={cherryTrunkGeo} material={MAT.cherryTrunk} position={[0, 0.45, 0]} rotation={[0, 0, 0.08]} castShadow />
      <mesh geometry={cherryBranchGeo} material={MAT.cherryTrunk} position={[0.16, 0.85, 0]} rotation={[0, 0, -0.7]} castShadow />
      <mesh geometry={cherryBranchGeo} material={MAT.cherryTrunk} position={[-0.14, 0.9, 0.05]} rotation={[0.2, 0, 0.75]} castShadow />
      {clouds.map((c, i) => (
        <mesh key={i} geometry={blossomGeo} material={MAT.blossom[c.m]!} position={[c.x, c.y, c.z]} scale={c.s} castShadow />
      ))}
    </group>
  );
}

/** A vermilion shrine gate: two pillars, a black-capped top lintel curving up at the ends, a tie beam. */
function Torii(p: { prop: PlacedProp }) {
  const { prop } = p;
  return (
    <group name="torii" position={prop.position} rotation={[0, prop.rotation, 0]} scale={prop.scale}>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} geometry={pillarGeo} material={MAT.vermilion} position={[x, 1.05, 0]} castShadow />
      ))}
      <mesh geometry={tieGeo} material={MAT.vermilion} position={[0, 1.6, 0]} castShadow />
      <mesh geometry={lintelGeo} material={MAT.vermilion} position={[0, 2.05, 0]} castShadow />
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={lintelGeo} material={MAT.lacquer} position={[side * 0.62, 2.2, 0]} rotation={[0, 0, side * 0.12]} scale={[0.52, 0.8, 1.1]} castShadow />
      ))}
    </group>
  );
}

function Signpost(p: { prop: PlacedProp }) {
  const { prop } = p;
  return (
    <group position={prop.position} rotation={[0, prop.rotation, 0]} scale={prop.scale}>
      <mesh geometry={postGeo} material={MAT.post} position={[0, 0.45, 0]} castShadow />
      {(
        [
          [0.75, 0.35],
          [0.55, -0.35],
        ] as const
      ).map(([y, a]) => (
        <mesh key={y} geometry={boardGeo} material={MAT.board} position={[0.2, y, 0]} rotation={[0, a, 0]} castShadow />
      ))}
    </group>
  );
}

/**
 * The island's scenery: instanced reeds, rocks and pebbles, plus individual trees (pines or cherry
 * trees, by map), a signpost at each fork and, on some maps, a shrine gate. How many there are
 * follows the quality tier.
 */
export function Props() {
  const density = qualityProfile(useQuality()).propDensity;
  const { board, theme } = useLilyMap();
  const placed = useMemo(() => placeProps(board, ISLAND_SEED, density, { torii: theme.torii }), [board, density, theme.torii]);
  const items = useMemo(() => buildItems(placed), [placed]);
  return (
    <group name="props">
      <Batch geometry={bladeGeo} material={MAT.reed} items={items.blades} />
      <Batch geometry={cattailGeo} material={MAT.cattail} items={items.cattails} />
      <Batch geometry={rockGeo} material={MAT.rock} items={items.rocks} cast receive />
      <Batch geometry={rockGeo} material={MAT.pebble} items={items.pebbles} />
      {placed.map((pr, i) =>
        pr.kind === 'tree' ? (
          theme.trees === 'cherry' ? <CherryTree key={i} prop={pr} index={i} /> : <Tree key={i} prop={pr} />
        ) : pr.kind === 'signpost' ? (
          <Signpost key={i} prop={pr} />
        ) : pr.kind === 'torii' ? (
          <Torii key={i} prop={pr} />
        ) : null,
      )}
    </group>
  );
}
