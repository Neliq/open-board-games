import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { createScenarioMatch, runScript, type GameState } from '@obg/engine';
import { lilyLeap, type LilyLeapG } from '../../src';
import { lilyLeapScenarios } from '../../src/scenarios';
import { LilyLeapScene } from '../LilyLeapTable';
import { frogRestPositions } from '../layout';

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
