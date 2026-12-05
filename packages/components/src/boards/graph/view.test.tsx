import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { HexBoard, type PadProps } from './view';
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

  it('renders a custom Pad once per unsunk node and marks cracked nodes', async () => {
    const seen: PadProps[] = [];
    const Stub = (p: PadProps) => {
      seen.push(p);
      return <mesh name={`stub:${p.node.id}`} />;
    };
    const r = await ReactThreeTestRenderer.create(
      <HexBoard
        board={board}
        size={1}
        sunk={new Set(['c'])}
        tagColors={{ cracked: '#123456' }}
        highlight={new Map([['d', 'branch']])}
        Pad={Stub}
      />,
    );
    const last = new Map(seen.map((p) => [p.node.id, p]));
    expect([...last.keys()].sort()).toEqual(['a', 'b', 'd', 'e']);
    expect(r.scene.findAll((o) => o.type === 'Mesh' && o.props.name?.startsWith('stub:')).length).toBe(4);
    expect([...last.values()].filter((p) => p.cracked).map((p) => p.node.id)).toEqual(['b']);
    expect(last.get('d')?.highlight).toBe('branch');
    expect(last.get('a')?.highlight).toBeUndefined();
    expect(last.get('b')?.tagColor).toBe('#123456');
    expect(last.get('a')?.size).toBe(1);
    // The default cylinders are gone.
    expect(r.scene.findAll(isPad).length).toBe(0);
    await r.unmount();
  });
});
