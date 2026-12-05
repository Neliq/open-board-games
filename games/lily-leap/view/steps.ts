import { Quaternion, type Group } from 'three';
import { stackOffset } from '@obg/components/stack/layout';
import type { GraphBoard, NodeId } from '@obg/components/boards/graph';
import { ease, hashSeed, hopArc, type AnimStep, type CameraPreset, type Vec3 } from '@obg/renderer';
import { FROG_COLORS, GOAL, START, type FrogColor } from '../src';
import type { AnimPlan } from './animations';
import { LOTUS_CAMERA } from './cameras';
import { riderDelay, riderWobble, squash, tumble, type BurstKind } from './choreography';
import { FROG_HEIGHT, LOTUS_POSITION, bankSlot, padPosition, poolSlot } from './layout';

const HOP_HEIGHT = 0.7;
const WASH_HEIGHT = 0.25;
const IDENTITY = new Quaternion();

/** Transient visuals driven by animation steps; they belong to the batch they were started on. */
export interface Fx {
  /** Pads tilting and slipping under (HexBoard already hides them). */
  sinking: NodeId[];
  /** While dice are rerolled: the face index each one lands on (from the batch's committed view). */
  reroll: Partial<Record<FrogColor, number>> | null;
}
export const NO_FX: Fx = { sinking: [], reroll: null };

/** What the steps may touch in the scene. */
export interface Handles {
  /** The board the batch is played on. */
  board: GraphBoard;
  frog(c: FrogColor): Group | null;
  die(c: FrogColor): Group | null;
  sinkingPad(n: NodeId): Group | null;
  setFx(update: (fx: Fx) => Fx): void;
  /** Read when a step starts, so a late `prefers-reduced-motion` answer still counts. */
  reduced(): boolean;
  burst(kind: BurstKind, at: Vec3, to?: Vec3): void;
  /** A frog landed on `n`: the pad bobs. */
  impact(n: NodeId): void;
  lotusGlow(k: number): void;
  camera(p: CameraPreset | null): void;
  /** Face indices the dice show once this batch is committed. */
  rerollFaces(): Partial<Record<FrogColor, number>>;
}

const posOf = (g: Group): Vec3 => [g.position.x, g.position.y, g.position.z];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => ease.inOutCubic(clamp01(x));

/** Target of the `i`-th frog of a group landing on `to` above `baseIndex` others. */
function landing(board: GraphBoard, c: FrogColor, to: NodeId, baseIndex: number, i: number): Vec3 {
  if (to === START) return bankSlot(c);
  const [x, y, z] = padPosition(board, to);
  return [x, y + stackOffset(baseIndex + i, FROG_HEIGHT), z];
}

/** Puts a frog's squash and tilt back to rest (its heading, rotation.y, is kept). */
function settleFrog(g: Group): void {
  g.scale.set(1, 1, 1);
  g.rotation.x = 0;
  g.rotation.z = 0;
}

/**
 * Moves `frogs` along arcs from wherever they are to their landing spots; captures starts on the
 * first frame. A hop squashes and stretches the jumper; riders trail it by `riderDelay` with a
 * dying wobble, and all land by the step's end. The jumper's landing splashes and bobs the pad.
 * A wash-back sends a wave from the sunk pad and carries the stack in a low, wobbling arc.
 */
function moveStep(h: Handles, plan: Extract<AnimPlan, { kind: 'hop' | 'wash' }>): AnimStep {
  const hop = plan.kind === 'hop';
  const height = hop ? HOP_HEIGHT : WASH_HEIGHT;
  const ends = plan.frogs.map((c, i) => landing(h.board, c, plan.to, plan.baseIndex, i));
  const lags = plan.frogs.map((_, i) => (hop ? riderDelay(i) : 0));
  const span = Math.max(1e-3, plan.duration - (lags.at(-1) ?? 0));
  let starts: Vec3[] | null = null;
  let flair = true;
  let landed = false;
  return {
    duration: plan.duration,
    run(t) {
      if (!starts) {
        flair = !h.reduced();
        starts = plan.frogs.map((c, i) => {
          const g = h.frog(c);
          return g ? posOf(g) : ends[i]!;
        });
        const [s, e] = [starts[0], ends[0]];
        if (hop && s && e) {
          const dx = e[0] - s[0];
          const dz = e[2] - s[2];
          if (Math.hypot(dx, dz) > 1e-3) for (const c of plan.frogs) h.frog(c)?.rotation.set(0, Math.atan2(-dz, dx), 0);
        }
        if (!hop) h.burst('wave', padPosition(h.board, plan.from), plan.to === START ? bankSlot(plan.frogs[0]!) : padPosition(h.board, plan.to));
      }
      const now = t * plan.duration;
      plan.frogs.forEach((c, i) => {
        const g = h.frog(c);
        if (!g) return;
        const u = t >= 1 ? 1 : clamp01((now - lags[i]!) / span);
        g.position.set(...hopArc(starts![i]!, ends[i]!, ease.inOutCubic(u), height));
        if (!flair || u >= 1) {
          settleFrog(g);
          return;
        }
        if (hop) {
          // Riders squash less than the frog doing the jumping.
          const { sx, sy } = squash(u);
          const k = i === 0 ? 1 : 0.55;
          g.scale.set(1 + (sx - 1) * k, 1 + (sy - 1) * k, 1 + (sx - 1) * k);
          g.rotation.z = riderWobble(u, i);
        } else {
          // Each frog of the washed stack sways a little out of phase; the order never changes.
          g.rotation.x = 0.14 * Math.sin(u * 3 * Math.PI + i * 0.7) * (1 - u);
        }
      });
      if (hop && !landed && (t >= 1 || now >= span)) {
        landed = true;
        if (plan.to !== START) {
          const at = padPosition(h.board, plan.to);
          h.burst('splash', at);
          h.burst('ripple', at);
          h.impact(plan.to);
        }
      }
    },
  };
}

