import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { Euler, Quaternion } from 'three';
import { faceUpRotation } from './faces';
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

  it('tweens to a new face instead of snapping, and spins while rolling', async () => {
    const die = (faceIndex: number, rolling = false) => (
      <Die faces={[1, 2, 3, 4, 5, 6]} faceIndex={faceIndex} color="#3a7" position={[0, 0, 0]} rolling={rolling} />
    );
    const r = await ReactThreeTestRenderer.create(die(0));
    const cube = () => r.scene.findAll((o) => o.type === 'Mesh')[0]!.instance.parent!;
    const target = new Quaternion().setFromEuler(new Euler(...faceUpRotation(2), 'XYZ'));
    expect(cube().quaternion.angleTo(new Quaternion())).toBeCloseTo(0);

    await r.update(die(2));
    // Not snapped on the prop change...
    expect(cube().quaternion.angleTo(target)).toBeGreaterThan(1);
    // ...but converges over a few frames.
    await r.advanceFrames(60, 1 / 60);
    expect(cube().quaternion.angleTo(target)).toBeLessThan(0.01);

    await r.update(die(2, true));
    await r.advanceFrames(5, 1 / 60);
    expect(cube().quaternion.angleTo(target)).toBeGreaterThan(0.1);
    await r.update(die(2, false));
    await r.advanceFrames(90, 1 / 60);
    expect(cube().quaternion.angleTo(target)).toBeLessThan(0.01);
    await r.unmount();
  });
});
