import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { Die } from './view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Die', () => {
  it('renders a cube and picks on click', async () => {
    const onPick = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <Die faces={[1, 2, 3, 4, 5, -1]} faceIndex={2} color="#3a7" position={[0, 1, 0]} onPick={onPick} />,
    );
    expect(r.scene.findAll((o) => o.type === 'Mesh').length).toBe(1);
    await r.fireEvent(r.scene.children[0]!.children[0]!, 'click');
    expect(onPick).toHaveBeenCalledTimes(1);
    await r.unmount();
  });
});
