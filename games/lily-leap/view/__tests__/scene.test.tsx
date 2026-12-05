import ReactThreeTestRenderer from '@react-three/test-renderer';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMove, createMatch, createScenarioMatch, enumerateLegal, runScript, type GameState } from '@obg/engine';
import { scenario } from './fixtures';
import { BOARDS, FROG_COLORS, lilyLeap, type LilyLeapG } from '../../src';
import { lilyLeapScenarios, type LilyLeapScenarioId } from '../../src/scenarios';
import { AnimationClockProvider, QualityProvider, type CameraPreset } from '@obg/renderer';
import { LOTUS_CAMERA, LilyLeapScene } from '../LilyLeapTable';
import { frogRestPositions, padPosition, poolSlot } from '../layout';
import { selectDie } from '../selection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Spy on the scene's camera override (the real provider lives in TableStage, outside the scene).
const camera = vi.hoisted(() => ({ set: vi.fn<(p: CameraPreset | null) => void>() }));
vi.mock('@obg/renderer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@obg/renderer')>()),
  useCameraOverride: () => camera,
}));

const spectate = (s: GameState<LilyLeapG>) => lilyLeap.playerView!(s, 'spectator');

/** The pre-move view of a scenario and its first scripted move as a pending batch. */
function scenarioBatch(id: LilyLeapScenarioId) {
  const sc = lilyLeapScenarios[id];
  const v0 = spectate(createScenarioMatch<LilyLeapG>(lilyLeap, sc));
  const step = runScript<LilyLeapG>(lilyLeap, sc)[0]!;
  return { v0, pending: { events: step.events, next: spectate(step.state) } };
}

function firstHop() {
  const sc = lilyLeapScenarios['first-hop'];
  const v0 = spectate(createScenarioMatch<LilyLeapG>(lilyLeap, sc));
  const step = runScript<LilyLeapG>(lilyLeap, sc)[0]!;
  return { v0, pending: { events: step.events, next: spectate(step.state) } };
}

describe('LilyLeapScene highlight', () => {
  const glowing = (r: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>) =>
    r.scene.findAll((o) => {
      if (o.type !== 'Mesh') return false;
      const m = (o.instance as unknown as { material: { emissive?: { getHex(): number }; emissiveIntensity?: number } }).material;
      return (m.emissiveIntensity ?? 0) > 0 && (m.emissive?.getHex() ?? 0) !== 0;
    }).length;

  it('glows listed entities even with input off', async () => {
    const { v0 } = firstHop();
    const el = (highlight?: string[]) => (
      <LilyLeapScene
        view={v0}
        pending={null}
        canAct={false}
        onMove={() => {}}
        onAnimationsDone={() => {}}
        {...(highlight ? { highlight } : {})}
      />
    );
    const plain = await ReactThreeTestRenderer.create(el());
    const base = glowing(plain);
    await plain.unmount();
    const lit = await ReactThreeTestRenderer.create(el(['frog:blue', 'die:blue', 'pad:a1']));
    expect(glowing(lit)).toBeGreaterThan(base);
    await lit.unmount();
  });

  it.each(['die:blue', 'pad:a1', 'bank'])('%s alone shows a highlight ring with input off', async (id) => {
    const { v0 } = firstHop();
    const rings = (hl?: string[]) =>
      ReactThreeTestRenderer.create(
        <LilyLeapScene
          view={v0}
          pending={null}
          canAct={false}
          onMove={() => {}}
          onAnimationsDone={() => {}}
          {...(hl ? { highlight: hl } : {})}
        />,
      ).then(async (r) => {
        const n = r.scene.findAll((o) => o.type === 'Mesh' && (o.instance as unknown as { geometry: { type: string } }).geometry.type === 'RingGeometry').length;
        await r.unmount();
        return n;
      });
    expect(await rings([id])).toBe((await rings()) + 1);
  });
});

