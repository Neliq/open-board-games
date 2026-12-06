import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Vector3, type Group } from 'three';
import { PerformanceMonitor } from '@react-three/drei';
import { actorOf, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import {
  TableCanvas,
  useAnimationQueue,
  useClockedFrame,
  useReducedMotion,
  type CameraPreset,
  type GameViewProps,
  type TableLighting,
  type Vec3,
} from '@obg/renderer';
import type { CloudwrightsG } from '../src';
import { ActionPanel } from './ActionPanel';
import { DROP_HEIGHT, NO_FX, dieRest, fade, toAnimSteps, type Drop, type Flight, type Fx } from './animations';
import { CAMERA_DIAGRAM, CAMERA_LANDSCAPE, CAMERA_PORTRAIT, DIAGRAM_FIT_WIDTH, LANDSCAPE_FIT_WIDTH, PORTRAIT_FIT_WIDTH } from './cameras';
import { Islands } from './Islands';
import { BOARD_CENTRE, cornerWorld, edgeWorld, stormWorld, tileWorld } from './layout';
import { BridgeModel, CampModel, DieModel, Marker, ResourceToken, VillageModel } from './pieces';
import { IDLE, effective, moveFor, sceneHighlights, targetsFor, type Selection } from './selection';
import { planSteps } from './steps';
import { DiceTray, Sky, StormCloud } from './Sky';
import { strings } from './strings.en';
import { followOffer, type OfferLog, type OfferNotice } from './TradePanel';
import { BACKGROUND, LIGHTING, seatColor } from './theme';

type S = GameState<CloudwrightsG>;

/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const CLOUDWRIGHTS_STAGE: { camera: CameraPreset; fitWidth: number; ground: boolean; background: string; lighting: TableLighting } = {
  camera: CAMERA_DIAGRAM,
  fitWidth: DIAGRAM_FIT_WIDTH,
  // The islands float over a sea of cloud: no ground plane.
  ground: false,
  background: BACKGROUND,
  lighting: LIGHTING,
};

export interface CloudwrightsSceneProps extends GameViewProps<CloudwrightsG> {
  /**
   * Input for the player to act: the spots to light up and click (corner, edge or tile ids), the
   * corner already picked for an opening camp, and what a click does. Without it the scene only
   * shows the table (rulebook, spectators).
   */
  input?: { targets: readonly string[]; chosen?: string; onPick(id: string): void };
}

/** A token in the air, placed at its start once (the steps move it from there). */
function FlightToken(p: { flight: Flight; register(id: string): (g: Group | null) => void }) {
  const { flight } = p;
  return (
    <group name={`flight:${flight.id}`} ref={p.register(`flight:${flight.id}`)} position={flight.from} scale={0}>
      <ResourceToken resource={flight.resource} />
    </group>
  );
}

/** A camp, village or bridge model for `piece` in `player`'s colour. */
function PieceModel(p: { view: S; piece: Drop['piece']; player: PlayerId }) {
  const color = seatColor(p.view.ctx.players, p.player);
  if (p.piece === 'bridge') return <BridgeModel color={color} />;
  return p.piece === 'camp' ? <CampModel color={color} /> : <VillageModel color={color} />;
}

/** Where a piece or marker on a corner, edge or tile (a hex key) stands, and how it turns. */
function spot(at: string): { position: Vec3; rotation: Vec3 } {
  if (at.startsWith('e:')) {
    const e = edgeWorld(at);
    return { position: [e.x, e.y, e.z], rotation: [0, e.angle, 0] };
  }
  const c = at.startsWith('c:') ? cornerWorld(at) : tileWorld(at);
  return { position: [c.x, c.y, c.z], rotation: [0, 0, 0] };
}

/** Back at rest after a cancelled batch: at `at`, full size and shown. */
function reset(g: Group, at: Vec3): void {
  g.position.set(...at);
  g.scale.setScalar(1);
  g.visible = true;
}

const markerKind = (id: string) => (id.startsWith('c:') ? 'corner' : id.startsWith('e:') ? 'edge' : 'tile');

/**
 * The dice in the tray: they ease onto their faces (a nudge turns a die over) unless a batch is
 * playing, when the roll step moves them.
 */
function Dice(p: { dice: [number, number]; busy: RefObject<boolean>; register(id: string): (g: Group | null) => void }) {
  const { busy, register } = p;
  const [a, b] = p.dice;
  const refs = useRef<(Group | null)[]>([null, null]);
  const reduced = useReducedMotion();
  const rests = useMemo(() => [dieRest(0, a), dieRest(1, b)], [a, b]);
  const target = useMemo(() => new Vector3(), []);
  const place = useEffectEvent(() => {
    refs.current.forEach((g, i) => {
      g?.position.set(...rests[i]!.at);
      g?.quaternion.copy(rests[i]!.q);
    });
  });
  useLayoutEffect(() => place(), []);
  useClockedFrame((_, dt) => {
    if (busy.current) return;
    const k = reduced ? 1 : 1 - Math.exp(-12 * dt);
    refs.current.forEach((g, i) => {
      g?.position.lerp(target.set(...rests[i]!.at), k);
      g?.quaternion.slerp(rests[i]!.q, k);
    });
  });
  return (
    <>
      {([0, 1] as const).map((i) => (
        <group
          key={i}
          name={`die:${i}`}
          ref={(g) => {
            refs.current[i] = g;
            register(`die:${i}`)(g);
          }}
        >
          <DieModel />
        </group>
      ))}
    </>
  );
}

/** Everything inside the canvas: sky, islands, pieces, storm, dice, the clickable spots and event animations. */
export function CloudwrightsScene(p: CloudwrightsSceneProps) {
  const { view, pending, onAnimationsDone, highlight, input } = p;
  const queue = useAnimationQueue();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  useLayoutEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const objects = useRef(new Map<string, Group>());
  const busy = useRef(false);
  type Batch = NonNullable<typeof pending>;
  const [fxState, setFxState] = useState<{ batch: Batch | null; fx: Fx }>({ batch: null, fx: NO_FX });
  const fx = pending !== null && fxState.batch === pending ? fxState.fx : NO_FX;

  const register = useCallback(
    (id: string) => (g: Group | null) => {
      if (g) objects.current.set(id, g);
      else objects.current.delete(id);
    },
    [],
  );

  /** Where a player's goods gather: above the middle of their buildings (the middle of the map if they have none). */
  const home = useEffectEvent((player: PlayerId): Vec3 => {
    const mine = Object.entries(view.g.buildings).filter(([, b]) => b.owner === player);
    if (mine.length === 0) return BOARD_CENTRE;
    const ps = mine.map(([c]) => cornerWorld(c));
    return [ps.reduce((s, q) => s + q.x, 0) / ps.length, 0.9, ps.reduce((s, q) => s + q.z, 0) / ps.length];
  });
  // One batch of animations per `pending`, planned from the current (pre-move) view.
  const planBatch = useEffectEvent((batch: Batch) =>
    toAnimSteps(planSteps(batch.events, view, reducedRef.current), {
      object: (id) => objects.current.get(id) ?? null,
      setFx: (update) => setFxState((st) => ({ batch, fx: update(st.batch === batch ? st.fx : NO_FX) })),
      home: (player) => home(player),
    }),
  );
  /** Cancelled mid-animation: clouds whole again and the storm back over its tile. */
  const snapToRest = useEffectEvent(() => {
    for (const [id, g] of objects.current) {
      if (!id.startsWith('cloud:')) continue;
      reset(g, [0, 0, 0]);
      fade(g, 1);
    }
    const storm = objects.current.get('storm');
    if (storm) reset(storm, stormWorld(view.g.storm));
  });
  const finishBatch = useEffectEvent(() => onAnimationsDone());
  useEffect(() => {
    if (!pending) return;
    const steps = planBatch(pending);
    // Nothing to show: the batch is over at once.
    if (steps.length === 0) {
      finishBatch();
      return;
    }
    let finished = false;
    busy.current = true;
    const off = queue.onIdle(() => {
      if (finished) return;
      finished = true;
      off();
      busy.current = false;
      finishBatch();
    });
    queue.push(...steps);
    return () => {
      off();
      if (!finished) {
        queue.clear();
        busy.current = false;
        snapToRest();
      }
    };
  }, [pending, queue]);

  const dice = fx.dice ?? view.g.dice;
  const replaced = new Set(fx.drops.map((d) => d.at));
  const glow = sceneHighlights(highlight);
  const targets = input?.targets ?? [];
  const lit = new Set(targets);
  const me = actorOf(view.ctx);

  return (
    <>
      <Sky />
      <Islands view={view} revealed={fx.revealed} register={register} />
      <group name="pieces">
        {Object.entries(view.g.bridges).map(([e, owner]) => (
          <group key={e} name={`bridge:${e}`} {...spot(e)}>
            <PieceModel view={view} piece="bridge" player={owner} />
          </group>
        ))}
        {Object.entries(view.g.buildings).map(([c, b]) =>
          replaced.has(c) ? null : (
            <group key={c} name={`building:${c}`} {...spot(c)}>
              <PieceModel view={view} piece={b.kind} player={b.owner} />
            </group>
          ),
        )}
        {fx.drops.map((d) => (
          <group key={d.at} {...spot(d.at)}>
            <group name={`drop:${d.at}`} ref={register(`drop:${d.at}`)} position={[0, reduced ? 0 : DROP_HEIGHT, 0]}>
              <PieceModel view={view} piece={d.piece} player={d.player} />
            </group>
          </group>
        ))}
      </group>
      {(view.g.storm !== null || fx.storm) && (
        <group name="storm" ref={register('storm')} position={stormWorld(view.g.storm)}>
          <StormCloud />
        </group>
      )}
      <DiceTray />
      {dice && <Dice dice={dice} busy={busy} register={register} />}
      <group name="targets">
        {targets.map((id) => (
          <group key={id} {...spot(id)}>
            <Marker kind={markerKind(id)} name={`target:${id}`} onPick={() => input?.onPick(id)} />
          </group>
        ))}
        {[...glow.corners, ...glow.edges, ...glow.tiles]
          .filter((id) => !lit.has(id))
          .map((id) => (
            <group key={`coach:${id}`} {...spot(id)}>
              <Marker kind={markerKind(id)} name={`coach:${id}`} />
            </group>
          ))}
        {input?.chosen && (
          <group name="chosen" {...spot(input.chosen)}>
            <CampModel color={seatColor(view.ctx.players, me)} ghost />
          </group>
        )}
      </group>
      <group name="flights">
        {fx.flights.map((f) => (
          <FlightToken key={f.id} flight={f} register={register} />
        ))}
      </group>
    </>
  );
}

/** How long after mount a collapsing frame rate demotes the session to lite. */
const PERF_PROBE_MS = 8000;

/** How long an offer's outcome stays up (it also goes with the player's next move). */
const NOTICE_MS = 5000;

/** Cloudwrights' table: the sky archipelago in 3D, plus the action panel for the player to act. */
export function CloudwrightsTable(p: GameViewProps<CloudwrightsG>) {
  const { view, pending, canAct, onMove } = p;
  const actor = actorOf(view.ctx);
  // A selection only lives for the turn and phase it was made in. Keyed by value: views are rebuilt on every store read.
  const turnKey = `${view.ctx.turn}|${actor}|${view.ctx.phase}`;
  const [held, setHeld] = useState<{ turnKey: string; sel: Selection }>({ turnKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const sel = effective(view, inputOn && held.turnKey === turnKey ? held.sel : IDLE);
  const select = useCallback((s: Selection) => setHeld({ turnKey, sel: s }), [turnKey]);

  // Every batch the table plays (bots' answers too) tells part of the open offer's story: read each
  // one once, as it arrives, so the offering player hears how it ended.
  const [offers, setOffers] = useState<{ batch: typeof pending; log: OfferLog | null; notice: OfferNotice | null }>({ batch: null, log: null, notice: null });
  if (pending !== null && pending !== offers.batch) {
    const next = followOffer(offers.log, pending.events, view.ctx.players);
    setOffers({ batch: pending, log: next.log, notice: next.notice ?? offers.notice });
  }
  useEffect(() => {
    if (!offers.notice) return;
    const t = setTimeout(() => setOffers((st) => ({ ...st, notice: null })), NOTICE_MS);
    return () => clearTimeout(t);
  }, [offers.notice]);
  const notice = offers.notice?.from === actor ? offers.notice.text : undefined;

  const submit = useCallback(
    (r: MoveRequest) => {
      setHeld({ turnKey, sel: IDLE });
      setOffers((st) => (st.notice ? { ...st, notice: null } : st));
      onMove(r);
    },
    [turnKey, onMove],
  );
  const targets = inputOn ? targetsFor(view, actor, sel.mode, sel.extra) : [];
  const onPick = (id: string) => {
    if (sel.mode === 'place' && sel.extra === undefined) select({ mode: 'place', extra: id });
    else submit(moveFor(sel.mode, id, sel.extra));
  };

  // Narrow (portrait) containers get a steeper camera; measured before the canvas mounts.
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

  // The frame rate is only judged while the table first settles.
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
          ground={CLOUDWRIGHTS_STAGE.ground}
          background={CLOUDWRIGHTS_STAGE.background}
          lighting={CLOUDWRIGHTS_STAGE.lighting}
          {...(p.quality ? { quality: p.quality } : {})}
          {...(p.onQualityDecline ? { onEffectsFailed: p.onQualityDecline } : {})}
        >
          {probing && p.quality !== 'lite' && p.onQualityDecline && <PerformanceMonitor onDecline={p.onQualityDecline} />}
          <CloudwrightsScene {...p} {...(inputOn ? { input: { targets, ...(sel.mode === 'place' && sel.extra ? { chosen: sel.extra } : {}), onPick } } : {})} />
        </TableCanvas>
      )}
      {inputOn && <ActionPanel key={turnKey} view={view} actor={actor} sel={sel} notice={notice} onSelect={select} onMove={submit} />}
    </div>
  );
}
