import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Group } from 'three';
import { PerformanceMonitor } from '@react-three/drei';
import {
  TableCanvas,
  ease,
  hashSeed,
  useAnimationQueue,
  useClockedFrame,
  useReducedMotion,
  type AnimStep,
  type CameraPreset,
  type GameViewProps,
  type TableLighting,
  type Vec3,
} from '@obg/renderer';
import { GEMS, LEVELS, TOKENS, type Gem, type GemGuildG } from '../src';
import { ActionStrip } from './ActionStrip';
import { DURATIONS, planAnimations, reducedDurations } from './animations';
import { CAMERA_DIAGRAM, CAMERA_LANDSCAPE, CAMERA_PORTRAIT, DIAGRAM_FIT_WIDTH, LANDSCAPE_FIT_WIDTH, PORTRAIT_FIT_WIDTH } from './cameras';
import { Furniture, LeatherMat } from './Furniture';
import { AREA_SCALE, LANDSCAPE, PORTRAIT, areaChip, readTable, restPoses, supplyChip } from './layout';
import { Particles, type Burst } from './Particles';
import { CardModel, CardPiece, ChipModel, ChipPile, DeckPile, NoblePiece, SlotMark, applyPose, type HaloKind } from './pieces';
import { IDLE, cardOptions, sceneHighlights, selectCard, toggleGem, type Selection } from './selection';
import { AREA_SLIDE, NO_FX, toSteps, type Flight, type Fx } from './steps';
import { strings } from './strings.en';
import { BACKGROUND, LIGHTING, MARK_HEX, TABLE } from './theme';

/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const GEM_GUILD_STAGE: {
  camera: CameraPreset;
  fitWidth: number;
  ground: boolean;
  background: string;
  lighting: TableLighting;
} = {
  camera: CAMERA_DIAGRAM,
  fitWidth: DIAGRAM_FIT_WIDTH,
  // The table top is the ground.
  ground: false,
  background: BACKGROUND,
  lighting: LIGHTING,
};

export interface GemGuildSceneProps extends GameViewProps<GemGuildG> {
  /** Defaults to idle. */
  sel?: Selection;
  /** Defaults to a no-op. */
  onSelect?(s: Selection): void;
  /** Lays the table out for a tall, narrow screen (defaults to landscape). */
  portrait?: boolean;
}
const NO_SELECT = () => {};
const NO_BURSTS: Burst[] = [];
const SLIDE_SECONDS = 0.4;

/**
 * The current player's area. When it changes hands it slides in from the right (unless `instant`:
 * a batch is about to play, or motion is reduced); otherwise animation steps own its position.
 */
function Area(p: { origin: Vec3; owner: string; instant: boolean; register(g: Group | null): void; children: ReactNode }) {
  const { origin, owner, instant, register } = p;
  const ref = useRef<Group | null>(null);
  const shown = useRef(owner);
  const left = useRef(0);
  useLayoutEffect(() => {
    if (shown.current === owner) return;
    shown.current = owner;
    left.current = instant ? 0 : SLIDE_SECONDS;
    // In from the right; never left where the hand-over slid the last one.
    ref.current?.position.set(origin[0] + (instant ? 0 : AREA_SLIDE), origin[1], origin[2]);
  }, [owner, instant, origin]);
  useClockedFrame((_, dt) => {
    const g = ref.current;
    if (!g || left.current <= 0) return;
    left.current = instant ? 0 : Math.max(0, left.current - dt);
    g.position.set(origin[0] + AREA_SLIDE * ease.inOutCubic(left.current / SLIDE_SECONDS), origin[1], origin[2]);
  });
  return (
    <group
      name="area"
      position={origin}
      ref={(g) => {
        ref.current = g;
        register(g);
      }}
    >
      {p.children}
    </group>
  );
}

/** A stand-in for the batch: placed at its start pose once, then moved by the steps. */
function FlightPiece(p: { flight: Flight; register(id: string, g: Group | null): void }) {
  const { flight, register } = p;
  const ref = useRef<Group | null>(null);
  useLayoutEffect(() => {
    if (ref.current) applyPose(ref.current, flight.from);
  }, [flight]);
  return (
    <group
      name={`flight:${flight.id}`}
      ref={(g) => {
        ref.current = g;
        register(flight.id, g);
      }}
    >
      {flight.token ? <ChipModel token={flight.token} /> : flight.card ? <CardModel props={flight.card.props} level={flight.card.level} /> : null}
    </group>
  );
}

