'use client';

import { PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { PerspectiveCamera as ThreePerspectiveCamera } from 'three';
import { CameraRig } from './CameraRig';
import { fitWidth as fit, presetValues, type CameraPreset } from './camera';
import { CameraOverrideProvider } from './CameraOverride';
import { useQuality } from './Quality';
import { qualityProfile } from './quality';

export const FOV = 40;

/** Fixed camera with no controls, placed (and oriented) at the fitted preset. For `<View>` diagrams. */
function FixedCamera({ preset, fitWidth }: { preset: CameraPreset; fitWidth?: number }) {
  const aspect = useThree((s) => (s.size.height > 0 ? s.size.width / s.size.height : 1));
  const ref = useRef<ThreePerspectiveCamera>(null);
  const fitted = fitWidth === undefined ? preset : fit(preset, fitWidth, aspect, FOV);
  const [px, py, pz, tx, ty, tz] = presetValues(fitted);
  useLayoutEffect(() => {
    const cam = ref.current;
    if (!cam) return;
    cam.position.set(px, py, pz);
    cam.lookAt(tx, ty, tz);
    cam.updateMatrixWorld();
  }, [px, py, pz, tx, ty, tz]);
  return <PerspectiveCamera ref={ref} makeDefault fov={FOV} near={0.1} far={200} position={[px, py, pz]} />;
}

export interface TableLighting {
  key: string;
  sky: string;
  ground: string;
}

const DEFAULT_LIGHTING: TableLighting = { key: '#ffffff', sky: '#cfe8ff', ground: '#3a2f24' };

/** Lights, ground and camera for the table; mounts inside a `Canvas` or a drei `<View>`. */
export function TableStage(p: {
  camera: CameraPreset;
  fitWidth?: number;
  controls?: boolean;
  /** Scene background colour. */
  background?: string;
  /** Render the default ground plane (default true). */
  ground?: boolean;
  lighting?: TableLighting;
  children: ReactNode;
}) {
  const { controls = true, ground = true, background = '#1b2430', lighting = DEFAULT_LIGHTING } = p;
  const shadowMap = qualityProfile(useQuality()).shadowMap;
  const fw = p.fitWidth !== undefined ? { fitWidth: p.fitWidth } : {};
  return (
    <CameraOverrideProvider>
      <color attach="background" args={[background]} />
      <ambientLight intensity={0.5} />
      <hemisphereLight args={[lighting.sky, lighting.ground, 0.6]} />
      <directionalLight
        key={shadowMap}
        color={lighting.key}
        position={[8, 14, 6]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={50}
      />
      {ground ? (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
          <planeGeometry args={[120, 120]} />
          <meshStandardMaterial color="#2c3a2f" roughness={1} />
        </mesh>
      ) : null}
      {controls ? <CameraRig preset={p.camera} fov={FOV} {...fw} /> : <FixedCamera preset={p.camera} {...fw} />}
      {p.children}
    </CameraOverrideProvider>
  );
}
