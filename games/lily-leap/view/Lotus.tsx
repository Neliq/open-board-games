import { Color, CylinderGeometry, MeshBasicMaterial } from 'three';
import { PadBody, flowerMaterial, type PadHighlight } from './PadBody';
import { PAD_SURFACE, lotusPetalGeometry } from './flora';

const centreGeo = new CylinderGeometry(0.34, 0.36, 0.03, 12);
// Brighter than white-ish gold on purpose: values above 1 pass the bloom threshold, so the middle glows.
const centreMat = new MeshBasicMaterial({ color: new Color(1.7, 1.25, 0.35), toneMapped: false });

/**
 * The Golden Lotus: a larger stone and pad, open layered petals round the edge and a glowing
 * golden middle where the frogs stand.
 */
export function Lotus(p: { highlight?: PadHighlight }) {
  return (
    <group name="lotus">
      <PadBody seed="lotus" highlight={p.highlight} scale={1.16}>
        <mesh
          geometry={lotusPetalGeometry()}
          material={flowerMaterial()}
          position={[0, PAD_SURFACE, 0]}
          castShadow
        />
        <mesh name="lotus-centre" geometry={centreGeo} material={centreMat} position={[0, PAD_SURFACE + 0.012, 0]} />
      </PadBody>
    </group>
  );
}
