import type { Group } from 'three';
import { ease, hopArc, lerp3, type AnimStep, type Vec3 } from '@obg/renderer';
import type { CardProps, Level, Token } from '../src';
import type { AnimPlan, CardFrom, CardTo, ChipMove } from './animations';
import {
  areaChip,
  deckTopPose,
  noblePose,
  pilePose,
  reservePose,
  slotPose,
  supplyChip,
  toArea,
  toWorld,
  wonNoblePose,
  type Layout,
  type Pose,
} from './layout';
import type { BurstKind } from './Particles';

/** A stand-in that only exists while a batch plays: a chip in the air, or a card drawn from a deck. */
export interface Flight {
  id: string;
  token?: Token;
  card?: { level: Level; props: CardProps | null };
  /** Where it appears. */
  from: Pose;
}

/** Transient state of the batch being played; dropped with the batch (snap to rest). */
export interface Fx {
  /** Added to the supply's and the current player's counts while chips are in the air. */
  supply: Partial<Record<Token, number>>;
  tokens: Partial<Record<Token, number>>;
  /** Cards drawn from each deck so far. */
  drawn: Partial<Record<Level, number>>;
  flights: Flight[];
}
export const NO_FX: Fx = { supply: {}, tokens: {}, drawn: {}, flights: [] };

