import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DoubleSide, type Group } from 'three';
import type { DieProps } from '@obg/components/dice';
import { Die } from '@obg/components/dice/view';
import { HexBoard } from '@obg/components/boards/graph/view';
import { stackOffset } from '@obg/components/stack/layout';
import type { NodeId } from '@obg/components/boards/graph';
import {
  TableCanvas,
  ease,
  hopArc,
  overviewPreset,
  useAnimationQueue,
  type AnimStep,
  type CameraPreset,
  type GameViewProps,
  type Vec3,
} from '@obg/renderer';
import { BOARD, FROG_COLORS, frogNode, ids, type FrogColor, type LilyLeapG } from '../src';
import { planAnimations, type AnimPlan } from './animations';
import { DIE_HEX, Frog } from './Frog';
import {
  BANK_Y,
  FROG_HEIGHT,
  PAD_SIZE,
  PAD_TOP,
  RIVER_CENTER_X,
  bankSlot,
  frogRestPositions,
  padPosition,
  poolSlot,
  tableBounds,
} from './layout';
import { clickPad, confirmEmpty, highlights, sceneHighlights, selectDie, type HighlightKind, type Selection } from './selection';
import { strings } from './strings.en';

const IDLE: Selection = { kind: 'idle' };
const NO_HIGHLIGHTS: ReadonlyMap<NodeId, HighlightKind> = new Map();
const CAMERA: CameraPreset = (() => {
  // The overview frames the long river from quite far; pull it in a bit so frogs read clearly.
  const o = overviewPreset(tableBounds());
  const k = 0.68;
  const position: Vec3 = [
    o.target[0] + (o.position[0] - o.target[0]) * k,
    o.target[1] + (o.position[1] - o.target[1]) * k,
    o.target[2] + (o.position[2] - o.target[2]) * k,
  ];
  return { position, target: o.target };
})();
/** Bank to lotus; the camera backs off on narrow viewports so both ends stay in view. */
const TABLE_WIDTH = (() => {
  const { min, max } = tableBounds();
  return max[0] - min[0];
})();
/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const LILY_LEAP_STAGE: { camera: CameraPreset; fitWidth: number } = { camera: CAMERA, fitWidth: TABLE_WIDTH };
const SHORE = '#cfae7e';
const TAG_COLORS = { bank: SHORE, lotus: '#f4b8cf' };
const HOP_HEIGHT = 0.7;
const WASH_HEIGHT = 0.25;

/** Transient visuals driven by animation steps; they belong to the view they were started on. */
interface Fx {
  rolling: boolean;
  sinking: NodeId[];
}
const NO_FX: Fx = { rolling: false, sinking: [] };

interface Handles {
  frog(c: FrogColor): Group | null;
  die(c: FrogColor): Group | null;
  sinkingPad(n: NodeId): Group | null;
  setFx(update: (fx: Fx) => Fx): void;
}

const posOf = (g: Group): Vec3 => [g.position.x, g.position.y, g.position.z];

/** Target of the `i`-th frog of a group landing on `to` above `baseIndex` others. */
function landing(c: FrogColor, to: NodeId, baseIndex: number, i: number): Vec3 {
  if (to === BOARD.start) return bankSlot(c);
  const [x, y, z] = padPosition(to);
  return [x, y + stackOffset(baseIndex + i, FROG_HEIGHT), z];
}

/** Moves `frogs` along arcs from wherever they are to their landing spots; captures starts on the first frame. */
function moveStep(
  h: Handles,
  plan: Extract<AnimPlan, { kind: 'hop' | 'wash' }>,
  height: number,
): AnimStep {
  const ends = plan.frogs.map((c, i) => landing(c, plan.to, plan.baseIndex, i));
  let starts: Vec3[] | null = null;
  return {
    duration: plan.duration,
    run(t) {
      if (!starts) {
        starts = plan.frogs.map((c, i) => {
          const g = h.frog(c);
          return g ? posOf(g) : ends[i]!;
        });
        const [s, e] = [starts[0], ends[0]];
        if (plan.kind === 'hop' && s && e) {
          const dx = e[0] - s[0];
          const dz = e[2] - s[2];
          if (Math.hypot(dx, dz) > 1e-3) for (const c of plan.frogs) h.frog(c)?.rotation.set(0, Math.atan2(-dz, dx), 0);
        }
      }
      const k = ease.inOutCubic(t);
      plan.frogs.forEach((c, i) => {
        const g = h.frog(c);
        if (g) g.position.set(...hopArc(starts![i]!, ends[i]!, k, height));
      });
    },
  };
}

