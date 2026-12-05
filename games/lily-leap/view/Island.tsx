import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, ExtrudeGeometry, Path, Shape, ShapeGeometry, Vector2, type BufferGeometry, type MeshBasicMaterial } from 'three';
import { WaterMaterial, qualityProfile, useClockedFrame, useQuality } from '@obg/renderer';
import { ISLAND_SEED, RIVER_Y, SEA_Y, islandOutline, offsetOutline, riverChannel, type Vec2 } from './island';
import { DOCK, GRASS_TOP, TRAY, TRAY_FLOOR } from './layout';

const PALETTE = {
  grassTop: '#78b84a',
  grassSide: '#5d8e3a',
  sandTop: '#e0c590',
  sandSide: '#d2b27a',
  earthCap: '#7a5233',
  earthSide: '#8a5e3b',
  baseCap: '#4a3322',
  baseSide: '#4f3825',
  bed: '#1d5a57',
  wood: '#a7743f',
  woodLight: '#b98552',
  woodDark: '#8a5e3b',
  post: '#7a5133',
  seaDeep: '#0e4f55',
  seaGlow: '#17696d',
  seaFoam: '#2a8f8c',
  riverDeep: '#1fa6a4',
  riverGlow: '#5fdccf',
  foam: '#e9fffb',
};

function polygon(points: Vec2[]): Shape {
  const s = new Shape();
  points.forEach(([x, z], i) => (i === 0 ? s.moveTo(x, z) : s.lineTo(x, z)));
  s.closePath();
  return s;
}

/** The outline as a hole path, mirrored in z when the hole belongs to a flat (see `flat`) shape. */
const hole = (points: Vec2[], mirror: boolean) => new Path(points.map(([x, z]) => new Vector2(x, mirror ? -z : z)));

function roundedRect<T extends Path>(p: T, x0: number, z0: number, x1: number, z1: number, r: number): T {
  p.moveTo(x0 + r, z0);
  p.lineTo(x1 - r, z0);
  p.quadraticCurveTo(x1, z0, x1, z0 + r);
  p.lineTo(x1, z1 - r);
  p.quadraticCurveTo(x1, z1, x1 - r, z1);
  p.lineTo(x0 + r, z1);
  p.quadraticCurveTo(x0, z1, x0, z1 - r);
  p.lineTo(x0, z0 + r);
  p.quadraticCurveTo(x0, z0, x0 + r, z0);
  return p;
}

/** Extrudes an x/z shape between heights `y0` and `y1` (bevels extend a little beyond both). */
function slab(shape: Shape, y0: number, y1: number, bevel: number): BufferGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: y1 - y0,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  // Shape y becomes world z; the extrusion runs downwards from `y1`.
  g.rotateX(Math.PI / 2);
  g.translate(0, y1, 0);
  return g;
}

/**
 * A flat shape laid face-up on the ground plane at height `y`. The shape's own y axis is world
 * -z here (so it faces up); build asymmetric shapes with z mirrored.
 */
function flat(shape: Shape, y: number): BufferGeometry {
  const g = new ShapeGeometry(shape, 6);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

function useIslandGeometry() {
  return useMemo(() => {
    const outline = islandOutline(ISLAND_SEED);
    const ch = riverChannel();
    const channel = <T extends Path>(p: T, inset = 0): T =>
      roundedRect(p, ch.x0 + inset, ch.z0 + inset, ch.x1 - inset, ch.z1 - inset, Math.max(0.1, ch.radius - inset));
    const grassShape = polygon(offsetOutline(outline, -0.35));
    grassShape.holes.push(channel(new Path()));
    const flip = (pts: Vec2[]): Vec2[] => pts.map(([x, z]) => [x, -z]);
    const foamRing = polygon(flip(offsetOutline(outline, 0.7)));
    foamRing.holes.push(hole(offsetOutline(outline, 0.05), true));
    const riverEdge = channel(new Shape());
    riverEdge.holes.push(channel(new Path(), 0.16));
    const bounds = outline.reduce(
      (b, [x, z]) => ({ x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), z0: Math.min(b.z0, z), z1: Math.max(b.z1, z) }),
      { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity },
    );
    return {
      sand: slab(polygon(outline), -0.75, -0.15, 0.1),
      earth: slab(polygon(offsetOutline(outline, -0.3)), -1.7, -0.8, 0.15),
      base: slab(polygon(offsetOutline(outline, -1.0)), -2.4, -1.75, 0.2),
      grass: slab(grassShape, -0.1, GRASS_TOP - 0.06, 0.06),
      bed: flat(channel(new Shape()), -0.02),
      riverFoam: flat(riverEdge, RIVER_Y + 0.012),
      islandFoam: flat(foamRing, SEA_Y + 0.012),
      bounds,
      channel: ch,
    };
  }, []);
}

