import ReactThreeTestRenderer from '@react-three/test-renderer';
import type { ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { AnimationClockProvider } from './AnimationClock';
import { QualityProvider } from './Quality';
import { WaterMaterial } from './WaterMaterial';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const water = (r: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>) =>
  (r.scene.find((o) => o.type === 'Mesh').instance as unknown as { material: ShaderMaterial }).material;

const Plane = (p: { simple?: boolean }) => (
  <QualityProvider value={p.simple ? 'lite' : 'high'}>
    <mesh>
      <planeGeometry />
      <WaterMaterial color="#2fb7b0" glow="#7ff5e8" foam="#ffffff" />
    </mesh>
  </QualityProvider>
);

describe('WaterMaterial', () => {
  it('mounts and advances uTime over frames', async () => {
    const r = await ReactThreeTestRenderer.create(<Plane />);
    const m = water(r);
    expect(m.type).toBe('ShaderMaterial');
    expect(m.uniforms['uTime']!.value).toBe(0);
    await r.advanceFrames(10, 0.1);
    expect(m.uniforms['uTime']!.value).toBeGreaterThan(0.5);
    await r.unmount();
  });

  it('keeps uTime at 0 under a paused clock', async () => {
    const r = await ReactThreeTestRenderer.create(
      <AnimationClockProvider value={{ paused: true, timeScale: 1 }}>
        <Plane />
      </AnimationClockProvider>,
    );
    await r.advanceFrames(10, 0.1);
    expect(water(r).uniforms['uTime']!.value).toBe(0);
    await r.unmount();
  });

  it('uses the simple variant on lite tiers', async () => {
    const hi = await ReactThreeTestRenderer.create(<Plane />);
    const lo = await ReactThreeTestRenderer.create(<Plane simple />);
    expect(water(lo).fragmentShader.length).toBeLessThan(water(hi).fragmentShader.length);
    await hi.unmount();
    await lo.unmount();
  });
});
