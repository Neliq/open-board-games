import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useUiHighlight } from '../useUiHighlight';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const lit = (id: string) => document.querySelector(`[data-tutorial-id="${id}"]`)?.hasAttribute('data-tutorial-highlight');

describe('useUiHighlight', () => {
  it('marks only ui: ids, follows changes and clears on unmount', () => {
    document.body.innerHTML = '<button data-tutorial-id="peek"></button><button data-tutorial-id="rules"></button>';
    const { rerender, unmount } = renderHook((p: { ids: readonly string[] | undefined }) => useUiHighlight(p.ids), {
      initialProps: { ids: ['ui:peek', 'frog:green'] as readonly string[] | undefined },
    });
    expect(lit('peek')).toBe(true);
    expect(lit('rules')).toBe(false);
    rerender({ ids: ['ui:rules'] });
    expect(lit('peek')).toBe(false);
    expect(lit('rules')).toBe(true);
    rerender({ ids: undefined });
    expect(lit('rules')).toBe(false);
    rerender({ ids: ['ui:peek'] });
    unmount();
    expect(lit('peek')).toBe(false);
  });

  it('ignores ui ids with no element', () => {
    expect(() => renderHook(() => useUiHighlight(['ui:nowhere']))).not.toThrow();
  });
});
