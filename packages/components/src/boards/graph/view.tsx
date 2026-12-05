import { Pickable } from '@obg/renderer';
import type { GraphBoard, NodeId } from './logic';
import { hexToPixel } from './logic';

const HIGHLIGHT_COLORS = { destination: '#ffd54a', branch: '#4ad0ff', path: '#7dff8a' } as const;
const PAD_HEIGHT = 0.2;

export function HexBoard(p: {
  board: GraphBoard;
  size: number;
  sunk: ReadonlySet<NodeId>;
  tagColors?: Record<string, string>;
  highlight?: ReadonlyMap<NodeId, 'destination' | 'branch' | 'path'>;
  onPadClick?(n: NodeId): void;
}) {
  const { board, size, sunk, tagColors = {}, highlight, onPadClick } = p;
  return (
    <group>
      {Object.values(board.nodes)
        .filter((n) => !sunk.has(n.id))
        .map((n) => {
          const { x, z } = hexToPixel(n.hex, size);
          const kind = highlight?.get(n.id);
          const tagColor = n.tags.map((t) => tagColors[t]).find((c) => c !== undefined);
          const cracked = n.tags.includes('cracked');
          return (
            <group key={n.id} position={[x, 0, z]}>
              <Pickable enabled={kind !== undefined} highlighted={kind !== undefined} onPick={() => onPadClick?.(n.id)}>
                <mesh position={[0, PAD_HEIGHT / 2, 0]} receiveShadow>
                  <cylinderGeometry args={[size * 0.92, size * 0.92, PAD_HEIGHT, 6]} />
                  <meshStandardMaterial
                    color={tagColor ?? '#4f8f4a'}
                    emissive={kind ? HIGHLIGHT_COLORS[kind] : '#000000'}
                    emissiveIntensity={kind ? 0.6 : 0}
                  />
                </mesh>
                {cracked && (
                  <mesh position={[0, PAD_HEIGHT + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[size * 0.4, size * 0.55, 6]} />
                    <meshBasicMaterial color="#1f3d1c" />
                  </mesh>
                )}
              </Pickable>
            </group>
          );
        })}
    </group>
  );
}