/** Everything inside the canvas: the table, market, nobles, supply, the current player's area and event animations. */
export function GemGuildScene(p: GemGuildSceneProps) {
  const { view, pending, canAct, onAnimationsDone, highlight, sel = IDLE, onSelect = NO_SELECT, portrait = false } = p;
  const layout = portrait ? PORTRAIT : LANDSCAPE;
  const queue = useAnimationQueue();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  useLayoutEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const objects = useRef(new Map<string, Group>());
  const flights = useRef(new Map<string, Group>());
  const area = useRef<Group | null>(null);
  const busy = useRef(false);
  // Views are rebuilt on every store read, so nothing below keys on `view` identity: transient
  // effects belong to the pending batch, and poses are re-applied only when their values change.
  type Batch = NonNullable<typeof pending>;
  const [fxState, setFxState] = useState<{ batch: Batch | null; fx: Fx }>({ batch: null, fx: NO_FX });
  const fx = pending !== null && fxState.batch === pending ? fxState.fx : NO_FX;
  // Bursts outlive the step that started them (a sparkle on the last landing is not cut off by the
  // commit); a cancelled batch clears them.
  const [bursts, setBursts] = useState<Burst[]>(NO_BURSTS);
  const burstSeq = useRef(0);
  const dropBurst = useCallback((id: number) => setBursts((bs) => bs.filter((b) => b.id !== id)), []);

  const c = readTable(view);
  const poses = restPoses(c, layout);
  const all = [...poses.world, ...poses.area];
  const restKey = all.map(([id, q]) => `${id}@${q.at.join(',')}/${q.yaw}/${q.faceUp}/${q.scale}`).join(';');
  const placeAll = useEffectEvent(() => {
    for (const [id, q] of all) {
      const g = objects.current.get(id);
      if (g) applyPose(g, q);
    }
  });
  useLayoutEffect(() => placeAll(), [restKey]);

  // One batch of animations per `pending`, planned from the current (pre-move) view.
  const planBatch = useEffectEvent((batch: Batch): AnimStep[] => {
    const riders: Group[] = [];
    return toSteps(planAnimations(view, batch.events, reducedRef.current ? reducedDurations() : DURATIONS, batch.next), {
      layout,
      object: (id) => objects.current.get(id) ?? null,
      inArea: (id) => poses.area.has(id),
      flight: (id) => flights.current.get(id) ?? null,
      area: () => area.current,
      ride: (g) => void riders.push(g),
      riders: () => riders,
      setFx: (update) => setFxState((st) => ({ batch, fx: update(st.batch === batch ? st.fx : NO_FX) })),
      reduced: () => reducedRef.current,
      burst: (kind, at) => {
        const id = ++burstSeq.current;
        setBursts((bs) => [...bs, { id, kind, at, seed: hashSeed(`${kind}:${at.join(',')}:${id}`) }]);
      },
    });
  });
  const snapToRest = useEffectEvent(() => {
    placeAll();
    area.current?.position.set(...layout.area.origin);
    setBursts(NO_BURSTS);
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
        // Cancelled mid-animation: nothing may stay in the air, flipped or slid away. Transient
        // stand-ins and counts are keyed by batch, so they drop on their own.
        snapToRest();
      }
    };
  }, [pending, queue]);

  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const glow = sceneHighlights(highlight);
  // While the DOM chooser asks which tokens go back or which noble comes, the table waits.
  const choosing = sel.kind === 'discard' || sel.kind === 'noble';
  const picking = inputOn && !choosing;
  const chosen = inputOn && sel.kind === 'card' ? sel.card : null;
  const picked = inputOn && sel.kind === 'gems' ? sel.gems : [];
  const nobleOptions = inputOn && sel.kind === 'noble' ? sel.options : [];

  const pickGem = (g: Gem) => {
    if (!busy.current) onSelect(toggleGem(view, sel, g));
  };
  const pickCard = (id: string) => {
    if (!busy.current) onSelect(chosen === id ? IDLE : selectCard(view, id));
  };
  /** Click handler for a card or deck that offers the player something now. */
  const cardClick = (id: string) => {
    if (!picking) return {};
    const o = cardOptions(view, id);
    return o.buy || o.reserve ? { onPick: () => pickCard(id) } : {};
  };
  const cardHalo = (id: string): HaloKind | null => {
    if (chosen === id) return 'selected';
    if (glow.ids.has(id)) return 'coached';
    return picking && sel.kind === 'idle' && cardOptions(view, id).buy ? 'affordable' : null;
  };
  const register = (id: string) => (g: Group | null) => {
    if (g) objects.current.set(id, g);
    else objects.current.delete(id);
  };
  const registerFlight = useCallback((id: string, g: Group | null) => {
    if (g) flights.current.set(id, g);
    else flights.current.delete(id);
  }, []);
  const registerArea = useCallback((g: Group | null) => {
    area.current = g;
  }, []);

  return (
    <>
      <Furniture layout={layout} />
      <group name="market">
        {LEVELS.map((level) => {
          const id = `deck:${level}`;
          return (
            <DeckPile
              key={level}
              level={level}
              count={c.decks[level] - (fx.drawn[level] ?? 0)}
              halo={chosen === id ? 'selected' : glow.ids.has(id) ? 'coached' : null}
              lifted={chosen === id}
              {...cardClick(id)}
            />
          );
        })}
        {c.market.map((m) => (
          <group key={m.id} name={m.id} ref={register(m.id)}>
            <CardPiece props={m.props} level={m.level} halo={cardHalo(m.id)} lifted={chosen === m.id} {...cardClick(m.id)} />
          </group>
        ))}
      </group>
      <group name="nobles">
        {c.nobles.map((n) => (
          <group key={n.id} name={n.id} ref={register(n.id)}>
            <NoblePiece id={n.id} props={n.props} halo={nobleOptions.includes(n.id) ? 'selected' : glow.ids.has(n.id) ? 'coached' : null} />
          </group>
        ))}
      </group>
      <group name="supply">
        {TOKENS.map((t) => (
          <ChipPile
            key={t}
            name={`supply:${t}`}
            token={t}
            count={c.supply[t] + (fx.supply[t] ?? 0)}
            place={(i) => supplyChip(layout, t, i)}
            lifted={picked.filter((g) => g === t).length}
            glow={glow.supply.has(t)}
            {...(picking && t !== 'gold' ? { onPick: () => pickGem(t as Gem) } : {})}
          />
        ))}
      </group>
      <Area origin={layout.area.origin} owner={c.player} instant={pending !== null || reduced} register={registerArea}>
        <LeatherMat rect={layout.area.mat} panes={layout.area.panes} />
        {/* Where bought cards pile up (tinted by bonus) and reserved cards lie. */}
        {GEMS.map((g, i) => (
          <SlotMark key={g} at={[layout.area.piles[i]![0], 0, layout.area.piles[i]![1]]} scale={AREA_SCALE} color={MARK_HEX[g]} />
        ))}
        {layout.area.reserve.map(([x, z], i) => (
          <SlotMark key={i} at={[x, 0, z]} scale={AREA_SCALE} color={TABLE.brass} />
        ))}
        {GEMS.flatMap((g) =>
          c.piles[g].map((card) => (
            <group key={card.id} name={card.id} ref={register(card.id)}>
              <CardPiece props={card.props} level={card.props.level} halo={glow.ids.has(card.id) ? 'coached' : null} />
            </group>
          )),
        )}
        {c.reserve.map((r) => (
          <group key={r.id} name={r.id} ref={register(r.id)}>
            <CardPiece props={r.props} level={r.props?.level ?? null} halo={cardHalo(r.id)} lifted={chosen === r.id} {...cardClick(r.id)} />
          </group>
        ))}
        {c.won.map((n) => (
          <group key={n.id} name={n.id} ref={register(n.id)}>
            <NoblePiece id={n.id} props={n.props} halo={glow.ids.has(n.id) ? 'coached' : null} />
          </group>
        ))}
        {TOKENS.map((t) => (
          <ChipPile
            key={t}
            name={`tokens:${t}`}
            token={t}
            count={c.tokens[t] + (fx.tokens[t] ?? 0)}
            place={(i) => areaChip(layout, t, i)}
            glow={glow.tokens.has(t)}
          />
        ))}
      </Area>
      <group name="flights">
        {fx.flights.map((f) => (
          <FlightPiece key={f.id} flight={f} register={registerFlight} />
        ))}
      </group>
      <Particles bursts={bursts} onDone={dropBurst} />
    </>
  );
}

