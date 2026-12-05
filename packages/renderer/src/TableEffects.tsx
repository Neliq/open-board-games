'use client';

import { Bloom, DepthOfField, EffectComposer, Vignette } from '@react-three/postprocessing';
import { Component, type ReactNode } from 'react';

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

/** Bloom, vignette and a gentle depth of field. Renders nothing (and reports) if the composer fails. */
export function TableEffects(p: { onEffectsFailed?: () => void }) {
  return (
    <EffectsBoundary {...(p.onEffectsFailed ? { onFailed: p.onEffectsFailed } : {})}>
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={0.6} mipmapBlur />
        <DepthOfField focusDistance={0.02} focalLength={0.05} bokehScale={1.5} />
        <Vignette offset={0.3} darkness={0.55} />
      </EffectComposer>
    </EffectsBoundary>
  );
}
