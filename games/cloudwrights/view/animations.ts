import { Euler, Material, Quaternion, Vector3, type Group } from 'three';
import type { HexKey } from '@obg/components/boards/hex';
import type { PlayerId } from '@obg/engine';
import { ease, hopArc, lerp3, type AnimStep, type Vec3 } from '@obg/renderer';
import type { Resource, TileProps } from '../src';
import { cornerWorld, dieSpot, stormWorld, tileWorld } from './layout';
import { dieFaceUp } from './pieces';
import type { Step } from './steps';

/** A token in the air while a batch plays. */
export interface Flight {
  id: string;
  resource: Resource;
  /** Where it appears. */
  from: Vec3;
}

/** A piece dropping in: drawn at its spot (instead of whatever the view has there) until the move is committed. */
export interface Drop {
  piece: 'bridge' | 'camp' | 'village';
  at: string;
  player: PlayerId;
}

/** Transient state of the batch being played; dropped with the batch. */
export interface Fx {
  /** The dice on show while a roll plays (the view has none until it is committed). */
  dice: [number, number] | null;
  /** Tiles being flipped: shown face up, rising, while their cloud dissolves. */
  revealed: Record<HexKey, TileProps>;
  drops: Drop[];
  /** The storm is drawn while it drifts, also from or to off the map. */
  storm: boolean;
  flights: Flight[];
}
export const NO_FX: Fx = { dice: null, revealed: {}, drops: [], storm: false, flights: [] };

/** What the steps may touch in the scene. */
export interface Handles {
  /** Scene objects by name: `die:<i>`, `storm`, `cloud:<hex>`, `rise:<hex>`, `drop:<at>`, `flight:<id>`. */
  object(id: string): Group | null;
  setFx(update: (fx: Fx) => Fx): void;
  /** Where a player's goods gather: above the middle of their buildings. */
  home(p: PlayerId): Vec3;
}

/** How high a new piece falls from. */
export const DROP_HEIGHT = 2.2;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const UP = new Vector3(0, 1, 0);
const DIE_YAW = [0.35, -0.5] as const;
/** Die `i` at rest in the tray showing `value`. */
export function dieRest(i: 0 | 1, value: number): { at: Vec3; q: Quaternion } {
  const face = new Quaternion().setFromEuler(new Euler(...dieFaceUp(value)));
  return { at: dieSpot(i), q: new Quaternion().setFromAxisAngle(UP, DIE_YAW[i]).multiply(face) };
}

/** Sets every material under `g` to `opacity` (a dissolving cloud). */
export function fade(g: Group, opacity: number): void {
  g.traverse((o) => {
    if (!('material' in o)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m instanceof Material) m.opacity = opacity;
  });
}

/** Height above rest of a die dropped into the tray: a fall, then two bounces. */
function bounce(u: number): number {
  if (u < 0.45) return 1.7 * (1 - (u / 0.45) ** 2);
  if (u < 0.75) return 0.32 * Math.sin((Math.PI * (u - 0.45)) / 0.3);
  if (u < 0.92) return 0.08 * Math.sin((Math.PI * (u - 0.75)) / 0.17);
  return 0;
}

let seq = 0;

/** Tokens hopping from `from` to `to`, one after another, popping in and shrinking away on arrival. */
function tokensStep(h: Handles, duration: number, items: { resource: Resource; from: Vec3; to: Vec3 }[], height: number): AnimStep {
  const ids = items.map(() => `token:${++seq}`);
  const stagger = items.length > 1 ? Math.min(0.12, (duration * 0.4) / (items.length - 1)) : 0;
  const span = Math.max(1e-3, duration - stagger * (items.length - 1));
  let started = false;
  let landed = false;
  return {
    duration,
    run(t) {
      if (!started) {
        started = true;
        h.setFx((fx) => ({ ...fx, flights: [...fx.flights, ...items.map((it, i) => ({ id: ids[i]!, resource: it.resource, from: it.from }))] }));
      }
      items.forEach((it, i) => {
        const g = h.object(`flight:${ids[i]}`);
        if (!g) return;
        const u = t >= 1 ? 1 : clamp01((t * duration - i * stagger) / span);
        g.position.set(...hopArc(it.from, it.to, ease.inOutCubic(u), height));
        g.rotation.set(0, u * Math.PI * 2, 0);
        g.scale.setScalar(u < 0.15 ? u / 0.15 : u > 0.8 ? (1 - u) / 0.2 : 1);
      });
      if (t >= 1 && !landed) {
        landed = true;
        h.setFx((fx) => ({ ...fx, flights: fx.flights.filter((f) => !ids.includes(f.id)) }));
      }
    },
  };
}

