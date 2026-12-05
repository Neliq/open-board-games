'use client';

import { Canvas } from '@react-three/fiber';
import type { ReactNode } from 'react';
import type { CameraPreset } from './camera';
import { QualityProvider } from './Quality';
import { qualityProfile } from './quality';
import { TableEffects } from './TableEffects';
import { FOV, TableStage, type TableLighting } from './TableStage';

/**
 * `fitWidth` (world units): pull the camera back on narrow viewports so that width stays in view.
 * `quality` picks the tier for this canvas; post-processing mounts here (not in `TableStage`, which
 * also mounts inside drei Views where no composer can run).
 */
export function TableCanvas(p: {
  children: ReactNode;
  camera: CameraPreset;
  fitWidth?: number;
  className?: string;
  quality?: 'high' | 'lite';
  onEffectsFailed?: () => void;
  background?: string;
  ground?: boolean;
  lighting?: TableLighting;
}) {
  const quality = p.quality ?? 'high';
  const stage = {
    ...(p.fitWidth !== undefined ? { fitWidth: p.fitWidth } : {}),
    ...(p.background !== undefined ? { background: p.background } : {}),
    ...(p.ground !== undefined ? { ground: p.ground } : {}),
    ...(p.lighting !== undefined ? { lighting: p.lighting } : {}),
  };
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      className={p.className}
      camera={{ position: [...p.camera.position], fov: FOV, near: 0.1, far: 200 }}
    >
      <QualityProvider value={quality}>
        <TableStage camera={p.camera} {...stage}>
          {p.children}
        </TableStage>
        {qualityProfile(quality).post ? (
          <TableEffects {...(p.onEffectsFailed ? { onEffectsFailed: p.onEffectsFailed } : {})} />
        ) : null}
      </QualityProvider>
    </Canvas>
  );
}
