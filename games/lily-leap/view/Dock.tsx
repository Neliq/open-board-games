import { useMemo } from 'react';
import { BoxGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, RingGeometry } from 'three';
import { DOCK } from './island';

const PLANKS = 6;
const WOOD = { light: '#b98552', dark: '#a7743f', post: '#7a5133', beam: '#8a5e3b' } as const;
const GLOW = '#ffd54a';

const w = (DOCK.x1 - DOCK.x0) / PLANKS;
const len = DOCK.z1 - DOCK.z0;

// Built once and shared by every Dock (a rulebook page may hold many canvases).
const plankGeo = new BoxGeometry(w - 0.04, 0.12, len);
const postGeo = new CylinderGeometry(0.09, 0.09, 0.9, 6);
const beamGeo = new BoxGeometry(DOCK.x1 - DOCK.x0 - 0.1, 0.08, 0.12);
const ringGeo = new RingGeometry(0.86, 1, 48);

const wood = (color: string, lit: boolean) =>
  new MeshStandardMaterial({
    color,
    roughness: 0.85,
    flatShading: true,
    emissive: lit ? GLOW : '#000000',
    emissiveIntensity: lit ? 0.3 : 0,
  });
const MATERIALS = {
  plain: { light: wood(WOOD.light, false), dark: wood(WOOD.dark, false) },
  lit: { light: wood(WOOD.light, true), dark: wood(WOOD.dark, true) },
  post: new MeshStandardMaterial({ color: WOOD.post, roughness: 0.9, flatShading: true }),
  beam: new MeshStandardMaterial({ color: WOOD.beam, roughness: 0.9, flatShading: true }),
  ring: new MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.9, toneMapped: false }),
};

/**
 * The plank dock the bank frogs stand on, in table coordinates (it is the bank's pick target, so
 * mount it at the table origin). `highlighted` lights the deck and rings it.
 */
export function Dock(p: { highlighted: boolean }) {
  const mats = p.highlighted ? MATERIALS.lit : MATERIALS.plain;
  const planks = useMemo(
    () => Array.from({ length: PLANKS }, (_, i) => ({ i, x: DOCK.x0 + w * (i + 0.5) })),
    [],
  );
  const posts = useMemo(
    () =>
      [DOCK.x0 + 0.15, DOCK.x1 - 0.15].flatMap((x) => [DOCK.z0 + 0.15, DOCK.z1 - 0.15].map((z) => ({ x, z }))),
    [],
  );
  return (
    <group name="dock-deck">
      {planks.map(({ i, x }) => (
        <mesh
          key={i}
          geometry={plankGeo}
          material={i % 2 ? mats.light : mats.dark}
          position={[x, DOCK.top - 0.06, 0]}
          castShadow
          receiveShadow
        />
      ))}
      {[DOCK.z0 + 0.45, DOCK.z1 - 0.45].map((z) => (
        <mesh
          key={z}
          geometry={beamGeo}
          material={MATERIALS.beam}
          position={[(DOCK.x0 + DOCK.x1) / 2, DOCK.top - 0.16, z]}
          castShadow
        />
      ))}
      {posts.map(({ x, z }) => (
        <mesh
          key={`${x}:${z}`}
          geometry={postGeo}
          material={MATERIALS.post}
          position={[x, DOCK.top - 0.35, z]}
          castShadow
        />
      ))}
      {p.highlighted && (
        <mesh
          name="dock-glow"
          geometry={ringGeo}
          material={MATERIALS.ring}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[(DOCK.x0 + DOCK.x1) / 2, DOCK.top + 0.03, 0]}
          scale={[(DOCK.x1 - DOCK.x0) / 2 - 0.05, len / 2 - 0.05, 1]}
        />
      )}
    </group>
  );
}
