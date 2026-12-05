import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { PICK_MAX_DRAG_PX, Pickable } from './Pickable';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickPickable(enabled: boolean, data?: { delta: number }) {
  const onPick = vi.fn();
  const renderer = await ReactThreeTestRenderer.create(
    <Pickable enabled={enabled} onPick={onPick}>
      <mesh>
        <boxGeometry />
        <meshBasicMaterial />
      </mesh>
    </Pickable>,
  );
  const group = renderer.scene.children[0]!;
  await (data ? renderer.fireEvent(group, 'click', data) : renderer.fireEvent(group, 'click'));
  await renderer.unmount();
  return onPick;
}

describe('Pickable', () => {
  it('fires onPick on click when enabled', async () => {
    expect(await clickPickable(true)).toHaveBeenCalledTimes(1);
  });
  it('fires for a click that barely moved', async () => {
    expect(await clickPickable(true, { delta: PICK_MAX_DRAG_PX })).toHaveBeenCalledTimes(1);
  });
  it('ignores the click that ends a camera drag (pointer moved further than the threshold)', async () => {
    expect(PICK_MAX_DRAG_PX).toBeGreaterThan(0);
    expect(await clickPickable(true, { delta: PICK_MAX_DRAG_PX + 1 })).not.toHaveBeenCalled();
    expect(await clickPickable(true, { delta: 120 })).not.toHaveBeenCalled();
  });
  it('does not fire when disabled', async () => {
    expect(await clickPickable(false)).not.toHaveBeenCalled();
  });
});
