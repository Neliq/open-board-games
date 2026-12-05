import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { Group } from 'three';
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
import { openings, type Cell, type TesseraG } from '../src';
import { CAMERA_DIAGRAM, DIAGRAM_FIT_WIDTH, camerasFor } from './cameras';
import { Falling, Floor, FloorInput, GhostTile, Openings, Tiles, glazeOf } from './pieces';
import { IDLE, flip, ghost, hover, placeMove, rotate, sameCell, type Selection } from './selection';
import { strings } from './strings.en';
import { BACKGROUND, LIGHTING } from './theme';
import { Tray } from './Tray';

/** The scene's default camera and the width it needs in view; shared by the table and rulebook diagrams. */
export const TESSERA_STAGE: { camera: CameraPreset; fitWidth: number; ground: boolean; background: string; lighting: TableLighting } = {
  camera: CAMERA_DIAGRAM,
  fitWidth: DIAGRAM_FIT_WIDTH,
  // The courtyard draws its own paving.
  ground: false,
  background: BACKGROUND,
  lighting: LIGHTING,
};

/** Seconds a laid tile takes to drop into place, and the pause when a player is out. */
export const DURATIONS = { drop: 0.42, out: 0.35 };
const DROP_HEIGHT = 2.2;

interface Laid {
  player: PlayerId;
  cells: Cell[];
}

/** The tiles laid in a batch of events. */
export function laidIn(events: readonly GameEvent[]): Laid[] {
  return events
    .filter((e) => e.type === 'TilePlaced')
    .map((e) => ({ player: e.player as PlayerId, cells: (e.cells as [number, number][]).map(([x, y]) => [x, y] as Cell) }));
}

/** The animation steps for a batch: each laid tile drops in, and a player going out holds the beat. */
export function planSteps(events: readonly GameEvent[], reduced: boolean, falling: () => Group | null): AnimStep[] {
  const steps: AnimStep[] = [];
  for (const e of events) {
    if (e.type === 'TilePlaced') {
      steps.push({
        duration: reduced ? 0 : DURATIONS.drop,
        run: (t) => {
          const g = falling();
          if (!g) return;
          // Falls like a dropped tile: slow at first, fastest as it lands.
          g.position.y = DROP_HEIGHT * (1 - t * t);
        },
      });
    } else if (e.type === 'PlayerOut' && !reduced) {
      steps.push({ duration: DURATIONS.out, run: () => {} });
    }
  }
  return steps;
}

export interface TesseraSceneProps extends GameViewProps<TesseraG> {
  /** Input for the player to move; without it the scene only shows the floor (rulebook, tutorial, spectators). */
  input?: { sel: Selection; onAim(at: Cell | null): void; onTap(at: Cell, mouse: boolean): void };
}

/** Everything inside the canvas: the courtyard, the laid tiles, the tile in hand and the drop animation. */
export function TesseraScene(p: TesseraSceneProps) {
  const { view, pending, onAnimationsDone, input } = p;
  const { g, ctx } = view;
  const queue = useAnimationQueue();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  useLayoutEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);
  const falling = useRef<Group | null>(null);
  const registerFalling = useCallback((gr: Group | null) => {
    falling.current = gr;
    if (gr) gr.position.y = reducedRef.current ? 0 : DROP_HEIGHT;
  }, []);

  const finishBatch = useEffectEvent(() => onAnimationsDone());
  useEffect(() => {
    if (!pending) return;
    const steps = planSteps(pending.events, reducedRef.current, () => falling.current);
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

  const laid = pending ? laidIn(pending.events) : [];
  const me = ctx.currentPlayer;
  const corners = ctx.players.map((pl) => ({ at: g.start[pl]!, hex: glazeOf(ctx.players, pl).hex }));
  const aim = input && pending === null ? ghost(view, me, input.sel) : null;
  const hints = input && pending === null && !ctx.gameover ? openings(g, me) : [];

  return (
    <>
      <Floor size={g.size} corners={corners} />
      <Tiles size={g.size} board={g.board} players={ctx.players} />
      {laid.map((l, i) => (
        <Falling key={`${pending?.next.ctx.turn}:${i}`} size={g.size} cells={l.cells} hex={glazeOf(ctx.players, l.player).hex} register={registerFalling} />
      ))}
      {hints.length > 0 && <Openings size={g.size} cells={hints} />}
      {aim && <GhostTile size={g.size} cells={aim.cells} hex={glazeOf(ctx.players, me).hex} ok={aim.problem === true} />}
      {input && pending === null && !ctx.gameover && <FloorInput size={g.size} onAim={input.onAim} onTap={input.onTap} />}
    </>
  );
}

/** How long after mount a collapsing frame rate demotes the session to lite. */
const PERF_PROBE_MS = 8000;

/** Tessera's table: the courtyard in 3D, plus the tray of tiles and the turn and flip buttons under it. */
export function TesseraTable(p: GameViewProps<TesseraG>) {
  const { view, pending, canAct, onMove } = p;
  // A selection only lives for the turn it was made in. Keyed by value: views are rebuilt on every store read.
  const turnKey = `${view.ctx.turn}|${view.ctx.currentPlayer}`;
  const [held, setHeld] = useState<{ turnKey: string; sel: Selection }>({ turnKey, sel: IDLE });
  const inputOn = canAct && pending === null && !view.ctx.gameover;
  // The tile's turn carries over between turns, so a player who likes it one way keeps it.
  const sel = inputOn && held.turnKey === turnKey ? held.sel : { ...IDLE, orient: held.sel.orient };
  const select = useCallback((s: Selection) => setHeld({ turnKey, sel: s }), [turnKey]);
  const me = view.ctx.currentPlayer;

  const layDown = (s: Selection) => {
    const aim = ghost(view, me, s);
    if (aim && aim.problem === true) {
      setHeld({ turnKey, sel: { ...IDLE, orient: s.orient } });
      onMove(placeMove(aim.payload));
    }
  };
  const onAim = (at: Cell | null) => select(hover(sel, at));
  const onTap = (at: Cell, mouse: boolean) => {
    if (!sel.piece) return;
    // A mouse has aimed by hovering; a finger aims with its first tap and lays with a second.
    // A tap where the tile may not go only moves the aim, so the reason shows.
    const there = { ...sel, at };
    const ok = ghost(view, me, there)?.problem === true;
    if (ok && (mouse || sameCell(sel.at, at))) layDown(there);
    else select(hover(sel, at));
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!inputOn || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'r') select(rotate(sel));
    else if (k === 'f') select(flip(sel));
    else if (k === 'escape') select({ ...sel, piece: null });
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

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

  const cams = camerasFor(view.g.size);
  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%' }} aria-label={strings.tableLabel}>
      {portrait !== null && (
        <TableCanvas
          camera={p.focus ?? (portrait ? cams.portrait : cams.landscape)}
          fitWidth={portrait ? cams.portraitFit : cams.landscapeFit}
          ground={TESSERA_STAGE.ground}
          background={TESSERA_STAGE.background}
          lighting={TESSERA_STAGE.lighting}
          {...(p.quality ? { quality: p.quality } : {})}
          {...(p.onQualityDecline ? { onEffectsFailed: p.onQualityDecline } : {})}
        >
          {probing && p.quality !== 'lite' && p.onQualityDecline && <PerformanceMonitor onDecline={p.onQualityDecline} />}
          <TesseraScene {...p} {...(inputOn ? { input: { sel, onAim, onTap } } : {})} />
        </TableCanvas>
      )}
      {inputOn && <Tray view={view} sel={sel} onSelect={select} onLay={() => layDown(sel)} />}
    </div>
  );
}
