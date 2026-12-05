import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { ease } from './animation/tween';
import { fitWidth as fit, presetValues, type CameraPreset } from './camera';

const MOVE_SECONDS = 0.9;

interface Move {
  t: number;
  fromPos: Vector3;
  fromTarget: Vector3;
  toPos: Vector3;
  toTarget: Vector3;
}

/**
 * Orbit controls plus an eased move to `preset` whenever it changes. With `fitWidth`, the preset
 * is first pulled back so that width fits the viewport (re-fitted when the canvas is resized).
 */
export function CameraRig({ preset, fitWidth, fov = 40 }: { preset: CameraPreset; fitWidth?: number; fov?: number }) {
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => (s.size.height > 0 ? s.size.width / s.size.height : 1));
  const controls = useThree((s) => s.controls) as { target: Vector3; update(): void } | null;
  const move = useRef<Move | null>(null);
  // Primitive deps: an inline-built but equal preset must not restart the move.
  const [px, py, pz, tx, ty, tz] = presetValues(fitWidth === undefined ? preset : fit(preset, fitWidth, aspect, fov));

  useEffect(() => {
    move.current = {
      t: 0,
      fromPos: camera.position.clone(),
      fromTarget: controls ? controls.target.clone() : new Vector3(tx, ty, tz),
      toPos: new Vector3(px, py, pz),
      toTarget: new Vector3(tx, ty, tz),
    };
  }, [camera, controls, px, py, pz, tx, ty, tz]);

  useFrame((_, dt) => {
    const m = move.current;
    if (!m || !controls) return;
    m.t = Math.min(1, m.t + dt / MOVE_SECONDS);
    const k = ease.inOutCubic(m.t);
    camera.position.lerpVectors(m.fromPos, m.toPos, k);
    controls.target.lerpVectors(m.fromTarget, m.toTarget, k);
    controls.update();
    if (m.t >= 1) move.current = null;
  });

  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      minDistance={6}
      maxDistance={40}
      maxPolarAngle={Math.PI / 2 - 0.05}
    />
  );
}
