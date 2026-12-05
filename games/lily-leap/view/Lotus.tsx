import { useContext, useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, MeshBasicMaterial, type Mesh } from 'three';
import { useClockedFrame } from '@obg/renderer';
import { PadBody, flowerMaterial, type PadHighlight } from './PadBody';
import { PAD_SURFACE, lotusPetalGeometry } from './flora';
import { PadImpactContext } from './padImpact';

const centreGeo = new CylinderGeometry(0.34, 0.36, 0.03, 12);
// Brighter than white-ish gold on purpose: values above 1 pass the bloom threshold, so the middle glows.
const centreMat = new MeshBasicMaterial({ color: new Color(1.7, 1.25, 0.35), toneMapped: false });
const haloGeo = (() => {
  const g = new CircleGeometry(1, 24);
  g.rotateX(-Math.PI / 2);
  return g;
})();

/**
 * The Golden Lotus: a larger stone and pad, open layered petals round the edge and a glowing
 * golden middle where the frogs stand. While a celebration runs it blooms brighter: a golden
 * halo swells over the pad (it follows the scene's `PadImpacts.lotusGlow`).
 */
export function Lotus(p: { highlight?: PadHighlight }) {
  const impacts = useContext(PadImpactContext);
  const halo = useRef<Mesh>(null);
  // One material per Lotus: its opacity is animated, and rulebook canvases have Lotuses of their own.
  const haloMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color(1.6, 1.15, 0.4),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => haloMat.dispose(), [haloMat]);
  useClockedFrame(() => {
    const m = halo.current;
    if (!m) return;
    const k = impacts?.lotusGlow ?? 0;
    m.visible = k > 0;
    (m.material as MeshBasicMaterial).opacity = 0.55 * k;
    m.scale.setScalar(0.6 + 0.6 * k);
  });
  return (
    <group name="lotus">
      <PadBody seed="lotus" highlight={p.highlight} scale={1.08}>
        <mesh
          geometry={lotusPetalGeometry()}
          material={flowerMaterial()}
          position={[0, PAD_SURFACE, 0]}
          castShadow
        />
        <mesh name="lotus-centre" geometry={centreGeo} material={centreMat} position={[0, PAD_SURFACE + 0.012, 0]} />
        <mesh
          ref={halo}
          name="lotus-halo"
          geometry={haloGeo}
          material={haloMat}
          position={[0, PAD_SURFACE + 0.03, 0]}
          visible={false}
          renderOrder={4}
        />
      </PadBody>
    </group>
  );
}
