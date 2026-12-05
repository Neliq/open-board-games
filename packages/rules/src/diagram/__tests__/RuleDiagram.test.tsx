import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-three/drei', () => ({ View: (p: { children?: unknown }) => <div>{p.children as never}</div> }));
vi.mock('../useScriptLoop', () => ({
  useScriptLoop: () => ({ view: {}, pending: null, onAnimationsDone: () => undefined }),
}));
vi.mock('@obg/renderer', async (orig) => {
  const actual = await orig<typeof import('@obg/renderer')>();
  return {
    ...actual,
    // The real stage needs a WebGL scene; report the tier it would see.
    TableStage: (p: { children?: unknown }) => (
      <p data-testid="tier">
        {actual.useQuality()}
        {p.children as never}
      </p>
    ),
  };
});

import { RuleDiagram } from '../RuleDiagram';

afterEach(cleanup);

describe('RuleDiagram', () => {
  it('always renders its stage on the diagram quality tier', () => {
    render(
      <RuleDiagram
        diagram={{ id: 'd', caption: 'a diagram' } as never}
        def={{} as never}
        scenario={{} as never}
        Scene={() => null}
        stage={{ camera: { position: [0, 1, 1], target: [0, 0, 0] } }}
      />,
    );
    expect(screen.getByTestId('tier').textContent).toBe('diagram');
  });
});
