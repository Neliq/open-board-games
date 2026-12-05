import ReactThreeTestRenderer from '@react-three/test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';

const composer = vi.hoisted(() => ({ fn: vi.fn(), fail: false }));

vi.mock('@react-three/fiber', async (orig) => ({
  ...(await orig<typeof import('@react-three/fiber')>()),
  // The test renderer supplies the root; the Canvas wrapper only needs to pass children through.
  Canvas: ({ children }: { children: unknown }) => children,
}));
vi.mock('@react-three/drei', async (orig) => ({
  ...(await orig<typeof import('@react-three/drei')>()),
  // No DOM in the test renderer for the controls to attach to.
  OrbitControls: () => null,
}));
vi.mock('@react-three/postprocessing', () => ({
  EffectComposer: (p: { children?: unknown }) => {
    composer.fn();
    if (composer.fail) throw new Error('composer failed');
    return <group name="composer">{p.children as never}</group>;
  },
  Bloom: () => null,
  Vignette: () => null,
  DepthOfField: () => null,
  ToneMapping: () => null,
}));

import { TableCanvas } from './TableCanvas';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P = { position: [0, 10, 10] as [number, number, number], target: [0, 0, 0] as [number, number, number] };

afterEach(() => {
  composer.fn.mockReset();
  composer.fail = false;
});

describe('TableCanvas post-processing', () => {
  it('mounts the effect composer on high', async () => {
    const r = await ReactThreeTestRenderer.create(
      <TableCanvas camera={P} quality="high">
        <mesh name="child" />
      </TableCanvas>,
    );
    expect(composer.fn).toHaveBeenCalled();
    await r.unmount();
  });

  it('does not mount it on lite', async () => {
    const r = await ReactThreeTestRenderer.create(
      <TableCanvas camera={P} quality="lite">
        <mesh name="child" />
      </TableCanvas>,
    );
    expect(composer.fn).not.toHaveBeenCalled();
    await r.unmount();
  });

  it('reports a failing composer once and still renders the scene', async () => {
    composer.fail = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onEffectsFailed = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <TableCanvas camera={P} quality="high" onEffectsFailed={onEffectsFailed}>
        <mesh name="child" />
      </TableCanvas>,
    );
    expect(onEffectsFailed).toHaveBeenCalledTimes(1);
    expect(r.scene.findAll((o) => o.instance.name === 'child')).toHaveLength(1);
    await r.unmount();
    err.mockRestore();
  });
});