function toSteps(plans: AnimPlan[], h: Handles): AnimStep[] {
  const atGoal = new Set<FrogColor>();
  return plans.map((plan): AnimStep => {
    switch (plan.kind) {
      case 'dieLift': {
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
            g.scale.setScalar(Math.max(0.001, 1 - k));
          },
        };
      }
      case 'hop':
      case 'wash':
        if (plan.to === BOARD.goal) plan.frogs.forEach((c) => atGoal.add(c));
        return moveStep(h, plan, plan.kind === 'hop' ? HOP_HEIGHT : WASH_HEIGHT);
      case 'sink': {
        let started = false;
        return {
          duration: plan.duration,
          run(t) {
            if (!started) {
              started = true;
              h.setFx((fx) => ({ ...fx, sinking: [...fx.sinking, plan.node] }));
            }
            const g = h.sinkingPad(plan.node);
            if (!g) return;
            const k = ease.inOutCubic(t);
            g.rotation.set(k * 0.35, 0, k * 0.5);
            g.position.y = -k * 0.6;
          },
        };
      }
      case 'reroll': {
        let started = false;
        return {
          duration: plan.duration,
          run(t) {
            if (!started) {
              started = true;
              h.setFx((fx) => ({ ...fx, rolling: true }));
            }
            const lift = Math.sin(Math.PI * t) * 0.9;
            FROG_COLORS.forEach((c, i) => {
              const g = h.die(c);
              if (g) g.position.y = poolSlot(i, FROG_COLORS.length)[1] + lift;
            });
          },
        };
      }
      case 'celebrate': {
        const frogs = [...atGoal];
        let bases: Vec3[] | null = null;
        return {
          duration: plan.duration,
          run(t) {
            bases ??= frogs.map((c) => {
              const g = h.frog(c);
              return g ? posOf(g) : padPosition(BOARD.goal);
            });
            frogs.forEach((c, i) => {
              const g = h.frog(c);
              const b = bases![i]!;
              if (!g) return;
              g.position.set(b[0], b[1] + Math.abs(Math.sin(t * 3 * Math.PI)) * 0.6, b[2]);
              g.rotation.y = t * 4 * Math.PI;
            });
          },
        };
      }
    }
  });
}

export interface LilyLeapSceneProps extends GameViewProps<LilyLeapG> {
  /** Defaults to idle. */
  sel?: Selection;
  /** Defaults to a no-op. */
  onSelect?(s: Selection): void;
}
const NO_SELECT = () => {};

