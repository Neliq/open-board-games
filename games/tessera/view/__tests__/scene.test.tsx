import ReactThreeTestRenderer, { type ReactThreeTest } from '@react-three/test-renderer';
import { act } from 'react';
import type { InstancedMesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMove, createMatch, createScenarioMatch, type GameEvent, type GameState } from '@obg/engine';
import { tessera, tesseraScenarios, type TesseraG } from '../../src';
import { DURATIONS, TesseraScene, laidIn, planSteps } from '../TesseraTable';
import { IDLE, hover, pickPiece, type Selection } from '../selection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type S = GameState<TesseraG>;
type Renderer = ReactThreeTest.Renderer;
type Batch = { events: GameEvent[]; next: S };

const named = (r: Renderer, name: string) => r.scene.findAll((o) => o.props.name === name);
const frames = (r: Renderer, n: number) => act(() => r.advanceFrames(n, 1 / 60));
const tiles = (r: Renderer) => (named(r, 'tiles')[0]!.instance as InstancedMesh).count;

const scene = (view: S, o: { pending?: Batch | null; done?: () => void; input?: { sel: Selection; onAim?: () => void; onTap?: () => void } } = {}) => (
  <TesseraScene
    view={view}
    pending={o.pending ?? null}
    canAct={!!o.input}
    onMove={() => {}}
    onAnimationsDone={o.done ?? (() => {})}
    {...(o.input ? { input: { sel: o.input.sel, onAim: o.input.onAim ?? (() => {}), onTap: o.input.onTap ?? (() => {}) } } : {})}
  />
);

let r: Renderer | null = null;
afterEach(async () => {
  await r?.unmount();
  r = null;
});

const late = () => createScenarioMatch(tessera, tesseraScenarios.blocked);

describe('TesseraScene', () => {
  it('draws one tile instance per laid square', async () => {
    const s = late();
    r = await ReactThreeTestRenderer.create(scene(s));
    expect(tiles(r)).toBe(s.g.board.filter((o) => o !== null).length);
    expect(named(r, 'floor')).toHaveLength(1);
  });

  it('shows the openings, the tile in hand and the input sheet only for the player to move', async () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    r = await ReactThreeTestRenderer.create(scene(s));
    expect(named(r, 'openings')).toHaveLength(0);
    expect(named(r, 'floor-input')).toHaveLength(0);
    await r.update(scene(s, { input: { sel: hover(pickPiece(IDLE, 'tet-o'), [0, 0]) } }));
    expect(named(r, 'openings')).toHaveLength(1);
    expect(named(r, 'ghost')).toHaveLength(1);
    expect(named(r, 'floor-input')).toHaveLength(1);
  });

  it('a click on the floor reports the square under it', async () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    const onTap = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(s, { input: { sel: IDLE, onTap } }));
    const sheet = named(r, 'floor-input')[0]!;
    // The sheet's centre is the middle of the floor: square (7, 7) of 14.
    await r.fireEvent(sheet, 'click', { point: { x: 0.1, y: 0, z: 0.1 }, delta: 0, nativeEvent: { pointerType: 'mouse' }, stopPropagation: () => {} });
    expect(onTap).toHaveBeenCalledWith([7, 7], true);
  });

  it('drops a laid tile in, then reports the batch done', async () => {
    const s = createMatch(tessera, { players: ['a', 'b'], seed: 1 });
    const res = applyMove(tessera, s, 'a', { move: 'place', payload: { piece: 'tet-o', orient: 0, x: 0, y: 0 } });
    if (!res.ok) throw new Error(res.error);
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(s, { pending: { events: res.events, next: res.state }, done }));
    expect(named(r, 'falling')).toHaveLength(1);
    const y0 = named(r, 'falling')[0]!.instance.position.y;
    expect(y0).toBeGreaterThan(1);
    await frames(r, 5);
    expect(named(r, 'falling')[0]!.instance.position.y).toBeLessThan(y0);
    expect(done).not.toHaveBeenCalled();
    await frames(r, Math.ceil(DURATIONS.drop * 60) + 2);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('plans a drop per laid tile, a beat per player out, and nothing to wait for with reduced motion', () => {
    const s = late();
    const res = applyMove(tessera, s, 'p0', tesseraScenarios.blocked.script![0]!);
    if (!res.ok) throw new Error(res.error);
    expect(laidIn(res.events)).toHaveLength(1);
    expect(planSteps(res.events, false, () => null).map((x) => x.duration)).toEqual([DURATIONS.drop, DURATIONS.out]);
    expect(planSteps(res.events, true, () => null).map((x) => x.duration)).toEqual([0]);
  });
});
