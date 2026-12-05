import { useEffect, useMemo, type ReactNode } from 'react';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  ExtrudeGeometry,
  IcosahedronGeometry,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Shape,
  ShaderMaterial,
  Vector2,
  type BufferGeometry,
  type Group,
} from 'three';
import { DIRECTIONS, hexKey, hexToPixel, parseHex, type HexKey } from '@obg/components/boards/hex';
import type { GameState } from '@obg/engine';
import { hashSeed, mulberry32, qualityProfile, useClockedFrame, useQuality } from '@obg/renderer';
import { BOARD, tileAt, type CloudwrightsG, type TileKind, type TileProps } from '../src';
import { ISLAND_RADIUS, tileWorld } from './layout';
import { band, glint, matte, merge, paint, roughen, shared } from './mesh';
import { STONE_SPOT, placeProps, type PlacedProp } from './props';
import { CLOUD_HEX, PROP_HEX, ROCK, STONE_HEX, TILE_HEX, UNKNOWN_TOP } from './theme';

const TOP_DEPTH = 0.14;
const BEVEL = 0.06;
/** Bottom of the grass slab, of the soil band and the rock's tip. */
const SLAB_BOTTOM = -(TOP_DEPTH + 2 * BEVEL);
const SOIL_BOTTOM = -0.6;
const ROCK_TIP = -2.25;

/** A pointy-top hexagon with softened corners, laid out so that shape y is world -z once extruded. */
function hexShape(r: number, round: number): Shape {
  const pts = Array.from({ length: 6 }, (_, i) => new Vector2(r * Math.sin((i * Math.PI) / 3), -r * Math.cos((i * Math.PI) / 3)));
  const s = new Shape();
  pts.forEach((p, i) => {
    const a = p.clone().lerp(pts[(i + 5) % 6]!, round / r);
    const b = p.clone().lerp(pts[(i + 1) % 6]!, round / r);
    if (i === 0) s.moveTo(a.x, a.y);
    else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  s.closePath();
  return s;
}

/**
 * One floating island: a bevelled hex of turf, a band of soil and a jagged rock hanging into the
 * sky, with a few smaller spikes under it. Seeded by its hex, so every island has its own rock.
 */
export function islandGeometry(k: HexKey, kind: TileKind | null): BufferGeometry {
  return shared(`island:${k}:${kind ?? 'unknown'}`, () => {
    const seed = hashSeed(`island:${k}`);
    const rng = mulberry32(seed);
    const top = kind ? TILE_HEX[kind] : UNKNOWN_TOP;
    const slab = new ExtrudeGeometry(hexShape(ISLAND_RADIUS - BEVEL, 0.16), {
      depth: TOP_DEPTH,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 1,
      curveSegments: 3,
    });
    slab.rotateX(-Math.PI / 2).translate(0, -(TOP_DEPTH + BEVEL), 0);
    const soil = new CylinderGeometry(ISLAND_RADIUS * 0.97, ISLAND_RADIUS * 0.88, SLAB_BOTTOM - SOIL_BOTTOM, 6, 1).translate(0, (SLAB_BOTTOM + SOIL_BOTTOM) / 2 - 0.02, 0);
    roughen(soil, seed, 0.05, [1, 0.25, 1]);
    const rock = new ConeGeometry(ISLAND_RADIUS * 0.84, SOIL_BOTTOM - ROCK_TIP, 9, 4).rotateX(Math.PI).translate(0, (SOIL_BOTTOM + ROCK_TIP) / 2 - 0.02, 0);
    rock.rotateY(rng() * Math.PI);
    roughen(rock, seed, 0.16, [1, 0.5, 1]);
    const spikes = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => {
      const a = rng() * Math.PI * 2;
      const d = 0.35 + rng() * 0.35;
      const h = 0.45 + rng() * 0.5;
      const g = new ConeGeometry(0.16 + rng() * 0.14, h, 6, 2)
        .rotateX(Math.PI)
        .translate(Math.cos(a) * d, SOIL_BOTTOM - 0.25 - h / 2, Math.sin(a) * d);
      return paint(roughen(g, seed + 7, 0.05), band([ROCK.rock, ROCK.deep], SOIL_BOTTOM - 0.2, SOIL_BOTTOM - 0.3 - h));
    });
    return merge([
      paint(slab, band([top.top, top.edge, ROCK.soil], 0, SLAB_BOTTOM)),
      paint(soil, band([ROCK.soil, '#6a4c35'], SLAB_BOTTOM, SOIL_BOTTOM)),
      paint(rock, band([ROCK.soil, ROCK.rock, ROCK.rock, ROCK.deep], SOIL_BOTTOM, ROCK_TIP)),
      ...spikes,
    ]);
  });
}

/** Places a prop part: scaled, turned and moved to the prop's spot on the island. */
function at(g: BufferGeometry, p: PlacedProp): BufferGeometry {
  return g.scale(p.scale, p.scale, p.scale).rotateY(p.rotation).translate(p.x, 0, p.z);
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)]!;
}

