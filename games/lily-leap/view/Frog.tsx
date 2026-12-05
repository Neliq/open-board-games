import { hashSeed, qualityProfile, useClockedFrame, useQuality, useReducedMotion } from '@obg/renderer';
import { useMemo, useRef } from 'react';
import { Color, type Group } from 'three';
import type { FrogColor } from '../src';
import { blinkAt, breath, puffAt } from './frogIdle';

/** Soft body colors per frog. */
export const FROG_HEX: Record<FrogColor, string> = {
  green: '#5cbf62',
  blue: '#4f8fe3',
  yellow: '#f2cb4c',
  red: '#e2584f',
  purple: '#9a6fd8',
};

/** Slightly deeper tones for dice faces, so the white numerals stay readable. */
export const DIE_HEX: Record<FrogColor, string> = {
  green: '#3f9d48',
  blue: '#356fc4',
  yellow: '#c99a17',
  red: '#c23f37',
  purple: '#7a4fbb',
};

const HIGHLIGHT = '#ffd54a';
const BELLY = '#f6f0c4';
const EYE_OPEN = 1.35;
const EYE_SHUT = -Math.PI / 2;
const TOE_Z = [-0.034, 0, 0.034] as const;
const SPOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-0.12, 0.355, 0.1, 0.05],
  [-0.02, 0.37, -0.09, 0.04],
  [-0.2, 0.32, -0.12, 0.035],
];

/**
 * Procedural frog, about 0.55 tall, origin at its feet, facing +x. A squat smooth body with a pale
 * belly and throat, a head with a mouth line, bulging glossy eyes with lids, folded hind legs and
 * toes on all four feet. It breathes, blinks and now and then puffs its throat; breathing scales
 * only the inner body group, never the outer group the scene positions and squashes.
 */
