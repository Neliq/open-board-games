import { useMemo, useRef, type Ref } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PointsMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
  type Group,
  type Mesh,
} from 'three';
import { mulberry32, useClockedFrame, useReducedMotion, type Vec3 } from '@obg/renderer';
import { PLANET, TOKEN_HEX } from './theme';

/** An axis-aligned rectangle on the table plane. */
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Quarry terraces: each step is this deep, this tall, and its wall takes the last 30% of it. */
const STEP_W = 0.95;
const STEP_H = 0.38;
const STEPS = 4;
const WALL = 0.7;

// ---------------------------------------------------------------- noise

function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function vnoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number): number {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.28 + vnoise(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.17;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- ground

/** The planet's surface: flat inside the board's rectangles, stepping up in terraces around them, then hills. */
export interface Ground {
  /** Distance outside the nearest rectangle (0 inside). */
  dist(x: number, z: number): number;
  height(x: number, z: number): number;
  /** Unit direction away from the board, on the ground plane. */
  outward(x: number, z: number): [number, number];
}

export function makeGround(rects: readonly Rect[]): Ground {
  const dist = (x: number, z: number) => {
    let best = Infinity;
    for (const r of rects) {
      const dx = Math.max(r.x0 - x, 0, x - r.x1);
      const dz = Math.max(r.z0 - z, 0, z - r.z1);
      best = Math.min(best, Math.hypot(dx, dz));
    }
    return best;
  };
  const height = (x: number, z: number) => {
    const d = dist(x, z);
    if (d <= 0) return -0.01;
    const n = fbm(x * 0.35, z * 0.35);
    let h: number;
    if (d < STEPS * STEP_W) {
      const t = d / STEP_W;
      const k = Math.floor(t);
      h = (k + smooth(WALL, 1, t - k)) * STEP_H;
    } else {
      const far = d - STEPS * STEP_W;
      h = STEPS * STEP_H + far * 0.32 + n * 2.2 * Math.min(1, far / 3);
    }
    // A little roughness everywhere off the floor.
    return h + (n - 0.5) * 0.12 * Math.min(1, d * 2) - 0.01;
  };
  const outward = (x: number, z: number): [number, number] => {
    const e = 0.05;
    const gx = dist(x + e, z) - dist(x - e, z);
    const gz = dist(x, z + e) - dist(x, z - e);
    const l = Math.hypot(gx, gz) || 1;
    return [gx / l, gz / l];
  };
  return { dist, height, outward };
}

/** Grid coordinates from a0 to a1: `fine` apart between c0 and c1, `coarse` outside. */
function axis(a0: number, a1: number, c0: number, c1: number, fine: number, coarse: number): number[] {
  const out: number[] = [];
  for (let v = a0; v < a1; v += v >= c0 && v <= c1 ? fine : coarse) out.push(v);
  out.push(a1);
  return out;
}

const tmp = new Color();
const A = new Vector3();
const B = new Vector3();
const C = new Vector3();

/** The terrain mesh: one face colour per triangle, picked by height, slope and noise. */
function terrainGeometry(g: Ground, core: Rect, fine: number): BufferGeometry {
  const pad = 18;
  const near = 7;
  const xs = axis(core.x0 - pad, core.x1 + pad, core.x0 - near, core.x1 + near, fine, 0.9);
  const zs = axis(core.z0 - pad, core.z1 + pad, core.z0 - near, core.z1 + near, fine, 0.9);
  const pos: number[] = [];
  const corner = (x: number, z: number) => [x, g.height(x, z), z] as const;
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const a = corner(xs[i]!, zs[j]!);
      const b = corner(xs[i + 1]!, zs[j]!);
      const c = corner(xs[i]!, zs[j + 1]!);
      const d = corner(xs[i + 1]!, zs[j + 1]!);
      pos.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const col = new Float32Array(pos.length);
  const pal = {
    floor: new Color(PLANET.floor),
    terrace: new Color(PLANET.terrace),
    terraceAlt: new Color(PLANET.terraceAlt),
    wall: new Color(PLANET.wall),
    hill: new Color(PLANET.hill),
    seam: new Color(PLANET.seam),
  };
  for (let t = 0; t < pos.length; t += 9) {
    A.set(pos[t]!, pos[t + 1]!, pos[t + 2]!);
    B.set(pos[t + 3]!, pos[t + 4]!, pos[t + 5]!);
    C.set(pos[t + 6]!, pos[t + 7]!, pos[t + 8]!);
    const cx = (A.x + B.x + C.x) / 3;
    const cz = (A.z + B.z + C.z) / 3;
    const ny = B.sub(A).cross(C.sub(A)).normalize().y;
    const d = g.dist(cx, cz);
    const n = fbm(cx * 0.6, cz * 0.6);
    if (d < 0.02) tmp.copy(pal.floor);
    else if (Math.abs(ny) < 0.8) tmp.copy(n > 0.62 ? pal.seam : pal.wall);
    else if (d > STEPS * STEP_W + 0.3) tmp.copy(pal.terrace).lerp(pal.hill, smooth(0, 6, d - STEPS * STEP_W) * 0.85);
    else tmp.copy(Math.floor(d / STEP_W) % 2 ? pal.terraceAlt : pal.terrace);
    tmp.multiplyScalar(0.9 + hash2(cx * 13.1, cz * 7.3) * 0.16 + (n - 0.5) * 0.2);
    for (let v = 0; v < 3; v++) col.set([tmp.r, tmp.g, tmp.b], t + v * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  return geo;
}

const terrainMat = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });

/** Seeded points on the ground where `keep` holds, at least `gap` apart. */
function scatter(g: Ground, area: Rect, n: number, seed: number, keep: (x: number, z: number, d: number) => boolean, gap = 0.6): [number, number][] {
  const rng = mulberry32(seed);
  const out: [number, number][] = [];
  for (let tries = 0; tries < n * 400 && out.length < n; tries++) {
    const x = area.x0 + rng() * (area.x1 - area.x0);
    const z = area.z0 + rng() * (area.z1 - area.z0);
    if (!keep(x, z, g.dist(x, z))) continue;
    if (out.some(([px, pz]) => Math.hypot(px - x, pz - z) < gap)) continue;
    out.push([x, z]);
  }
  return out;
}

/** True on the flat top of a terrace step (not its wall), at least `from` steps out. */
const onStep = (d: number, from = 1) => {
  if (d < from * STEP_W || d > STEPS * STEP_W) return false;
  const f = (d % STEP_W) / STEP_W;
  return f > 0.2 && f < WALL - 0.12;
};

// ---------------------------------------------------------------- crystals and rocks

const crystalGeo = new OctahedronGeometry(1, 0);
const rockGeo = new DodecahedronGeometry(1, 0);
const GEM_COLOURS = [TOKEN_HEX.blue, TOKEN_HEX.green, TOKEN_HEX.red, TOKEN_HEX.white, TOKEN_HEX.gold];
const crystalMats = new Map<string, MeshStandardMaterial>();
function crystalMaterial(hex: string): MeshStandardMaterial {
  let m = crystalMats.get(hex);
  if (!m) crystalMats.set(hex, (m = new MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.45, roughness: 0.15, flatShading: true })));
  return m;
}
const rockMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
const dummy = new Object3D();

