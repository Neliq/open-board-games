import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { Pickable } from './Pickable';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickPickable(enabled: boolean) {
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
  await renderer.fireEvent(group, 'click');
  await renderer.unmount();
  return onPick;
}

describe('Pickable', () => {
  it('fires onPick on click when enabled', async () => {
    expect(await clickPickable(true)).toHaveBeenCalledTimes(1);
  });
  it('does not fire when disabled', async () => {
    expect(await clickPickable(false)).not.toHaveBeenCalled();
  });
});