/** The dressing of an island as two meshes' worth of geometry: matte (trees, wheat, stone) and glint (crystal, gold). */
function dressing(k: HexKey, kind: TileKind, density: 1 | 0.5): { matte: BufferGeometry | null; glint: BufferGeometry | null } {
  return shared(`dress:${k}:${kind}:${density}`, () => {
    const seed = hashSeed(`dress:${k}`);
    const dull: BufferGeometry[] = [];
    const shiny: BufferGeometry[] = [];
    placeProps(kind, seed, density).forEach((p, i) => {
      const rng = mulberry32(seed + i * 101);
      switch (p.kind) {
        case 'pine': {
          const leaf = pick(rng, PROP_HEX.pine);
          dull.push(paint(at(new CylinderGeometry(0.035, 0.05, 0.2, 6).translate(0, 0.1, 0), p), PROP_HEX.trunk));
          [
            [0.2, 0.3, 0.28],
            [0.16, 0.26, 0.42],
            [0.11, 0.22, 0.55],
          ].forEach(([r, h, y], j) => {
            const c = new Color(leaf).offsetHSL(0, 0, j * 0.03).getStyle();
            dull.push(paint(at(new ConeGeometry(r!, h!, 7).translate(0, y!, 0), p), c));
          });
          break;
        }
        case 'bush':
          dull.push(paint(at(roughen(new IcosahedronGeometry(0.11, 0), seed + i, 0.02).scale(1, 0.75, 1).translate(0, 0.07, 0), p), PROP_HEX.bush));
          break;
        case 'wheat':
          for (let j = 0; j < 3; j++) {
            const a = (j / 3) * Math.PI * 2;
            const stalk = new ConeGeometry(0.03, 0.27, 4).rotateZ((rng() - 0.5) * 0.4).translate(Math.cos(a) * 0.035, 0.13, Math.sin(a) * 0.035);
            dull.push(paint(at(stalk, p), pick(rng, PROP_HEX.wheat)));
          }
          break;
        case 'hay':
          dull.push(paint(at(new CylinderGeometry(0.13, 0.14, 0.12, 9).translate(0, 0.06, 0), p), PROP_HEX.hay));
          dull.push(paint(at(new ConeGeometry(0.135, 0.13, 9).translate(0, 0.185, 0), p), new Color(PROP_HEX.hay).offsetHSL(0, 0, 0.05).getStyle()));
          break;
        case 'block':
          dull.push(paint(at(new BoxGeometry(0.22, 0.15, 0.17).translate(0, 0.075, 0), p), pick(rng, PROP_HEX.stone)));
          if (rng() < 0.5) dull.push(paint(at(new BoxGeometry(0.16, 0.12, 0.13).rotateY(0.5).translate(0.01, 0.21, 0), p), pick(rng, PROP_HEX.stone)));
          break;
        case 'rock':
          dull.push(paint(at(roughen(new DodecahedronGeometry(0.1, 0), seed + i, 0.02).scale(1, 0.7, 1).translate(0, 0.05, 0), p), pick(rng, PROP_HEX.rock)));
          break;
        case 'spire':
          // A cluster: one tall spire and two short ones leaning out from it.
          [
            [0, 0, 1, 0],
            [0.07, 0.6, 0.55, 0.35],
            [-0.06, 2.4, 0.45, -0.4],
          ].forEach(([d, a, h, tilt]) => {
            const g = new OctahedronGeometry(1, 0).scale(0.095, 0.38 * h!, 0.095).translate(0, 0.28 * h!, 0).rotateZ(tilt!).translate(Math.cos(a!) * d!, 0, Math.sin(a!) * d!);
            shiny.push(paint(at(g, p), pick(rng, PROP_HEX.crystal)));
          });
          break;
        case 'seam':
          dull.push(paint(at(roughen(new DodecahedronGeometry(0.16, 0), seed + i, 0.03).scale(1, 0.7, 1).translate(0, 0.08, 0), p), pick(rng, PROP_HEX.rock)));
          for (let j = 0; j < 2; j++) {
            const vein = new BoxGeometry(0.24, 0.025, 0.035).rotateZ(0.25 - j * 0.5).rotateY(j * 1.2).translate(0, 0.12 + j * 0.02, 0);
            shiny.push(paint(at(vein, p), PROP_HEX.gold));
          }
          break;
        case 'nugget':
          shiny.push(paint(at(new IcosahedronGeometry(0.045, 0).translate(0, 0.03, 0), p), PROP_HEX.gold));
          break;
      }
    });
    return { matte: dull.length > 0 ? merge(dull) : null, glint: shiny.length > 0 ? merge(shiny) : null };
  });
}