/** Clusters of ore crystals growing at the foot of the terrace walls, in every gem colour. */
function Crystals(p: { ground: Ground; area: Rect; count: number }) {
  const { ground, area, count } = p;
  const byColour = useMemo(() => {
    const spots = scatter(ground, area, count, 0xc7a1, (_x, _z, d) => d > STEP_W * 0.5 && d < STEPS * STEP_W && (d % STEP_W) / STEP_W > WALL - 0.1 && (d % STEP_W) / STEP_W < WALL, 0.7);
    const rng = mulberry32(0x9e1);
    return GEM_COLOURS.map((hex, ci) => {
      const mine = spots.filter((_, i) => i % GEM_COLOURS.length === ci);
      const parts: { at: Vec3; s: Vec3; r: Vec3 }[] = [];
      for (const [x, z] of mine) {
        const [ox, oz] = ground.outward(x, z);
        const y = ground.height(x, z);
        for (let k = 0; k < 3; k++) {
          const w = 0.05 + rng() * 0.05;
          // Lean back toward the board, away from the wall they grow from.
          parts.push({ at: [x + (rng() - 0.5) * 0.18, y + w, z + (rng() - 0.5) * 0.18], s: [w, w * (2 + rng() * 1.5), w], r: [-oz * 0.5 + (rng() - 0.5) * 0.4, rng() * 3, ox * 0.5 + (rng() - 0.5) * 0.4] });
        }
      }
      return { hex, parts };
    });
  }, [ground, area, count]);
  return (
    <group name="crystals">
      {byColour.map(({ hex, parts }) => (
        <instancedMesh
          key={hex}
          args={[crystalGeo, crystalMaterial(hex), parts.length]}
          castShadow
          ref={(m) => {
            if (!m) return;
            parts.forEach((q, i) => {
              dummy.position.set(...q.at);
              dummy.scale.set(...q.s);
              dummy.rotation.set(...q.r);
              dummy.updateMatrix();
              m.setMatrixAt(i, dummy.matrix);
            });
            m.instanceMatrix.needsUpdate = true;
          }}
        />
      ))}
    </group>
  );
}

