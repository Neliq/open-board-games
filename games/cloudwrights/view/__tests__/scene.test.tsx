import ReactThreeTestRenderer, { type ReactThreeTest } from '@react-three/test-renderer';
import { act } from 'react';
import type { Material, Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { edgesOf } from '@obg/components/boards/hex';
import type { GameEvent } from '@obg/engine';
import { BOARD, tileAt } from '../../src';
import { dieRest } from '../animations';
import { CloudwrightsScene } from '../CloudwrightsTable';
import { C, E, midGame, play, table, viewOf, type S } from './fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = ReactThreeTest.Renderer;
type Batch = { events: GameEvent[]; next: S };

const named = (r: Renderer, name: string) => r.scene.findAll((o) => o.props.name === name);
const prefixed = (r: Renderer, prefix: string) => r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith(prefix));
const obj = (r: Renderer, name: string) => named(r, name)[0]!.instance;
/** Advances `n` frames, each in its own `act`, so state set from a frame callback renders before the next frame (as in a browser). */
async function frames(r: Renderer, n: number) {
  for (let i = 0; i < n; i++) await act(() => r.advanceFrames(1, 1 / 60));
}
const opacity = (r: Renderer, name: string) => ((named(r, name)[0]!.findAll((o) => o.type === 'Mesh')[0]!.instance as Mesh).material as Material).opacity;

const scene = (
  view: S,
  o: { pending?: Batch | null; done?: () => void; input?: { targets: string[]; chosen?: string; onPick(id: string): void }; highlight?: string[] } = {},
) => (
  <CloudwrightsScene
    view={view}
    pending={o.pending ?? null}
    canAct={o.input !== undefined}
    onMove={() => {}}
    onAnimationsDone={o.done ?? (() => {})}
    {...(o.input ? { input: o.input } : {})}
    {...(o.highlight ? { highlight: o.highlight } : {})}
  />
);

let r: Renderer | null = null;
afterEach(async () => {
  await r?.unmount();
  r = null;
  vi.unstubAllGlobals();
});

/** p0 can lay a bridge from a core island onto the face-down one at (2,-1). */
const ONTO_FRONTIER = edgesOf({ q: 1, r: -1 })[0]!;
const explorer = () =>
  midGame({
    hands: { p0: { timber: 1, stone: 1 } },
    buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' } },
    bridges: { [E[1]!]: 'p0', [edgesOf({ q: 1, r: -1 })[5]!]: 'p0' },
  });

describe('CloudwrightsScene renders the archipelago', () => {
  it('draws one group per island, clouds only over face-down ones, every piece, and the storm only when it is out', async () => {
    const s = midGame({
      buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' }, [C[3]!]: { owner: 'p1', kind: 'village' } },
      bridges: { [E[1]!]: 'p0', [E[4]!]: 'p1', [E[3]!]: 'p1' },
      flipped: ['2,0'],
      storm: '1,0',
    });
    const view = viewOf(s, 'p0');
    r = await ReactThreeTestRenderer.create(scene(view));
    expect(prefixed(r, 'island:')).toHaveLength(BOARD.tiles.length);
    for (const k of BOARD.tiles) {
      expect(named(r, `island:${k}`), k).toHaveLength(1);
      expect(named(r, `cloud:${k}`), k).toHaveLength(tileAt(view, k) ? 0 : 1);
    }
    expect(prefixed(r, 'cloud:')).toHaveLength(13);
    expect(prefixed(r, 'building:').map((n) => n.props.name).sort()).toEqual([`building:${C[0]}`, `building:${C[3]}`].sort());
    expect(prefixed(r, 'bridge:')).toHaveLength(3);
    expect(named(r, 'storm')).toHaveLength(1);
    expect(named(r, 'dice-tray')).toHaveLength(1);

    await r.update(scene(viewOf(midGame(), 'p0')));
    expect(named(r, 'storm')).toHaveLength(0);
    expect(prefixed(r, 'cloud:')).toHaveLength(14);
  });

  it('shows the dice only once they are rolled', async () => {
    r = await ReactThreeTestRenderer.create(scene(viewOf(table({ phase: 'roll', current: 'p0' }), 'p0')));
    expect(prefixed(r, 'die:')).toHaveLength(0);
    await r.update(scene(viewOf(midGame({ dice: [6, 1] }), 'p0')));
    expect(prefixed(r, 'die:')).toHaveLength(2);
  });

  it('lights the targets for the player to act and reports the spot clicked', async () => {
    const onPick = vi.fn();
    const view = viewOf(midGame(), 'p0');
    r = await ReactThreeTestRenderer.create(scene(view, { input: { targets: [C[2]!, E[2]!, '0,0'], onPick } }));
    expect(prefixed(r, 'target:')).toHaveLength(3);
    for (const id of [C[2]!, E[2]!, '0,0']) {
      const hit = named(r, `target:${id}`)[0]!.find((o) => typeof o.props.onClick === 'function');
      await r.fireEvent(hit, 'click');
      expect(onPick).toHaveBeenLastCalledWith(id);
    }
    // Without input nothing is lit; coached spots glow without a click target.
    await r.update(scene(view, { highlight: [C[2]!, 'island:0,0'] }));
    expect(prefixed(r, 'target:')).toHaveLength(0);
    expect(prefixed(r, 'coach:')).toHaveLength(2);
  });

  it('shows the camp being placed while its bridge is picked', async () => {
    const view = viewOf(table(), 'p0');
    r = await ReactThreeTestRenderer.create(scene(view, { input: { targets: [E[0]!, E[1]!], chosen: C[0]!, onPick: () => {} } }));
    expect(named(r, 'chosen')).toHaveLength(1);
  });
});

