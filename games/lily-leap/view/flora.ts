import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Object3D,
  SphereGeometry,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Colors baked into the merged geometries (their materials use vertex colors). */
export const COLORS = {
  stoneSide: '#8d948c',
  stoneMoss: '#6f9a55',
  stoneTop: '#aeb5ac',
  padBase: '#4f9a3c',
  padTop: '#6cbf4e',
  vein: '#8fd46a',
  petalOuter: '#e98fb5',
  petalMid: '#f4b6cf',
  petalInner: '#fbe3ee',
  centre: '#f2cb4c',
} as const;

/** Notch cut out of a lily pad, in radians. */
export const NOTCH = 0.55;
/** Lily pad radius, and the height of its top surface (frogs stand on it). */
export const PAD_RADIUS = 0.58;
export const PAD_SURFACE = 0.2;
/** Top of the stepping stone the pad rests on. */
export const STONE_TOP = 0.185;

function paint(g: BufferGeometry, hex: string): BufferGeometry {
  const c = new Color(hex);
  const n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  if (!out) throw new Error('flora: geometries could not be merged');
  return out;
}

let stone: BufferGeometry | undefined;
/** A low hex stepping stone: grey flanks, a mossy top. Flat shaded; vertex colors. */
export function stoneGeometry(): BufferGeometry {
  if (!stone) {
    const g = new CylinderGeometry(0.9, 0.97, 0.29, 6);
    g.translate(0, STONE_TOP - 0.16, 0);
    const pos = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const side = new Color(COLORS.stoneSide);
    const moss = new Color(COLORS.stoneMoss);
    const top = new Color(COLORS.stoneTop);
    for (let i = 0; i < pos.count; i++) {
      // Grey slab; moss only creeps onto two of the six top corners.
      const onTop = normal.getY(i) > 0.9;
      const corner = Math.atan2(pos.getX(i), pos.getZ(i));
      const mossy = onTop && Math.hypot(pos.getX(i), pos.getZ(i)) > 0.5 && Math.round(corner / (Math.PI / 3)) % 3 === 0;
      (mossy ? moss : onTop ? top : side).toArray(colors, i * 3);
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    stone = g;
  }
  return stone;
}

let pad: BufferGeometry | undefined;
/**
 * A lily pad with a notch cut towards +x: rim, smooth top and seven veins, as one geometry.
 * The top surface is at `PAD_SURFACE`.
 */
export function padGeometry(): BufferGeometry {
  if (!pad) {
    const len = Math.PI * 2 - NOTCH;
    // Cylinder angles run from +z towards +x; circle angles run from +x towards -z once laid flat.
    const rim = new CylinderGeometry(
      PAD_RADIUS,
      PAD_RADIUS - 0.04,
      PAD_SURFACE - STONE_TOP,
      28,
      1,
      true,
      NOTCH / 2 + Math.PI / 2,
      len,
    );
    rim.translate(0, (PAD_SURFACE + STONE_TOP) / 2, 0);
    const top = new CircleGeometry(PAD_RADIUS, 28, NOTCH / 2, len);
    top.rotateX(-Math.PI / 2);
    top.translate(0, PAD_SURFACE, 0);
    const parts: BufferGeometry[] = [paint(rim, COLORS.padBase), paint(top, COLORS.padTop)];
    for (let i = 0; i < 7; i++) {
      const a = NOTCH / 2 + ((i + 0.5) / 7) * len;
      const vein = new BoxGeometry(0.46, 0.008, 0.025);
      vein.rotateY(a);
      vein.translate(Math.cos(a) * 0.28, PAD_SURFACE + 0.004, -Math.sin(a) * 0.28);
      parts.push(paint(vein, COLORS.vein));
    }
    pad = merge(parts);
  }
  return pad;
}

interface PetalRing {
  count: number;
  radius: number;
  /** Tilt away from upright, in radians. */
  tilt: number;
  length: number;
  width: number;
  color: string;
  /** Angular offset, so rings do not line up. */
  twist: number;
}

function petals(rings: PetalRing[], centre?: { radius: number; height: number }): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const o = new Object3D();
  for (const r of rings) {
    for (let i = 0; i < r.count; i++) {
      const a = (i / r.count) * Math.PI * 2 + r.twist;
      const p = new SphereGeometry(1, 6, 4);
      p.scale(0.07, r.length / 2, r.width / 2);
      p.translate(0, r.length / 2, 0);
      o.position.set(Math.cos(a) * r.radius, 0, Math.sin(a) * r.radius);
      o.rotation.set(0, -a, -r.tilt);
      o.updateMatrix();
      p.applyMatrix4(o.matrix);
      parts.push(paint(p, r.color));
    }
  }
  if (centre) {
    const c = new CylinderGeometry(centre.radius, centre.radius * 0.85, centre.height, 8);
    c.translate(0, centre.height / 2, 0);
    parts.push(paint(c, COLORS.centre));
  }
  return merge(parts);
}

let flower: BufferGeometry | undefined;
/** The small flower some pads carry: two petal rings round a golden eye, base at y = 0. */
export function flowerGeometry(): BufferGeometry {
  flower ??= petals(
    [
      { count: 7, radius: 0.1, tilt: 0.9, length: 0.5, width: 0.3, color: COLORS.petalOuter, twist: 0 },
      { count: 5, radius: 0.06, tilt: 0.4, length: 0.5, width: 0.28, color: COLORS.petalInner, twist: 0.4 },
    ],
    { radius: 0.09, height: 0.22 },
  );
  return flower;
}

let lotus: BufferGeometry | undefined;
/** The Golden Lotus' petals: three open rings round a clear middle where the frogs stand. */
export function lotusPetalGeometry(): BufferGeometry {
  lotus ??= petals([
    { count: 10, radius: 0.64, tilt: 1.0, length: 0.46, width: 0.4, color: COLORS.petalOuter, twist: 0 },
    { count: 8, radius: 0.52, tilt: 0.62, length: 0.45, width: 0.36, color: COLORS.petalMid, twist: 0.3 },
    { count: 6, radius: 0.42, tilt: 0.3, length: 0.42, width: 0.32, color: COLORS.petalInner, twist: 0.6 },
  ]);
  return lotus;
}
