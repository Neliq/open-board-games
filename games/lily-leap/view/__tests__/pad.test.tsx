import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import { AnimationClockProvider, QualityProvider, type QualityTier } from '@obg/renderer';
import { BOARDS } from '../../src';
import { LilyPad } from '../Pad';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const node = BOARDS.river.nodes['a2']!;
const pad = (tier: QualityTier, paused = false, id = 'a2') => (
  <QualityProvider value={tier}>
    <AnimationClockProvider value={{ paused, timeScale: 1 }}>
      <LilyPad node={BOARDS.river.nodes[id] ?? node} size={1} cracked={false} highlight={undefined} tagColor={undefined} />
    </AnimationClockProvider>
  </QualityProvider>
);
type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;
const leafNode = (r: Renderer) => r.scene.find((o) => o.props.name === 'pad-leaf');
const leaf = (r: Renderer) =>
  leafNode(r).instance as unknown as { position: { y: number }; rotation: { y: number } };

describe('LilyPad drift', () => {
  it('bobs and turns gently in the high tier, within the allowed range', async () => {
    const r = await ReactThreeTestRenderer.create(pad('high'));
    const g = leaf(r);
    const ys: number[] = [];
    for (let i = 0; i < 400; i++) {
      await r.advanceFrames(1, 1 / 20);
      ys.push(g.position.y);
      expect(Math.abs(g.position.y)).toBeLessThanOrEqual(0.03 + 1e-9);
      expect(Math.abs(g.rotation.y)).toBeLessThanOrEqual((2 * Math.PI) / 180 + 1e-9);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.01);
    await r.unmount();
  });

  it('does not drift in the diagram tier', async () => {
    const r = await ReactThreeTestRenderer.create(pad('diagram'));
    const g = leaf(r);
    await r.advanceFrames(120, 1 / 30);
    expect(g.position.y).toBe(0);
    expect(g.rotation.y).toBe(0);
    await r.unmount();
  });

  it('freezes while the clock is paused', async () => {
    const r = await ReactThreeTestRenderer.create(pad('high', true));
    const g = leaf(r);
    await r.advanceFrames(2, 1 / 30);
    const still = g.position.y;
    await r.advanceFrames(120, 1 / 30);
    expect(g.position.y).toBe(still);
    await r.update(pad('high', false));
    await r.advanceFrames(40, 1 / 30);
    const moved = g.position.y;
    expect(moved).not.toBe(still);
    await r.update(pad('high', true));
    await r.advanceFrames(60, 1 / 30);
    expect(g.position.y).toBe(moved);
    await r.unmount();
  });

  it('seeds the notch per pad: same id, same pose; different ids differ', async () => {
    const notch = async (id: string) => {
      const r = await ReactThreeTestRenderer.create(pad('diagram', false, id));
      const rot = (leafNode(r).children[0]!.instance as unknown as { rotation: { y: number } }).rotation.y;
      await r.unmount();
      return rot;
    };
    expect(await notch('a1')).toBe(await notch('a1'));
    expect(await notch('a1')).not.toBe(await notch('a2'));
  });
});

describe('LilyPad cracks', () => {
  it('draws crack segments and a chipped stone only for cracked pads', async () => {
    const count = async (cracked: boolean) => {
      const r = await ReactThreeTestRenderer.create(
        <LilyPad node={node} size={1} cracked={cracked} highlight={undefined} tagColor={undefined} />,
      );
      const n = r.scene.findAll((o) => o.type === 'Mesh').length;
      await r.unmount();
      return n;
    };
    expect(await count(true)).toBeGreaterThan((await count(false)) + 5);
  });
});

describe('Lotus and dock nodes', () => {
  it('renders the dock for the bank and the lotus for the goal', async () => {
    const dock = await ReactThreeTestRenderer.create(pad('diagram', false, BOARDS.river.start));
    expect(dock.scene.findAll((o) => o.props.name === 'dock-deck').length).toBe(1);
    await dock.unmount();
    const lotus = await ReactThreeTestRenderer.create(pad('diagram', false, BOARDS.river.goal));
    expect(lotus.scene.findAll((o) => o.props.name === 'lotus-centre').length).toBe(1);
    await lotus.unmount();
  });
});
