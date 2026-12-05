import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import type { DirectionalLight, HemisphereLight, Mesh } from 'three';
import { QualityProvider } from './Quality';
import { TableStage } from './TableStage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P = { position: [0, 10, 10] as [number, number, number], target: [0, 0, 0] as [number, number, number] };

const planes = (r: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>) =>
  r.scene.findAll((o) => o.type === 'Mesh' && (o.instance as Mesh).geometry.type === 'PlaneGeometry');

describe('TableStage', () => {
  it('keeps the ground and the default light colours by default', async () => {
    const r = await ReactThreeTestRenderer.create(<TableStage camera={P} controls={false}>{null}</TableStage>);
    expect(planes(r)).toHaveLength(1);
    const hemi = r.scene.findAll((o) => o.type === 'HemisphereLight')[0]!.instance as HemisphereLight;
    expect(hemi.color.getHexString()).toBe('cfe8ff');
    expect(hemi.groundColor.getHexString()).toBe('3a2f24');
    await r.unmount();
  });

  it('omits the ground and applies custom lighting', async () => {
    const r = await ReactThreeTestRenderer.create(
      <TableStage camera={P} controls={false} ground={false} lighting={{ key: '#ffeecc', sky: '#112233', ground: '#445566' }}>
        {null}
      </TableStage>,
    );
    expect(planes(r)).toHaveLength(0);
    const hemi = r.scene.findAll((o) => o.type === 'HemisphereLight')[0]!.instance as HemisphereLight;
    expect(hemi.color.getHexString()).toBe('112233');
    const key = r.scene.findAll((o) => o.type === 'DirectionalLight')[0]!.instance as DirectionalLight;
    expect(key.color.getHexString()).toBe('ffeecc');
    await r.unmount();
  });

  it('sizes the shadow map from the quality tier', async () => {
    const size = async (tier: 'high' | 'diagram') => {
      const r = await ReactThreeTestRenderer.create(
        <QualityProvider value={tier}>
          <TableStage camera={P} controls={false}>{null}</TableStage>
        </QualityProvider>,
      );
      const key = r.scene.findAll((o) => o.type === 'DirectionalLight')[0]!.instance as DirectionalLight;
      const w = key.shadow.mapSize.width;
      await r.unmount();
      return w;
    };
    expect(await size('high')).toBe(2048);
    expect(await size('diagram')).toBe(1024);
  });
});
