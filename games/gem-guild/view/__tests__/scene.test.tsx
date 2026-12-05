import ReactThreeTestRenderer, { type ReactThreeTest } from '@react-three/test-renderer';
import { act } from 'react';
import type { Mesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatch, createScenarioMatch, type GameEvent } from '@obg/engine';
import { TOKENS, gemGuild, gemGuildScenarios, type GemGuildG } from '../../src';
import { GemGuildScene } from '../GemGuildTable';
import { LANDSCAPE, PORTRAIT, pilePose, readTable, restPoses, toWorld, type Layout } from '../layout';
import type { Selection } from '../selection';
import { AREA_SLIDE } from '../steps';
import { own, play, table, viewOf, type S } from './fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = ReactThreeTest.Renderer;
type Node = ReactThreeTest.ReactThreeTestInstance;
type Batch = { events: GameEvent[]; next: S };

const named = (r: Renderer, name: string): Node[] => r.scene.findAll((o) => o.props.name === name);
const prefixed = (r: Renderer, prefix: string): Node[] =>
  r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith(prefix));
const obj = (r: Renderer, name: string) => named(r, name)[0]!.instance;
/** Chips in a pile: the cylinders under its group. */
const chips = (r: Renderer, pile: string) =>
  named(r, pile)[0]!.findAll((o) => o.type === 'Mesh' && (o.instance as Mesh).geometry.type === 'CylinderGeometry').length;
const halos = (r: Renderer) => named(r, 'halo').length;
/** Advances frames inside `act`, so state set from frame callbacks (stand-ins, counts, bursts) renders. */
const frames = (r: Renderer, n: number) => act(() => r.advanceFrames(n, 1 / 60));
async function until(r: Renderer, seen: () => boolean, max = 600): Promise<number> {
  for (let i = 0; i < max; i++) {
    if (seen()) return i;
    await frames(r, 1);
  }
  return -1;
}
/** Clicks a piece the way the browser would: on the first object under it that handles clicks. */
async function click(r: Renderer, name: string) {
  const target = named(r, name)[0]!.find((o) => typeof o.props.onClick === 'function');
  await r.fireEvent(target, 'click');
}

const scene = (view: S, o: { pending?: Batch | null; canAct?: boolean; done?: () => void; sel?: Selection; onSelect?: (s: Selection) => void; highlight?: string[]; portrait?: boolean } = {}) => (
  <GemGuildScene
    view={view}
    pending={o.pending ?? null}
    canAct={o.canAct ?? false}
    onMove={() => {}}
    onAnimationsDone={o.done ?? (() => {})}
    {...(o.sel ? { sel: o.sel } : {})}
    {...(o.onSelect ? { onSelect: o.onSelect } : {})}
    {...(o.highlight ? { highlight: o.highlight } : {})}
    {...(o.portrait ? { portrait: true } : {})}
  />
);

/** Whether anything is away from rest: a piece off its pose, a stand-in in the air, the area slid, a pile miscounted. */
function restless(r: Renderer, view: S, l: Layout = LANDSCAPE): boolean {
  const c = readTable(view);
  const { world, area } = restPoses(c, l);
  const moved = [...world, ...area].some(([id, pose]) => obj(r, id).position.toArray().join() !== pose.at.join() || !obj(r, id).visible);
  const counts = TOKENS.some((t) => chips(r, `supply:${t}`) !== c.supply[t] || chips(r, `tokens:${t}`) !== c.tokens[t]);
  return moved || counts || prefixed(r, 'flight:').length > 0 || obj(r, 'area').position.x !== l.area.origin[0];
}

/** Every card and noble at its rest pose, the area home, no stand-ins or bursts, and the piles as the view counts them. */
function expectAtRest(r: Renderer, view: S, l: Layout = LANDSCAPE) {
  const c = readTable(view);
  const { world, area } = restPoses(c, l);
  for (const [id, pose] of [...world, ...area]) {
    const o = obj(r, id);
    expect(o.position.toArray(), id).toEqual([...pose.at]);
    expect([o.rotation.x, o.rotation.y, o.rotation.z], id).toEqual([0, pose.yaw, pose.faceUp ? 0 : Math.PI]);
    expect(o.scale.toArray(), id).toEqual([pose.scale, pose.scale, pose.scale]);
    expect(o.visible, id).toBe(true);
  }
  expect(obj(r, 'area').position.toArray()).toEqual([...l.area.origin]);
  expect(prefixed(r, 'flight:')).toHaveLength(0);
  expect(prefixed(r, 'burst:')).toHaveLength(0);
  for (const t of TOKENS) {
    expect(chips(r, `supply:${t}`), `supply:${t}`).toBe(c.supply[t]);
    expect(chips(r, `tokens:${t}`), `tokens:${t}`).toBe(c.tokens[t]);
  }
}

afterEach(() => vi.unstubAllGlobals());