describe('CloudwrightsScene animations', () => {
  it('tumbles the dice into the tray onto the rolled faces, then reports the batch done once', async () => {
    const s = table({ phase: 'roll', current: 'p0' });
    const { before, pending } = play(s, 'p0', { move: 'roll', payload: {} });
    const dice = pending.next.g.dice!;
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    await frames(r, 3);
    expect(prefixed(r, 'die:')).toHaveLength(2);
    expect(obj(r, 'die:0').position.y).toBeGreaterThan(dieRest(0, dice[0]).at[1] + 0.2);
    expect(done).not.toHaveBeenCalled();
    await frames(r, 70);
    expect(done).toHaveBeenCalledTimes(1);
    for (const i of [0, 1] as const) {
      const rest = dieRest(i, dice[i]);
      expect(obj(r, `die:${i}`).position.toArray().map((v) => +v.toFixed(5))).toEqual(rest.at.map((v) => +v.toFixed(5)));
      expect(obj(r, `die:${i}`).quaternion.angleTo(rest.q)).toBeLessThan(1e-4);
    }
    await frames(r, 20);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('drops a bridge in, dissolves the cloud over the tile it reaches and lifts the island', async () => {
    const { before, pending } = play(explorer(), 'p0', { move: 'build', payload: { kind: 'bridge', at: ONTO_FRONTIER } });
    expect(pending.events.map((e) => e.type)).toEqual(['Built', 'Flipped']);
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    await frames(r, 3);
    expect(named(r, `drop:${ONTO_FRONTIER}`)).toHaveLength(1);
    expect(obj(r, `drop:${ONTO_FRONTIER}`).position.y).toBeGreaterThan(1);
    let rose = false;
    let faded = false;
    for (let i = 0; i < 150 && done.mock.calls.length === 0; i++) {
      await frames(r, 1);
      rose ||= named(r, 'rise:2,-1').length > 0;
      if (named(r, 'cloud:2,-1').length > 0) faded ||= opacity(r, 'cloud:2,-1') < 0.6;
    }
    expect(done).toHaveBeenCalledTimes(1);
    expect(rose).toBe(true);
    expect(faded).toBe(true);
    expect(obj(r, `drop:${ONTO_FRONTIER}`).position.y).toBe(0);
    expect(obj(r, 'rise:2,-1').position.y).toBeCloseTo(0, 6);
    // Committed: the island is face up for good and the bridge is on the board.
    await r.update(scene(pending.next));
    expect(named(r, 'cloud:2,-1')).toHaveLength(0);
    expect(named(r, `bridge:${ONTO_FRONTIER}`)).toHaveLength(1);
    expect(prefixed(r, 'drop:')).toHaveLength(0);
  });

  it('cancelling a flip halfway leaves the cloud whole', async () => {
    const { before, pending } = play(explorer(), 'p0', { move: 'build', payload: { kind: 'bridge', at: ONTO_FRONTIER } });
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    await frames(r, 50);
    expect(opacity(r, 'cloud:2,-1')).toBeLessThan(1);
    await r.update(scene(before, { done }));
    await frames(r, 1);
    const cloud = obj(r, 'cloud:2,-1');
    expect([cloud.visible, cloud.scale.x, cloud.position.y, opacity(r, 'cloud:2,-1')]).toEqual([true, 1, 0, 1]);
    expect(named(r, 'rise:2,-1')).toHaveLength(0);
    expect(prefixed(r, 'drop:')).toHaveLength(0);
    await frames(r, 60);
    expect(done).not.toHaveBeenCalled();
  });

  it('floats harvest tokens from the tile to the village, then clears them', async () => {
    const s = midGame({
      phase: 'nudge',
      dice: [4, 2],
      tiles: { '0,0': { kind: 'forest', face: 4 }, '1,0': { kind: 'fields', face: 6 }, '1,-1': { kind: 'quarry', face: 5 } },
      buildings: { [C[0]!]: { owner: 'p0', kind: 'village' } },
    });
    const { before, pending } = play(s, 'p0', { move: 'produce', payload: {} });
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    let most = 0;
    for (let i = 0; i < 120 && done.mock.calls.length === 0; i++) {
      await frames(r, 1);
      most = Math.max(most, prefixed(r, 'flight:').length);
    }
    // A village collects two.
    expect(most).toBe(2);
    expect(done).toHaveBeenCalledTimes(1);
    await frames(r, 1);
    expect(prefixed(r, 'flight:')).toHaveLength(0);
  });

  it('drifts the storm onto its new tile', async () => {
    const s = midGame({ phase: 'storm', dice: [4, 4] });
    const { before, pending } = play(s, 'p0', { move: 'moveStorm', payload: { hex: '0,0' } });
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    expect(named(r, 'storm')).toHaveLength(0);
    await frames(r, 3);
    expect(named(r, 'storm')).toHaveLength(1);
    await frames(r, 70);
    expect(done).toHaveBeenCalledTimes(1);
    expect(obj(r, 'storm').position.x).toBeCloseTo(0, 5);
    expect(obj(r, 'storm').position.z).toBeCloseTo(0, 5);
  });

  it('finishes a batch within a frame under reduced motion', async () => {
    vi.stubGlobal('window', {
      matchMedia: (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    });
    const { before, pending } = play(explorer(), 'p0', { move: 'build', payload: { kind: 'bridge', at: ONTO_FRONTIER } });
    const done = vi.fn();
    r = await ReactThreeTestRenderer.create(scene(before, { done }));
    await frames(r, 1);
    await r.update(scene(before, { pending, done }));
    await frames(r, 1);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
