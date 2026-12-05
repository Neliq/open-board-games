import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, ExtrudeGeometry, Object3D, Shape, type Group, type InstancedMesh, type Mesh } from 'three';
import { pickMaxDrag, useClockedFrame } from '@obg/renderer';
import type { PlayerId } from '@obg/engine';
import type { Cell } from '../src';
import { BORDER, CELL, cellAt, cellCenter, squareNoise } from './layout';
import { BLOCKED, GLAZES, OPENING, STONE } from './theme';

/** Height of a floor square's top. */
export const SQUARE_TOP = 0.05;
/** How high a ghost tile hangs over the floor. */
export const GHOST_LIFT = 0.28;

/** A glazed tile: a rounded square slab with soft bevelled edges, its bottom at y = 0. */
function tileGeometry(): ExtrudeGeometry {
  const s = 0.42 * CELL;
  const r = 0.11 * CELL;
  const shape = new Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r);
  shape.quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s);
  shape.quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r);
  shape.quadraticCurveTo(-s, -s, -s + r, -s);
  const bevel = 0.035;
  const geo = new ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 5 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  return geo;
}

let shared: ExtrudeGeometry | null = null;
/** One tile geometry for every tile on every table. */
export function useTileGeometry(): ExtrudeGeometry {
  shared ??= tileGeometry();
  return shared;
}

/** A player's glaze, by seat. */
export const glazeOf = (players: readonly PlayerId[], p: PlayerId) => GLAZES[Math.max(0, players.indexOf(p)) % GLAZES.length]!;

