import { useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  type Mesh,
  type PointLight,
} from 'three';
import { qualityProfile, useClockedFrame, useQuality, useReducedMotion, type Vec3 } from '@obg/renderer';
import { LEVELS, MARKET_SIZE } from '../src';
import { hazard, steelPlate, timberDeck } from './faces';
import { MARKET, NOBLE, SURFACE_Y, deckBase, noblePose, slotPose, type Layout } from './layout';
import { SlotMark } from './pieces';
import { Planet, makeGround, type Rect } from './Planet';
import { AREA_SLIDE } from './steps';
import { TABLE } from './theme';

/** A rounded mat `SURFACE_Y` thick, its corners at (x0, z0) and (x1, z1), lying on the ground. */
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
const plateMaterial = lazy(() => new MeshStandardMaterial({ color: '#ffffff', map: steelPlate(), roughness: 0.5, metalness: 0.25 }));
const deckMaterial = lazy(() => new MeshStandardMaterial({ color: '#ffffff', map: timberDeck(), roughness: 0.8 }));
/** Hazard stripes for one frame bar `len` long (the texture repeats every 0.5 units along it). */
const stripeMaterials = new Map<number, MeshStandardMaterial>();
function stripeMaterial(len: number): MeshStandardMaterial {
  const k = Math.round(len * 100);
  let m = stripeMaterials.get(k);
  if (!m) {
    const base = hazard();
    const map = base?.clone() ?? null;
    if (map) {
      map.needsUpdate = true;
      map.repeat.set(len / 0.5, 1);
    }
    stripeMaterials.set(k, (m = new MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.6, metalness: 0.2 })));
  }
  return m;
}

const iron = new MeshStandardMaterial({ color: '#3d3f45', roughness: 0.45, metalness: 0.75 });
const sleeperMat = new MeshStandardMaterial({ color: '#5e3f24', roughness: 0.85 });
const boltMat = new MeshStandardMaterial({ color: TABLE.brass, roughness: 0.35, metalness: 0.8 });
const unitBox = new BoxGeometry(1, 1, 1);
const unitCylinder = new CylinderGeometry(1, 1, 1, 24);