/** Everything inside the canvas: river, frogs, dice, selection highlights and event animations. */
export function LilyLeapScene(p: LilyLeapSceneProps) {
  const { view, pending, canAct, onMove, onAnimationsDone, highlight, sel = IDLE, onSelect = NO_SELECT } = p;
  const queue = useAnimationQueue();
  const frogRefs = useRef(new Map<FrogColor, Group>());
  const dieRefs = useRef(new Map<FrogColor, Group>());
  const sinkRefs = useRef(new Map<NodeId, Group>());
  const busy = useRef(false);
  // Views are rebuilt on every store read, so nothing below keys on `view` identity: transient
  // effects belong to the pending batch, and positions are re-applied only when their values change.
  type Batch = NonNullable<typeof pending>;
  const [fxState, setFxState] = useState<{ batch: Batch | null; fx: Fx }>({ batch: null, fx: NO_FX });
  const fx = pending !== null && fxState.batch === pending ? fxState.fx : NO_FX;

  // Frogs rest where the committed view puts them; animations move them in between.
  const rest = frogRestPositions(view);
  const restKey = FROG_COLORS.map((c) => rest[c].join(',')).join(';');
  const placeFrogs = useEffectEvent(() => {
    for (const c of FROG_COLORS) {
      const g = frogRefs.current.get(c);
      if (!g) continue;
      g.position.set(...rest[c]);
      // Hops turn a frog toward its heading; back on the bank (wash, restart) it faces the river again.
      if (frogNode(view.table, c) === BOARD.start) g.rotation.set(0, 0, 0);
    }
  });
  useLayoutEffect(() => placeFrogs(), [restKey]);

  const pool = view.table.zones[ids.POOL]?.entities ?? [];
  const shownDice = FROG_COLORS.filter((c) => fx.rolling || pool.includes(ids.die(c)));
  const diceKey = `${shownDice.join(',')}|${fx.rolling}`;
  const placeDice = useEffectEvent(() => {
    FROG_COLORS.forEach((c, i) => {
      const g = dieRefs.current.get(c);
      if (!g) return;
      g.position.set(...poolSlot(i, FROG_COLORS.length));
      g.scale.setScalar(1);
    });
  });
  useLayoutEffect(() => placeDice(), [diceKey]);

  // One batch of animations per `pending`, planned from the current (pre-move) view.
  const planBatch = useEffectEvent((batch: Batch): AnimStep[] =>
    toSteps(planAnimations(view, batch.events), {
      frog: (c) => frogRefs.current.get(c) ?? null,
      die: (c) => dieRefs.current.get(c) ?? null,
      sinkingPad: (n) => sinkRefs.current.get(n) ?? null,
      setFx: (update) => setFxState((st) => ({ batch, fx: update(st.batch === batch ? st.fx : NO_FX) })),
    }),
  );
  const snapToRest = useEffectEvent(() => {
    placeFrogs();
    for (const g of frogRefs.current.values()) g.rotation.set(0, 0, 0);
    placeDice();
  });
  const finishBatch = useEffectEvent(() => onAnimationsDone());
  useEffect(() => {
    if (!pending) return;
    const steps = planBatch(pending);
    let finished = false;
    busy.current = true;
    const off = queue.onIdle(() => {
      if (finished) return;
      finished = true;
      off();
      busy.current = false;
      finishBatch();
    });
    queue.push(...(steps.length > 0 ? steps : [{ duration: 0, run: () => {} }]));
    return () => {
      off();
      if (!finished) {
        queue.clear();
        busy.current = false;
        // Cancelled mid-animation: nothing may stay mid-arc. Transient fx are keyed by batch, so they drop on their own.
        snapToRest();
      }
    };
  }, [pending, queue]);

  const inputOn = canAct && pending === null;
  const glow = sceneHighlights(highlight);
  // Selection highlights win over coached ones on the same pad.
  const hl: ReadonlyMap<NodeId, HighlightKind> =
    glow.pads.size === 0 ? (inputOn ? highlights(sel) : NO_HIGHLIGHTS) : new Map([...glow.pads, ...(inputOn ? highlights(sel) : [])]);
  const sunk = new Set([...view.g.sunk, ...fx.sinking]);
  const movingColor = inputOn && sel.kind !== 'idle' ? sel.color : undefined;

  const registerSink = useCallback((n: NodeId, g: Group | null) => {
    if (g) sinkRefs.current.set(n, g);
    else sinkRefs.current.delete(n);
  }, []);

  const pickDie = (c: FrogColor) => {
    if (busy.current) return;
    onSelect(movingColor === c ? IDLE : selectDie(view, c));
  };
  const pickPad = (n: NodeId) => {
    if (busy.current) return;
    const r = clickPad(sel, n);
    onSelect(r.sel);
    if (r.submit) onMove({ move: 'takeDie', payload: r.submit });
  };

  return (
    <group>
      <River />
      <HexBoard
        board={BOARD}
        size={PAD_SIZE}
        sunk={sunk}
        tagColors={TAG_COLORS}
        highlight={hl}
        {...(inputOn ? { onPadClick: pickPad } : {})}
      />
      <LotusFlower />
      {glow.bank && <BankGlow />}
      {fx.sinking.map((n) => (
        <SinkingPad key={n} node={n} register={registerSink} />
      ))}
      {FROG_COLORS.map((c) => (
        <group
          key={c}
          name={ids.frog(c)}
          ref={(g) => {
            if (g) frogRefs.current.set(c, g);
            else frogRefs.current.delete(c);
          }}
        >
          <Frog color={c} highlighted={movingColor === c || glow.frogs.has(c)} />
        </group>
      ))}
      {shownDice.map((c) => {
        const props = view.table.entities[ids.die(c)]?.props as DieProps | undefined;
        if (!props) return null;
        return (
          <group
            key={c}
            name={ids.die(c)}
            ref={(g) => {
              if (g) dieRefs.current.set(c, g);
              else dieRefs.current.delete(c);
            }}
          >
            <Die
              faces={props.faces}
              faceIndex={props.faceIndex}
              color={DIE_HEX[c]}
              position={[0, 0, 0]}
              rolling={fx.rolling}
              highlighted={movingColor === c || glow.dice.has(c)}
              {...(inputOn ? { onPick: () => pickDie(c) } : {})}
            />
          </group>
        );
      })}
    </group>
  );
}

const WATER = (() => {
  const { min, max } = tableBounds();
  const zMax = padPosition('y1')[2] + PAD_SIZE * 1.3;
  return { x0: min[0] - 0.4, x1: max[0] + 0.6, z0: -zMax, z1: zMax };
})();

/** Water under the pads, the sandy bank and a light felt strip for the dice. */
function River() {
  const { x0, x1, z0, z1 } = WATER;
  const bankX = bankSlot('green')[0];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(x0 + x1) / 2, 0.06, (z0 + z1) / 2]} receiveShadow>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
        <meshStandardMaterial color="#6fb2d6" roughness={0.25} metalness={0.05} />
      </mesh>
      <mesh position={[bankX, BANK_Y / 2, 0]} receiveShadow>
        <boxGeometry args={[2.2, BANK_Y, z1 - z0]} />
        <meshStandardMaterial color={SHORE} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RIVER_CENTER_X, 0.005, poolSlot(0, 1)[2]]} receiveShadow>
        <planeGeometry args={[7.4, 1.8]} />
        <meshStandardMaterial color="#efe4c8" roughness={1} />
      </mesh>
    </group>
  );
}

