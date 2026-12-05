import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({
  Canvas: () => {
    throw new Error('THREE.WebGLRenderer: Error creating WebGL context.');
  },
}));
vi.mock('@react-three/drei', () => ({ View: { Port: () => null } }));

import { DiagramHost } from '../DiagramHost';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DiagramHost without WebGL', () => {
  it('keeps its children when no WebGL context can be created', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(
      <DiagramHost>
        <p>rules text</p>
      </DiagramHost>,
    );
    expect(screen.getByText('rules text')).toBeTruthy();
  });

  it('keeps its children when the canvas throws on mount', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <DiagramHost mode="panel">
        <p>rules text</p>
      </DiagramHost>,
    );
    expect(screen.getByText('rules text')).toBeTruthy();
    err.mockRestore();
  });
});
