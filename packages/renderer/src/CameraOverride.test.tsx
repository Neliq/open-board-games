import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it } from 'vitest';
import type { CameraPreset } from './camera';
import { CameraOverrideProvider, useActiveCameraOverride, useCameraOverride } from './CameraOverride';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P: CameraPreset = { position: [1, 2, 3], target: [0, 0, 0] };

type Api = ReturnType<typeof useCameraOverride>;

function Probe({ onRender }: { onRender(api: Api, active: CameraPreset | null): void }) {
  onRender(useCameraOverride(), useActiveCameraOverride());
  return null;
}

describe('CameraOverride', () => {
  it('keeps the api identity stable across set(preset) and set(null), while the active value follows', async () => {
    const apis: Api[] = [];
    let active: CameraPreset | null = null;
    const r = await ReactThreeTestRenderer.create(
      <CameraOverrideProvider>
        <Probe
          onRender={(api, a) => {
            apis.push(api);
            active = a;
          }}
        />
      </CameraOverrideProvider>,
    );
    const first = apis[0]!;
    expect(active).toBeNull();
    await ReactThreeTestRenderer.act(async () => first.set(P));
    expect(active).toBe(P);
    await ReactThreeTestRenderer.act(async () => first.set(null));
    expect(active).toBeNull();
    expect(apis.length).toBeGreaterThan(1);
    expect(apis.every((a) => a === first)).toBe(true);
    await r.unmount();
  });
});
