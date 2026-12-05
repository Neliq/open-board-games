import { useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  type BufferGeometry,
  type Group,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pickMaxDrag, qualityProfile, useClockedFrame, useQuality, useReducedMotion } from '@obg/renderer';
import type { Resource } from '../src';
import { PIPS } from './Islands';
import { DIE_SIZE } from './layout';
import { matte, merge, paint, roughen, shared } from './mesh';
import { HIGHLIGHT, RESOURCE_HEX, WOOD, type SeatColor } from './theme';

/** Buildings turn a little, so the camera sees two sides of them. */
export const BUILDING_YAW = -0.35;

/** A triangular prism: a gable `w` wide and `h` high, `d` deep, its base on y = 0 and centred in z. */
function gable(w: number, h: number, d: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

/** A rope (thin cylinder) between two points in the x/y plane at depth `z`. */
function rope(x0: number, y0: number, x1: number, y1: number, z: number, r: number): BufferGeometry {
  const len = Math.hypot(x1 - x0, y1 - y0);
  return new CylinderGeometry(r, r, len, 5)
    .rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2)
    .translate((x0 + x1) / 2, (y0 + y1) / 2, z);
}

const BRIDGE = { len: 1.04, width: 0.34, deck: 0.05, arch: 0.07, post: 0.52, rail: 0.25 };
const deckY = (x: number) => BRIDGE.deck + BRIDGE.arch * (1 - ((2 * x) / BRIDGE.len) ** 2);

/** A little arched footbridge along local x: wooden planks with a runner, posts and ropes in the owner's colour. */
function bridgeGeometry(c: SeatColor): BufferGeometry {
  return shared(`bridge:${c.name}`, () => {
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const x = -0.45 + i * 0.15;
      const slope = Math.atan((-8 * BRIDGE.arch * x) / BRIDGE.len ** 2);
      parts.push(paint(new BoxGeometry(0.125, 0.035, BRIDGE.width).rotateZ(slope).translate(x, deckY(x), 0), i % 2 ? WOOD.plank : '#c99b64'));
      parts.push(paint(new BoxGeometry(0.127, 0.014, 0.12).rotateZ(slope).translate(x, deckY(x) + 0.023, 0), c.hex));
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        parts.push(paint(new BoxGeometry(0.05, BRIDGE.rail + 0.02, 0.05).translate(sx * BRIDGE.post, (BRIDGE.rail + 0.02) / 2, (sz * BRIDGE.width) / 2), WOOD.post));
        parts.push(paint(new BoxGeometry(0.07, 0.05, 0.07).translate(sx * BRIDGE.post, BRIDGE.rail + 0.03, (sz * BRIDGE.width) / 2), c.hex));
      }
    }
    for (const sz of [-1, 1]) {
      const xs = [-BRIDGE.post, -0.26, 0, 0.26, BRIDGE.post];
      const ys = xs.map((x) => BRIDGE.rail - 0.04 * (1 - (x / BRIDGE.post) ** 2));
      for (let i = 0; i < xs.length - 1; i++) parts.push(paint(rope(xs[i]!, ys[i]!, xs[i + 1]!, ys[i + 1]!, (sz * BRIDGE.width) / 2, 0.02), c.deep));
    }
    return merge(parts);
  });
}

/** A ridge tent on a round wooden deck, with a pennant in the owner's colour. */
function campGeometry(c: SeatColor): BufferGeometry {
  return shared(`camp:${c.name}`, () => {
    const door = new Shape();
    door.moveTo(-0.08, 0);
    door.lineTo(0.08, 0);
    door.lineTo(0, 0.2);
    door.closePath();
    return merge([
      paint(new CylinderGeometry(0.27, 0.29, 0.05, 10).translate(0, 0.025, 0), WOOD.deck),
      paint(gable(0.44, 0.36, 0.46).translate(0, 0.05, 0), c.hex),
      paint(new ShapeGeometry(door).translate(0, 0.05, 0.232), '#3a2a22'),
      paint(new CylinderGeometry(0.018, 0.018, 0.56, 5).rotateX(Math.PI / 2).translate(0, 0.41, 0), WOOD.post),
      paint(new CylinderGeometry(0.012, 0.012, 0.34, 5).translate(0, 0.56, -0.26), WOOD.post),
      paint(new BoxGeometry(0.17, 0.1, 0.012).translate(0.085, 0.67, -0.26), c.deep),
    ]);
  });
}