function rollStep(h: Handles, s: Extract<Step, { kind: 'roll' }>): AnimStep {
  const rests = ([0, 1] as const).map((i) => dieRest(i, s.dice[i]));
  const spin = new Quaternion();
  let started = false;
  return {
    duration: s.duration,
    run(t) {
      if (!started) {
        started = true;
        h.setFx((fx) => ({ ...fx, dice: s.dice }));
      }
      ([0, 1] as const).forEach((i) => {
        const g = h.object(`die:${i}`);
        if (!g) return;
        const r = rests[i]!;
        const u = clamp01(t);
        // In from behind the tray, tumbling less and less as it settles.
        const left = 1 - ease.inOutCubic(u);
        g.position.set(r.at[0] + left * (i === 0 ? -0.5 : 0.5), r.at[1] + (t >= 1 ? 0 : bounce(u)), r.at[2] - left * 0.9);
        spin.setFromAxisAngle(new Vector3(i === 0 ? 1 : 0.6, 0.3, i === 0 ? 0.4 : 1).normalize(), left * left * 14);
        g.quaternion.copy(spin).multiply(r.q);
      });
    },
  };
}

function flipStep(h: Handles, s: Extract<Step, { kind: 'flip' }>): AnimStep {
  let started = false;
  return {
    duration: s.duration,
    run(t) {
      if (!started) {
        started = true;
        h.setFx((fx) => ({ ...fx, revealed: { ...fx.revealed, [s.hex]: s.tile } }));
      }
      const cloud = h.object(`cloud:${s.hex}`);
      if (cloud) {
        const u = clamp01(t / 0.7);
        cloud.scale.setScalar(1 + 0.45 * ease.inOutCubic(u));
        cloud.position.y = 0.35 * u;
        fade(cloud, 1 - u);
        cloud.visible = u < 1;
      }
      const rise = h.object(`rise:${s.hex}`);
      if (rise) rise.position.y = -0.5 * (1 - ease.outBack(clamp01((t - 0.12) / 0.88)));
    },
  };
}

function buildStep(h: Handles, s: Extract<Step, { kind: 'build' }>): AnimStep {
  let started = false;
  return {
    duration: s.duration,
    run(t) {
      if (!started) {
        started = true;
        h.setFx((fx) => ({ ...fx, drops: [...fx.drops, { piece: s.piece, at: s.at, player: s.player }] }));
      }
      const g = h.object(`drop:${s.at}`);
      if (!g) return;
      // Falls faster and faster, then squashes on landing and springs back.
      const fall = 0.7;
      const u = clamp01(t / fall);
      const v = clamp01((t - fall) / (1 - fall));
      const squash = t >= 1 ? 0 : Math.sin(Math.PI * v);
      g.position.y = DROP_HEIGHT * (1 - u * u);
      g.scale.set(1 + 0.12 * squash, 1 - 0.2 * squash, 1 + 0.12 * squash);
    },
  };
}

function stormStep(h: Handles, s: Extract<Step, { kind: 'storm' }>): AnimStep {
  const a = stormWorld(s.from);
  const b = stormWorld(s.to);
  // Off the map it shrinks into the distance.
  const sa = s.from === null ? 0.25 : 1;
  const sb = s.to === null ? 0.25 : 1;
  let started = false;
  return {
    duration: s.duration,
    run(t) {
      if (!started) {
        started = true;
        h.setFx((fx) => ({ ...fx, storm: true }));
      }
      const g = h.object('storm');
      if (!g) return;
      const u = ease.inOutCubic(clamp01(t));
      g.position.set(...lerp3(a, b, u));
      g.position.y += Math.sin(Math.PI * u) * 0.6;
      g.scale.setScalar(sa + (sb - sa) * u);
      g.visible = !(t >= 1 && s.to === null);
    },
  };
}

/** Turns planned steps into queue steps. Every step leaves its pieces exactly where the committed view puts them. */
export function toAnimSteps(steps: readonly Step[], h: Handles): AnimStep[] {
  return steps.map((s): AnimStep => {
    switch (s.kind) {
      case 'roll':
        return rollStep(h, s);
      case 'harvest':
        return tokensStep(
          h,
          s.duration,
          s.sources.flatMap((src) => {
            const tile = tileWorld(src.hex);
            const c = cornerWorld(src.corner);
            return Array.from({ length: src.count }, (_, k) => ({
              resource: src.resource,
              from: [tile.x + k * 0.15, 0.45, tile.z] as Vec3,
              to: [c.x, 0.75 + k * 0.15, c.z] as Vec3,
            }));
          }),
          1.1,
        );
      case 'flip':
        return flipStep(h, s);
      case 'build':
        return buildStep(h, s);
      case 'storm':
        return stormStep(h, s);
      case 'trade': {
        const a = h.home(s.from);
        const b = h.home(s.to);
        return tokensStep(
          h,
          s.duration,
          [...s.give.map((resource) => ({ resource, from: a, to: b })), ...s.want.map((resource) => ({ resource, from: b, to: a }))],
          1.8,
        );
      }
    }
  });
}
