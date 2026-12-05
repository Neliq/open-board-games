'use client';

import { Canvas } from '@react-three/fiber';
import type { ReactNode } from 'react';
import type { CameraPreset } from './camera';
import { FOV, TableStage } from './TableStage';

/**
 * `fitWidth` (world units): pull the camera back on narrow viewports so that width stays in view.
 */
export function TableCanvas(p: { children: ReactNode; camera: CameraPreset; fitWidth?: number; className?: string }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      className={p.className}
      camera={{ position: [...p.camera.position], fov: FOV, near: 0.1, far: 200 }}
    >
      <TableStage camera={p.camera} {...(p.fitWidth !== undefined ? { fitWidth: p.fitWidth } : {})}>
        {p.children}
      </TableStage>
    </Canvas>
  );
}
