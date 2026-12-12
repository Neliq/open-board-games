import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, CanvasTexture, Color, Object3D, SRGBColorSpace, type InstancedMesh } from 'three';
import { pickMaxDrag, useClockedFrame } from '@obg/renderer';
import type { PlayerId } from '@obg/engine';
import { CITIES, ROUTES, ROUTE_IDS, type Route } from '../src';
import { BOARD_D, BOARD_TOP, BOARD_W, MAP_H, MAP_W, cityAt, liveryOf, spacesOf, type Space } from './layout';
import { CLAIMABLE, MAP, ROUTE_HEX, SELECTED } from './theme';

const PX = 20;
let painted: CanvasTexture | null | undefined;

/** The painted map: sea, land around the cities, straits where ferries sail, mountains by tunnels, names. Null without a canvas. */
function mapTexture(): CanvasTexture | null {
  if (painted !== undefined) return painted;
  painted = null;
  if (typeof document === 'undefined') return painted;
  const canvas = document.createElement('canvas');
  canvas.width = MAP_W * PX;
  canvas.height = MAP_H * PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return painted;
  const cities = Object.values(CITIES);
  const routes = Object.values(ROUTES);
  const mid = (r: Route, t: number) => {
    const a = CITIES[r.a]!;
    const b = CITIES[r.b]!;
    return [(a.x + (b.x - a.x) * t) * PX, (a.y + (b.y - a.y) * t) * PX] as const;
  };

  ctx.fillStyle = MAP.sea;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Land: a soft-edged blob around every city and along every land route.
  const land = (color: string, grow: number) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (const c of cities) {
      ctx.beginPath();
      ctx.arc(c.x * PX, c.y * PX, (6.5 + grow) * PX, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = (9 + grow * 2) * PX;
    for (const r of routes.filter((x) => x.ferry === 0)) {
      ctx.beginPath();
      ctx.moveTo(...mid(r, 0));
      ctx.lineTo(...mid(r, 1));
      ctx.stroke();
    }
  };
  land(MAP.landEdge, 0.4);
  land(MAP.land, 0);
  // Straits: the water a ferry crosses.
  ctx.strokeStyle = MAP.sea;
  ctx.lineWidth = 3.2 * PX;
  for (const r of routes.filter((x) => x.ferry > 0)) {
    ctx.beginPath();
    ctx.moveTo(...mid(r, 0.28));
    ctx.lineTo(...mid(r, 0.72));
    ctx.stroke();
  }
  // Mountains beside each tunnel.
  ctx.fillStyle = MAP.mountain;
  for (const r of routes.filter((x) => x.tunnel)) {
    for (const [t, side] of [[0.35, 1], [0.65, -1]] as const) {
      const [x, y] = mid(r, t);
      const a = CITIES[r.a]!;
      const b = CITIES[r.b]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = (-(b.y - a.y) / len) * 1.8 * PX * side;
      const ny = ((b.x - a.x) / len) * 1.8 * PX * side;
      ctx.beginPath();
      ctx.moveTo(x + nx - 1.1 * PX, y + ny + 0.7 * PX);
      ctx.lineTo(x + nx, y + ny - 1.1 * PX);
      ctx.lineTo(x + nx + 1.1 * PX, y + ny + 0.7 * PX);
      ctx.fill();
    }
  }
  // City names, on the side of each city its routes leave most open.
  ctx.font = `600 ${1.6 * PX}px Georgia, serif`;
  ctx.lineWidth = 0.4 * PX;
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.9)';
  ctx.fillStyle = MAP.ink;
  const sides = [
    { angle: Math.PI / 2, dx: 0, dy: 1.3, align: 'center', base: 'top' },
    { angle: -Math.PI / 2, dx: 0, dy: -1.3, align: 'center', base: 'bottom' },
    { angle: 0, dx: 1.3, dy: 0, align: 'left', base: 'middle' },
    { angle: Math.PI, dx: -1.3, dy: 0, align: 'right', base: 'middle' },
  ] as const;
  for (const c of cities) {
    const out = routes
      .filter((r) => r.a === c.id || r.b === c.id)
      .map((r) => {
        const o = CITIES[r.a === c.id ? r.b : r.a]!;
        return Math.atan2(o.y - c.y, o.x - c.x);
      });
    const width = ctx.measureText(c.name).width / PX;
    // A side that would push the name off the map loses outright.
    const fitsMap = (s: (typeof sides)[number]) => {
      const left = c.x + s.dx - (s.align === 'center' ? width / 2 : s.align === 'right' ? width : 0);
      return left >= 0.5 && left + width <= MAP_W - 0.5 && c.y + s.dy >= 2 && c.y + s.dy <= MAP_H - 2;
    };
    const gap = (s: (typeof sides)[number]) =>
      (fitsMap(s) ? 10 : 0) + Math.min(...out.map((b) => Math.abs(Math.atan2(Math.sin(s.angle - b), Math.cos(s.angle - b)))));
    const side = [...sides].sort((s, t) => gap(t) - gap(s))[0]!;
    ctx.textAlign = side.align;
    ctx.textBaseline = side.base;
    const x = (c.x + side.dx) * PX;
    const y = (c.y + side.dy) * PX;
    ctx.strokeText(c.name, x, y);
    ctx.fillText(c.name, x, y);
  }
  painted = new CanvasTexture(canvas);
  painted.colorSpace = SRGBColorSpace;
  painted.anisotropy = 8;
  return painted;
}