/** Boulders and rubble on the terraces and hills. */
function Rocks(p: { ground: Ground; area: Rect; count: number }) {
  const { ground, area, count } = p;
  const rocks = useMemo(() => {
    const rng = mulberry32(0x40c5);
    return scatter(ground, area, count, 0x40c5, (_x, _z, d) => onStep(d, 0) || d > STEPS * STEP_W + 0.4, 0.35).map(([x, z]) => {
      const s = 0.05 + rng() ** 2 * 0.3;
      return { at: [x, ground.height(x, z) + s * 0.5, z] as Vec3, s, r: rng() * 6, c: new Color(rng() < 0.5 ? PLANET.wall : PLANET.hill).multiplyScalar(0.8 + rng() * 0.4) };
    });
  }, [ground, area, count]);
  return (
    <instancedMesh
      name="rocks"
      args={[rockGeo, rockMat, rocks.length]}
      castShadow
      receiveShadow
      ref={(m) => {
        if (!m) return;
        rocks.forEach((q, i) => {
          dummy.position.set(...q.at);
          dummy.scale.set(q.s, q.s * 0.7, q.s);
          dummy.rotation.set(q.r, q.r * 2, 0);
          dummy.updateMatrix();
          m.setMatrixAt(i, dummy.matrix);
          m.setColorAt(i, q.c);
        });
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }}
    />
  );
}

// ---------------------------------------------------------------- workers

/** Workers and their kit are drawn at this scale: small beside the cards, big enough to read. */
const WORKER_SCALE = 1.5;
const box = new BoxGeometry(1, 1, 1);
const cyl = new CylinderGeometry(1, 1, 1, 10);
const ball = new SphereGeometry(1, 12, 8);
const dome = new SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
const cone = new ConeGeometry(1, 1, 8);
const suit = new MeshStandardMaterial({ color: '#e0772c', roughness: 0.7 });
const stripe = new MeshStandardMaterial({ color: '#e8f0d0', roughness: 0.4, emissive: '#6a705a', emissiveIntensity: 0.4 });
const trousers = new MeshStandardMaterial({ color: '#2f3a52', roughness: 0.8 });
const skin = new MeshStandardMaterial({ color: '#d9a47a', roughness: 0.8 });
const helmet = new MeshStandardMaterial({ color: '#f2c230', roughness: 0.35 });
const lampMat = new MeshBasicMaterial({ color: new Color(2.2, 2.0, 1.4), toneMapped: false });
const iron = new MeshStandardMaterial({ color: '#45474d', roughness: 0.45, metalness: 0.7 });
const wood = new MeshStandardMaterial({ color: '#8a5a32', roughness: 0.75 });
const rust = new MeshStandardMaterial({ color: '#7a4a2c', roughness: 0.8, metalness: 0.3 });
const ore = new MeshStandardMaterial({ color: '#5b4f48', roughness: 0.9, flatShading: true });
const sparkMat = new MeshBasicMaterial({ color: new Color(2.6, 1.8, 0.6), toneMapped: false });
const white = new MeshStandardMaterial({ color: '#e6e2da', roughness: 0.5 });
const beaconOn = new MeshBasicMaterial({ color: new Color(3, 0.4, 0.3), toneMapped: false });
const beaconOff = new MeshStandardMaterial({ color: '#5a1a14', roughness: 0.5 });

