import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { createScenarioMatch, runScript, type GameState } from '@obg/engine';
import { lilyLeap, type LilyLeapG } from '../../src';
import { lilyLeapScenarios } from '../../src/scenarios';
import { AnimationClockProvider, QualityProvider } from '@obg/renderer';
import { LilyLeapScene } from '../LilyLeapTable';
import { frogRestPositions } from '../layout';
import { selectDie } from '../selection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const spectate = (s: GameState<LilyLeapG>) => lilyLeap.playerView!(s, 'spectator');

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
