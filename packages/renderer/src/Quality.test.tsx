import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import { QualityProvider, useQuality } from './Quality';
import type { QualityTier } from './quality';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ report }: { report(t: QualityTier): void }) {
  report(useQuality());
  return null;
}

describe('useQuality', () => {
  it('defaults to high', async () => {
    const out: { tier?: QualityTier } = {};
    const report = (t: QualityTier) => {
      out.tier = t;
    };
    const r = await ReactThreeTestRenderer.create(<Probe report={report} />);
    expect(out.tier).toBe('high');
    await r.unmount();
  });
  it('reads the provider', async () => {
    const out: { tier?: QualityTier } = {};
    const report = (t: QualityTier) => {
      out.tier = t;
    };
    const r = await ReactThreeTestRenderer.create(
      <QualityProvider value="diagram">
        <Probe report={report} />
      </QualityProvider>,
    );
    expect(out.tier).toBe('diagram');
    await r.unmount();
  });
});