describe('GemGuildScene renders the table', () => {
  it.each([
    [2, 3, 4],
    [4, 5, 7],
  ])('%i players: 12 market cards, 3 decks, %i nobles, %i chips a gem and 5 gold', async (n, nobles, gems) => {
    const players = ['p0', 'p1', 'p2', 'p3'].slice(0, n);
    const view = own(createMatch<GemGuildG>(gemGuild, { players, seed: 5 }));
    const r = await ReactThreeTestRenderer.create(scene(view));
    expect(named(r, 'market')[0]!.children.filter((o) => (o.props.name as string).startsWith('card:'))).toHaveLength(12);
    expect(prefixed(r, 'deck:')).toHaveLength(3);
    expect(named(r, 'nobles')[0]!.children).toHaveLength(nobles);
    for (const t of TOKENS) expect(chips(r, `supply:${t}`), t).toBe(t === 'gold' ? 5 : gems);
    expectAtRest(r, view);
    await r.unmount();
  });

  it("shows the mover's area: bonus piles, reserved cards, visiting nobles and tokens", async () => {
    const s = table({
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:2'] },
      reserve: { p0: ['card:3:0', 'card:2:4'] },
      visited: { p0: ['noble:9'] },
      tokens: { p0: { red: 2, gold: 1 } },
    });
    for (const portrait of [false, true]) {
      const r = await ReactThreeTestRenderer.create(scene(own(s), { portrait }));
      const area = named(r, 'area')[0]!;
      for (const id of ['card:1:0', 'card:1:5', 'card:1:2', 'card:3:0', 'card:2:4', 'noble:9']) {
        expect(area.findAll((o) => o.props.name === id), id).toHaveLength(1);
      }
      expectAtRest(r, own(s), portrait ? PORTRAIT : LANDSCAPE);
      await r.unmount();
    }
  });

  it("shows another player's reserved cards as backs", async () => {
    const s = table({ reserve: { p0: ['card:3:0'] } });
    const r = await ReactThreeTestRenderer.create(scene(viewOf(s, 'spectator')));
    expect(named(r, 'card:3:0')).toHaveLength(0);
    expect(obj(r, 'hidden:reserve:p0:0').rotation.z).toBeCloseTo(Math.PI);
    await r.unmount();
  });

  it('glows coached cards, nobles, decks and piles even with input off', async () => {
    const view = own(table());
    const card = readTable(view).market[0]!.id;
    const plain = await ReactThreeTestRenderer.create(scene(view));
    expect(halos(plain)).toBe(0);
    await plain.unmount();
    const lit = await ReactThreeTestRenderer.create(scene(view, { highlight: [card, readTable(view).nobles[0]!.id, 'deck:2', 'supply:red'] }));
    expect(halos(lit)).toBe(4);
    await lit.unmount();
  });
});

describe('GemGuildScene input', () => {
  it('picks gems from the supply and cards from the market when it can act', async () => {
    const s = table({ market: { 'market:1:0': 'card:1:0' }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    const view = own(s);
    const onSelect = vi.fn();
    const r = await ReactThreeTestRenderer.create(scene(view, { canAct: true, onSelect }));
    await click(r, 'supply:white');
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'gems', gems: ['white'] });
    await click(r, 'card:1:0');
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'card', card: 'card:1:0' });
    await click(r, 'deck:3');
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'card', card: 'deck:3' });
    // Affordable cards are marked while nothing is selected.
    expect(named(r, 'card:1:0')[0]!.findAll((o) => o.props.name === 'halo')).toHaveLength(1);
    await r.unmount();
  });

  it('lifts the picked chips and the chosen card', async () => {
    const view = own(table({ market: { 'market:1:0': 'card:1:0' } }));
    const r = await ReactThreeTestRenderer.create(scene(view, { canAct: true, sel: { kind: 'gems', gems: ['red', 'red'] } }));
    const heights = named(r, 'supply:red')[0]!
      .findAll((o) => o.type === 'Group' && o.parent?.type === 'Group' && o.children.some((m) => m.type === 'Mesh'))
      .map((o) => (o.instance as unknown as { position: { y: number } }).position.y)
      .sort((a, b) => a - b);
    // Four chips: the top two float well above the two left in the pile.
    expect(heights).toHaveLength(4);
    expect(heights[2]! - heights[1]!).toBeGreaterThan(0.15);
    await r.update(scene(view, { canAct: true, sel: { kind: 'card', card: 'card:1:0' } }));
    expect(named(r, 'card:1:0')[0]!.findAll((o) => o.props.name === 'halo')).toHaveLength(1);
    await r.unmount();
  });

  it('ignores clicks without canAct', async () => {
    const view = own(table());
    const onSelect = vi.fn();
    const r = await ReactThreeTestRenderer.create(scene(view, { onSelect }));
    expect(named(r, 'supply:white')[0]!.findAll((o) => typeof o.props.onClick === 'function').every((o) => o.props.onClick !== undefined)).toBe(true);
    await click(r, 'supply:white');
    await click(r, readTable(view).market[0]!.id);
    expect(onSelect).not.toHaveBeenCalled();
    await r.unmount();
  });
});