/** A little miner: suit, helmet with a lamp, legs that can walk and an arm that can swing a pickaxe. */
function MinerBody({ arm, legL, legR, pick = false }: { arm?: Ref<Group>; legL?: Ref<Group>; legR?: Ref<Group>; pick?: boolean }) {
  return (
    <group>
      <group ref={legL} position={[-0.035, 0.14, 0]}>
        <mesh geometry={box} material={trousers} scale={[0.04, 0.14, 0.045]} position={[0, -0.07, 0]} castShadow />
      </group>
      <group ref={legR} position={[0.035, 0.14, 0]}>
        <mesh geometry={box} material={trousers} scale={[0.04, 0.14, 0.045]} position={[0, -0.07, 0]} castShadow />
      </group>
      <mesh geometry={box} material={suit} scale={[0.12, 0.15, 0.07]} position={[0, 0.215, 0]} castShadow />
      <mesh geometry={box} material={stripe} scale={[0.122, 0.018, 0.072]} position={[0, 0.2, 0]} />
      <mesh geometry={box} material={suit} scale={[0.03, 0.12, 0.035]} position={[-0.075, 0.23, 0.01]} rotation={[-0.3, 0, 0.1]} castShadow />
      <mesh geometry={ball} material={skin} scale={0.045} position={[0, 0.335, 0]} castShadow />
      <mesh geometry={dome} material={helmet} scale={[0.054, 0.045, 0.058]} position={[0, 0.345, 0]} castShadow />
      <mesh geometry={ball} material={lampMat} scale={0.012} position={[0, 0.36, 0.055]} />
      <group ref={arm} position={[0.075, 0.27, 0]}>
        <mesh geometry={box} material={suit} scale={[0.03, 0.12, 0.035]} position={[0, -0.06, 0]} castShadow />
        {pick && (
          <group position={[0, -0.12, 0]}>
            <mesh geometry={cyl} material={wood} scale={[0.008, 0.2, 0.008]} position={[-0.03, -0.02, 0]} rotation={[0, 0, Math.PI / 2]} />
            <mesh geometry={box} material={iron} scale={[0.015, 0.11, 0.02]} position={[-0.12, -0.02, 0]} castShadow />
          </group>
        )}
      </group>
    </group>
  );
}

/** A miner facing the wall at `yaw`, swinging at a crystal seam; sparks fly on each strike. */
function Miner(p: { at: Vec3; yaw: number; phase: number; animate: boolean }) {
  const arm = useRef<Group>(null);
  const body = useRef<Group>(null);
  const sparks = useRef<Group>(null);
  const reduced = useReducedMotion();
  useClockedFrame((t) => {
    if (!p.animate || reduced) return;
    const c = ((t + p.phase) % 1.5) / 1.5;
    // Wind up slowly, strike fast, hold a moment.
    const up = -2.7;
    const hit = -0.9;
    const a = c < 0.62 ? hit + (up - hit) * smooth(0, 0.62, c) : c < 0.72 ? up + (hit - up) * ((c - 0.62) / 0.1) : hit;
    if (arm.current) arm.current.rotation.x = a;
    if (body.current) body.current.rotation.x = c < 0.62 ? -0.08 * smooth(0, 0.62, c) : 0.12;
    if (sparks.current) {
      const s = c >= 0.72 && c < 0.86 ? 1 - (c - 0.72) / 0.14 : 0;
      sparks.current.visible = s > 0;
      sparks.current.scale.setScalar(0.5 + (1 - s) * 1.2);
    }
  });
  return (
    <group name="miner" position={p.at} rotation={[0, p.yaw, 0]} scale={WORKER_SCALE}>
      <group ref={body}>
        <MinerBody arm={arm} pick />
      </group>
      <group ref={sparks} position={[0.06, 0.12, 0.26]} visible={false}>
        {[
          [0.03, 0.04, 0],
          [-0.04, 0.02, 0.02],
          [0.01, 0.07, -0.02],
          [0.05, -0.01, 0.01],
        ].map((q, i) => (
          <mesh key={i} geometry={box} material={sparkMat} scale={0.012} position={q as unknown as Vec3} />
        ))}
      </group>
    </group>
  );
}

