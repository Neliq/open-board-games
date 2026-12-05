import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { PICK_MAX_DRAG_PX, PICK_MAX_DRAG_PX_TOUCH, Pickable, pickMaxDrag } from './Pickable';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function clickPickable(enabled: boolean, data?: { delta: number; nativeEvent?: { pointerType: string } }) {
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
  it('picks the threshold per pointer type: mouse is tight, touch and pen are forgiving', () => {
    expect(PICK_MAX_DRAG_PX).toBe(4);
    expect(PICK_MAX_DRAG_PX_TOUCH).toBe(10);
    expect(pickMaxDrag('mouse')).toBe(PICK_MAX_DRAG_PX);
    expect(pickMaxDrag('touch')).toBe(PICK_MAX_DRAG_PX_TOUCH);
    expect(pickMaxDrag('pen')).toBe(PICK_MAX_DRAG_PX_TOUCH);
    expect(pickMaxDrag(undefined)).toBe(PICK_MAX_DRAG_PX);
  });
  it.each([
    ['mouse', PICK_MAX_DRAG_PX],
    ['touch', PICK_MAX_DRAG_PX_TOUCH],
    ['pen', PICK_MAX_DRAG_PX_TOUCH],
  ])('a %s click picks at its threshold and not one pixel beyond', async (pointerType, max) => {
    expect(await clickPickable(true, { delta: max, nativeEvent: { pointerType } })).toHaveBeenCalledTimes(1);
    expect(await clickPickable(true, { delta: max + 1, nativeEvent: { pointerType } })).not.toHaveBeenCalled();
  });
  it('does not fire when disabled', async () => {
    expect(await clickPickable(false)).not.toHaveBeenCalled();
  });
});
