'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Color, type ShaderMaterial } from 'three';
import { useQuality } from './Quality';
import { qualityProfile } from './quality';
import { useClockedFrame } from './useClockedFrame';

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec2 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const HEAD = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uGlow;
uniform vec3 uFoam;
uniform float uOpacity;
uniform float uEdgeFade;
varying vec2 vUv;
varying vec2 vWorld;
`;

const TAIL = /* glsl */ `
  float fade = 1.0 - uEdgeFade * smoothstep(0.3, 0.5, length(vUv - 0.5));
  gl_FragColor = vec4(c, uOpacity * fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Lite tiers: one slow ripple, no foam, no second octave. */
const FRAGMENT_SIMPLE = /* glsl */ `${HEAD}
void main() {
  float s = 0.5 + 0.5 * sin(vWorld.x * 0.8 + vWorld.y * 0.6 + uTime * 0.8);
  vec3 c = mix(uColor, uGlow, 0.3 + 0.35 * s) * (1.0 + 0.6 * s);
${TAIL}`;

/**
 * Two crossing wave layers drive a shimmer. The crests blend toward `uGlow` and are pushed past
 * 1.0 so the bloom threshold picks them up; the tallest crests sparkle with the foam colour.
 */
const FRAGMENT_FULL = /* glsl */ `${HEAD}
float waves(vec2 p, float t) {
  float a = sin(p.x * 1.7 + t * 0.9) * sin(p.y * 2.3 - t * 0.7);
  float b = sin((p.x + p.y) * 3.1 + t * 1.3) * 0.5;
  float c = sin(p.x * 5.3 - p.y * 4.1 + t * 1.9) * 0.25;
  return a + b + c;
}
void main() {
  float r = waves(vWorld, uTime);
  float shimmer = smoothstep(0.35, 1.5, r);
  float band = 0.5 + 0.5 * sin(vWorld.x * 0.45 + uTime * 0.5 + sin(vWorld.y * 0.7) * 1.4);
  vec3 c = mix(uColor, uGlow, 0.25 + 0.3 * band + 0.35 * shimmer) * (1.0 + 0.55 * shimmer + 0.25 * band);
  float sparkle = smoothstep(1.25, 1.6, r);
  c = mix(c, uFoam * 1.6, sparkle * 0.55);
${TAIL}`;

function setTime(material: ShaderMaterial | null, time: number): void {
  const u = material?.uniforms['uTime'];
  if (u) u.value = time;
}

/**
 * Stylised water for the diorama: animated shimmer, a glow band that bloom picks up and optional
 * radial edge fade (the sea). `uTime` follows the animation clock, so a paused clock freezes it.
 * Lite and diagram tiers use a cheaper fragment shader.
 */
export function WaterMaterial(p: {
  color: string;
  glow: string;
  foam?: string;
  opacity?: number;
  edgeFade?: boolean;
}) {
  const { color, glow, foam = '#ffffff', opacity = 1, edgeFade = false } = p;
  const simple = qualityProfile(useQuality()).simpleWater;
  const ref = useRef<ShaderMaterial>(null);
  // Initial values only; the effects below keep the uniforms in step with the props.
  const args = useMemo(
    () => [
      {
        vertexShader: VERTEX,
        fragmentShader: simple ? FRAGMENT_SIMPLE : FRAGMENT_FULL,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new Color() },
          uGlow: { value: new Color() },
          uFoam: { value: new Color() },
          uOpacity: { value: 1 },
          uEdgeFade: { value: 0 },
        },
      },
    ],
    [simple],
  );
  useEffect(() => {
    const u = ref.current?.uniforms;
    if (!u) return;
    (u['uColor']!.value as Color).set(color);
    (u['uGlow']!.value as Color).set(glow);
    (u['uFoam']!.value as Color).set(foam);
    u['uOpacity']!.value = opacity;
    u['uEdgeFade']!.value = edgeFade ? 1 : 0;
  }, [args, color, glow, foam, opacity, edgeFade]);
  useClockedFrame((time) => setTime(ref.current, time));
  return <shaderMaterial key={simple ? 'simple' : 'full'} ref={ref} args={args as never} />;
}
