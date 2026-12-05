import { Canvas } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { CameraRig } from './CameraRig';
import type { CameraPreset } from './camera';

export function TableCanvas(p: { children: ReactNode; camera: CameraPreset; className?: string }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      className={p.className}
      camera={{ position: [...p.camera.position], fov: 40, near: 0.1, far: 200 }}
    >
      <color attach="background" args={['#1b2430']} />
      <ambientLight intensity={0.5} />
      <hemisphereLight args={['#cfe8ff', '#3a2f24', 0.6]} />
      <directionalLight
        position={[8, 14, 6]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={1}
        shadow-camera-far={50}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#2c3a2f" roughness={1} />
      </mesh>
      <CameraRig preset={p.camera} />
      {p.children}
    </Canvas>
  );
}
