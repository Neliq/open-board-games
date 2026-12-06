import { useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Shape,
  ShapeGeometry,
  type BufferGeometry,
  type CanvasTexture,
  type Group,
  type Material,
} from 'three';
import { pickMaxDrag, useClockedFrame, type Vec3 } from '@obg/renderer';
import type { CardProps, Level, NobleProps, Token } from '../src';
import { cardBack, cardFace, chipEdge, chipFace, nobleFace } from './faces';
import { CARD, CHIP, DECK_STEP, NOBLE, SURFACE_Y, deckBase, type Pose } from './layout';
import { AFFORDABLE, HIGHLIGHT, TABLE, TOKEN_HEX } from './theme';

function roundedRect(w: number, d: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A rounded slab lying flat, centred on the origin (the shape's top edge points to -z). */
function slab(w: number, d: number, t: number, r: number): BufferGeometry {
  const g = new ExtrudeGeometry(roundedRect(w, d, r), { depth: t, bevelEnabled: false, curveSegments: 5 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -t / 2, 0);
  return g;
}

/**
 * A flat rounded plate textured edge to edge. `up` faces +y with the texture's top at -z; `down`
 * faces -y laid out so that, once the piece is flipped about z, it reads the same way up.
 */
function plate(w: number, d: number, r: number, side: 'up' | 'down', y: number): BufferGeometry {
  const g = new ShapeGeometry(roundedRect(w, d, r), 5);
  const pos = g.attributes['position']!;
  const uv = g.attributes['uv']!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + d / 2) / d);
  if (side === 'up') g.rotateX(-Math.PI / 2);
  else g.rotateX(Math.PI / 2).rotateY(Math.PI);
  g.translate(0, y, 0);
  return g;
}

// Geometry is built once and shared by every piece on every canvas.
const CARD_BODY = slab(CARD.w, CARD.d, CARD.t, CARD.r);
const CARD_TOP = plate(CARD.w, CARD.d, CARD.r, 'up', CARD.t / 2 + 0.0015);
const CARD_BOTTOM = plate(CARD.w, CARD.d, CARD.r, 'down', -CARD.t / 2 - 0.0015);
const CARD_HALO = plate(CARD.w + 0.16, CARD.d + 0.16, CARD.r + 0.08, 'up', -CARD.t / 2 + 0.002);
const DECK_BODY = slab(CARD.w, CARD.d, 1, CARD.r);
const DECK_TOP = plate(CARD.w, CARD.d, CARD.r, 'up', 0);
const NOBLE_BODY = slab(NOBLE.w, NOBLE.w, NOBLE.t, 0.08);
const NOBLE_TOP = plate(NOBLE.w - 0.03, NOBLE.w - 0.03, 0.065, 'up', NOBLE.t / 2 + 0.0015);
const NOBLE_HALO = plate(NOBLE.w + 0.16, NOBLE.w + 0.16, 0.14, 'up', -NOBLE.t / 2 + 0.002);
const CHIP_BODY = new CylinderGeometry(CHIP.r, CHIP.r, CHIP.h, 28);
const PILE_RING = new RingGeometry(CHIP.r + 0.06, CHIP.r + 0.14, 32).rotateX(-Math.PI / 2);
const EMPTY_RING = new RingGeometry(CHIP.r - 0.03, CHIP.r + 0.01, 32).rotateX(-Math.PI / 2);
const SLOT_MARK = (() => {
  const s = roundedRect(CARD.w + 0.08, CARD.d + 0.08, CARD.r + 0.04);
  s.holes.push(roundedRect(CARD.w + 0.03, CARD.d + 0.03, CARD.r + 0.015));
  return new ShapeGeometry(s, 5).rotateX(-Math.PI / 2);
})();

const EDGE = new MeshStandardMaterial({ color: '#8d939b', roughness: 0.45, metalness: 0.4 });
const NOBLE_EDGE = new MeshStandardMaterial({ color: '#5b6068', roughness: 0.4, metalness: 0.6 });
const SLOT_MAT = new MeshBasicMaterial({ color: TABLE.feltEdge, transparent: true, opacity: 0.85, depthWrite: false });
/** Where an empty pile goes: a faint shadow ring. */
const SHADE = new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2, depthWrite: false });
const marks = new Map<string, MeshBasicMaterial>();
function markMaterial(color: string): MeshBasicMaterial {
  let m = marks.get(color);
  if (!m) marks.set(color, (m = new MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false })));
  return m;
}

