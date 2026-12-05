import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { applyMove, createMatch, type GameState, type MoveRequest } from '@obg/engine';
import type { GameViewProps } from '@obg/renderer';
import { lilyLeap, type LilyLeapG } from '../../src';
import { LilyLeapScene } from '../LilyLeapTable';
import { frogRestPositions } from '../layout';
import type { Selection } from '../selection';
import { scenario } from './fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Omit<GameViewProps<LilyLeapG>, 'onMove' | 'onAnimationsDone'> & {
  onMove?: (r: MoveRequest) => void;
  onAnimationsDone?: () => void;
};

function Harness(p: Props) {
  const [sel, setSel] = useState<Selection>({ kind: 'idle' });
  return (
    <LilyLeapScene
      view={p.view}
      pending={p.pending}
      canAct={p.canAct}
      onMove={p.onMove ?? (() => {})}
      onAnimationsDone={p.onAnimationsDone ?? (() => {})}
      sel={sel}
      onSelect={setSel}
    />
  );
}

type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;
type Node = Renderer['scene'];

const named = (r: Renderer, prefix: string): Node[] =>
  r.scene.findAll((o) => typeof o.props.name === 'string' && (o.props.name as string).startsWith(prefix));

const byName = (r: Renderer, name: string): Node => r.scene.find((o) => o.props.name === name);

/** Pads (and frogs) light up through emissive materials when highlighted. */
const glowing = (r: Renderer): number =>
  r.scene.findAll((o) => {
    if (o.type !== 'Mesh') return false;
    const m = (o.instance as unknown as { material: { emissive?: { getHex(): number }; emissiveIntensity?: number } }).material;
    return (m.emissiveIntensity ?? 0) > 0 && (m.emissive?.getHex() ?? 0) !== 0;
  }).length;

/** The die's Pickable group (Die > Pickable). */
async function clickDie(r: Renderer, color: string) {
  await r.fireEvent(byName(r, `die:${color}`).children[0]!.children[0]!, 'click');
}

describe('LilyLeapScene', () => {
  it('renders 5 frog groups and 5 dice for a fresh match', async () => {
    const view = lilyLeap.playerView!(createMatch<LilyLeapG>(lilyLeap, { players: ['p1', 'p2'], seed: 1 }), 'spectator');
    const r = await ReactThreeTestRenderer.create(<Harness view={view} pending={null} canAct />);
    expect(named(r, 'frog:')).toHaveLength(5);
    expect(named(r, 'die:')).toHaveLength(5);
    await r.unmount();
  });

  it('highlights destinations after clicking a die when it can act', async () => {
    const view = scenario({ dice: { green: 2 } });
    const r = await ReactThreeTestRenderer.create(<Harness view={view} pending={null} canAct />);
    expect(glowing(r)).toBe(0);
    await clickDie(r, 'green');
    expect(glowing(r)).toBeGreaterThan(0);
    await r.unmount();
  });

  it('[RF1] with canAct=false clicking a die changes no highlight', async () => {
    const view = scenario({ dice: { green: 2 } });
    const r = await ReactThreeTestRenderer.create(<Harness view={view} pending={null} canAct={false} />);
    await clickDie(r, 'green');
    expect(glowing(r)).toBe(0);
    await r.unmount();
  });

  it('[RF1] animates a pending move, ignores input meanwhile and calls onAnimationsDone once', async () => {
    const before = scenario({ pads: { a3: ['blue'] }, dice: { green: 3 } });
    const res = applyMove(lilyLeap, before, before.ctx.currentPlayer, {
      move: 'takeDie',
      payload: { color: 'green', path: ['a1', 'a2', 'a3'] },
    });
    if (!res.ok) throw new Error(res.error);
    const pending = { events: res.events, next: res.state as GameState<LilyLeapG> };
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <Harness view={before} pending={pending} canAct onAnimationsDone={done} />,
    );
    await clickDie(r, 'red');
    expect(glowing(r)).toBe(0);
    expect(done).not.toHaveBeenCalled();

    await r.advanceFrames(240, 1 / 60);
    expect(done).toHaveBeenCalledTimes(1);
    const green = byName(r, 'frog:green').instance as unknown as { position: { x: number; y: number; z: number } };
    const target = frogRestPositions(res.state)['green'];
    expect(green.position.x).toBeCloseTo(target[0]);
    expect(green.position.y).toBeCloseTo(target[1]);
    expect(green.position.z).toBeCloseTo(target[2]);

    await r.advanceFrames(60, 1 / 60);
    expect(done).toHaveBeenCalledTimes(1);
    await r.unmount();
  });

  it('a frog put back on the bank (e.g. a restart) faces forward again, whatever its last hop turned it to', async () => {
    const before = scenario({ pads: { a3: ['green'] }, dice: { green: 1 } });
    const res = applyMove(lilyLeap, before, before.ctx.currentPlayer, {
      move: 'takeDie',
      payload: { color: 'green', path: ['y1'] },
    });
    if (!res.ok) throw new Error(res.error);
    const after = res.state as GameState<LilyLeapG>;
    const pending = { events: res.events, next: after };
    const el = (view: GameState<LilyLeapG>, p: typeof pending | null) => <Harness view={view} pending={p} canAct />;
    const r = await ReactThreeTestRenderer.create(el(before, pending));
    await r.advanceFrames(240, 1 / 60);
    await r.update(el(after, null));
    const green = byName(r, 'frog:green').instance as unknown as { rotation: { y: number } };
    expect(Math.abs(green.rotation.y)).toBeGreaterThan(0.1);

    const fresh = lilyLeap.playerView!(createMatch<LilyLeapG>(lilyLeap, { players: ['p1', 'p2'], seed: 1 }), 'spectator');
    await r.update(el(fresh, null));
    expect(green.rotation.y).toBeCloseTo(0);
    await r.unmount();
  });

  it('a re-render with an equal but new view object does not restart or snap the animation', async () => {
    const before = scenario({ dice: { green: 3 } });
    const res = applyMove(lilyLeap, before, before.ctx.currentPlayer, {
      move: 'takeDie',
      payload: { color: 'green', path: ['a1', 'a2', 'a3'] },
    });
    if (!res.ok) throw new Error(res.error);
    const pending = { events: res.events, next: res.state as GameState<LilyLeapG> };
    const done = vi.fn();
    const el = (v: GameState<LilyLeapG>) => <Harness view={v} pending={pending} canAct onAnimationsDone={done} />;
    const r = await ReactThreeTestRenderer.create(el(before));
    const green = byName(r, 'frog:green').instance as unknown as { position: { x: number } };
    await r.advanceFrames(50, 1 / 60);
    const mid = green.position.x;
    expect(mid).toBeGreaterThan(frogRestPositions(before)['green'][0]);
    await r.update(el(structuredClone(before)));
    await r.advanceFrames(1, 1 / 60);
    expect(green.position.x).toBeGreaterThanOrEqual(mid);
    await r.advanceFrames(240, 1 / 60);
    expect(done).toHaveBeenCalledTimes(1);
    await r.unmount();
  });
});