/** Pip spots on a die face, in units of the face's half-width. */
export const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
};

const STONE = { w: 0.6, h: 0.6, d: 0.2, lean: 0.62, pip: 0.064, spread: 0.17 };

/** The standing stone with `face` carved on its front, leaning back so the pips face the camera. */
function stoneGeometry(face: number): BufferGeometry {
  return shared(`stone:${face}`, () => {
    const c = STONE.h / 2;
    const parts = [
      paint(new BoxGeometry(STONE.w, STONE.h, STONE.d).translate(0, c, 0), STONE_HEX.side),
      paint(new PlaneGeometry(STONE.w - 0.08, STONE.h - 0.08).translate(0, c, STONE.d / 2 + 0.002), STONE_HEX.face),
      ...(PIPS[face] ?? []).map(([px, py]) =>
        paint(
          new CylinderGeometry(STONE.pip, STONE.pip, 0.02, 10).rotateX(Math.PI / 2).translate(px * STONE.spread, c + py * STONE.spread, STONE.d / 2 + 0.006),
          STONE_HEX.pip,
        ),
      ),
    ];
    return merge(parts)
      .rotateX(-STONE.lean)
      .translate(STONE_SPOT.x, -0.05, STONE_SPOT.z);
  });
}

/** Ten puffs heaped over an island, white on top and a touch of blue underneath. Seeded by hex. */
function cloudGeometry(k: HexKey): BufferGeometry {
  return shared(`cloud:${k}`, () => {
    const rng = mulberry32(hashSeed(`cloud:${k}`));
    const puffs: BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5;
      const d = 0.58 + rng() * 0.16;
      const s = 0.34 + rng() * 0.12;
      puffs.push(new IcosahedronGeometry(1, 1).scale(s, s * 0.74, s).translate(Math.cos(a) * d, 0.2 + rng() * 0.16, Math.sin(a) * d));
    }
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI * 2;
      const s = 0.42 + rng() * 0.1;
      puffs.push(new IcosahedronGeometry(1, 1).scale(s, s * 0.76, s).translate(Math.cos(a) * 0.24, 0.42 + rng() * 0.12, Math.sin(a) * 0.24));
    }
    return merge(puffs.map((g) => paint(g, band([CLOUD_HEX, CLOUD_HEX, '#d9e5f4'], 1, 0))));
  });
}