export function toSteps(plans: AnimPlan[], h: Handles): AnimStep[] {
  const atGoal = new Set<FrogColor>();
  return plans.map((plan): AnimStep => {
    switch (plan.kind) {
      case 'dieLift': {
        // Pops up out of the tray with a quarter turn, then shrinks into the frog it moves.
        let start: Vec3 | null = null;
        return {
          duration: plan.duration,
          run(t) {
            const g = h.die(plan.color);
            if (!g) return;
            start ??= posOf(g);
            const frog = h.frog(plan.color);
            const end: Vec3 = frog ? [frog.position.x, frog.position.y + 0.9, frog.position.z] : start;
            const k = ease.inOutCubic(t);
            g.position.set(...hopArc(start, end, k, 1.2));
            g.rotation.set(0, (Math.PI / 2) * (1 - Math.pow(1 - t, 3)), 0);
            g.scale.setScalar(Math.max(0.001, 1 - smooth((t - 0.3) / 0.7)));
          },
        };
      }
      case 'hop':
      case 'wash':
        if (plan.to === GOAL) plan.frogs.forEach((c) => atGoal.add(c));
        return moveStep(h, plan);
      case 'sink': {
        // Tilts first, bubbles rise, then the stone and pad slip under and the water rings close.
        let started = false;
        let rippled = false;
        const at = padPosition(h.board, plan.node);
        return {
          duration: plan.duration,
          run(t) {
            if (!started) {
              started = true;
              h.setFx((fx) => ({ ...fx, sinking: [...fx.sinking, plan.node] }));
              h.burst('bubbles', at);
            }
            if (!rippled && t >= 0.55) {
              rippled = true;
              h.burst('ripple', at);
            }
            const g = h.sinkingPad(plan.node);
            if (!g) return;
            const tilt = smooth(t / 0.45);
            const drop = smooth((t - 0.3) / 0.7);
            g.rotation.set(tilt * 0.3, 0, tilt * 0.45);
            g.position.y = -drop * 0.75;
          },
        };
      }
      case 'reroll': {
        // The dice hop out of the tray one after another and tumble onto their new faces. The die
        // bodies already show those faces (`Fx.reroll`); the tumble turns the outer groups and ends
        // exactly at identity, so the final orientation is the face-up one.
        let started = false;
        let flair = true;
        const stagger = 0.05;
        const span = Math.max(1e-3, plan.duration - stagger * (FROG_COLORS.length - 1));
        const seeds = FROG_COLORS.map((c) => hashSeed(`reroll:${c}:${JSON.stringify(plan.values)}`));
        return {
          duration: plan.duration,
          run(t) {
            if (!started) {
              started = true;
              flair = !h.reduced();
              const faces = h.rerollFaces();
              h.setFx((fx) => ({ ...fx, reroll: faces }));
            }
            FROG_COLORS.forEach((c, i) => {
              const g = h.die(c);
              if (!g) return;
              const u = t >= 1 ? 1 : clamp01((t * plan.duration - i * stagger) / span);
              const slot = poolSlot(i, FROG_COLORS.length);
              // sin(π) is not exactly 0: land on the slot itself so the rest pose is exact.
              g.position.set(slot[0], u >= 1 ? slot[1] : slot[1] + Math.sin(Math.PI * u) * (flair ? 1.0 : 0.4), slot[2]);
              g.scale.setScalar(1);
              g.quaternion.copy(flair ? tumble(u, seeds[i]!, IDENTITY) : IDENTITY);
            });
          },
        };
      }
      case 'celebrate': {
        // The camera glides to the Lotus, the winners hop for joy under falling confetti while the
        // Lotus blooms brighter, then the camera returns for the reveal. Reduced motion: no glide,
        // a short sparkle instead of confetti, one small hop.
        const frogs = [...atGoal];
        let bases: { at: Vec3; yaw: number }[] | null = null;
        let flair = true;
        let returned = false;
        return {
          duration: plan.duration,
          run(t) {
            if (!bases) {
              flair = !h.reduced();
              bases = frogs.map((c) => {
                const g = h.frog(c);
                return g ? { at: posOf(g), yaw: g.rotation.y } : { at: LOTUS_POSITION, yaw: 0 };
              });
              if (flair) h.camera(LOTUS_CAMERA);
              h.burst(flair ? 'confetti' : 'sparkle', LOTUS_POSITION);
            }
            h.lotusGlow(t >= 1 ? 0 : smooth(t / 0.25) * (1 - smooth((t - 0.75) / 0.25)));
            if (flair && !returned && t >= 0.7) {
              returned = true;
              h.camera(null);
            }
            // Victory hops: two big spinning ones, or one small one under reduced motion.
            const v = clamp01((t - 0.18) / 0.5);
            const hops = flair ? 2 : 1;
            const w = v >= 1 ? 1 : (v * hops) % 1;
            frogs.forEach((c, i) => {
              const g = h.frog(c);
              const b = bases![i]!;
              if (!g) return;
              if (t >= 1 || v <= 0 || v >= 1) {
                g.position.set(...b.at);
                g.rotation.y = b.yaw;
                settleFrog(g);
                return;
              }
              g.position.set(b.at[0], b.at[1] + Math.sin(Math.PI * w) * (flair ? 0.6 : 0.25), b.at[2]);
              if (flair) {
                const { sx, sy } = squash(w);
                g.scale.set(sx, sy, sx);
                g.rotation.y = b.yaw + v * 2 * Math.PI;
              }
            });
            if (t >= 1 && flair && !returned) {
              returned = true;
              h.camera(null);
            }
          },
        };
      }
    }
  });
}
