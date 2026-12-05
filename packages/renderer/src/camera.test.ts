import { describe, expect, it } from 'vitest';
import { cameraMoveKind, fitWidth, maxOrbitDistance, overviewPreset, presetValues, samePreset } from './camera';

describe('cameraMoveKind', () => {
  const A = { position: [0, 6, 8] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
  const B = { position: [5, 6, 0] as [number, number, number], target: [1, 0, 0] as [number, number, number] };
  const fitA2 = fitWidth(A, 30, 0.6, 40);
  it('snaps on the first placement', () => {
    expect(cameraMoveKind(null, { base: A, fitted: A }, false)).toBe('snap');
  });
  it('does nothing when nothing changed (by value)', () => {
    expect(cameraMoveKind({ base: A, fitted: A }, { base: { ...A }, fitted: { ...A } }, false)).toBe('none');
  });
  it('eases on a base change even after an orbit', () => {
    expect(cameraMoveKind({ base: A, fitted: A }, { base: B, fitted: B }, true)).toBe('ease');
  });
  it('eases on a resize refit when the user did not orbit', () => {
    expect(fitA2).not.toEqual(A);
    expect(cameraMoveKind({ base: A, fitted: A }, { base: A, fitted: fitA2 }, false)).toBe('ease');
  });
  it('leaves an orbited camera alone on resize', () => {
    expect(cameraMoveKind({ base: A, fitted: A }, { base: A, fitted: fitA2 }, true)).toBe('none');
  });
});

describe('samePreset / presetValues', () => {
  const make = () => overviewPreset({ min: [0, 0, 0], max: [4, 1, 4] });
  it('treats a re-created preset with equal values as the same', () => {
    expect(make()).not.toBe(make());
    expect(samePreset(make(), make())).toBe(true);
    expect(presetValues(make())).toEqual(presetValues(make()));
  });
  it('detects a changed value', () => {
    const a = make();
    const b = { position: a.position, target: [a.target[0] + 1, a.target[1], a.target[2]] as const };
    expect(samePreset(a, b)).toBe(false);
  });
});

describe('overviewPreset', () => {
  it('targets the bounds center from above', () => {
    const p = overviewPreset({ min: [-4, 0, -2], max: [6, 1, 8] });
    expect(p.target).toEqual([1, 0.5, 3]);
    expect(p.position[1]).toBeGreaterThan(1);
  });
});

describe('fitWidth', () => {
  const preset = { position: [0, 6, 8] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
  const dist = (p: { position: readonly number[]; target: readonly number[] }) =>
    Math.hypot(...p.position.map((v, i) => v - p.target[i]!));

  it('keeps the preset when the width already fits', () => {
    expect(fitWidth(preset, 4, 16 / 9, 40)).toEqual(preset);
  });

  it('pulls back along the view ray so the width fits a narrow viewport', () => {
    const fitted = fitWidth(preset, 20, 800 / 700, 40);
    expect(fitted.target).toEqual(preset.target);
    const halfH = Math.atan(Math.tan((40 * Math.PI) / 360) * (800 / 700));
    expect(dist(fitted) * Math.tan(halfH) * 2).toBeGreaterThanOrEqual(20);
    // same direction
    const k = dist(fitted) / dist(preset);
    expect(fitted.position[1]).toBeCloseTo(6 * k);
    expect(fitted.position[2]).toBeCloseTo(8 * k);
  });

  it('pulls back further for narrower viewports', () => {
    expect(dist(fitWidth(preset, 20, 0.6, 40))).toBeGreaterThan(dist(fitWidth(preset, 20, 1.2, 40)));
  });
});

describe('maxOrbitDistance', () => {
  const P = { position: [0, 6, 8] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
  it('keeps the floor for a near camera', () => {
    expect(maxOrbitDistance(P)).toBe(40);
  });
  it('lets the orbit controls hold a camera fitted far back (phones)', () => {
    const far = fitWidth(P, 24, 0.46, 40);
    expect(maxOrbitDistance(far)).toBeGreaterThan(Math.hypot(...far.position));
  });
});