describe('GemGuildScene animations', () => {
  it('plays a purchase through (chips, card, deal, hand-over) and calls onAnimationsDone once', async () => {
    const sc = gemGuildScenarios.buy;
    const { before, pending } = play(createScenarioMatch<GemGuildG>(gemGuild, sc), sc.script![0]!);
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    let flew = false;
    let slid = false;
    await until(r, () => {
      flew ||= prefixed(r, 'flight:').length > 0;
      slid ||= obj(r, 'area').position.x < -1;
      return done.mock.calls.length > 0;
    });
    expect(done).toHaveBeenCalledTimes(1);
    expect(flew).toBe(true);
    expect(slid).toBe(true);
    // The bought card landed on the white pile and slid away with the area at the hand-over.
    const pile = toWorld(LANDSCAPE, pilePose(LANDSCAPE, 'white', 0).at);
    expect(obj(r, 'card:2:0').position.x).toBeCloseTo(pile[0] - AREA_SLIDE);
    expect(obj(r, 'card:2:0').position.z).toBeCloseTo(pile[2]);
    await frames(r, 30);
    expect(done).toHaveBeenCalledTimes(1);
    // Committed: the next player's area slides in, without the card.
    await r.update(scene(pending.next, { done }));
    expect(named(r, 'card:2:0')).toHaveLength(0);
    expect(obj(r, 'area').position.x).toBe(LANDSCAPE.area.origin[0] + AREA_SLIDE);
    await frames(r, 40);
    expectAtRest(r, pending.next);
    await r.unmount();
  });

  it.each([
    ['the payment', 10],
    ['the card in the air', 50],
    ['the deal', 85],
    ['the hand-over', 112],
  ])('cancelling during %s leaves everything at rest', async (_, at) => {
    const sc = gemGuildScenarios.buy;
    const { before, pending } = play(createScenarioMatch<GemGuildG>(gemGuild, sc), sc.script![0]!);
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(scene(before, { pending, done }));
    await frames(r, at);
    expect(restless(r, before)).toBe(true);
    await r.update(scene(before, { done }));
    await frames(r, 1);
    expectAtRest(r, before);
    await frames(r, 120);
    expect(done).not.toHaveBeenCalled();
    expectAtRest(r, before);
    await r.unmount();
  });

  it('cancelling a noble visit puts the noble and the row back, and drops the sparkles', async () => {
    const sc = gemGuildScenarios.noble;
    const { before, pending } = play(createScenarioMatch<GemGuildG>(gemGuild, sc), sc.script![0]!);
    const r = await ReactThreeTestRenderer.create(scene(before, { pending }));
    const rest = restPoses(readTable(before), LANDSCAPE).world.get('noble:0')!;
    expect(await until(r, () => obj(r, 'noble:0').position.toArray().join() !== rest.at.join())).toBeGreaterThan(0);
    await until(r, () => prefixed(r, 'burst:').length > 0);
    await r.update(scene(before));
    await frames(r, 1);
    expectAtRest(r, before);
    await r.unmount();
  });

  it('a spectator sees a hidden reserved card leave its back and turn up on the pile', async () => {
    const s = table({ reserve: { p0: ['card:1:0', 'card:3:1'] }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    const { before, pending } = play(s, { move: 'buy', payload: { card: 'card:1:0' } }, 'spectator');
    const r = await ReactThreeTestRenderer.create(scene(before, { pending }));
    await until(r, () => !obj(r, 'hidden:reserve:p0:1').visible);
    expect(prefixed(r, 'flight:').length).toBeGreaterThan(0);
    await r.update(scene(before));
    await frames(r, 1);
    expectAtRest(r, before);
    await r.unmount();
  });

  it("slides the next player's area in once the turn has passed; reduced motion swaps it at once", async () => {
    const { before, pending } = play(table(), { move: 'takeGems', payload: { gems: ['white', 'blue', 'green'] } }, 'spectator');
    const area = (r: Renderer) => obj(r, 'area').position.x;
    const r = await ReactThreeTestRenderer.create(scene(before));
    await r.update(scene(pending.next));
    await frames(r, 2);
    expect(area(r)).toBeGreaterThan(1);
    await frames(r, 40);
    expect(area(r)).toBe(LANDSCAPE.area.origin[0]);
    await r.unmount();

    vi.stubGlobal('window', {
      matchMedia: (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    });
    const calm = await ReactThreeTestRenderer.create(scene(before));
    await frames(calm, 1);
    await calm.update(scene(pending.next));
    await frames(calm, 2);
    expect(area(calm)).toBe(LANDSCAPE.area.origin[0]);
    await calm.unmount();
  });
});