/** A glowing ring around the bank frogs; coaching only, it takes no clicks. */
function BankGlow() {
  const half = Math.abs(bankSlot('purple')[2]) + 0.7;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[bankSlot('green')[0], BANK_Y + 0.03, 0]} scale={[1.1, half, 1]}>
      <ringGeometry args={[0.85, 1, 48]} />
      <meshStandardMaterial color="#ffd54a" emissive="#ffd54a" emissiveIntensity={0.6} side={DoubleSide} />
    </mesh>
  );
}

/** Petals ringing the Golden Lotus pad (frogs stand in the middle). */
function LotusFlower() {
  const [x, y, z] = padPosition(BOARD.goal);
  return (
    <group position={[x, y, z]}>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * 0.66, 0.08, Math.sin(a) * 0.66]}
            rotation={[0, -a, 0.5]}
            scale={[1.6, 0.5, 0.8]}
            castShadow
          >
            <sphereGeometry args={[0.16, 8, 6]} />
            <meshStandardMaterial color="#f7a8c8" roughness={0.6} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

/** Stand-in for a pad while it tilts and drops below the water (HexBoard already hides it). */
function SinkingPad(p: { node: NodeId; register(n: NodeId, g: Group | null): void }) {
  const { node, register } = p;
  const [x, , z] = padPosition(node);
  return (
    <group position={[x, 0, z]}>
      <group
        ref={(g) => register(node, g)}
      >
        <mesh position={[0, PAD_TOP / 2, 0]}>
          <cylinderGeometry args={[PAD_SIZE * 0.92, PAD_SIZE * 0.92, PAD_TOP, 6]} />
          <meshStandardMaterial color="#4f8f4a" />
        </mesh>
      </group>
    </group>
  );
}

const overlayStyle: CSSProperties = {
  position: 'absolute',
  left: '50%',
  // Leaves room below for the HUD's bottom row (Peek, Rules).
  bottom: 64,
  transform: 'translateX(-50%)',
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  padding: '8px 14px',
  borderRadius: 12,
  background: 'rgba(20, 28, 36, 0.78)',
  color: '#f4f1e8',
  font: '500 14px/1.3 system-ui, sans-serif',
  pointerEvents: 'auto',
};
const buttonStyle: CSSProperties = {
  padding: '6px 12px',
  borderRadius: 8,
  border: 'none',
  cursor: 'pointer',
  font: 'inherit',
};

function SelectionHint(p: { sel: Selection; onSelect(s: Selection): void; onMove: GameViewProps<LilyLeapG>['onMove'] }) {
  const { sel, onSelect, onMove } = p;
  if (sel.kind === 'idle') return <div style={overlayStyle}>{strings.hintTakeDie}</div>;
  const color = strings.colors[sel.color];
  const bluff = confirmEmpty(sel);
  const hint = bluff ? strings.hintBluff(color) : sel.kind === 'branch' ? strings.hintBranch : strings.hintDestination(color);
  return (
    <div style={overlayStyle}>
      <span>{hint}</span>
      {bluff && (
        <button
          type="button"
          style={{ ...buttonStyle, background: '#ffd54a', color: '#2a2410' }}
          onClick={() => {
            onSelect(IDLE);
            onMove({ move: 'takeDie', payload: bluff });
          }}
        >
          {strings.confirm}
        </button>
      )}
      <button type="button" style={{ ...buttonStyle, background: '#3a4652', color: '#f4f1e8' }} onClick={() => onSelect(IDLE)}>
        {strings.cancel}
      </button>
    </div>
  );
}

/** Lily Leap's table: the 3D scene plus a small DOM strip for hints, ↩ Confirm and Cancel. */
export function LilyLeapTable(p: GameViewProps<LilyLeapG>) {
  const { view, pending, canAct, onMove } = p;
  // A selection only lives for the turn it was made in (every committed move advances ctx.turn).
  // Keyed by value, not view identity: views are rebuilt on every store read.
  const turnKey = `${view.ctx.turn}|${view.ctx.currentPlayer}`;
  const [held, setHeld] = useState<{ turnKey: string; sel: Selection }>({ turnKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const sel = inputOn && held.turnKey === turnKey ? held.sel : IDLE;
  const onSelect = useCallback((s: Selection) => setHeld({ turnKey, sel: s }), [turnKey]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }} aria-label={strings.tableLabel}>
      <TableCanvas camera={p.focus ?? CAMERA} fitWidth={TABLE_WIDTH}>
        <LilyLeapScene {...p} sel={sel} onSelect={onSelect} />
      </TableCanvas>
      {inputOn && <SelectionHint sel={sel} onSelect={onSelect} onMove={onMove} />}
    </div>
  );
}
