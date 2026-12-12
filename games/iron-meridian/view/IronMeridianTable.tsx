import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { Object3D } from 'three';
import { PerformanceMonitor } from '@react-three/drei';
import type { GameEvent, PlayerId } from '@obg/engine';
import {
  TableCanvas,
  useAnimationQueue,
  useReducedMotion,
  type AnimStep,
  type CameraPreset,
  type GameViewProps,
  type TableLighting,
} from '@obg/renderer';
import { claimable, ids, inZone, ticketProps, type IronMeridianG } from '../src';
import { ActionPanel } from './ActionPanel';
import { BoardSlab, Cities, RouteGlow, RouteTrains, Tracks, Trains } from './Board';
import { CAMERA_DIAGRAM, CAMERA_LANDSCAPE, CAMERA_PORTRAIT, DIAGRAM_FIT_WIDTH, LANDSCAPE_FIT_WIDTH, PORTRAIT_FIT_WIDTH } from './cameras';
import { liveryOf } from './layout';
import { IDLE, type Selection } from './selection';
import { strings } from './strings.en';
import { BACKGROUND, LIGHTING } from './theme';

/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const IRON_MERIDIAN_STAGE: { camera: CameraPreset; fitWidth: number; ground: boolean; background: string; lighting: TableLighting } = {
  camera: CAMERA_DIAGRAM,
  fitWidth: DIAGRAM_FIT_WIDTH,
  // The board draws its own table.
  ground: false,
  background: BACKGROUND,
  lighting: LIGHTING,
};

/** Seconds a claimed route's trains take to drop onto the board, and the beat for other events. */
export const DURATIONS = { drop: 0.45, beat: 0.25 };
const DROP_HEIGHT = 1.6;

/** The routes claimed in a batch of events, with who claimed them. */
export const claimedIn = (events: readonly GameEvent[]): { route: string; player: PlayerId }[] =>
  events.filter((e) => e.type === 'RouteClaimed').map((e) => ({ route: e.route as string, player: e.player as PlayerId }));

/** The animation steps for a batch: each claimed route drops in; tunnels and stations hold a beat. */
export function planSteps(events: readonly GameEvent[], reduced: boolean, falling: (route: string) => Object3D | null): AnimStep[] {
  const steps: AnimStep[] = [];
  for (const e of events) {
    if (e.type === 'RouteClaimed') {
      const route = e.route as string;
      steps.push({
        duration: reduced ? 0 : DURATIONS.drop,
        run: (t) => {
          const g = falling(route);
          if (g) g.position.y = DROP_HEIGHT * (1 - t * t);
        },
      });
    } else if (!reduced && (e.type === 'TunnelRevealed' || e.type === 'StationBuilt')) {
      steps.push({ duration: DURATIONS.beat, run: () => {} });
    }
  }
  return steps;
}

export interface IronMeridianSceneProps extends GameViewProps<IronMeridianG> {
  /** Input for the player to move; without it the scene only shows the board (rulebook, spectators). */
  input?: { sel: Selection; onSelect(s: Selection): void };
}

/** Everything inside the canvas: the board, the routes and trains, cities and stations, and the drop animation. */
export function IronMeridianScene(p: IronMeridianSceneProps) {
  const { view, pending, onAnimationsDone, input } = p;
  const { g, ctx } = view;
  const queue = useAnimationQueue();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  useLayoutEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const falling = useRef(new Map<string, Object3D>());
  const registerFalling = useCallback(
    (route: string) => (o: Object3D | null) => {
      if (o) {
        falling.current.set(route, o);
        o.position.y = reducedRef.current ? 0 : DROP_HEIGHT;
      } else falling.current.delete(route);
    },
    [],
  );

  const finishBatch = useEffectEvent(() => onAnimationsDone());
  useEffect(() => {
    if (!pending) return;
    const steps = planSteps(pending.events, reducedRef.current, (r) => falling.current.get(r) ?? null);
    let finished = false;
    const off = queue.onIdle(() => {
      if (finished) return;
      finished = true;
      off();
      finishBatch();
    });
    queue.push(...(steps.length > 0 ? steps : [{ duration: 0, run: () => {} }]));
    return () => {
      off();
      if (!finished) queue.clear();
    };
  }, [pending, queue]);

  const claimed = pending ? claimedIn(pending.events) : [];
  const live = input && pending === null && !ctx.gameover ? input : null;
  const sel = live?.sel ?? IDLE;
  const hints = live && ctx.phase === 'main' && sel.kind === 'idle' ? claimable(view, ctx.currentPlayer).map((c) => c.route) : [];
  // The ends of the tickets the player holds or is choosing from (only their own view has them).
  const marked = new Set(
    live
      ? [ids.tickets(ctx.currentPlayer), ids.offer(ctx.currentPlayer)].flatMap((z) =>
          inZone(view, z).flatMap((t) => {
            const props = ticketProps(view, t);
            return [props.a, props.b];
          }),
        )
      : [],
  );

  return (
    <>
      <BoardSlab />
      <Tracks {...(live ? { onPick: (route: string) => live.onSelect(sel.kind === 'route' && sel.route === route ? IDLE : { kind: 'route', route }) } : {})} />
      <Trains routes={g.routes} players={ctx.players} />
      {claimed.map((c) => (
        <RouteTrains
          key={`${pending?.next.ctx.turn}:${c.route}`}
          name="falling"
          route={c.route}
          hex={liveryOf(ctx.players, c.player).hex}
          register={registerFalling(c.route)}
        />
      ))}
      {hints.length > 0 && <RouteGlow routes={hints} />}
      {sel.kind === 'route' && <RouteGlow routes={[sel.route]} selected />}
      <Cities
        stations={g.stations}
        players={ctx.players}
        selected={sel.kind === 'city' ? sel.city : null}
        marked={marked}
        {...(live ? { onPick: (city: string) => live.onSelect(sel.kind === 'city' && sel.city === city ? IDLE : { kind: 'city', city }) } : {})}
      />
    </>
  );
}

/** How long after mount a collapsing frame rate demotes the session to lite. */
const PERF_PROBE_MS = 8000;

/** Iron Meridian's table: the map in 3D, plus the action panel for the player to move. */
export function IronMeridianTable(p: GameViewProps<IronMeridianG>) {
  const { view, pending, canAct, onMove } = p;
  // A selection lives for one step of one turn: keyed by turn and phase, by value.
  const stepKey = `${view.ctx.turn}|${view.ctx.currentPlayer}|${view.ctx.phase}`;
  const [held, setHeld] = useState<{ stepKey: string; sel: Selection }>({ stepKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  const sel = inputOn && held.stepKey === stepKey ? held.sel : IDLE;
  const select = useCallback((s: Selection) => setHeld({ stepKey, sel: s }), [stepKey]);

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
          ground={IRON_MERIDIAN_STAGE.ground}
          background={IRON_MERIDIAN_STAGE.background}
          lighting={IRON_MERIDIAN_STAGE.lighting}
          {...(p.quality ? { quality: p.quality } : {})}
          {...(p.onQualityDecline ? { onEffectsFailed: p.onQualityDecline } : {})}
        >
          {probing && p.quality !== 'lite' && p.onQualityDecline && <PerformanceMonitor onDecline={p.onQualityDecline} />}
          <IronMeridianScene {...p} {...(inputOn ? { input: { sel, onSelect: select } } : {})} />
        </TableCanvas>
      )}
      {inputOn && <ActionPanel view={view} sel={sel} onSelect={select} onMove={onMove} />}
    </div>
  );
}
