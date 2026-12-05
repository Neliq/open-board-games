import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { HexBoard } from './view';
import type { GraphBoard } from './logic';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const board: GraphBoard = {
  start: 'a',
  goal: 'e',
  nodes: {
    a: { id: 'a', hex: { q: 0, r: 0 }, next: ['b'], prev: [], tags: [] },
    b: { id: 'b', hex: { q: 1, r: 0 }, next: ['c', 'd'], prev: ['a'], tags: ['cracked'] },
    c: { id: 'c', hex: { q: 2, r: 0 }, next: ['e'], prev: ['b'], tags: [] },
    d: { id: 'd', hex: { q: 1, r: 1 }, next: ['e'], prev: ['b'], tags: [] },
    e: { id: 'e', hex: { q: 2, r: 1 }, next: [], prev: ['c', 'd'], tags: [] },
  },
};

const isPad = (o: { type: string; instance: unknown }) =>
  o.type === 'Mesh' && (o.instance as { geometry: { type: string } }).geometry.type === 'CylinderGeometry';

describe('HexBoard', () => {
  it('renders one pad per node, minus sunk ones', async () => {
    const full = await ReactThreeTestRenderer.create(<HexBoard board={board} size={1} sunk={new Set()} />);
    expect(full.scene.findAll(isPad).length).toBe(5);
    await full.unmount();
    const sunk = await ReactThreeTestRenderer.create(<HexBoard board={board} size={1} sunk={new Set(['c'])} />);
    expect(sunk.scene.findAll(isPad).length).toBe(4);
    await sunk.unmount();
  });

  it('only fires onPadClick for highlighted pads', async () => {
    const onPadClick = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <HexBoard board={board} size={1} sunk={new Set()} highlight={new Map([['c', 'destination']])} onPadClick={onPadClick} />,
    );
    const pads = r.scene.children[0]!.children;
    await r.fireEvent(pads[0]!.children[0]!, 'click');
    expect(onPadClick).not.toHaveBeenCalled();
    await r.fireEvent(pads[2]!.children[0]!, 'click');
    expect(onPadClick).toHaveBeenCalledWith('c');
    await r.unmount();
  });
});
