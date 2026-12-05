'use client';

import { useEffect, useState, type RefObject } from 'react';

/** Margin so a diagram starts loading just before it scrolls into view. */
export const IN_VIEW_MARGIN = '200px';

/**
 * Whether the element is (nearly) on screen, and whether it ever has been. Without
 * IntersectionObserver (jsdom, ancient browsers) the element counts as visible.
 */
export function useInView(ref: RefObject<Element | null>): { inView: boolean; everInView: boolean } {
  const supported = typeof IntersectionObserver !== 'undefined';
  const [state, setState] = useState({ inView: !supported, everInView: !supported });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        if (!last) return;
        const on = last.isIntersecting;
        setState((s) => (s.inView === on && (s.everInView || !on) ? s : { inView: on, everInView: s.everInView || on }));
      },
      { rootMargin: IN_VIEW_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  return state;
}