describe('LilyLeapScene cancel', () => {
  it('[RF2] cancelling a batch mid-hop snaps frogs to rest', async () => {
    const { v0, pending } = firstHop();
    const el = (p: typeof pending | null) => (
      <LilyLeapScene view={v0} pending={p} canAct={false} onMove={() => {}} onAnimationsDone={() => {}} />
    );
    const r = await ReactThreeTestRenderer.create(el(pending));
    const blue = r.scene.find((o) => o.props.name === 'frog:blue').instance as unknown as {
      position: { toArray(): number[] };
    };
    const rest = frogRestPositions(v0)['blue'];
    // The die lifts for ~21 frames first; 28 frames lands mid-arc of the hop.
    await r.advanceFrames(28, 1 / 60);
    expect(blue.position.toArray()).not.toEqual([...rest]);
    await r.update(el(null));
    await r.advanceFrames(1, 1 / 60);
    expect(blue.position.toArray()).toEqual([...rest]);
    await r.unmount();
  });

  it('cancelled batch never calls onAnimationsDone', async () => {
    const { v0, pending } = firstHop();
    const done = vi.fn();
    const el = (p: typeof pending | null) => (
      <LilyLeapScene view={v0} pending={p} canAct={false} onMove={() => {}} onAnimationsDone={done} />
    );
    const r = await ReactThreeTestRenderer.create(el(pending));
    await r.advanceFrames(5, 1 / 60);
    await r.update(el(null));
    await r.advanceFrames(30, 1 / 60);
    expect(done).not.toHaveBeenCalled();
    await r.unmount();
  });
});

/** Fires a click on `o` the way the browser would: it bubbles up to the first object with an onClick. */
async function clickThrough(
  r: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>,
  o: ReturnType<typeof r.scene.find>,
) {
  let at: typeof o | null = o;
  while (at && typeof at.props.onClick !== 'function') at = at.parent;
  if (!at) throw new Error('nothing handles the click');
  await r.fireEvent(at, 'click');
}

describe('LilyLeapScene dock', () => {
  const backDie = () => {
    const sc = lilyLeapScenarios['back-die'];
    const v0 = spectate(createScenarioMatch<LilyLeapG>(lilyLeap, sc));
    return { v0, sel: selectDie(v0, 'blue') };
  };

  it('clicking the dock picks the bank when it is a legal destination', async () => {
    const { v0, sel } = backDie();
    expect(sel.kind).toBe('die');
    const onMove = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <LilyLeapScene view={v0} pending={null} canAct onMove={onMove} onAnimationsDone={() => {}} sel={sel} />,
    );
    const deck = r.scene.find((o) => o.props.name === 'dock-deck');
    // Any mesh of the dock bubbles up to the bank's Pickable.
    const plank = deck.findAll((o) => o.type === 'Mesh')[0]!;
    await clickThrough(r, plank);
    expect(onMove).toHaveBeenCalledWith({ move: 'takeDie', payload: { color: 'blue', path: ['bank'] } });
    await r.unmount();
  });

  it('does not react to clicks when the bank is no destination', async () => {
    const { v0 } = firstHop();
    const onMove = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <LilyLeapScene view={v0} pending={null} canAct onMove={onMove} onAnimationsDone={() => {}} sel={selectDie(v0, 'blue')} />,
    );
    const plank = r.scene.find((o) => o.props.name === 'dock-deck').findAll((o) => o.type === 'Mesh')[0]!;
    await clickThrough(r, plank);
    expect(onMove).not.toHaveBeenCalled();
    await r.unmount();
  });

  it.each([
    ['a selected bank destination', 'select'],
    ['a coached bank', 'coach'],
  ])('lights the dock for %s', async (_n, how) => {
    const { v0, sel } = backDie();
    const glow = async (selected: boolean, coached: boolean) => {
      const r = await ReactThreeTestRenderer.create(
        <LilyLeapScene
          view={v0}
          pending={null}
          canAct
          onMove={() => {}}
          onAnimationsDone={() => {}}
          {...(selected ? { sel } : {})}
          {...(coached ? { highlight: ['bank'] } : {})}
        />,
      );
      const deck = r.scene.find((o) => o.props.name === 'dock-deck');
      const lit = deck.findAll((o) => {
        if (o.type !== 'Mesh') return false;
        const m = (o.instance as unknown as { material: { emissive?: { getHex(): number }; emissiveIntensity?: number } }).material;
        return (m.emissiveIntensity ?? 0) > 0 && (m.emissive?.getHex() ?? 0) !== 0;
      }).length;
      await r.unmount();
      return lit;
    };
    expect(await glow(false, false)).toBe(0);
    expect(await glow(how === 'select', how === 'coach')).toBeGreaterThan(0);
  });
});