/** What the steps may touch in the scene. */
export interface Handles {
  layout: Layout;
  /** A card or noble resting on the table, by id. */
  object(id: string): Group | null;
  /** Whether that object lives in the player's area (its coordinates are area-local). */
  inArea(id: string): boolean;
  flight(id: string): Group | null;
  /** The player's area group (it slides away when the turn passes). */
  area(): Group | null;
  /** A piece that landed in the area from outside it: it slides away with the area at the hand-over. */
  ride(g: Group): void;
  riders(): readonly Group[];
  setFx(update: (fx: Fx) => Fx): void;
  /** Read when a step starts, so a late `prefers-reduced-motion` answer still counts. */
  reduced(): boolean;
  burst(kind: BurstKind, at: Vec3): void;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => ease.inOutCubic(clamp01(x));

/** How far (x) the player's area slides when the turn passes: out to the left, the next one in from the right. */
export const AREA_SLIDE = 12;
const inWorld = (l: Layout, p: Pose): Pose => ({ ...p, at: toWorld(l, p.at) });

function addCounts(into: Partial<Record<Token, number>>, chips: ChipMove[], sign: 1 | -1): Partial<Record<Token, number>> {
  const out = { ...into };
  for (const c of chips) out[c.token] = (out[c.token] ?? 0) + sign;
  return out;
}

/** Where a card starts, in world space. */
function fromPose(l: Layout, f: CardFrom, faceUp: boolean): Pose {
  if (f.kind === 'market') return slotPose(f.level, f.slot);
  if (f.kind === 'deck') return deckTopPose(f.level, f.count);
  return inWorld(l, reservePose(l, f.index, faceUp));
}

/** Where a card lands, in world space. */
function toPose(l: Layout, t: CardTo, faceUp: boolean): Pose {
  if (t.kind === 'market') return slotPose(t.level, t.slot);
  if (t.kind === 'reserve') return inWorld(l, reservePose(l, t.index, faceUp));
  return inWorld(l, pilePose(l, t.gem, t.index));
}

/**
 * Moves a piece along a pose path: a lifted arc that turns and resizes it on the way and flips
 * it over mid-air when it changes face. Reduced motion slides it flat and turns it over at once.
 */
function poseAlong(g: Group, a: Pose, b: Pose, t: number, flair: boolean, height: number): void {
  const u = ease.inOutCubic(clamp01(t));
  const at = flair ? hopArc(a.at, b.at, u, height) : lerp3(a.at, b.at, u);
  const flipA = a.faceUp ? 0 : Math.PI;
  const flipB = b.faceUp ? 0 : Math.PI;
  const flip = flair ? flipA + (flipB - flipA) * smooth((t - 0.2) / 0.6) : t < 0.5 ? flipA : flipB;
  g.position.set(...at);
  g.rotation.set(0, a.yaw + (b.yaw - a.yaw) * u, flip);
  g.scale.setScalar(a.scale + (b.scale - a.scale) * u);
}

let seq = 0;

function chipsStep(h: Handles, plan: Extract<AnimPlan, { kind: 'chips' }>): AnimStep {
  const l = h.layout;
  const ids = plan.chips.map(() => `chip:${++seq}`);
  const ends = plan.chips.map((m) => {
    const supply = (i: number) => supplyChip(l, m.token, i);
    const area = (i: number) => {
      const c = areaChip(l, m.token, i);
      return { at: toWorld(l, c.at), yaw: c.yaw };
    };
    return plan.toPlayer ? [supply(m.from), area(m.to)] : [area(m.from), supply(m.to)];
  });
  // Chips leave one after another and all land by the step's end.
  const stagger = Math.min(0.07, plan.duration * 0.15);
  const span = Math.max(1e-3, plan.duration - stagger * (plan.chips.length - 1));
  let started = false;
  let landed = false;
  let flair = true;
  return {
    duration: plan.duration,
    run(t) {
      if (!started) {
        started = true;
        flair = !h.reduced();
        h.setFx((fx) => ({
          ...fx,
          ...(plan.toPlayer ? { supply: addCounts(fx.supply, plan.chips, -1) } : { tokens: addCounts(fx.tokens, plan.chips, -1) }),
          flights: [
            ...fx.flights,
            ...plan.chips.map((m, i): Flight => ({ id: ids[i]!, token: m.token, from: { at: ends[i]![0]!.at, yaw: ends[i]![0]!.yaw, faceUp: true, scale: 1 } })),
          ],
        }));
      }
      plan.chips.forEach((_, i) => {
        const g = h.flight(ids[i]!);
        if (!g) return;
        const [a, b] = ends[i]!;
        const u = t >= 1 ? 1 : clamp01((t * plan.duration - i * stagger) / span);
        const k = ease.inOutCubic(u);
        g.position.set(...(flair ? hopArc(a!.at, b!.at, k, 0.55) : lerp3(a!.at, b!.at, k)));
        // A chip tips over in the air and lands flat.
        g.rotation.set(flair ? Math.sin(Math.PI * u) * 0.6 : 0, a!.yaw + (b!.yaw - a!.yaw) * k, 0);
      });
      if (t >= 1 && !landed) {
        landed = true;
        h.setFx((fx) => ({
          ...fx,
          ...(plan.toPlayer ? { tokens: addCounts(fx.tokens, plan.chips, 1) } : { supply: addCounts(fx.supply, plan.chips, 1) }),
          flights: fx.flights.filter((f) => !ids.includes(f.id)),
        }));
      }
    },
  };
}

function cardStep(h: Handles, plan: Extract<AnimPlan, { kind: 'card' }>): AnimStep {
  const l = h.layout;
  const flightId = `card:${++seq}`;
  let path: { g: () => Group | null; a: Pose; b: Pose } | null = null;
  let shifts: { g: Group; a: Vec3; b: Vec3 }[] = [];
  let flair = true;
  let landed = false;
  let local = false;
  return {
    duration: plan.duration,
    run(t) {
      if (!path) {
        flair = !h.reduced();
        // A stand-in starts face down (drawn from a deck, or a reserved card the viewer could not see).
        const a = fromPose(l, plan.from, plan.object !== null);
        const b = toPose(l, plan.to, plan.faceUp);
        const object = plan.object;
        if (object !== null && h.object(object)) {
          // Area objects move in the area group's space.
          local = h.inArea(object);
          const own = (p: Pose): Pose => (local ? { ...p, at: toArea(l, p.at) } : p);
          path = { g: () => h.object(object), a: own(a), b: own(b) };
        } else {
          path = { g: () => h.flight(flightId), a, b };
          h.setFx((fx) => ({
            ...fx,
            ...(plan.from.kind === 'deck' ? { drawn: { ...fx.drawn, [plan.level]: (fx.drawn[plan.level] ?? 0) + 1 } } : {}),
            flights: [...fx.flights, { id: flightId, card: { level: plan.level, props: plan.face?.props ?? null }, from: a }],
          }));
        }
        const hidden = plan.hide ? h.object(plan.hide) : null;
        if (hidden) hidden.visible = false;
        shifts = plan.shift.flatMap((s) => {
          const g = h.object(s.id);
          return g ? [{ g, a: [g.position.x, g.position.y, g.position.z] as Vec3, b: reservePose(l, s.index, true).at }] : [];
        });
      }
      const g = path.g();
      if (g) poseAlong(g, path.a, path.b, t, flair, 0.85);
      for (const s of shifts) s.g.position.set(...lerp3(s.a, s.b, smooth(t)));
      if (t >= 1 && !landed) {
        landed = true;
        if (g && !local && plan.to.kind !== 'market') h.ride(g);
        if (plan.to.kind === 'pile') h.burst('sparkle', toWorld(l, pilePose(l, plan.to.gem, plan.to.index).at));
      }
    },
  };
}

function nobleStep(h: Handles, plan: Extract<AnimPlan, { kind: 'noble' }>): AnimStep {
  const l = h.layout;
  const n = plan.row.length;
  const stay = plan.row.filter((id) => id !== plan.noble);
  const a = noblePose(plan.row.indexOf(plan.noble), n);
  const b = inWorld(l, wonNoblePose(l, plan.to));
  let flair: boolean | null = null;
  let landed = false;
  return {
    duration: plan.duration,
    run(t) {
      flair ??= !h.reduced();
      const g = h.object(plan.noble);
      if (g) {
        poseAlong(g, a, b, t, flair, 1.1);
        // One slow turn on the way over, square again on landing.
        if (flair) g.rotation.y = 2 * Math.PI * smooth(t);
      }
      // The others close ranks.
      stay.forEach((id, j) => {
        const o = h.object(id);
        if (!o) return;
        const from = noblePose(plan.row.indexOf(id), n).at;
        o.position.set(...lerp3(from, noblePose(j, n - 1).at, smooth(t)));
      });
      if (t >= 1 && !landed) {
        landed = true;
        if (g) h.ride(g);
        h.burst('sparkle', b.at);
      }
    },
  };
}

/** Turns plans into queue steps. Every step ends with its pieces exactly at their landing poses. */
export function toSteps(plans: AnimPlan[], h: Handles): AnimStep[] {
  return plans.map((plan): AnimStep => {
    switch (plan.kind) {
      case 'chips':
        return chipsStep(h, plan);
      case 'card':
        return cardStep(h, plan);
      case 'noble':
        return nobleStep(h, plan);
      case 'lastRound': {
        // A ring of sparkles over the area announces the final round.
        let started = false;
        return {
          duration: plan.duration,
          run() {
            if (started) return;
            started = true;
            h.burst('sparkle', toWorld(h.layout, [0, 0.2, 0]));
          },
        };
      }
      case 'handover': {
        // The area and everything that landed on it this turn slide off together.
        const x0 = h.layout.area.origin[0];
        let riders: { g: Group; x: number }[] | null = null;
        return {
          duration: plan.duration,
          run(t) {
            riders ??= h.riders().map((g) => ({ g, x: g.position.x }));
            const dx = -AREA_SLIDE * ease.inOutCubic(t);
            const g = h.area();
            if (g) g.position.x = x0 + dx;
            for (const r of riders) r.g.position.x = r.x + dx;
          },
        };
      }
      case 'celebrate': {
        // Confetti over the whole table; reduced motion gets a short sparkle instead.
        let started = false;
        return {
          duration: plan.duration,
          run() {
            if (started) return;
            started = true;
            const [x, , z] = slotPose(2, 1).at;
            h.burst(h.reduced() ? 'sparkle' : 'confetti', [x, 0.3, z]);
          },
        };
      }
    }
  });
}
