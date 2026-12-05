import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Group } from 'three';
import type { DieProps } from '@obg/components/dice';
import { Die } from '@obg/components/dice/view';
import { HexBoard } from '@obg/components/boards/graph/view';
import type { NodeId } from '@obg/components/boards/graph';
import { PerformanceMonitor } from '@react-three/drei';
import {
  TableCanvas,
  hashSeed,
  useAnimationQueue,
  useCameraOverride,
  useClockedFrame,
  useReducedMotion,
  type AnimStep,
  type CameraPreset,
  type GameViewProps,
  type TableLighting,
} from '@obg/renderer';
import { FROG_COLORS, START, frogNode, ids, type FrogColor, type LilyLeapG } from '../src';
import { DURATIONS, planAnimations, reducedDurations } from './animations';
import { DIE_HEX, Frog } from './Frog';
import { CAMERA_LANDSCAPE, CAMERA_PORTRAIT, PORTRAIT_FIT_WIDTH } from './cameras';
import { Ambient } from './Ambient';
import { Island } from './Island';
import { Props } from './Props';
import { CoachedBankContext, LilyPad } from './Pad';
import { PadImpactContext, PadImpacts } from './padImpact';
import { Particles } from './Particles';
import type { Burst } from './choreography';
import { NO_FX, toSteps, type Fx } from './steps';
import { PAD_SIZE, frogRestPositions, padPosition, poolSlot, tableBounds } from './layout';
import { MapContext, THEMES, mapFor, useLilyMap } from './theme';
import { clickPad, confirmEmpty, highlights, sceneHighlights, selectDie, type HighlightKind, type Selection } from './selection';
import { strings } from './strings.en';

export { LOTUS_CAMERA } from './cameras';

const IDLE: Selection = { kind: 'idle' };
const NO_HIGHLIGHTS: ReadonlyMap<NodeId, HighlightKind> = new Map();
/** Bank to lotus; the camera backs off on narrow viewports so both ends stay in view. */
const TABLE_WIDTH = (() => {
  const { min, max } = tableBounds();
  return max[0] - min[0];
})();
/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const LILY_LEAP_STAGE: {
  camera: CameraPreset;
  fitWidth: number;
  ground: boolean;
  background: string;
  lighting: TableLighting;
} = {
  camera: CAMERA_LANDSCAPE,
  fitWidth: TABLE_WIDTH,
  // The island carries its own sea; the default ground plane would show through it.
  ground: false,
  background: THEMES.river.background,
  lighting: THEMES.river.lighting,
};
const SHORE = '#cfae7e';
const TAG_COLORS = { bank: SHORE, lotus: '#f4b8cf' };
const NO_BURSTS: Burst[] = [];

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
  const map = mapFor(view.ctx.map);
  const queue = useAnimationQueue();
  const camera = useCameraOverride();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  useLayoutEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const frogRefs = useRef(new Map<FrogColor, Group>());
  const dieRefs = useRef(new Map<FrogColor, Group>());
  const sinkRefs = useRef(new Map<NodeId, Group>());
  const busy = useRef(false);
  const [impacts] = useState(() => new PadImpacts());
  useClockedFrame((time) => impacts.tick(time));
  // Views are rebuilt on every store read, so nothing below keys on `view` identity: transient
  // effects belong to the pending batch, and positions are re-applied only when their values change.
  type Batch = NonNullable<typeof pending>;
  const [fxState, setFxState] = useState<{ batch: Batch | null; fx: Fx }>({ batch: null, fx: NO_FX });
  const fx = pending !== null && fxState.batch === pending ? fxState.fx : NO_FX;
  // Bursts are started by a batch but play out their own short lifetimes, so a splash on the last
  // hop is not cut off when the batch commits; a cancelled batch clears them (snap to rest).
  const [bursts, setBursts] = useState<Burst[]>(NO_BURSTS);
  const burstSeq = useRef(0);
  const dropBurst = useCallback((id: number) => setBursts((bs) => bs.filter((b) => b.id !== id)), []);

  // Frogs rest where the committed view puts them; animations move them in between.
  const rest = frogRestPositions(view);
  const restKey = FROG_COLORS.map((c) => rest[c].join(',')).join(';');
  const placeFrogs = useEffectEvent(() => {
    for (const c of FROG_COLORS) {
      const g = frogRefs.current.get(c);
      if (!g) continue;
      g.position.set(...rest[c]);
      // Hops turn a frog toward its heading; back on the bank (wash, restart) it faces the river again.
      if (frogNode(view.table, c) === START) g.rotation.set(0, 0, 0);
    }
  });
  useLayoutEffect(() => placeFrogs(), [restKey]);

  const pool = view.table.zones[ids.POOL]?.entities ?? [];
  const rerolling = fx.reroll !== null;
  const shownDice = FROG_COLORS.filter((c) => rerolling || pool.includes(ids.die(c)));
  const diceKey = `${shownDice.join(',')}|${rerolling}`;
  const placeDice = useEffectEvent(() => {
    FROG_COLORS.forEach((c, i) => {
      const g = dieRefs.current.get(c);
      if (!g) return;
      g.position.set(...poolSlot(i, FROG_COLORS.length));
      g.scale.setScalar(1);
      g.quaternion.identity();
    });
  });
  useLayoutEffect(() => placeDice(), [diceKey]);

  // One batch of animations per `pending`, planned from the current (pre-move) view.
  const planBatch = useEffectEvent((batch: Batch): AnimStep[] =>
    toSteps(planAnimations(view, batch.events, reducedRef.current ? reducedDurations() : DURATIONS), {
      board: map.board,
      frog: (c) => frogRefs.current.get(c) ?? null,
      die: (c) => dieRefs.current.get(c) ?? null,
      sinkingPad: (n) => sinkRefs.current.get(n) ?? null,
      setFx: (update) => setFxState((st) => ({ batch, fx: update(st.batch === batch ? st.fx : NO_FX) })),
      reduced: () => reducedRef.current,
      burst: (kind, at, to) => {
        const id = ++burstSeq.current;
        const b: Burst = { id, kind, at, seed: hashSeed(`${kind}:${at.join(',')}:${id}`), ...(to ? { to } : {}) };
        setBursts((bs) => [...bs, b]);
      },
      impact: (n) => impacts.hit(n),
      lotusGlow: (k) => {
        impacts.lotusGlow = k;
      },
      camera: (preset) => camera.set(preset),
      rerollFaces: () => {
        const out: Partial<Record<FrogColor, number>> = {};
        for (const c of FROG_COLORS) {
          const props = batch.next.table.entities[ids.die(c)]?.props as DieProps | undefined;
          if (props) out[c] = props.faceIndex;
        }
        return out;
      },
    }),
  );
  const snapToRest = useEffectEvent(() => {
    placeFrogs();
    for (const g of frogRefs.current.values()) {
      g.rotation.set(0, 0, 0);
      g.scale.set(1, 1, 1);
    }
    placeDice();
    setBursts(NO_BURSTS);
    impacts.clear();
    camera.set(null);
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
        // Cancelled mid-animation: nothing may stay mid-arc, squashed or in flight, and the camera
        // goes back to the table. Transient fx are keyed by batch, so they drop on their own.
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
    <MapContext.Provider value={map}>
      <Island />
      <Props />
      <Ambient />
      <PadImpactContext.Provider value={impacts}>
        <CoachedBankContext.Provider value={glow.bank}>
          <HexBoard
            board={map.board}
            size={PAD_SIZE}
            sunk={sunk}
            tagColors={TAG_COLORS}
            highlight={hl}
            Pad={LilyPad}
            {...(inputOn ? { onPadClick: pickPad } : {})}
          />
        </CoachedBankContext.Provider>
        {fx.sinking.map((n) => (
          <SinkingPad key={n} node={n} register={registerSink} />
        ))}
      </PadImpactContext.Provider>
      <Particles bursts={bursts} onDone={dropBurst} />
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
        // Rerolling (ruling R1): the body shows the new face at once and the scene tumbles the outer group onto it.
        const rerollFace = fx.reroll?.[c];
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
              faceIndex={rerollFace ?? props.faceIndex}
              settle={rerollFace === undefined}
              color={DIE_HEX[c]}
              position={[0, 0, 0]}
              highlighted={movingColor === c || glow.dice.has(c)}
              {...(inputOn ? { onPick: () => pickDie(c) } : {})}
            />
          </group>
        );
      })}
    </MapContext.Provider>
  );
}