const MILL = { x: 0.2, z: -0.08, top: 0.58 };

/** A cottage roofed in the owner's colour, with a windmill tower beside it (its sails turn separately). */
function villageGeometry(c: SeatColor): BufferGeometry {
  return shared(`village:${c.name}`, () =>
    merge([
      paint(new CylinderGeometry(0.37, 0.39, 0.06, 12).translate(0, 0.03, 0), '#b8b0a0'),
      paint(new BoxGeometry(0.38, 0.24, 0.3).translate(-0.07, 0.18, 0.04), '#f0e5cd'),
      paint(gable(0.46, 0.22, 0.36).translate(-0.07, 0.3, 0.04), c.hex),
      paint(new BoxGeometry(0.08, 0.13, 0.012).translate(-0.12, 0.125, 0.196), '#5a3b28'),
      paint(new BoxGeometry(0.07, 0.06, 0.012).translate(0.03, 0.2, 0.196), '#ffd98a'),
      paint(new BoxGeometry(0.06, 0.14, 0.06).translate(-0.18, 0.44, -0.02), '#8a7f72'),
      paint(new CylinderGeometry(0.075, 0.11, MILL.top - 0.06, 8).translate(MILL.x, (MILL.top + 0.06) / 2, MILL.z), '#e7dcc6'),
      paint(new ConeGeometry(0.11, 0.15, 8).translate(MILL.x, MILL.top + 0.075, MILL.z), c.deep),
    ]),
  );
}

const sailsGeometry = () =>
  shared('geo:sails', () =>
    merge([
      paint(new CylinderGeometry(0.025, 0.025, 0.05, 8).rotateX(Math.PI / 2), WOOD.post),
      ...[0, 1, 2, 3].flatMap((i) => [
        paint(new BoxGeometry(0.03, 0.27, 0.012).translate(0, 0.15, 0).rotateZ((i * Math.PI) / 2), WOOD.post),
        paint(new BoxGeometry(0.07, 0.19, 0.008).translate(0.045, 0.17, 0.006).rotateZ((i * Math.PI) / 2), '#f6efe0'),
      ]),
    ]),
  );

export function BridgeModel(p: { color: SeatColor }) {
  return <mesh geometry={bridgeGeometry(p.color)} material={matte()} castShadow receiveShadow />;
}

/** A placement preview: the piece half see-through. */
const ghostMaterial = () => shared('mat:ghost', () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.55, depthWrite: false }));

export function CampModel(p: { color: SeatColor; ghost?: boolean }) {
  return (
    <group rotation={[0, BUILDING_YAW, 0]}>
      <mesh geometry={campGeometry(p.color)} material={p.ghost ? ghostMaterial() : matte()} castShadow={!p.ghost} receiveShadow={!p.ghost} />
    </group>
  );
}

export function VillageModel(p: { color: SeatColor }) {
  const sails = useRef<Group>(null);
  const reduced = useReducedMotion();
  const ambient = qualityProfile(useQuality()).ambient;
  useClockedFrame((_, dt) => {
    if (sails.current && ambient) sails.current.rotation.z -= dt * (reduced ? 0.25 : 1.4);
  });
  return (
    <group rotation={[0, BUILDING_YAW, 0]}>
      <mesh geometry={villageGeometry(p.color)} material={matte()} castShadow receiveShadow />
      <group ref={sails} position={[MILL.x, MILL.top - 0.08, MILL.z + 0.12]} rotation={[0, 0, 0.4]}>
        <mesh geometry={sailsGeometry()} material={matte()} castShadow />
      </group>
    </group>
  );
}