const byTexture = new WeakMap<CanvasTexture, MeshStandardMaterial>();
const plain = new Map<string, MeshStandardMaterial>();
/** A material for a drawn texture, or a flat colour where nothing can be drawn (node tests). */
function surface(tex: CanvasTexture | null, fallback: string, roughness = 0.72): MeshStandardMaterial {
  if (tex) {
    let m = byTexture.get(tex);
    if (!m) byTexture.set(tex, (m = new MeshStandardMaterial({ map: tex, roughness })));
    return m;
  }
  let m = plain.get(fallback);
  if (!m) plain.set(fallback, (m = new MeshStandardMaterial({ color: fallback, roughness })));
  return m;
}

export type HaloKind = 'selected' | 'coached' | 'hover' | 'affordable';
const HALO_COLOR: Record<HaloKind, [string, number, number]> = {
  // colour, brightness (above 1 blooms), opacity
  selected: [HIGHLIGHT, 1.7, 0.95],
  coached: [HIGHLIGHT, 1.4, 0.85],
  hover: ['#fff6df', 1.3, 0.8],
  affordable: [AFFORDABLE, 1, 0.55],
};
const halos = new Map<HaloKind, MeshBasicMaterial>();
function haloMaterial(k: HaloKind): MeshBasicMaterial {
  let m = halos.get(k);
  if (!m) {
    const [c, s, opacity] = HALO_COLOR[k];
    m = new MeshBasicMaterial({ color: new Color(c).multiplyScalar(s), toneMapped: false, transparent: true, opacity, depthWrite: false });
    halos.set(k, m);
  }
  return m;
}

const chipMats = new Map<Token, Material[]>();
function chipMaterials(t: Token): Material[] {
  let m = chipMats.get(t);
  if (!m) {
    const face = surface(chipFace(t), TOKEN_HEX[t], 0.45);
    // Cylinder groups: the rim, then the top and bottom caps.
    m = [surface(chipEdge(t), TOKEN_HEX[t], 0.45), face, face];
    chipMats.set(t, m);
  }
  return m;
}

/** Puts a piece at its pose (turned face down about its long axis when it lies face down). */
export function applyPose(g: Group, p: Pose): void {
  g.position.set(...p.at);
  g.rotation.set(0, p.yaw, p.faceUp ? 0 : Math.PI);
  g.scale.setScalar(p.scale);
  g.visible = true;
}

// The cursor belongs to this canvas, not the page; set through a helper so effects may touch it.
function setCursor(el: HTMLElement, value: string): void {
  el.style.cursor = value;
}

/**
 * Click target for a piece: a click that dragged further than a pick allows (an orbit) is
 * ignored, and the canvas shows a pointer while an enabled target is hovered. `children` gets
 * the hover state to show its own cue.
 */
export function Hit(p: { enabled: boolean; onPick(): void; children: (hovered: boolean) => ReactNode }) {
  const { enabled, onPick, children } = p;
  const [hovered, setHovered] = useState(false);
  const active = enabled && hovered;
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!active) return;
    const el = gl.domElement;
    setCursor(el, 'pointer');
    return () => {
      setCursor(el, '');
    };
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

/** Raises its children by `by`, easing there on the animation clock (hover and selection lifts). */
function Lift(p: { by: number; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useClockedFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const d = p.by - g.position.y;
    g.position.y = Math.abs(d) < 1e-4 ? p.by : g.position.y + d * (1 - Math.exp(-18 * dt));
  });
  return <group ref={ref}>{p.children}</group>;
}

/** A card body: face on top (when known), the level's back underneath. */
export function CardModel(p: { props: CardProps | null; level: Level | null }) {
  const { props, level } = p;
  return (
    <group>
      <mesh geometry={CARD_BODY} material={EDGE} castShadow receiveShadow />
      {props && <mesh geometry={CARD_TOP} material={surface(cardFace(props), TABLE.parchment)} />}
      <mesh geometry={CARD_BOTTOM} material={surface(cardBack(level), level ? '#2f6a4f' : '#6b2433')} />
    </group>
  );
}

/** A card on the table: clickable when `onPick` is given, lifted and haloed when selected or hovered. */
export function CardPiece(p: { props: CardProps | null; level: Level | null; halo?: HaloKind | null; lifted?: boolean; onPick?: () => void }) {
  const { props, level, halo = null, lifted = false, onPick } = p;
  return (
    <Hit enabled={onPick !== undefined} onPick={() => onPick?.()}>
      {(hover) => {
        const kind: HaloKind | null = halo === 'selected' || halo === 'coached' ? halo : hover ? 'hover' : halo;
        return (
          <Lift by={lifted ? 0.12 : hover ? 0.06 : 0}>
            <CardModel props={props} level={level} />
            {kind && <mesh name="halo" geometry={CARD_HALO} material={haloMaterial(kind)} />}
          </Lift>
        );
      }}
    </Hit>
  );
}