describe('LilyLeapScene ambient life', () => {
  type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;
  const scene = (tier: 'high' | 'lite' | 'diagram', clock?: { paused: boolean; timeScale: number }) => {
    const { v0 } = firstHop();
    const body = (
      <QualityProvider value={tier}>
        <LilyLeapScene view={v0} pending={null} canAct={false} onMove={() => {}} onAnimationsDone={() => {}} />
      </QualityProvider>
    );
    return clock ? <AnimationClockProvider value={clock}>{body}</AnimationClockProvider> : body;
  };
  const named = (r: Renderer, name: string) => r.scene.findAll((o) => o.props.name === name);

  it.each(['diagram', 'lite'] as const)('[RF2] has no ambient group in the %s tier', async (tier) => {
    const r = await ReactThreeTestRenderer.create(scene(tier));
    expect(named(r, 'ambient')).toHaveLength(0);
    await r.unmount();
  });

  it('has an ambient group in the high tier, and props in every tier', async () => {
    for (const tier of ['high', 'lite', 'diagram'] as const) {
      const r = await ReactThreeTestRenderer.create(scene(tier));
      expect(named(r, 'ambient'), tier).toHaveLength(tier === 'high' ? 1 : 0);
      expect(named(r, 'props'), tier).toHaveLength(1);
      await r.unmount();
    }
  });

  it('[RF2] freezes the ambient creatures while the clock is paused', async () => {
    const pose = (r: Renderer) =>
      named(r, 'ambient')[0]!
        .findAll((o) => o.type === 'Group')
        .map((o) => (o.instance as unknown as { position: { toArray(): number[] } }).position.toArray());
    const paused = await ReactThreeTestRenderer.create(scene('high', { paused: true, timeScale: 1 }));
    await paused.advanceFrames(2, 1 / 60);
    const before = pose(paused);
    expect(before.length).toBeGreaterThan(0);
    await paused.advanceFrames(60, 1 / 60);
    expect(pose(paused)).toEqual(before);
    await paused.unmount();
    const running = await ReactThreeTestRenderer.create(scene('high'));
    await running.advanceFrames(2, 1 / 60);
    const a = pose(running);
    await running.advanceFrames(60, 1 / 60);
    expect(pose(running)).not.toEqual(a);
    await running.unmount();
  });
});