/** A floating token for a resource: a log, a sheaf, a block of stone, a crystal or a coin. */
function tokenGeometry(r: Resource): BufferGeometry {
  return shared(`token:${r}`, () => {
    const hex = RESOURCE_HEX[r];
    switch (r) {
      case 'timber':
        return merge([
          paint(new CylinderGeometry(0.075, 0.075, 0.3, 7).rotateZ(Math.PI / 2), hex),
          paint(new CylinderGeometry(0.06, 0.06, 0.302, 7).rotateZ(Math.PI / 2), '#d9b27a'),
        ]);
      case 'grain':
        return merge([
          ...[0, 1, 2, 3, 4].map((i) => paint(new ConeGeometry(0.03, 0.32, 4).rotateZ((i - 2) * 0.12).translate((i - 2) * 0.025, 0.02, 0), hex)),
          paint(new CylinderGeometry(0.05, 0.05, 0.04, 8).translate(0, -0.03, 0), '#b8862e'),
        ]);
      case 'stone':
        return merge([paint(roughen(new BoxGeometry(0.2, 0.15, 0.16, 2, 1, 2), 11, 0.015), hex)]);
      case 'crystal':
        return merge([paint(new OctahedronGeometry(1, 0).scale(0.1, 0.18, 0.1), hex)]);
      case 'gold':
        return merge([
          paint(new CylinderGeometry(0.11, 0.11, 0.035, 14).rotateX(Math.PI / 2), hex),
          paint(new CylinderGeometry(0.075, 0.075, 0.04, 14).rotateX(Math.PI / 2), '#ffd866'),
        ]);
    }
  });
}
const tokenMaterial = () =>
  shared('mat:token', () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.22 }));

export function ResourceToken(p: { resource: Resource }) {
  return <mesh geometry={tokenGeometry(p.resource)} material={tokenMaterial()} castShadow />;
}

/** Die faces: +y 1, -y 6, +x 2, -x 5, +z 3, -z 4 (opposites sum to 7). */
const DIE_FACES: { value: number; normal: [number, number, number] }[] = [
  { value: 1, normal: [0, 1, 0] },
  { value: 6, normal: [0, -1, 0] },
  { value: 2, normal: [1, 0, 0] },
  { value: 5, normal: [-1, 0, 0] },
  { value: 3, normal: [0, 0, 1] },
  { value: 4, normal: [0, 0, -1] },
];

/** The rotation (Euler XYZ) that brings `value` to the top. */
export function dieFaceUp(value: number): [number, number, number] {
  switch (value) {
    case 6:
      return [Math.PI, 0, 0];
    case 2:
      return [0, 0, Math.PI / 2];
    case 5:
      return [0, 0, -Math.PI / 2];
    case 3:
      return [-Math.PI / 2, 0, 0];
    case 4:
      return [Math.PI / 2, 0, 0];
    default:
      return [0, 0, 0];
  }
}

const dieGeometry = () =>
  shared('geo:die', () => {
    const s = DIE_SIZE;
    const pips = DIE_FACES.flatMap(({ value, normal: [nx, ny, nz] }) =>
      (PIPS[value] ?? []).map(([u, v]) => {
        const g = new CylinderGeometry(0.034, 0.034, 0.012, 10);
        // Lay the pip on its face: the cylinder's axis along the face normal.
        if (nx !== 0) g.rotateZ(Math.PI / 2);
        if (nz !== 0) g.rotateX(Math.PI / 2);
        const o = s * 0.26;
        const d = s / 2 + 0.002;
        const pos: [number, number, number] = nx !== 0 ? [nx * d, v * o, u * o] : ny !== 0 ? [u * o, ny * d, v * o] : [u * o, v * o, nz * d];
        return paint(g.translate(...pos), '#2a2530');
      }),
    );
    return merge([paint(new RoundedBoxGeometry(s, s, s, 2, s * 0.14), '#f7f1e3'), ...pips]);
  });

