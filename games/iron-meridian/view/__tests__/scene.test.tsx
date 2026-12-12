import ReactThreeTestRenderer, { type ReactThreeTest } from '@react-three/test-renderer';
import { act } from 'react';
import type { InstancedMesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMove, createScenarioMatch, runScript, type GameEvent, type GameState } from '@obg/engine';
import { ironMeridian, ironMeridianScenarios, routeBetween, type IronMeridianG } from '../../src';
import { SPACES } from '../Board';
import { DURATIONS, IronMeridianScene, planSteps } from '../IronMeridianTable';
import { IDLE, type Selection } from '../selection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type S = GameState<IronMeridianG>;
type Renderer = ReactThreeTest.Renderer;

const named = (r: Renderer, name: string) => r.scene.findAll((o) => o.props.name === name);
const count = (r: Renderer, name: string) => (named(r, name)[0]!.instance as InstancedMesh).count;
const scene = (view: S, o: { pending?: { events: GameEvent[]; next: S } | null; done?: () => void; sel?: Selection; onSelect?: (s: Selection) => void } = {}) => (
  <IronMeridianScene
    view={view}
    pending={o.pending ?? null}
    canAct={!!o.onSelect}
    onMove={() => {}}
    onAnimationsDone={o.done ?? (() => {})}
    {...(o.onSelect ? { input: { sel: o.sel ?? IDLE, onSelect: o.onSelect } } : {})}
  />
);

let r: Renderer | null = null;
afterEach(async () => {
  await r?.unmount();
  r = null;
});

describe('IronMeridianScene', () => {
  it('draws every route space, and a train per space of each claimed route', async () => {
    const s = runScript(ironMeridian, ironMeridianScenarios.claim).at(-1)!.state;
    r = await ReactThreeTestRenderer.create(scene(s));
    expect(count(r, 'spaces')).toBe(SPACES.length);
    expect(count(r, 'trains')).toBe(6);
  });

  it('a click on a route space selects its route; claimable routes glow only for the player to move', async () => {
    const s = createScenarioMatch(ironMeridian, ironMeridianScenarios.claim);
    const onSelect = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(s));
    expect(named(r, 'route-claimable')).toHaveLength(0);
    await r.update(scene(s, { onSelect }));
    expect(named(r, 'route-claimable')).toHaveLength(1);
    const i = SPACES.findIndex((x) => x.route === routeBetween('ashford', 'corvel', 'green'));
    await r.fireEvent(named(r, 'spaces')[0]!, 'click', { instanceId: i, delta: 0, nativeEvent: { pointerType: 'mouse' }, stopPropagation: () => {} });
    expect(onSelect).toHaveBeenCalledWith({ kind: 'route', route: routeBetween('ashford', 'corvel', 'green') });
  });

  it('drops a claimed route in, then reports the batch done', async () => {
    const sc = ironMeridianScenarios.claim;
    const s = createScenarioMatch(ironMeridian, sc);
    const res = applyMove(ironMeridian, s, 'p0', sc.script![0]!);
    if (!res.ok) throw new Error(res.error);
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(s, { pending: { events: res.events, next: res.state }, done }));
    const y0 = named(r, 'falling')[0]!.instance.position.y;
    expect(y0).toBeGreaterThan(1);
    await act(() => r!.advanceFrames(Math.ceil(DURATIONS.drop * 60) + 2, 1 / 60));
    expect(done).toHaveBeenCalledTimes(1);
    expect(planSteps(res.events, true, () => null).map((x) => x.duration)).toEqual([0]);
  });
});