describe('LilyLeapScene choreography', () => {
  type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;
  type Obj = {
    position: { x: number; y: number; z: number; toArray(): number[] };
    scale: { toArray(): number[] };
    rotation: { x: number; z: number };
    quaternion: { toArray(): number[] };
  };
  type Batch = ReturnType<typeof scenarioBatch>['pending'];
  const el = (v0: GameState<LilyLeapG>, p: Batch | null, done: () => void = () => {}) => (
    <LilyLeapScene view={v0} pending={p} canAct={false} onMove={() => {}} onAnimationsDone={done} />
  );
  const bursts = (r: Renderer, kind = '') =>
    r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith(`burst:${kind}`));
  const obj = (r: Renderer, name: string) => r.scene.find((o) => o.props.name === name).instance as unknown as Obj;
  /** Advances frames inside `act`, so state set from frame callbacks (bursts, fx) is rendered. */
  const frames = (r: Renderer, n: number) => act(() => r.advanceFrames(n, 1 / 60));
  /** Steps one frame at a time until `seen` holds (or `max` frames pass); returns the frames it took. */
  async function until(r: Renderer, seen: () => boolean, max = 400): Promise<number> {
    for (let i = 0; i < max; i++) {
      if (seen()) return i;
      await frames(r, 1);
    }
    return -1;
  }

  afterEach(() => {
    camera.set.mockClear();
    vi.unstubAllGlobals();
  });

  it('a hop pushes a splash and a ripple at the landing pad', async () => {
    const { v0, pending } = firstHop();
    const r = await ReactThreeTestRenderer.create(el(v0, pending));
    expect(await until(r, () => bursts(r, 'splash').length > 0)).toBeGreaterThan(0);
    const [x, , z] = padPosition(BOARDS.river, 'a1');
    for (const kind of ['splash', 'ripple']) {
      const found = bursts(r, kind);
      expect(found, kind).toHaveLength(1);
      const at = found[0]!.instance as unknown as Obj;
      expect(at.position.x).toBeCloseTo(x);
      expect(at.position.z).toBeCloseTo(z);
    }
    await r.unmount();
  });

  it('[RF1] cancelling mid-hop with a stack leaves every frog and die at rest, scale 1, and no particles', async () => {
    // Red carries blue a2 -> a3: the first landing splashes, then the second hop is cut short.
    const { v0, pending } = scenarioBatch('carry-stack');
    const r = await ReactThreeTestRenderer.create(el(v0, pending));
    await until(r, () => bursts(r, 'splash').length > 0);
    await frames(r, 8);
    const squashed = FROG_COLORS.some((c) => obj(r, `frog:${c}`).scale.toArray().some((v) => Math.abs(v - 1) > 1e-3));
    expect(squashed).toBe(true);
    expect(bursts(r).length).toBeGreaterThan(0);

    await r.update(el(v0, null));
    await frames(r, 1);
    const rest = frogRestPositions(v0);
    for (const c of FROG_COLORS) {
      const f = obj(r, `frog:${c}`);
      expect(f.position.toArray(), c).toEqual([...rest[c]]);
      expect(f.scale.toArray(), c).toEqual([1, 1, 1]);
      expect([f.rotation.x, f.rotation.z], c).toEqual([0, 0]);
    }
    const dice = r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith('die:'));
    expect(dice.length).toBeGreaterThan(0);
    for (const d of dice) {
      const g = d.instance as unknown as Obj;
      expect(g.scale.toArray()).toEqual([1, 1, 1]);
      expect(g.quaternion.toArray()).toEqual([0, 0, 0, 1]);
    }
    expect(bursts(r)).toHaveLength(0);
    const bobs = r.scene.findAll((o) => o.props.name === 'pad-bob');
    expect(bobs.length).toBeGreaterThan(0);
    for (const b of bobs) expect((b.instance as unknown as Obj).position.y).toBe(0);
    await r.unmount();
  });

  it('a sink bubbles and the wash-back sends a wave from the sunk pad', async () => {
    const { v0, pending } = scenarioBatch('crack-sink');
    const r = await ReactThreeTestRenderer.create(el(v0, pending));
    expect(await until(r, () => bursts(r, 'bubbles').length > 0)).toBeGreaterThan(0);
    expect(await until(r, () => bursts(r, 'wave').length > 0)).toBeGreaterThanOrEqual(0);
    const wave = bursts(r, 'wave')[0]!.instance as unknown as Obj;
    expect(wave.position.x).toBeCloseTo(padPosition(BOARDS.river, 'a2')[0]);
    await r.unmount();
  });

  it('celebrates by taking the camera to the Lotus, then hands it back', async () => {
    const { v0, pending } = scenarioBatch('reach-lotus');
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(el(v0, pending, done));
    expect(await until(r, () => bursts(r, 'confetti').length > 0)).toBeGreaterThan(0);
    expect(camera.set).toHaveBeenCalledWith(LOTUS_CAMERA);
    await until(r, () => done.mock.calls.length > 0);
    expect(done).toHaveBeenCalledTimes(1);
    expect(camera.set).toHaveBeenLastCalledWith(null);
    await r.unmount();
  });

  it('[RF1] a celebration cancelled mid-glide gives the camera back and drops the confetti', async () => {
    const { v0, pending } = scenarioBatch('reach-lotus');
    const r = await ReactThreeTestRenderer.create(el(v0, pending));
    await until(r, () => camera.set.mock.calls.some(([p]) => p === LOTUS_CAMERA));
    await frames(r, 20);
    expect(camera.set).toHaveBeenLastCalledWith(LOTUS_CAMERA);
    expect(bursts(r, 'confetti').length).toBeGreaterThan(0);
    await r.update(el(v0, null));
    await frames(r, 1);
    expect(camera.set).toHaveBeenLastCalledWith(null);
    expect(bursts(r)).toHaveLength(0);
    const green = obj(r, 'frog:green');
    expect(green.position.toArray()).toEqual([...frogRestPositions(v0)['green']]);
    expect(green.scale.toArray()).toEqual([1, 1, 1]);
    await r.unmount();
  });

  it('[RF4] under reduced motion the celebration keeps the camera and sparkles instead of confetti', async () => {
    // The scene tests run in node: give `useReducedMotion` a window whose media query says "reduce".
    vi.stubGlobal('window', {
      matchMedia: (q: string) =>
        ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    });
    const { v0, pending } = scenarioBatch('reach-lotus');
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(el(v0, null, done));
    await frames(r, 1);
    await r.update(el(v0, pending, done));
    let confetti = 0;
    let sparkle = 0;
    await until(r, () => {
      confetti += bursts(r, 'confetti').length;
      sparkle += bursts(r, 'sparkle').length;
      return done.mock.calls.length > 0;
    });
    expect(done).toHaveBeenCalledTimes(1);
    expect(sparkle).toBeGreaterThan(0);
    expect(confetti).toBe(0);
    expect(camera.set.mock.calls.filter(([p]) => p !== null)).toEqual([]);
    await r.unmount();
  });

  it('a reroll tumbles the dice and lands them exactly at rest on their new faces', async () => {
    const before = scenario({
      pads: { a1: ['green'] },
      dice: { green: 1 },
      // Green's die leaves two in the pool, which triggers the reroll.
      used: ['blue', 'yellow'],
      forcedRolls: [0, 2, 4, 3, 1],
    });
    const res = applyMove(lilyLeap, before, before.ctx.currentPlayer, {
      move: 'takeDie',
      payload: { color: 'green', path: ['a2'] },
    });
    if (!res.ok) throw new Error(res.error);
    const batch = { events: res.events, next: res.state as GameState<LilyLeapG> };
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(el(before, batch, done));
    let turned = false;
    await until(r, () => {
      const red = r.scene.findAll((o) => o.props.name === 'die:red');
      if (red.length > 0 && Math.abs((red[0]!.instance as unknown as Obj).quaternion.toArray()[3]! - 1) > 1e-3) turned = true;
      return done.mock.calls.length > 0;
    });
    expect(turned).toBe(true);
    FROG_COLORS.forEach((c, i) => {
      const g = obj(r, `die:${c}`);
      expect(g.quaternion.toArray(), c).toEqual([0, 0, 0, 1]);
      expect(g.position.toArray(), c).toEqual([...poolSlot(i, FROG_COLORS.length)]);
    });
    await r.unmount();
  });
});