export function DieModel() {
  return <mesh geometry={dieGeometry()} material={matte()} castShadow receiveShadow />;
}

// Glowing markers for spots the player can pick (and coached ones), and invisible click targets.
const glowMaterial = (hover: boolean) =>
  shared(
    `mat:glow:${hover}`,
    () =>
      new MeshBasicMaterial({
        color: new Color(hover ? '#ffffff' : HIGHLIGHT).multiplyScalar(hover ? 1.4 : 1.6),
        toneMapped: false,
        transparent: true,
        opacity: hover ? 0.95 : 0.85,
        depthWrite: false,
      }),
  );
/** Raycast by clicks, never drawn. */
const hitMaterial = () => shared('mat:hit', () => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
const MARKERS = {
  corner: () => shared('geo:mark:corner', () => new RingGeometry(0.17, 0.27, 28).rotateX(-Math.PI / 2)),
  edge: () => shared('geo:mark:edge', () => new BoxGeometry(0.84, 0.04, 0.16)),
  tile: () => shared('geo:mark:tile', () => new RingGeometry(1.0, 1.2, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2)),
};
const HITS = {
  corner: () => shared('geo:hit:corner', () => new CylinderGeometry(0.36, 0.36, 0.4, 12)),
  edge: () => shared('geo:hit:edge', () => new BoxGeometry(0.95, 0.4, 0.36)),
  tile: () => shared('geo:hit:tile', () => new CylinderGeometry(1.25, 1.25, 0.4, 6)),
};
export type MarkerKind = keyof typeof MARKERS;

// The cursor belongs to this canvas, not the page; set through a helper so effects may touch it.
function setCursor(el: HTMLElement, value: string): void {
  el.style.cursor = value;
}

/**
 * Click target: a click that dragged further than a pick allows (an orbit) is ignored, and the
 * canvas shows a pointer while an enabled target is hovered. `children` gets the hover state.
 */
function Hit(p: { enabled: boolean; onPick(): void; children: (hovered: boolean) => ReactNode }) {
  const { enabled, onPick, children } = p;
  const [hovered, setHovered] = useState(false);
  const active = enabled && hovered;
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!active) return;
    const el = gl.domElement;
    setCursor(el, 'pointer');
    return () => setCursor(el, '');
  }, [active, gl]);
  return (
    <group
      onClick={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        if ((e.delta ?? 0) > pickMaxDrag((e.nativeEvent as { pointerType?: string } | undefined)?.pointerType)) return;
        onPick();
      }}
      onPointerOver={(e) => {
        if (!enabled) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {children(active)}
    </group>
  );
}

/** A glowing spot (corner ring, edge bar or tile outline) that pulses gently; clickable with `onPick`. */
export function Marker(p: { kind: MarkerKind; name: string; onPick?: () => void }) {
  const { kind, name, onPick } = p;
  const ring = useRef<Group>(null);
  const reduced = useReducedMotion();
  const ambient = qualityProfile(useQuality()).ambient;
  useClockedFrame((t) => {
    if (ring.current) ring.current.scale.setScalar(ambient && !reduced ? 1 + 0.07 * Math.sin(t * 4) : 1);
  });
  return (
    <group name={name}>
      <Hit enabled={onPick !== undefined} onPick={() => onPick?.()}>
        {(hover) => (
          <>
            <group ref={ring} position={[0, kind === 'edge' ? 0.16 : 0.03, 0]}>
              <mesh name="glow" geometry={MARKERS[kind]()} material={glowMaterial(hover)} renderOrder={4} />
            </group>
            {onPick && <mesh geometry={HITS[kind]()} material={hitMaterial()} position={[0, 0.15, 0]} />}
          </>
        )}
      </Hit>
    </group>
  );
}