export function NobleModel(p: { id: string; props: NobleProps }) {
  return (
    <group>
      <mesh geometry={NOBLE_BODY} material={NOBLE_EDGE} castShadow receiveShadow />
      <mesh geometry={NOBLE_TOP} material={surface(nobleFace(p.id, p.props), TABLE.parchment)} />
    </group>
  );
}

export function NoblePiece(p: { id: string; props: NobleProps; halo?: HaloKind | null }) {
  return (
    <group>
      <NobleModel id={p.id} props={p.props} />
      {p.halo && <mesh name="halo" geometry={NOBLE_HALO} material={haloMaterial(p.halo)} />}
    </group>
  );
}

export function ChipModel(p: { token: Token }) {
  return <mesh geometry={CHIP_BODY} material={chipMaterials(p.token)} castShadow receiveShadow />;
}

/** Height the picked chips float above their pile. */
const PICK_LIFT = 0.22;

/**
 * A pile of `count` chips; the top `lifted` ones float above it (gems picked this turn). A ring
 * marks the pile when it glows, is hovered, or is empty.
 */
export function ChipPile(p: {
  name: string;
  token: Token;
  count: number;
  place: (i: number) => { at: Vec3; yaw: number };
  lifted?: number;
  glow?: boolean;
  onPick?: () => void;
}) {
  const { name, token, place, lifted = 0, glow = false, onPick } = p;
  const n = Math.max(0, p.count);
  const [x, , z] = place(0).at;
  return (
    <group name={name}>
      <Hit enabled={onPick !== undefined} onPick={() => onPick?.()}>
        {(hover) => (
          <>
            {Array.from({ length: n }, (_, i) => {
              const q = place(i);
              const up = i >= n - lifted ? PICK_LIFT + 0.04 * (i - (n - lifted)) : 0;
              return (
                <group key={i} position={[q.at[0], q.at[1] + up, q.at[2]]} rotation={[0, q.yaw, 0]}>
                  <ChipModel token={token} />
                </group>
              );
            })}
            {(glow || hover) && <mesh name="halo" geometry={PILE_RING} position={[x, SURFACE_Y + 0.002, z]} material={haloMaterial(glow ? 'selected' : 'hover')} />}
            {n === 0 && <mesh name="empty-pile" geometry={EMPTY_RING} position={[x, SURFACE_Y + 0.002, z]} material={SHADE} />}
          </>
        )}
      </Hit>
    </group>
  );
}

/** A face-down deck: a block as tall as its cards with the level's back on top; an empty deck leaves only its mark. */
export function DeckPile(p: { level: Level; count: number; halo?: HaloKind | null; lifted?: boolean; onPick?: () => void }) {
  const { level, count, halo = null, lifted = false, onPick } = p;
  const h = Math.max(1, count) * DECK_STEP;
  return (
    <group name={`deck:${level}`} position={deckBase(level)}>
      {count > 0 && (
        <Hit enabled={onPick !== undefined} onPick={() => onPick?.()}>
          {(hover) => {
            const kind: HaloKind | null = halo ?? (hover ? 'hover' : null);
            return (
              <Lift by={lifted ? 0.12 : hover ? 0.05 : 0}>
                <mesh geometry={DECK_BODY} material={EDGE} scale={[1, h, 1]} position={[0, h / 2, 0]} castShadow receiveShadow />
                <mesh geometry={DECK_TOP} position={[0, h + 0.0015, 0]} material={surface(cardBack(level), '#2f6a4f')} />
                {kind && <mesh name="halo" geometry={CARD_HALO} position={[0, CARD.t / 2, 0]} material={haloMaterial(kind)} />}
              </Lift>
            );
          }}
        </Hit>
      )}
    </group>
  );
}

/** A slot's inlaid outline: felt-dark on the market, or tinted (a bonus pile's colour) at `scale` in the area. */
export function SlotMark(p: { at: Vec3; scale?: number; color?: string }) {
  const { at, scale = 1, color } = p;
  return <mesh geometry={SLOT_MARK} material={color ? markMaterial(color) : SLOT_MAT} position={[at[0], SURFACE_Y + 0.001, at[2]]} scale={[scale, 1, scale]} />;
}
