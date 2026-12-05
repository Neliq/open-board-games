import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cache = new Map<string, unknown>();

/** Built on first use and shared by every canvas (a rulebook page holds many). */
export function shared<T>(key: string, make: () => T): T {
  let v = cache.get(key) as T | undefined;
  if (v === undefined) {
    v = make();
    cache.set(key, v);
  }
  return v;
}

/**
 * Paints `g` for merging: non-indexed, only position and colour kept, every vertex `color`, or the
 * colour `color(x, y, z)` gives per vertex (used for banding by height).
 */
export function paint(g: BufferGeometry, color: string | ((x: number, y: number, z: number) => Color)): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  for (const name of Object.keys(flat.attributes)) if (name !== 'position') flat.deleteAttribute(name);
  const pos = flat.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const one = typeof color === 'string' ? new Color(color) : null;
  for (let i = 0; i < pos.count; i++) (one ?? (color as (x: number, y: number, z: number) => Color)(pos.getX(i), pos.getY(i), pos.getZ(i))).toArray(colors, i * 3);
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return flat;
}

/** Merges painted parts into one geometry (one draw call); normals are left to flat shading. */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  if (!out) throw new Error('cloudwrights: geometries could not be merged');
  out.computeVertexNormals();
  return out;
}

/** A deterministic wobble for a vertex at (x, y, z) in [-1, 1]: vertices that coincide move together, so seams stay shut. */
export function wobble(x: number, y: number, z: number, seed: number, axis: number): number {
  let h = Math.imul(Math.round(x * 1000) ^ seed, 0x27d4eb2d) ^ Math.imul(Math.round(y * 1000), 0x165667b1) ^ Math.imul(Math.round(z * 1000), 0x9e3779b1) ^ Math.imul(axis + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

/** Shifts every vertex of `g` by up to `amount` (per axis, scaled by `scale`), seeded and seam-safe. */
export function roughen(g: BufferGeometry, seed: number, amount: number, scale: readonly [number, number, number] = [1, 1, 1]): BufferGeometry {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(
      i,
      x + wobble(x, y, z, seed, 0) * amount * scale[0],
      y + wobble(x, y, z, seed, 1) * amount * scale[1],
      z + wobble(x, y, z, seed, 2) * amount * scale[2],
    );
  }
  return g;
}

/** Mixes the colours of a vertical band: `stops` from top (y = y0) to bottom (y = y1). */
export function band(stops: readonly string[], y0: number, y1: number): (x: number, y: number) => Color {
  const cs = stops.map((s) => new Color(s));
  return (_x, y) => {
    const t = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1))) * (cs.length - 1);
    const i = Math.min(cs.length - 2, Math.floor(t));
    return cs[i]!.clone().lerp(cs[i + 1]!, t - i);
  };
}

/** The flat-shaded, vertex-coloured material most of the diorama is made of. */
export const matte = (): MeshStandardMaterial =>
  shared('mat:matte', () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88 }));

/** For crystal and gold: shinier, with a faint glow so they catch the eye (and bloom on the high tier). */
export const glint = (): MeshStandardMaterial =>
  shared(
    'mat:glint',
    () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.25, metalness: 0.45, emissive: '#ffffff', emissiveIntensity: 0.16 }),
  );