/** Stand-in for a pad while it tilts and drops below the water (HexBoard already hides it). */
function SinkingPad(p: { node: NodeId; register(n: NodeId, g: Group | null): void }) {
  const { node, register } = p;
  const { board } = useLilyMap();
  const [x, , z] = padPosition(board, node);
  const graphNode = board.nodes[node];
  return (
    <group position={[x, 0, z]}>
      <group ref={(g) => register(node, g)}>
        {graphNode && (
          <LilyPad node={graphNode} size={PAD_SIZE} cracked={graphNode.tags.includes('cracked')} highlight={undefined} tagColor={undefined} />
        )}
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

/** How long after mount a collapsing frame rate demotes the session to lite. */
const PERF_PROBE_MS = 8000;

/** Lily Leap's table: the 3D scene plus a small DOM strip for hints, ↩ Confirm and Cancel. */
export function LilyLeapTable(p: GameViewProps<LilyLeapG>) {
  const { view, pending, canAct, onMove } = p;
  const { theme } = mapFor(view.ctx.map);
  // A selection only lives for the turn it was made in (every committed move advances ctx.turn).
  // Keyed by value, not view identity: views are rebuilt on every store read.
  const turnKey = `${view.ctx.turn}|${view.ctx.currentPlayer}`;
  const [held, setHeld] = useState<{ turnKey: string; sel: Selection }>({ turnKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const sel = inputOn && held.turnKey === turnKey ? held.sel : IDLE;
  const onSelect = useCallback((s: Selection) => setHeld({ turnKey, sel: s }), [turnKey]);

  // Narrow (portrait) containers get the river running up the screen; measured before the canvas mounts.
  const box = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setPortrait(el.clientWidth > 0 && el.clientHeight > el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The frame rate is only judged while the table first settles; later dips (a second canvas,
  // a power-saver cap) must not demote the session for good.
  const [probing, setProbing] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setProbing(false), PERF_PROBE_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%' }} aria-label={strings.tableLabel}>
      {portrait !== null && (
        <TableCanvas
          camera={p.focus ?? (portrait ? CAMERA_PORTRAIT : CAMERA_LANDSCAPE)}
          fitWidth={portrait ? PORTRAIT_FIT_WIDTH : LILY_LEAP_STAGE.fitWidth}
          ground={LILY_LEAP_STAGE.ground}
          background={theme.background}
          lighting={theme.lighting}
          {...(p.quality ? { quality: p.quality } : {})}
          {...(p.onQualityDecline ? { onEffectsFailed: p.onQualityDecline } : {})}
        >
          {/* Frame rate collapsing on the high tier at the start drops the session to lite. */}
          {probing && p.quality !== 'lite' && p.onQualityDecline && <PerformanceMonitor onDecline={p.onQualityDecline} />}
          <LilyLeapScene {...p} sel={sel} onSelect={onSelect} />
        </TableCanvas>
      )}
      {inputOn && <SelectionHint sel={sel} onSelect={onSelect} onMove={onMove} />}
    </div>
  );
}