/** An ore cart running back and forth on a track along a terrace, a miner pushing it. */
function CartRun(p: { from: Vec3; to: Vec3; animate: boolean }) {
  const cart = useRef<Group>(null);
  const legL = useRef<Group>(null);
  const legR = useRef<Group>(null);
  const reduced = useReducedMotion();
  const len = Math.hypot(p.to[0] - p.from[0], p.to[2] - p.from[2]) / WORKER_SCALE;
  const yaw = Math.atan2(p.to[0] - p.from[0], p.to[2] - p.from[2]);
  const sleepers = Math.floor(len / 0.18);
  useClockedFrame((t) => {
    if (!p.animate || reduced || !cart.current) return;
    // There and back over 16 s, easing at each end.
    const c = (t % 16) / 16;
    const u = c < 0.5 ? smooth(0, 0.5, c) : 1 - smooth(0.5, 1, c);
    cart.current.position.z = 0.35 + u * (len - 0.9);
    const moving = Math.abs(Math.sin(c * Math.PI * 2)) > 0.15;
    const s = moving ? Math.sin(t * 9) * 0.5 : 0;
    if (legL.current) legL.current.rotation.x = s;
    if (legR.current) legR.current.rotation.x = -s;
  });
  return (
    <group name="cart-run" position={p.from} rotation={[0, yaw, 0]} scale={WORKER_SCALE}>
      {[-0.09, 0.09].map((x) => (
        <mesh key={x} geometry={box} material={iron} scale={[0.018, 0.02, len]} position={[x, 0.025, len / 2]} receiveShadow />
      ))}
      <instancedMesh
        args={[box, wood, sleepers]}
        receiveShadow
        ref={(m) => {
          if (!m) return;
          for (let i = 0; i < sleepers; i++) {
            dummy.position.set(0, 0.008, 0.09 + i * 0.18);
            dummy.scale.set(0.28, 0.016, 0.05);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            m.setMatrixAt(i, dummy.matrix);
          }
          m.instanceMatrix.needsUpdate = true;
        }}
      />
      <group ref={cart} position={[0, 0, 0.35]}>
        {[-0.08, 0.08].flatMap((z) =>
          [-0.09, 0.09].map((x) => <mesh key={`${x}${z}`} geometry={cyl} material={iron} rotation={[0, 0, Math.PI / 2]} scale={[0.035, 0.02, 0.035]} position={[x, 0.06, z]} />),
        )}
        <mesh geometry={box} material={rust} scale={[0.22, 0.12, 0.3]} position={[0, 0.15, 0]} castShadow />
        <mesh geometry={box} material={iron} scale={[0.24, 0.02, 0.32]} position={[0, 0.215, 0]} />
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} geometry={i === 2 ? crystalGeo : rockGeo} material={i === 2 ? crystalMaterial(TOKEN_HEX.blue) : ore} scale={0.045} position={[((i % 3) - 1) * 0.06, 0.235, (i - 2) * 0.05]} rotation={[i, i * 2, 0]} castShadow />
        ))}
        {/* The pusher, behind the cart. */}
        <group position={[0, 0, -0.32]}>
          <MinerBody legL={legL} legR={legR} />
        </group>
      </group>
    </group>
  );
}

/** A drilling rig on the hills: a lattice derrick, a turning bit that bobs, a blinking beacon. */
function DrillRig(p: { at: Vec3; animate: boolean }) {
  const bit = useRef<Group>(null);
  const beacon = useRef<Mesh>(null);
  const reduced = useReducedMotion();
  useClockedFrame((t) => {
    if (!p.animate || reduced) return;
    if (bit.current) {
      bit.current.rotation.y = t * 6;
      bit.current.position.y = 0.45 + Math.sin(t * 1.3) * 0.12;
    }
    if (beacon.current) beacon.current.material = Math.floor(t * 1.5) % 2 ? beaconOn : beaconOff;
  });
  const H = 1.5;
  return (
    <group name="drill-rig" position={p.at}>
      <mesh geometry={box} material={iron} scale={[0.7, 0.08, 0.7]} position={[0, 0.04, 0]} castShadow receiveShadow />
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz], i) => (
        <mesh key={i} geometry={box} material={rust} scale={[0.04, H, 0.04]} position={[sx! * 0.2, H / 2, sz! * 0.2]} rotation={[sz! * 0.1, 0, -sx! * 0.1]} castShadow />
      ))}
      {[0.4, 0.8, 1.2].map((y) => (
        <mesh key={y} geometry={box} material={rust} scale={[0.44 - y * 0.12, 0.03, 0.44 - y * 0.12]} position={[0, y, 0]} />
      ))}
      <mesh geometry={box} material={iron} scale={[0.16, 0.12, 0.16]} position={[0, H, 0]} castShadow />
      <group ref={bit} position={[0, 0.45, 0]}>
        <mesh geometry={cyl} material={iron} scale={[0.03, 0.9, 0.03]} position={[0, 0.3, 0]} />
        <mesh geometry={cone} material={white} scale={[0.07, 0.2, 0.07]} position={[0, -0.2, 0]} rotation={[Math.PI, 0, 0]} />
      </group>
      <mesh ref={beacon} geometry={ball} material={beaconOn} scale={0.04} position={[0, H + 0.1, 0]} />
      <mesh geometry={box} material={white} scale={[0.3, 0.22, 0.24]} position={[0.42, 0.19, 0]} castShadow />
    </group>
  );
}