/** The stone slab, its grout and its squares; each player's corner square carries a faint wash of their glaze. */
export function Floor(p: { size: number; corners: { at: Cell; hex: string }[] }) {
  const { size, corners } = p;
  const squares = useRef<InstancedMesh>(null);
  const cornerKey = corners.map((c) => `${c.at.join(',')}:${c.hex}`).join(';');
  useLayoutEffect(() => {
    const m = squares.current;
    if (!m) return;
    const o = new Object3D();
    const base = new Color(STONE.square);
    const c = new Color();
    const tint = new Map(corners.map((k) => [`${k.at[0]},${k.at[1]}`, k.hex]));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const [wx, , wz] = cellCenter(size, x, y);
        o.position.set(wx, SQUARE_TOP / 2, wz);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        const hex = tint.get(`${x},${y}`);
        c.copy(base).offsetHSL(0, 0, squareNoise(x, y) * STONE.drift);
        if (hex) c.lerp(new Color(hex), 0.7);
        m.setColorAt(i, c);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // `corners` is keyed by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, cornerKey]);
  const side = size * CELL;
  const outer = side + 2 * BORDER * CELL;
  return (
    <group name="floor">
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[outer * 4, outer * 4]} />
        <meshStandardMaterial color={STONE.paving} roughness={1} />
      </mesh>
      <mesh position={[0, -0.3, 0]} receiveShadow castShadow>
        <boxGeometry args={[outer, 0.6, outer]} />
        <meshStandardMaterial color={STONE.border} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[side, side]} />
        <meshStandardMaterial color={STONE.grout} roughness={1} />
      </mesh>
      <instancedMesh key={size} ref={squares} args={[undefined, undefined, size * size]} receiveShadow>
        <boxGeometry args={[0.93 * CELL, SQUARE_TOP, 0.93 * CELL]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Every laid tile, one instance per square, coloured by its owner's glaze. */
export function Tiles(p: { size: number; board: readonly (PlayerId | null)[]; players: readonly PlayerId[] }) {
  const { size, board, players } = p;
  const geo = useTileGeometry();
  const ref = useRef<InstancedMesh>(null);
  const boardKey = board.map((o) => (o === null ? '.' : players.indexOf(o))).join('');
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    let n = 0;
    board.forEach((owner, i) => {
      if (owner === null) return;
      const [wx, , wz] = cellCenter(size, i % size, Math.floor(i / size));
      o.position.set(wx, SQUARE_TOP, wz);
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n, c.set(glazeOf(players, owner).hex));
      n++;
    });
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    // `board` and `players` are keyed by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, boardKey]);
  return (
    <instancedMesh key={size} name="tiles" ref={ref} args={[geo, undefined, size * size]} castShadow receiveShadow>
      <meshStandardMaterial roughness={0.26} metalness={0.02} />
    </instancedMesh>
  );
}

/** Tiles that are being laid this moment: drawn apart from the board so the animation can drop them in. */
export function Falling(p: { size: number; cells: Cell[]; hex: string; register(g: Group | null): void }) {
  const { size, cells, hex, register } = p;
  const geo = useTileGeometry();
  return (
    <group ref={(g) => register(g)} name="falling">
      {cells.map(([x, y]) => {
        const [wx, , wz] = cellCenter(size, x, y);
        return (
          <mesh key={`${x},${y}`} geometry={geo} position={[wx, SQUARE_TOP, wz]} castShadow>
            <meshStandardMaterial color={hex} roughness={0.26} metalness={0.02} />
          </mesh>
        );
      })}
    </group>
  );
}

/** The tile in hand, hanging over the squares it would cover: in its glaze when it may go down, red when not. */
export function GhostTile(p: { size: number; cells: Cell[]; hex: string; ok: boolean }) {
  const geo = useTileGeometry();
  return (
    <group name="ghost" position={[0, GHOST_LIFT * (p.ok ? 1 : 0.6), 0]}>
      {p.cells.map(([x, y]) => {
        const [wx, , wz] = cellCenter(p.size, x, y);
        return (
          <mesh key={`${x},${y}`} geometry={geo} position={[wx, SQUARE_TOP, wz]}>
            <meshStandardMaterial color={p.ok ? p.hex : BLOCKED} transparent opacity={p.ok ? 0.78 : 0.55} roughness={0.3} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Softly pulsing dots on the squares where the current player may start a tile. */
export function Openings(p: { size: number; cells: Cell[] }) {
  const refs = useRef<(Mesh | null)[]>([]);
  useClockedFrame((time) => {
    const k = 0.55 + 0.35 * Math.sin(time * 3);
    for (const m of refs.current) if (m) m.scale.setScalar(k + 0.45);
  });
  return (
    <group name="openings">
      {p.cells.map(([x, y], i) => {
        const [wx, , wz] = cellCenter(p.size, x, y);
        return (
          <mesh
            key={`${x},${y}`}
            ref={(m) => {
              refs.current[i] = m;
            }}
            position={[wx, SQUARE_TOP + 0.004, wz]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <circleGeometry args={[0.14 * CELL, 20]} />
            <meshBasicMaterial color={OPENING} transparent opacity={0.85} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * An invisible sheet over the floor that turns the pointer into squares. A mouse aims by moving
 * and lays by clicking; a finger or pen aims with one tap and lays with a second on the same square.
 */
export function FloorInput(p: { size: number; onAim(at: Cell | null): void; onTap(at: Cell, mouse: boolean): void }) {
  const { size, onAim, onTap } = p;
  const side = size * CELL;
  const material = useMemo(() => ({ transparent: true, opacity: 0, depthWrite: false }), []);
  return (
    <mesh
      name="floor-input"
      position={[0, SQUARE_TOP + 0.02, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerMove={(e) => {
        if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') return;
        e.stopPropagation();
        onAim(cellAt(size, e.point.x, e.point.z));
      }}
      onPointerOut={(e) => {
        if ((e.nativeEvent as PointerEvent).pointerType === 'mouse') onAim(null);
      }}
      onClick={(e) => {
        const type = (e.nativeEvent as PointerEvent).pointerType;
        // A drag that ended here moved the camera; it is not a tap.
        if ((e.delta ?? 0) > pickMaxDrag(type)) return;
        e.stopPropagation();
        const at = cellAt(size, e.point.x, e.point.z);
        if (at) onTap(at, type === 'mouse' || type === undefined || type === '');
      }}
    >
      <planeGeometry args={[side, side]} />
      <meshBasicMaterial {...material} />
    </mesh>
  );
}
