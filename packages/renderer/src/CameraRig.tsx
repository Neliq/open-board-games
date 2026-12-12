'use client';

import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { ease } from './animation/tween';
import { useActiveCameraOverride } from './CameraOverride';
import { cameraMoveKind, fitWidth as fit, maxOrbitDistance, presetValues, type AppliedCamera, type CameraPreset } from './camera';

const MOVE_SECONDS = 0.9;

interface Move {
  t: number;
  fromPos: Vector3;
  fromTarget: Vector3;
  toPos: Vector3;
  toTarget: Vector3;
}

/**
 * Orbit controls (drag rotates, wheel zooms, right-drag or two fingers pan along the table) plus a move to `preset` whenever it changes: the first placement snaps, later
 * changes ease. With `fitWidth`, the preset is first pulled back so that width fits the viewport
 * (re-fitted when the canvas is resized, unless the user has orbited since the last base change).
 */
export function CameraRig({
  preset: tablePreset,
  fitWidth,
  fov = 40,
}: {
  preset: CameraPreset;
  fitWidth?: number;
  fov?: number;
}) {
  // While a scene holds a camera override the rig follows it; clearing it eases back to the table preset.
  const override = useActiveCameraOverride();
  const preset = override ?? tablePreset;
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => (s.size.height > 0 ? s.size.width / s.size.height : 1));
  const controls = useThree((s) => s.controls) as { target: Vector3; update(): void } | null;
  const move = useRef<Move | null>(null);
  const applied = useRef<AppliedCamera | null>(null);
  const userOrbited = useRef(false);
  // Primitive deps: an inline-built but equal preset must not restart the move.
  const [bx, by, bz, btx, bty, btz] = presetValues(preset);
  const [px, py, pz, tx, ty, tz] = presetValues(fitWidth === undefined || override ? preset : fit(preset, fitWidth, aspect, fov));

  useEffect(() => {
    const next: AppliedCamera = {
      base: { position: [bx, by, bz], target: [btx, bty, btz] },
      fitted: { position: [px, py, pz], target: [tx, ty, tz] },
    };
    const prev = applied.current;
    if (prev && presetValues(prev.base).some((v, i) => v !== presetValues(next.base)[i])) userOrbited.current = false;
    const kind = cameraMoveKind(prev, next, userOrbited.current);
    if (kind === 'none') return;
    if (kind === 'snap') {
      move.current = null;
      camera.position.set(px, py, pz);
      if (controls) {
        controls.target.set(tx, ty, tz);
        controls.update();
      } else {
        camera.lookAt(tx, ty, tz);
      }
      // Without controls yet the orientation is only approximate; keep `applied` unset so the
      // snap is redone against the controls once they exist.
      applied.current = controls ? next : null;
      return;
    }
    applied.current = next;
    move.current = {
      t: 0,
      fromPos: camera.position.clone(),
      fromTarget: controls ? controls.target.clone() : new Vector3(tx, ty, tz),
      toPos: new Vector3(px, py, pz),
      toTarget: new Vector3(tx, ty, tz),
    };
  }, [camera, controls, bx, by, bz, btx, bty, btz, px, py, pz, tx, ty, tz]);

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

  // Panning slides the view along the table; the leash keeps the table from being dragged off screen.
  const leash = Math.hypot(px - tx, py - ty, pz - tz) * 0.4;
  const home = new Vector3(tx, ty, tz);
  return (
    <OrbitControls
      makeDefault
      screenSpacePanning={false}
      minDistance={6}
      maxDistance={maxOrbitDistance({ position: [px, py, pz], target: [tx, ty, tz] })}
      maxPolarAngle={Math.PI / 2 - 0.05}
      onStart={() => {
        userOrbited.current = true;
      }}
      onChange={() => {
        if (!controls || move.current) return;
        const off = controls.target.clone().sub(home);
        if (off.length() <= leash) return;
        // Pull the camera back with the target so the clamp does not turn into a rotation.
        const back = off.clone().setLength(off.length() - leash);
        controls.target.sub(back);
        camera.position.sub(back);
      }}
    />
  );
}
