import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3, type Mesh } from 'three';
import { PICK_MAX_DRAG_PX, PICK_MAX_DRAG_PX_TOUCH, Pickable, pickMaxDrag } from './Pickable';
import { TableStage } from './TableStage';

describe('TableStage controls={false}', () => {
  it('places the default camera at the preset on the first frame (no ease from a stale position)', async () => {
    const P = { position: [3, 9, 11] as [number, number, number], target: [1, 0, 2] as [number, number, number] };
    const renderer = await ReactThreeTestRenderer.create(
      <TableStage camera={P} controls={false}>
        <mesh />
      </TableStage>,
    );
    await renderer.advanceFrames(1, 0.016);
    const cam = renderer.scene.children.map((c) => c.instance).find((o) => o instanceof PerspectiveCamera) as
      | PerspectiveCamera
      | undefined;
    expect(cam).toBeDefined();
    expect(cam!.position.toArray()).toEqual([...P.position]);
    const dir = cam!.getWorldDirection(new Vector3());
    const want = new Vector3(...P.target).sub(new Vector3(...P.position)).normalize();
    expect(dir.distanceTo(want)).toBeLessThan(1e-6);
    await renderer.unmount();
  });
});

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
  it('a disabled highlighted Pickable shows the ring but ignores clicks', async () => {
    const onPick = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <Pickable enabled={false} highlighted onPick={onPick}>
        <mesh />
      </Pickable>,
    );
    const rings = r.scene.findAll((o) => o.type === 'Mesh' && (o.instance as unknown as Mesh).geometry.type === 'RingGeometry');
    expect(rings).toHaveLength(1);
    await r.fireEvent(r.scene.children[0]!, 'click');
    expect(onPick).not.toHaveBeenCalled();
    await r.unmount();
  });
  it('does not fire when disabled', async () => {
    expect(await clickPickable(false)).not.toHaveBeenCalled();
  });
});