/** A sheet of falling water, foam streaks scrolling down it; the time uniform is shared by every fall. */
const waterfallMaterial = () =>
  shared(
    'mat:waterfall',
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uWater: { value: new Color(PROP_HEX.water) }, uFoam: { value: new Color(PROP_HEX.foam) } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform float uTime; uniform vec3 uWater; uniform vec3 uFoam; varying vec2 vUv;
          void main() {
            float lane = sin(vUv.x * 31.0) * 0.5 + 0.5;
            float flow = fract(vUv.y * 2.5 + uTime * (0.9 + 0.4 * lane));
            float foam = smoothstep(0.55, 1.0, flow) * (0.6 + 0.4 * lane);
            float sides = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
            float fade = smoothstep(0.0, 0.45, vUv.y);
            gl_FragColor = vec4(mix(uWater, uFoam, foam), (0.62 + 0.35 * foam) * sides * fade);
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
  );
const FALL = { w: 0.42, h: 2.2 };
const fallGeometry = () => shared('geo:fall', () => new PlaneGeometry(FALL.w, FALL.h).translate(0, -FALL.h / 2, 0));
const lipGeometry = () => shared('geo:lip', () => new BoxGeometry(FALL.w - 0.06, 0.03, 0.34).translate(0, 0.004, -0.17));
const waterMaterial = () => shared('mat:water', () => new MeshStandardMaterial({ color: PROP_HEX.water, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.8 }));

/** Which open front side of an island (toward the camera) a waterfall pours from, if any. Seeded by hex. */
export function waterfallSide(k: HexKey): number | null {
  const h = parseHex(k);
  const open = [4, 5].filter((i) => !BOARD.tiles.includes(hexKey({ q: h.q + DIRECTIONS[i]!.q, r: h.r + DIRECTIONS[i]!.r })));
  if (open.length === 0) return null;
  const rng = mulberry32(hashSeed(`fall:${k}`));
  return rng() < 0.6 ? open[Math.floor(rng() * open.length)]! : null;
}

function Waterfall(p: { side: number }) {
  const d = hexToPixel(DIRECTIONS[p.side]!, 1);
  const len = Math.hypot(d.x, d.z);
  const apothem = ISLAND_RADIUS * Math.cos(Math.PI / 6) - 0.03;
  return (
    <group name="waterfall" position={[(d.x / len) * apothem, -0.02, (d.z / len) * apothem]} rotation={[0, Math.atan2(d.x, d.z), 0]}>
      <mesh geometry={lipGeometry()} material={waterMaterial()} />
      <mesh geometry={fallGeometry()} material={waterfallMaterial()} rotation={[-0.08, 0, 0]} renderOrder={2} />
    </group>
  );
}

/** A cloud heaped over a face-down island; its own material, so a flip can fade just this one. */
function CloudWrap(p: { k: HexKey }) {
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, transparent: true, emissive: '#ffffff', emissiveIntensity: 0.1 }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={cloudGeometry(p.k)} material={material} castShadow />;
}

/** A face-up island: its rock and turf, dressing, standing stone and (sometimes) a waterfall. */
function DressedIsland(p: { k: HexKey; tile: TileProps; density: 1 | 0.5 }) {
  const { k, tile, density } = p;
  const dress = dressing(k, tile.kind, density);
  const side = waterfallSide(k);
  return (
    <>
      <mesh geometry={islandGeometry(k, tile.kind)} material={matte()} castShadow receiveShadow />
      {dress.matte && <mesh geometry={dress.matte} material={matte()} castShadow receiveShadow />}
      {dress.glint && <mesh geometry={dress.glint} material={glint()} castShadow />}
      <mesh name={`stone:${tile.face}`} geometry={stoneGeometry(tile.face)} material={matte()} castShadow receiveShadow />
      {side !== null && <Waterfall side={side} />}
    </>
  );
}

/**
 * Every island of the archipelago, one group per position (`island:<hex>`): face-up islands
 * dressed for their kind, face-down ones wrapped in cloud (`cloud:<hex>`). `revealed` tiles are
 * being flipped by an animation: they show face up (`rise:<hex>`) while their cloud still hangs on.
 */
export function Islands(p: {
  view: GameState<CloudwrightsG>;
  revealed: Readonly<Record<HexKey, TileProps>>;
  register(id: string): (g: Group | null) => void;
  children?: ReactNode;
}) {
  const { view, revealed, register } = p;
  const profile = qualityProfile(useQuality());
  const density = profile.propDensity;
  useClockedFrame((t) => {
    if (profile.ambient) waterfallMaterial().uniforms['uTime']!.value = t;
  });
  return (
    <group name="islands">
      {BOARD.tiles.map((k) => {
        const { x, z } = tileWorld(k);
        const up = tileAt(view, k);
        const flipping = up ? undefined : revealed[k];
        return (
          <group key={k} name={`island:${k}`} position={[x, 0, z]}>
            {up && <DressedIsland k={k} tile={up} density={density} />}
            {flipping && (
              <group name={`rise:${k}`} ref={register(`rise:${k}`)}>
                <DressedIsland k={k} tile={flipping} density={density} />
              </group>
            )}
            {!up && !flipping && <mesh geometry={islandGeometry(k, null)} material={matte()} castShadow receiveShadow />}
            {!up && (
              <group name={`cloud:${k}`} ref={register(`cloud:${k}`)}>
                <CloudWrap k={k} />
              </group>
            )}
          </group>
        );
      })}
      {p.children}
    </group>
  );
}