/** A six-wheeled survey rover driving a loop over the hills, following the ground. */
function Rover(p: { ground: Ground; centre: [number, number]; radius: number; animate: boolean }) {
  const ref = useRef<Group>(null);
  const dish = useRef<Group>(null);
  const reduced = useReducedMotion();
  const place = (a: number) => {
    const g = ref.current;
    if (!g) return;
    const x = p.centre[0] + Math.cos(a) * p.radius;
    const z = p.centre[1] + Math.sin(a) * p.radius;
    g.position.set(x, p.ground.height(x, z), z);
    g.rotation.y = -a;
  };
  useClockedFrame((t) => {
    const a = p.animate && !reduced ? t * 0.12 : 0.6;
    place(a);
    if (dish.current) dish.current.rotation.y = p.animate && !reduced ? t * 0.8 : 0.5;
  });
  return (
    <group name="rover" ref={ref} scale={WORKER_SCALE}>
      {[-0.15, 0, 0.15].flatMap((x) =>
        [-0.13, 0.13].map((z) => <mesh key={`${x}${z}`} geometry={cyl} material={trousers} rotation={[Math.PI / 2, 0, 0]} scale={[0.055, 0.05, 0.055]} position={[x, 0.055, z]} castShadow />),
      )}
      <mesh geometry={box} material={white} scale={[0.42, 0.1, 0.22]} position={[0, 0.14, 0]} castShadow />
      <mesh geometry={box} material={iron} scale={[0.14, 0.08, 0.16]} position={[0.1, 0.23, 0]} castShadow />
      <mesh geometry={cyl} material={iron} scale={[0.01, 0.2, 0.01]} position={[-0.12, 0.29, 0]} />
      <group ref={dish} position={[-0.12, 0.4, 0]}>
        <mesh geometry={dome} material={white} scale={[0.07, 0.03, 0.07]} rotation={[Math.PI, 0, 0]} />
      </group>
      <mesh geometry={ball} material={lampMat} scale={0.015} position={[0.21, 0.16, 0.06]} />
      <mesh geometry={ball} material={lampMat} scale={0.015} position={[0.21, 0.16, -0.06]} />
    </group>
  );
}

// ---------------------------------------------------------------- sky

const starMat = new PointsMaterial({ color: '#ffffff', size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false });
const planetMat = new MeshStandardMaterial({ color: '#d08a5a', emissive: '#3a1c10', emissiveIntensity: 0.6, roughness: 0.9 });
const ringMat = new MeshStandardMaterial({ color: '#e8d3a2', emissive: '#3a3020', emissiveIntensity: 0.5, roughness: 0.7, side: DoubleSide, transparent: true, opacity: 0.8 });
const moonMat = new MeshStandardMaterial({ color: '#bfc6d6', emissive: '#22262e', roughness: 0.9 });
const ringGeo = new RingGeometry(1.35, 2.1, 64);

/** Stars on a dome over the quarry, and a ringed gas giant with a moon low in the sky behind it. */
function Sky(p: { centre: Vec3 }) {
  const stars = useMemo(() => {
    const rng = mulberry32(0x57a5);
    const pts = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = rng() * Math.PI * 2;
      const e = 0.05 + rng() * 1.4;
      const r = 70;
      pts.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pts, 3));
    return g;
  }, []);
  const [cx, , cz] = p.centre;
  return (
    <group name="sky">
      <points geometry={stars} material={starMat} position={[cx, 0, cz]} />
      <group position={[cx - 16, 16, cz - 52]}>
        <mesh geometry={ball} material={planetMat} scale={8} />
        <mesh geometry={ringGeo} material={ringMat} scale={8} rotation={[-1.2, 0.2, 0.3]} />
      </group>
      <mesh geometry={ball} material={moonMat} scale={2} position={[cx + 22, 22, cz - 48]} />
    </group>
  );
}