/** A frame of four bars round a rectangle, `w` wide and `h` tall, with bolts at the corners. */
function Frame(p: { rect: Rect; w: number; h: number; stripes: boolean }) {
  const { rect: r, w, h, stripes } = p;
  const lx = r.x1 - r.x0 + w * 2;
  const lz = r.z1 - r.z0;
  const mx = (r.x0 + r.x1) / 2;
  const mz = (r.z0 + r.z1) / 2;
  const along = stripes ? stripeMaterial(lx) : iron;
  const across = stripes ? stripeMaterial(lz) : iron;
  return (
    <group name="frame">
      <mesh geometry={unitBox} material={along} scale={[lx, h, w]} position={[mx, h / 2, r.z0 - w / 2]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={along} scale={[lx, h, w]} position={[mx, h / 2, r.z1 + w / 2]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={across} scale={[lz, h, w]} position={[r.x0 - w / 2, h / 2, mz]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
      <mesh geometry={unitBox} material={across} scale={[lz, h, w]} position={[r.x1 + w / 2, h / 2, mz]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />
      {[
        [r.x0 - w / 2, r.z0 - w / 2],
        [r.x1 + w / 2, r.z0 - w / 2],
        [r.x0 - w / 2, r.z1 + w / 2],
        [r.x1 + w / 2, r.z1 + w / 2],
      ].map(([x, z], i) => (
        <mesh key={i} geometry={unitCylinder} material={boltMat} scale={[w * 0.45, h + 0.02, w * 0.45]} position={[x!, (h + 0.02) / 2, z!]} castShadow />
      ))}
    </group>
  );
}

/** Height of the iron straps between the deck's panes: just proud of the planks, below a resting card's top. */
const STRAP_H = SURFACE_Y + 0.012;
const STRAP_W = 0.06;

/**
 * The current player's timber loading deck, iron-rimmed and split into panes by bolted iron
 * straps at `panes` (local x), one slot per pane. Drawn inside the area group, so it slides with it.
 */
export function LeatherMat(p: { rect: readonly [number, number, number, number]; panes: readonly number[] }) {
  const [x0, z0, x1, z1] = p.rect;
  const geo = useMemo(() => matGeometry(x0, z0, x1, z1, 0.05), [x0, z0, x1, z1]);
  const d = z1 - z0;
  const bolts = Math.max(2, Math.round(d / 0.45));
  return (
    <group>
      <mesh name="leather" geometry={geo} material={deckMaterial()} receiveShadow />
      <Frame rect={{ x0, z0, x1, z1 }} w={0.07} h={SURFACE_Y + 0.025} stripes={false} />
      {p.panes.map((x) => (
        <group key={x} name="strap" position={[x, 0, (z0 + z1) / 2]}>
          <mesh geometry={unitBox} material={iron} scale={[STRAP_W, STRAP_H, d]} position={[0, STRAP_H / 2, 0]} receiveShadow />
          {Array.from({ length: bolts }, (_, i) => (
            <mesh key={i} geometry={unitCylinder} material={boltMat} scale={[0.018, 0.008, 0.018]} position={[0, STRAP_H + 0.004, -d / 2 + (d / bolts) * (i + 0.5)]} />
          ))}
        </group>
      ))}
    </group>
  );
}

/** Rails the deck rides in on: two along x under it and on out through the cutting, on sleepers. */
function DeckRails(p: { rect: Rect }) {
  const { rect: r } = p;
  const len = r.x1 - r.x0;
  const sleepers = Math.floor(len / 0.5);
  return (
    <group name="deck-rails">
      {[r.z0 + 0.4, r.z1 - 0.4].map((z) => (
        <mesh key={z} geometry={unitBox} material={iron} scale={[len, 0.014, 0.05]} position={[(r.x0 + r.x1) / 2, 0.004, z]} receiveShadow />
      ))}
      <instancedMesh
        args={[unitBox, sleeperMat, sleepers]}
        receiveShadow
        ref={(m) => {
          if (!m) return;
          for (let i = 0; i < sleepers; i++) {
            const x = r.x0 + 0.25 + i * 0.5;
            // A unit box scaled into a sleeper across the rails.
            m.setMatrixAt(i, sleeperMatrix(x, (r.z0 + r.z1) / 2, r.z1 - r.z0 - 0.5));
          }
          m.instanceMatrix.needsUpdate = true;
        }}
      />
    </group>
  );
}

const sm = new Matrix4();
function sleeperMatrix(x: number, z: number, d: number): Matrix4 {
  return sm.makeScale(0.12, 0.008, d).setPosition(x, -0.004, z);
}

const brass = new MeshStandardMaterial({ color: TABLE.brass, roughness: 0.35, metalness: 0.8 });
const glass = new MeshStandardMaterial({ color: '#f5e6c8', roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
const oil = new MeshStandardMaterial({ color: '#c7862c', roughness: 0.1, transparent: true, opacity: 0.6 });
const flameMat = new MeshBasicMaterial({ color: new Color(2.4, 1.5, 0.55), toneMapped: false });
const flameGeo = new ConeGeometry(0.05, 0.18, 10);
const fontGeo = new SphereGeometry(0.24, 20, 12);

/** The work lantern on the terrace behind: its flame lights the board and, on the high tier, flickers (steady under reduced motion). */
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

/** Margin of quarry floor left round the board's pieces before the terraces start. */
const FLOOR_MARGIN = 0.3;

/**
 * The board set into a mining world: the market and the supply on a riveted steel sorting plate
 * in a hazard-striped frame, the player's timber deck riding in on rails through a cutting, all
 * sunk in a quarry whose terraces climb to the hills (see `Planet`). A work lantern lights it.
 * Props thin out on the lite and diagram tiers; things move only where the tier has ambience.
 */
export function Furniture(p: { layout: Layout }) {
  const { layout } = p;
  const tier = useQuality();
  const profile = qualityProfile(tier);
  // The plate under the nobles, the market and the supply.
  const sx = layout.supply.map(([x]) => x);
  const sz = layout.supply.map(([, z]) => z);
  const n0 = noblePose(0, LEVELS.length + 2).at;
  const plate: Rect = {
    x0: Math.min(MARKET.x0, n0[0] - NOBLE.w / 2, ...sx) - 0.45,
    x1: Math.max(MARKET.x1, -n0[0] + NOBLE.w / 2, ...sx) + 0.45,
    z0: n0[2] - NOBLE.w / 2 - 0.4,
    z1: Math.max(MARKET.z1, ...sz) + 0.45,
  };
  const plateGeo = useMemo(() => matGeometry(plate.x0, plate.z0, plate.x1, plate.z1, 0.04), [plate.x0, plate.z0, plate.x1, plate.z1]);
  // The deck's rectangle, and the cutting it slides along from the right.
  const [mx0, mz0, mx1, mz1] = layout.area.mat;
  const [ox, , oz] = layout.area.origin;
  const deck: Rect = { x0: ox + mx0, z0: oz + mz0, x1: ox + mx1, z1: oz + mz1 };
  const lane: Rect = { x0: deck.x0, z0: deck.z0, x1: deck.x1 + AREA_SLIDE + 2, z1: deck.z1 };
  const grow = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m });
  const FW = 0.14;
  const rects = useMemo(
    () => [grow(plate, FW + FLOOR_MARGIN), grow(lane, FLOOR_MARGIN)],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the values
    [plate.x0, plate.z0, plate.x1, plate.z1, lane.x0, lane.z0, lane.x1, lane.z1],
  );
  const ground = useMemo(() => makeGround(rects), [rects]);
  const lampAt: [number, number] = [plate.x1 + FW + FLOOR_MARGIN + 0.6, plate.z0 - 0.5];
  return (
    <group name="furniture">
      <Planet rects={rects} focus={rects[0]!} full={profile.propDensity === 1} animate={profile.ambient} />
      <mesh name="felt" geometry={plateGeo} material={plateMaterial()} receiveShadow />
      <Frame rect={plate} w={FW} h={SURFACE_Y + 0.05} stripes />
      <DeckRails rect={lane} />
      {LEVELS.flatMap((l) => [
        <SlotMark key={`deck:${l}`} at={deckBase(l)} />,
        ...Array.from({ length: MARKET_SIZE }, (_, i) => <SlotMark key={`${l}:${i}`} at={slotPose(l, i).at} />),
      ])}
      {/* The back left corner sits under the HUD: the lantern lights from the back right. */}
      <Lamp at={[lampAt[0], ground.height(...lampAt), lampAt[1]]} flicker={tier === 'high'} />
    </group>
  );
}