describe('LilyLeapScene on the sakura map', () => {
  const start = () => createMatch<LilyLeapG>(lilyLeap, { players: ['p1', 'p2'], seed: 4, map: 'sakura' });
  const named = (r: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>, name: string) =>
    r.scene.findAll((o) => o.props.name === name);

  it('lays out the sakura pads and raises the torii; the river map has neither', async () => {
    const s = start();
    const sakura = await ReactThreeTestRenderer.create(
      <LilyLeapScene view={spectate(s)} pending={null} canAct={false} onMove={() => {}} onAnimationsDone={() => {}} />,
    );
    // One bobbing pad per node but the bank (the dock).
    expect(named(sakura, 'pad-bob')).toHaveLength(Object.keys(BOARDS.sakura.nodes).length - 1);
    expect(named(sakura, 'torii')).toHaveLength(1);
    await sakura.unmount();

    const river = await ReactThreeTestRenderer.create(
      <LilyLeapScene view={spectate(firstHop().v0)} pending={null} canAct={false} onMove={() => {}} onAnimationsDone={() => {}} />,
    );
    expect(named(river, 'pad-bob')).toHaveLength(Object.keys(BOARDS.river.nodes).length - 1);
    expect(named(river, 'torii')).toHaveLength(0);
    await river.unmount();
  });

  it('hops onto a sakura pad and splashes there', async () => {
    const s = start();
    const move = enumerateLegal(lilyLeap, s, s.ctx.currentPlayer).find((m) => (m.payload as { path: string[] }).path.length > 0)!;
    const dest = (move.payload as { path: string[] }).path.at(-1)!;
    const res = applyMove(lilyLeap, s, s.ctx.currentPlayer, move);
    if (!res.ok) throw new Error(res.error);
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <LilyLeapScene
        view={spectate(s)}
        pending={{ events: res.events, next: spectate(res.state) }}
        canAct={false}
        onMove={() => {}}
        onAnimationsDone={done}
      />,
    );
    const splash = () => r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith('burst:splash'));
    for (let i = 0; i < 200 && splash().length === 0; i++) await act(() => r.advanceFrames(1, 1 / 60));
    const at = splash()[0]!.instance as unknown as { position: { x: number; z: number } };
    const [x, , z] = padPosition(BOARDS.sakura, dest);
    expect(at.position.x).toBeCloseTo(x);
    expect(at.position.z).toBeCloseTo(z);
    await r.unmount();
  });
});
