import ReactThreeTestRenderer from '@react-three/test-renderer';
import { describe, expect, it, vi } from 'vitest';
import { Euler, Quaternion, Vector3 } from 'three';
import { faceUpRotation } from './faces';
import { Die } from './view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>;
const body = (r: Renderer) => r.scene.findAll((o) => o.instance.name === 'die-body')[0]!.instance;

describe('Die', () => {
  it('renders a rounded body with face planes and picks on click', async () => {
    const onPick = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      <Die faces={[1, 2, 3, 4, 5, -1]} faceIndex={2} color="#3a7" position={[0, 1, 0]} onPick={onPick} />,
    );
    // One rounded body plus six face planes.
    expect(r.scene.findAll((o) => o.type === 'Mesh').length).toBe(7);
    await r.fireEvent(r.scene.children[0]!.children[0]!, 'click');
    expect(onPick).toHaveBeenCalledTimes(1);
    await r.unmount();
  });

  it('tweens to a new face instead of snapping, and spins while rolling', async () => {
    const die = (faceIndex: number, rolling = false) => (
      <Die faces={[1, 2, 3, 4, 5, 6]} faceIndex={faceIndex} color="#3a7" position={[0, 0, 0]} rolling={rolling} />
    );
    const r = await ReactThreeTestRenderer.create(die(0));
    const cube = () => body(r);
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

  it('with settle={false} snaps to the face-up target in one frame, without spin', async () => {
    const die = (faceIndex: number) => (
      <Die faces={[1, 2, 3, 4, 5, 6]} faceIndex={faceIndex} color="#3a7" position={[0, 0, 0]} settle={false} />
    );
    const r = await ReactThreeTestRenderer.create(die(0));
    for (const k of [3, 5, 1]) {
      await r.update(die(k));
      await r.advanceFrames(1, 1 / 60);
      const target = new Quaternion().setFromEuler(new Euler(...faceUpRotation(k), 'XYZ'));
      expect(body(r).quaternion.angleTo(target)).toBeLessThan(1e-6);
    }
    await r.unmount();
  });

  it('settles so that face k points +Y, for every face', async () => {
    // Our face order is +Y, -Y, +X, -X, +Z, -Z.
    const normals = [
      [0, 1, 0],
      [0, -1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
    ] as const;
    for (let k = 0; k < 6; k++) {
      const r = await ReactThreeTestRenderer.create(
        <Die faces={[1, 2, 3, 4, 5, 6]} faceIndex={k} color="#3a7" position={[0, 0, 0]} />,
      );
      await r.advanceFrames(2, 1 / 60);
      const n = normals[k]!;
      const up = new Vector3(n[0], n[1], n[2]).applyQuaternion(body(r).quaternion);
      expect(up.y).toBeCloseTo(1, 5);
      await r.unmount();
    }
  });
});