/** The board slab with the painted map on top, on a dark table. */
export function BoardSlab() {
  const tex = mapTexture();
  return (
    <group name="board">
      <mesh position={[0, -0.3, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BOARD_W * 4, BOARD_D * 4]} />
        <meshStandardMaterial color={MAP.table} roughness={0.95} />
      </mesh>
      <mesh position={[0, BOARD_TOP / 2 - 0.06, 0]} castShadow>
        <boxGeometry args={[BOARD_W + 0.5, BOARD_TOP + 0.12, BOARD_D + 0.5]} />
        <meshStandardMaterial color={MAP.frame} roughness={0.7} />
      </mesh>
      <mesh position={[0, BOARD_TOP + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BOARD_W, BOARD_D]} />
        <meshStandardMaterial {...(tex ? { map: tex } : { color: MAP.land })} roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Every space of every route, in route order; `owner` maps a space back to its route. */
export const SPACES: { route: string; space: Space; index: number }[] = ROUTE_IDS.flatMap((route) =>
  spacesOf(ROUTES[route]!).map((space, index) => ({ route, space, index })),
);

const SPACE_H = 0.035;
const SPACE_W = 0.17;
const spaceGeo = new BoxGeometry(1, SPACE_H, SPACE_W);
const rimGeo = new BoxGeometry(1, SPACE_H * 0.6, SPACE_W + 0.07);
const o = new Object3D();

/** Sets one instance to a space's pose, its length along x, lifted by `y`. */
function place(m: InstancedMesh, i: number, s: Space, y: number, lengthScale = 1): void {
  o.position.set(s.at[0], s.at[1] + y, s.at[2]);
  o.rotation.set(0, s.yaw, 0);
  o.scale.set(s.len * lengthScale, 1, 1);
  o.updateMatrix();
  m.setMatrixAt(i, o.matrix);
}

/**
 * The painted spaces of every route (instanced): coloured slabs, dark rims under tunnels, engine
 * marks on ferries. Clicking a space picks its route.
 */
export function Tracks(p: { onPick?(route: string): void }) {
  const spaces = useRef<InstancedMesh>(null);
  const rims = useRef<InstancedMesh>(null);
  const marks = useRef<InstancedMesh>(null);
  const tunnelSpaces = useMemo(() => SPACES.filter((s) => ROUTES[s.route]!.tunnel), []);
  const ferryMarks = useMemo(() => SPACES.filter((s) => s.index < ROUTES[s.route]!.ferry), []);
  useLayoutEffect(() => {
    const c = new Color();
    const m = spaces.current;
    if (m) {
      SPACES.forEach((s, i) => {
        place(m, i, s.space, SPACE_H / 2);
        m.setColorAt(i, c.set(ROUTE_HEX[ROUTES[s.route]!.color]));
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    const r = rims.current;
    if (r) {
      tunnelSpaces.forEach((s, i) => place(r, i, s.space, SPACE_H * 0.3, 1.1));
      r.instanceMatrix.needsUpdate = true;
      r.computeBoundingSphere();
    }
    const k = marks.current;
    if (k) {
      ferryMarks.forEach((s, i) => {
        o.position.set(s.space.at[0], s.space.at[1] + SPACE_H + 0.002, s.space.at[2]);
        o.rotation.set(-Math.PI / 2, 0, 0);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        k.setMatrixAt(i, o.matrix);
      });
      k.instanceMatrix.needsUpdate = true;
      k.computeBoundingSphere();
    }
  }, [tunnelSpaces, ferryMarks]);
  const { onPick } = p;
  return (
    <group name="tracks">
      <instancedMesh
        name="spaces"
        ref={spaces}
        args={[spaceGeo, undefined, SPACES.length]}
        receiveShadow
        {...(onPick
          ? {
              onClick: (e: { instanceId?: number; delta?: number; nativeEvent: unknown; stopPropagation(): void }) => {
                if ((e.delta ?? 0) > pickMaxDrag((e.nativeEvent as PointerEvent | undefined)?.pointerType)) return;
                const s = e.instanceId === undefined ? undefined : SPACES[e.instanceId];
                if (!s) return;
                e.stopPropagation();
                onPick(s.route);
              },
            }
          : {})}
      >
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
      <instancedMesh name="tunnel-rims" ref={rims} args={[rimGeo, undefined, tunnelSpaces.length]}>
        <meshStandardMaterial color={MAP.tunnelRim} roughness={0.8} />
      </instancedMesh>
      <instancedMesh name="ferry-marks" ref={marks} args={[undefined, undefined, ferryMarks.length]}>
        <circleGeometry args={[0.055, 16]} />
        <meshBasicMaterial color="#fffaf0" />
      </instancedMesh>
    </group>
  );
}

const TRAIN_H = 0.1;
const trainGeo = new BoxGeometry(1, TRAIN_H, SPACE_W * 0.82);

/** Claimed routes: one train per space in its owner's livery (instanced). */
export function Trains(p: { routes: Readonly<Record<string, PlayerId>>; players: readonly PlayerId[]; hide?: readonly string[] }) {
  const { routes, players, hide = [] } = p;
  const ref = useRef<InstancedMesh>(null);
  const key = Object.entries(routes)
    .filter(([id]) => !hide.includes(id))
    .map(([id, o]) => `${id}:${o}`)
    .sort()
    .join(',');
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    let n = 0;
    for (const s of SPACES) {
      const owner = routes[s.route];
      if (owner === undefined || hide.includes(s.route)) continue;
      place(m, n, s.space, SPACE_H + TRAIN_H / 2, 0.9);
      m.setColorAt(n, c.set(liveryOf(players, owner).hex));
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    // `routes`, `hide` and `players` are keyed by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, players.join()]);
  return (
    <instancedMesh name="trains" ref={ref} args={[trainGeo, undefined, SPACES.length]} castShadow>
      <meshStandardMaterial roughness={0.35} metalness={0.15} />
    </instancedMesh>
  );
}

/** Trains of one route on their own, so an animation can move them (a fresh claim dropping in). */
export function RouteTrains(p: { route: string; hex: string; register?(g: Object3D | null): void; name?: string }) {
  const spaces = useMemo(() => spacesOf(ROUTES[p.route]!), [p.route]);
  return (
    <group name={p.name ?? `route:${p.route}`} ref={(g) => p.register?.(g)}>
      {spaces.map((s, i) => (
        <mesh key={i} geometry={trainGeo} position={[s.at[0], s.at[1] + SPACE_H + TRAIN_H / 2, s.at[2]]} rotation={[0, s.yaw, 0]} scale={[s.len * 0.9, 1, 1]} castShadow>
          <meshStandardMaterial color={p.hex} roughness={0.35} metalness={0.15} />
        </mesh>
      ))}
    </group>
  );
}

/** A pulsing outline over a route's spaces: the selected one, or ones that may be claimed. */
export function RouteGlow(p: { routes: readonly string[]; selected?: boolean }) {
  const refs = useRef<(Object3D | null)[]>([]);
  useClockedFrame((time) => {
    const k = 1 + 0.08 * Math.sin(time * 4);
    for (const m of refs.current) m?.scale.set(m.userData.len * 1.08 * k, 3.4, 1.7 * k);
  });
  const color = p.selected ? SELECTED : CLAIMABLE;
  let i = 0;
  return (
    <group name={p.selected ? 'route-selected' : 'route-claimable'}>
      {p.routes.flatMap((id) =>
        spacesOf(ROUTES[id]!).map((s) => {
          const n = i++;
          return (
            <mesh
              key={`${id}:${n}`}
              ref={(m) => {
                refs.current[n] = m;
                if (m) m.userData.len = s.len;
              }}
              geometry={spaceGeo}
              position={[s.at[0], s.at[1] + SPACE_H / 2, s.at[2]]}
              rotation={[0, s.yaw, 0]}
              scale={[s.len * 1.08, 3.4, 1.7]}
            >
              <meshBasicMaterial color={color} transparent opacity={p.selected ? 0.7 : 0.4} depthWrite={false} />
            </mesh>
          );
        }),
      )}
    </group>
  );
}

const CITY_R = 0.17;

/** Cities as small brass-rimmed discs; clicking one picks it. Stations stand on the ones that have them. */
export function Cities(p: {
  stations: Readonly<Record<string, PlayerId>>;
  players: readonly PlayerId[];
  selected?: string | null;
  /** Cities to ring in gold: the ends of the player's tickets. */
  marked?: ReadonlySet<string>;
  onPick?(city: string): void;
  register?(city: string, g: Object3D | null): void;
}) {
  const { stations, players, selected, marked, onPick, register } = p;
  return (
    <group name="cities">
      {Object.keys(CITIES).map((id) => {
        const at = cityAt(id);
        const owner = stations[id];
        return (
          <group key={id} name={`city:${id}`} position={at}>
            <mesh
              position={[0, 0.03, 0]}
              {...(onPick
                ? {
                    onClick: (e: { delta?: number; nativeEvent: unknown; stopPropagation(): void }) => {
                      if ((e.delta ?? 0) > pickMaxDrag((e.nativeEvent as PointerEvent | undefined)?.pointerType)) return;
                      e.stopPropagation();
                      onPick(id);
                    },
                  }
                : {})}
            >
              <cylinderGeometry args={[CITY_R, CITY_R * 1.1, 0.06, 20]} />
              <meshStandardMaterial color={selected === id ? SELECTED : MAP.city} roughness={0.5} metalness={0.3} />
            </mesh>
            {marked?.has(id) && (
              <mesh name="ticket-city" position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[CITY_R * 0.55, CITY_R * 0.95, 24]} />
                <meshBasicMaterial color={CLAIMABLE} />
              </mesh>
            )}
            {owner !== undefined && (
              <group name={`station:${id}`} ref={(g) => register?.(id, g)}>
                <Station hex={liveryOf(players, owner).hex} />
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** A little station house with a pitched roof. */
function Station(p: { hex: string }) {
  return (
    <group position={[0, 0.06, 0]}>
      <mesh position={[0, 0.07, 0]} castShadow>
        <boxGeometry args={[0.2, 0.14, 0.16]} />
        <meshStandardMaterial color={p.hex} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[0.17, 0.12, 4]} />
        <meshStandardMaterial color={p.hex} roughness={0.45} />
      </mesh>
    </group>
  );
}
