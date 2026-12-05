import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({ Canvas: () => <div data-testid="canvas" /> }));
vi.mock('@react-three/drei', () => ({ View: { Port: () => null } }));

import { DiagramHost, __resetWebglProbe } from '../DiagramHost';

beforeEach(() => __resetWebglProbe());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('DiagramHost modes', () => {
  it('panel mode portals one clipped viewport-sized canvas layer to document.body', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    const { container } = render(
      <DiagramHost mode="panel">
        <p>rules text</p>
      </DiagramHost>,
    );
    const canvas = await waitFor(() => screen.getByTestId('canvas'));
    // Outside the (possibly transformed) host, so `position: fixed` is relative to the viewport.
    expect(container.contains(canvas)).toBe(false);
    const layer = canvas.parentElement as HTMLElement;
    expect(layer.parentElement).toBe(document.body);
    expect(layer.style.position).toBe('fixed');
    expect(screen.getAllByTestId('canvas')).toHaveLength(1);
  });

  it('fixed mode keeps the canvas inside the host', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    const { container } = render(
      <DiagramHost>
        <p>rules text</p>
      </DiagramHost>,
    );
    const canvas = await waitFor(() => screen.getByTestId('canvas'));
    expect(container.contains(canvas)).toBe(true);
  });
});
