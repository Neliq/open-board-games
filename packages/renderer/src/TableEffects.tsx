'use client';

import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useFrame } from '@react-three/fiber';
import { Component, useRef, type ReactNode } from 'react';
import type { Vector3 } from 'three';

class EffectsBoundary extends Component<{ onFailed?: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onFailed?.();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Depth of field focused on the orbit target, so the play area stays sharp wherever the camera is
 * (a fixed normalized focus distance blurs the whole table once the camera backs off).
 */
function FocusedDepthOfField() {
  const dof = useRef<{ target: Vector3 | null } | null>(null);
  useFrame(({ controls }) => {
    const focus = (controls as { target?: Vector3 } | null)?.target;
    if (focus) dof.current?.target?.copy(focus);
  });
  return <DepthOfField ref={dof as never} target={[0, 0, 0]} worldFocusRange={30} bokehScale={1.5} />;
}

/**
 * Bloom, vignette and a gentle depth of field. Renders nothing (and reports) if the composer fails.
 * The composer turns off the renderer's tone mapping, so ACES runs last here: high matches lite.
 */
export function TableEffects(p: { onEffectsFailed?: () => void }) {
  return (
    <EffectsBoundary {...(p.onEffectsFailed ? { onFailed: p.onEffectsFailed } : {})}>
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={0.6} mipmapBlur />
        <FocusedDepthOfField />
        <Vignette offset={0.3} darkness={0.55} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </EffectsBoundary>
  );
}
