import type { FrogColor } from '../src';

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

/**
 * Procedural low-poly frog, about 0.55 tall, origin at its feet, facing +x.
 * A squat ellipsoid body, a head, bulging eyes on top and folded hind legs.
 */
export function Frog(p: { color: FrogColor; highlighted?: boolean }) {
  const { color, highlighted = false } = p;
  const skin = (
    <meshStandardMaterial
      color={FROG_HEX[color]}
      roughness={0.55}
      flatShading
      emissive={highlighted ? HIGHLIGHT : '#000000'}
      emissiveIntensity={highlighted ? 0.35 : 0}
    />
  );
  return (
    <group>
      {/* body */}
      <mesh position={[-0.02, 0.19, 0]} scale={[1.2, 0.72, 1]} castShadow>
        <sphereGeometry args={[0.26, 10, 7]} />
        {skin}
      </mesh>
      {/* head */}
      <mesh position={[0.2, 0.3, 0]} scale={[1, 0.8, 1.1]} castShadow>
        <sphereGeometry args={[0.17, 10, 7]} />
        {skin}
      </mesh>
      {/* folded hind legs */}
      {[-1, 1].map((side) => (
        <mesh key={`leg${side}`} position={[-0.14, 0.1, side * 0.22]} scale={[1.5, 0.6, 0.75]} castShadow>
          <sphereGeometry args={[0.12, 8, 6]} />
          {skin}
        </mesh>
      ))}
      {/* front feet */}
      {[-1, 1].map((side) => (
        <mesh key={`foot${side}`} position={[0.24, 0.04, side * 0.15]} scale={[1.3, 0.5, 1]}>
          <sphereGeometry args={[0.06, 6, 4]} />
          {skin}
        </mesh>
      ))}
      {/* eyes */}
      {[-1, 1].map((side) => (
        <group key={`eye${side}`} position={[0.24, 0.42, side * 0.1]}>
          <mesh>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color="#fbfbf4" roughness={0.3} />
          </mesh>
          <mesh position={[0.045, 0.01, 0]}>
            <sphereGeometry args={[0.035, 8, 6]} />
            <meshStandardMaterial color="#1d1d24" roughness={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