// ---------------------------------------------------------------- the planet

/**
 * The mining world the board is set into: a quarry floor flush with the board's rectangles
 * (`rects`), terraces cut in steps around it, rolling hills beyond, ore crystals at the foot of
 * the walls, rubble, and on fuller tiers the miners, an ore cart, a drilling rig, a rover and
 * the sky. `focus` is the market's rectangle; props are placed around it where the camera sees.
 */
export function Planet(p: { rects: readonly Rect[]; focus: Rect; full: boolean; animate: boolean }) {
  const { rects, focus, full, animate } = p;
  const key = rects.map((r) => `${r.x0},${r.z0},${r.x1},${r.z1}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the rectangles' values
  const ground = useMemo(() => makeGround(rects), [key]);
  const core = useMemo<Rect>(
    () => ({ x0: Math.min(...rects.map((r) => r.x0)), z0: Math.min(...rects.map((r) => r.z0)), x1: Math.max(...rects.map((r) => r.x1)), z1: Math.max(...rects.map((r) => r.z1)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the rectangles' values
    [key],
  );
  const terrain = useMemo(() => terrainGeometry(ground, core, full ? 0.2 : 0.3), [ground, core, full]);
  // Where the camera looks: round the market, a little in front of it and well behind.
  const seen = useMemo<Rect>(() => ({ x0: focus.x0 - 6, z0: focus.z0 - 6, x1: focus.x1 + 6, z1: focus.z1 + 1.5 }), [focus]);
  const miners = useMemo(() => {
    const spots = scatter(ground, seen, full ? 6 : 3, 0x313e, (_x, _z, d) => d > STEP_W * 0.3 && d < STEP_W * 3 && Math.abs((d % STEP_W) / STEP_W - (WALL - 0.22)) < 0.06, 1.6);
    return spots.map(([x, z], i) => {
      const [ox, oz] = ground.outward(x, z);
      return { at: [x, ground.height(x, z), z] as Vec3, yaw: Math.atan2(ox, oz), phase: i * 0.37 };
    });
  }, [ground, seen, full]);
  // The cart runs along the second terrace left of the market, as far as that terrace stays clear of the cutting.
  const track = useMemo(() => {
    const x = focus.x0 - STEP_W * 1.4;
    const want = STEP_W * 1.4 - 0.01;
    let z0 = focus.z0;
    let z1 = z0;
    for (let z = focus.z0; z <= focus.z1; z += 0.05) if (ground.dist(x, z) >= want) z1 = z;
    while (z0 < z1 && ground.dist(x, z0) < want) z0 += 0.05;
    return { x, z0: z0 + 0.2, z1: z1 - 0.2, y: ground.height(x, (z0 + z1) / 2) };
  }, [ground, focus]);
  const centre: Vec3 = [(core.x0 + core.x1) / 2, 0, (core.z0 + core.z1) / 2];
  const rig: [number, number] = [focus.x1 + STEP_W * 2.6, focus.z0 + 1.0];
  return (
    <group name="planet">
      <mesh name="terrain" geometry={terrain} material={terrainMat} receiveShadow castShadow />
      <Crystals ground={ground} area={seen} count={full ? 40 : 20} />
      <Rocks ground={ground} area={seen} count={full ? 140 : 60} />
      {miners.map((m, i) => (
        <Miner key={i} {...m} animate={animate} />
      ))}
      {track.z1 - track.z0 > 1.5 && <CartRun from={[track.x, track.y, track.z0]} to={[track.x, track.y, track.z1]} animate={animate} />}
      {full && (
        <>
          <DrillRig at={[rig[0], ground.height(...rig), rig[1]]} animate={animate} />
          <Rover ground={ground} centre={[focus.x0 - STEP_W * 4.2, focus.z0 + 0.6]} radius={0.9} animate={animate} />
          <Sky centre={centre} />
        </>
      )}
    </group>
  );
}