export function Frog(p: { color: FrogColor; highlighted?: boolean; idle?: boolean }) {
  const { color, highlighted = false, idle = true } = p;
  const seed = useMemo(() => hashSeed(color), [color]);
  const tier = useQuality();
  const reduced = useReducedMotion();
  // Reduced motion and the diagram tier keep the breathing and drop blink and throat puff.
  const full = idle && !reduced && qualityProfile(tier).ambient;
  const belly = useMemo(() => new Color(FROG_HEX[color]).lerp(new Color(BELLY), 0.7), [color]);
  const spot = useMemo(() => new Color(FROG_HEX[color]).multiplyScalar(0.72), [color]);

  const bodyRef = useRef<Group>(null);
  const puffRef = useRef<Group>(null);
  const lidRefs = useRef<Array<Group | null>>([]);

  useClockedFrame((time) => {
    if (!idle) return;
    bodyRef.current?.scale.set(1, breath(seed, time), 1);
    if (!full) return;
    const k = blinkAt(seed, time);
    for (const lid of lidRefs.current) if (lid) lid.rotation.z = EYE_OPEN + (EYE_SHUT - EYE_OPEN) * k;
    puffRef.current?.scale.setScalar(0.6 + 0.85 * puffAt(seed, time));
  });

  const skin = (
    <meshStandardMaterial
      color={FROG_HEX[color]}
      roughness={0.5}
      emissive={highlighted ? HIGHLIGHT : '#000000'}
      emissiveIntensity={highlighted ? 0.4 : 0}
    />
  );
  const pale = (
    <meshStandardMaterial
      color={belly}
      roughness={0.6}
      emissive={highlighted ? HIGHLIGHT : '#000000'}
      emissiveIntensity={highlighted ? 0.3 : 0}
    />
  );
  const toes = (x: number, y: number, z: number, r: number) =>
    TOE_Z.map((dz) => (
      <mesh key={dz} position={[x, y, z + dz]} scale={[1.3, 0.7, 1]}>
        <sphereGeometry args={[r, 8, 6]} />
        {skin}
      </mesh>
    ));

  return (
    <group>
      <group ref={bodyRef}>
        {/* body and pale belly */}
        <mesh position={[-0.02, 0.19, 0]} scale={[1.2, 0.72, 1]} castShadow>
          <sphereGeometry args={[0.26, 24, 16]} />
          {skin}
        </mesh>
        <mesh position={[0.1, 0.12, 0]} scale={[1.05, 0.55, 0.92]}>
          <sphereGeometry args={[0.22, 20, 12]} />
          {pale}
        </mesh>
        {/* back spots */}
        {SPOTS.map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} scale={[1.2, 0.35, 1]}>
            <sphereGeometry args={[r, 8, 6]} />
            <meshStandardMaterial color={spot} roughness={0.6} />
          </mesh>
        ))}
        {/* head, throat pouch, mouth, nostrils */}
        <mesh position={[0.2, 0.3, 0]} scale={[1, 0.8, 1.1]} castShadow>
          <sphereGeometry args={[0.17, 24, 16]} />
          {skin}
        </mesh>
        <group ref={puffRef} position={[0.25, 0.19, 0]} scale={0.6}>
          <mesh scale={[0.9, 0.8, 1]}>
            <sphereGeometry args={[0.085, 16, 10]} />
            {pale}
          </mesh>
        </group>
        <group position={[0.2, 0.275, 0]} rotation={[0, 0.7, 0]} scale={[1, 1, 1.1]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.168, 0.007, 6, 24, 1.4]} />
            <meshStandardMaterial color="#26342a" roughness={0.7} />
          </mesh>
        </group>
        {[-1, 1].map((side) => (
          <mesh key={`nostril${side}`} position={[0.362, 0.335, side * 0.045]}>
            <sphereGeometry args={[0.011, 6, 4]} />
            <meshStandardMaterial color="#26342a" roughness={0.7} />
          </mesh>
        ))}
        {/* folded hind legs: thigh, foot, toes */}
        {[-1, 1].map((side) => (
          <group key={`leg${side}`}>
            <mesh position={[-0.14, 0.1, side * 0.22]} scale={[1.5, 0.6, 0.75]} castShadow>
              <sphereGeometry args={[0.12, 14, 10]} />
              {skin}
            </mesh>
            <mesh position={[0.0, 0.035, side * 0.26]} scale={[1.9, 0.42, 0.85]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              {skin}
            </mesh>
            {toes(0.13, 0.025, side * 0.26, 0.018)}
          </group>
        ))}
        {/* front arms, feet, toes */}
        {[-1, 1].map((side) => (
          <group key={`arm${side}`}>
            <mesh position={[0.2, 0.13, side * 0.15]} rotation={[0, 0, -0.3]} scale={[0.6, 1.8, 0.6]}>
              <sphereGeometry args={[0.05, 10, 8]} />
              {skin}
            </mesh>
            <mesh position={[0.24, 0.04, side * 0.15]} scale={[1.3, 0.5, 1]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              {skin}
            </mesh>
            {toes(0.3, 0.025, side * 0.15, 0.017)}
          </group>
        ))}
        {/* eyes: glossy ball, pupil, highlight specks, lid */}
        {[-1, 1].map((side, i) => (
          <group key={`eye${side}`} position={[0.24, 0.42, side * 0.1]}>
            <mesh>
              <sphereGeometry args={[0.07, 16, 12]} />
              <meshStandardMaterial color="#fbfbf4" roughness={0.15} />
            </mesh>
            <mesh position={[0.052, 0.008, 0]} scale={[0.75, 1, 1]}>
              <sphereGeometry args={[0.036, 12, 8]} />
              <meshStandardMaterial color="#1d1d24" roughness={0.1} metalness={0.2} />
            </mesh>
            <mesh position={[0.074, 0.02, side * 0.012]}>
              <sphereGeometry args={[0.009, 6, 5]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.075, -0.004, -side * 0.015]}>
              <sphereGeometry args={[0.005, 6, 5]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <group
              ref={(g) => {
                lidRefs.current[i] = g;
              }}
              rotation={[0, 0, EYE_OPEN]}
            >
              <mesh>
                <sphereGeometry args={[0.084, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                {skin}
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
