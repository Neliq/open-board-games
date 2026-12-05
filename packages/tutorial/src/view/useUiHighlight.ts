import { useEffect } from 'react';

const PREFIX = 'ui:';

/**
 * Marks interface elements the coach points at: every `ui:<x>` id sets `data-tutorial-highlight`
 * on `[data-tutorial-id="<x>"]` (styled in the shared stylesheet). Cleared on change or unmount.
 */
export function useUiHighlight(ids: readonly string[] | undefined): void {
  // A joined key: callers may pass a fresh array every render.
  const key = (ids ?? []).filter((i) => i.startsWith(PREFIX)).join('\n');
  useEffect(() => {
    if (key === '') return;
    const marked: Element[] = [];
    for (const id of key.split('\n')) {
      const x = id.slice(PREFIX.length);
      for (const el of document.querySelectorAll(`[data-tutorial-id="${CSS.escape(x)}"]`)) {
        el.setAttribute('data-tutorial-highlight', '');
        marked.push(el);
      }
    }
    return () => {
      for (const el of marked) el.removeAttribute('data-tutorial-highlight');
    };
  }, [key]);
}