/** The floating island: earth, sand band and grass top with the river cut, plus river, sea and foam. */
export function Island() {
  const g = useIslandGeometry();
  const quality = useQuality();
  const ambient = qualityProfile(quality).ambient;
  const foamMat = useRef<MeshBasicMaterial>(null);
  useEffect(
    () => () => {
      for (const v of Object.values(g)) if ('dispose' in v) v.dispose();
    },
    [g],
  );
  useClockedFrame((t) => {
    if (foamMat.current) foamMat.current.opacity = ambient ? 0.42 + 0.12 * Math.sin(t * 1.4) : 0.42;
  });

  const { x0, x1, z0, z1 } = g.channel;
  const sea = {
    cx: (g.bounds.x0 + g.bounds.x1) / 2,
    cz: (g.bounds.z0 + g.bounds.z1) / 2,
    rx: (g.bounds.x1 - g.bounds.x0) / 2 + 14,
    rz: (g.bounds.z1 - g.bounds.z0) / 2 + 12,
  };

  return (
    <group name="island">
      {/* sea, fading out radially into the page background */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[sea.cx, SEA_Y, sea.cz]} scale={[sea.rx, sea.rz, 1]} renderOrder={-2}>
        <circleGeometry args={[1, 64]} />
        <WaterMaterial color={PALETTE.seaDeep} glow={PALETTE.seaGlow} foam={PALETTE.seaFoam} opacity={0.95} edgeFade calm />
      </mesh>
      <mesh geometry={g.islandFoam} renderOrder={-1}>
        <meshBasicMaterial ref={foamMat} color={PALETTE.foam} transparent opacity={0.42} depthWrite={false} side={DoubleSide} />
      </mesh>

      {/* earth */}
      <mesh geometry={g.base} castShadow receiveShadow>
        <meshStandardMaterial color={PALETTE.baseSide} roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={g.earth} castShadow receiveShadow>
        <meshStandardMaterial color={PALETTE.earthSide} roughness={0.95} flatShading />
      </mesh>
      <mesh geometry={g.sand} castShadow receiveShadow>
        <meshStandardMaterial color={PALETTE.sandSide} roughness={1} flatShading />
      </mesh>
      <mesh geometry={g.grass} castShadow receiveShadow>
        <meshStandardMaterial color={PALETTE.grassTop} roughness={0.9} flatShading />
      </mesh>

      {/* river: bed, water and a foam fringe where it meets the grass */}
      <mesh geometry={g.bed} receiveShadow>
        <meshStandardMaterial color={PALETTE.bed} roughness={1} flatShading />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(x0 + x1) / 2, RIVER_Y, (z0 + z1) / 2]} renderOrder={1}>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
        <WaterMaterial color={PALETTE.riverDeep} glow={PALETTE.riverGlow} foam={PALETTE.foam} opacity={0.78} />
      </mesh>
      <mesh geometry={g.riverFoam} renderOrder={2}>
        <meshBasicMaterial color={PALETTE.foam} transparent opacity={0.35} depthWrite={false} side={DoubleSide} />
      </mesh>

      <PlaceholderDock />
      <Tray />
    </group>
  );
}

/** A plain plank deck on posts; Task 3 swaps this for the real dock. */
function PlaceholderDock() {
  const planks = 6;
  const w = (DOCK.x1 - DOCK.x0) / planks;
  const len = DOCK.z1 - DOCK.z0;
  return (
    <group name="dock-deck">
      {Array.from({ length: planks }, (_, i) => (
        <mesh key={i} position={[DOCK.x0 + w * (i + 0.5), DOCK.top - 0.06, 0]} castShadow receiveShadow>
          <boxGeometry args={[w - 0.04, 0.12, len]} />
          <meshStandardMaterial color={i % 2 ? PALETTE.woodLight : PALETTE.wood} roughness={0.85} flatShading />
        </mesh>
      ))}
      {[DOCK.x0 + 0.15, DOCK.x1 - 0.15].flatMap((x) =>
        [DOCK.z0 + 0.15, DOCK.z1 - 0.15].map((z) => (
          <mesh key={`${x}:${z}`} position={[x, DOCK.top - 0.35, z]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 0.9, 6]} />
            <meshStandardMaterial color={PALETTE.post} roughness={0.9} flatShading />
          </mesh>
        )),
      )}
    </group>
  );
}

/** The wooden tray on the near shore the dice rest in. */
function Tray() {
  const [cx, y, cz] = TRAY.center;
  const rail = 0.12;
  const railH = 0.3;
  return (
    <group name="dice-tray" position={[cx, y, cz]}>
      <mesh position={[0, TRAY_FLOOR / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[TRAY.width, TRAY_FLOOR, TRAY.depth]} />
        <meshStandardMaterial color={PALETTE.wood} roughness={0.85} flatShading />
      </mesh>
      {(
        [
          [0, -TRAY.depth / 2 + rail / 2, TRAY.width, rail],
          [0, TRAY.depth / 2 - rail / 2, TRAY.width, rail],
          [-TRAY.width / 2 + rail / 2, 0, rail, TRAY.depth],
          [TRAY.width / 2 - rail / 2, 0, rail, TRAY.depth],
        ] as const
      ).map(([x, z, w, d]) => (
        <mesh key={`${x}:${z}`} position={[x, TRAY_FLOOR + railH / 2 - 0.02, z]} castShadow receiveShadow>
          <boxGeometry args={[w, railH, d]} />
          <meshStandardMaterial color={PALETTE.woodDark} roughness={0.9} flatShading />
        </mesh>
      ))}
    </group>
  );
}