/** How long after mount a collapsing frame rate demotes the session to lite. */
const PERF_PROBE_MS = 8000;

/** Gem Guild's table: the 3D scene plus a DOM strip for the action at hand (take, buy, reserve, return, noble). */
export function GemGuildTable(p: GameViewProps<GemGuildG>) {
  const { view, pending, canAct, onMove } = p;
  // A selection only lives for the turn it was made in (every committed move advances ctx.turn).
  // Keyed by value, not view identity: views are rebuilt on every store read.
  const turnKey = `${view.ctx.turn}|${view.ctx.currentPlayer}`;
  const [held, setHeld] = useState<{ turnKey: string; sel: Selection }>({ turnKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const sel = inputOn && held.turnKey === turnKey ? held.sel : IDLE;
  const onSelect = useCallback((s: Selection) => setHeld({ turnKey, sel: s }), [turnKey]);

  // Narrow (portrait) containers stack the table up the screen; measured before the canvas mounts.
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
          fitWidth={portrait ? PORTRAIT_FIT_WIDTH : LANDSCAPE_FIT_WIDTH}
          ground={GEM_GUILD_STAGE.ground}
          background={GEM_GUILD_STAGE.background}
          lighting={GEM_GUILD_STAGE.lighting}
          {...(p.quality ? { quality: p.quality } : {})}
          {...(p.onQualityDecline ? { onEffectsFailed: p.onQualityDecline } : {})}
        >
          {/* Frame rate collapsing on the high tier at the start drops the session to lite. */}
          {probing && p.quality !== 'lite' && p.onQualityDecline && <PerformanceMonitor onDecline={p.onQualityDecline} />}
          <GemGuildScene {...p} sel={sel} onSelect={onSelect} portrait={portrait} />
        </TableCanvas>
      )}
      {inputOn && <ActionStrip view={view} sel={sel} onSelect={onSelect} onMove={onMove} />}
    </div>
  );
}
