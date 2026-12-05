import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { useInView } from '../useInView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Cb = (entries: Array<{ isIntersecting: boolean }>) => void;
let cb: Cb;
let options: IntersectionObserverInit | undefined;
const disconnect = vi.fn();
const observe = vi.fn();

class FakeIO {
  constructor(c: Cb, o?: IntersectionObserverInit) {
    cb = c;
    options = o;
  }
  observe = observe;
  disconnect = disconnect;
  unobserve = vi.fn();
}

const setup = () =>
  renderHook(() => {
    const ref = useRef<HTMLDivElement>(document.createElement('div'));
    return useInView(ref);
  });

describe('useInView', () => {
  beforeEach(() => {
    observe.mockClear();
    disconnect.mockClear();
    vi.stubGlobal('IntersectionObserver', FakeIO);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts out of view, tracks intersection with a 200px margin, and remembers it was ever seen', () => {
    const r = setup();
    expect(r.result.current).toEqual({ inView: false, everInView: false });
    expect(options?.rootMargin).toBe('200px');
    expect(observe).toHaveBeenCalledTimes(1);
    act(() => cb([{ isIntersecting: true }]));
    expect(r.result.current).toEqual({ inView: true, everInView: true });
    act(() => cb([{ isIntersecting: false }]));
    expect(r.result.current).toEqual({ inView: false, everInView: true });
    act(() => cb([{ isIntersecting: true }]));
    expect(r.result.current.inView).toBe(true);
  });

  it('uses the latest entry when several arrive at once', () => {
    const r = setup();
    act(() => cb([{ isIntersecting: true }, { isIntersecting: false }]));
    expect(r.result.current.inView).toBe(false);
    expect(r.result.current.everInView).toBe(false);
  });

  it('disconnects on unmount', () => {
    const r = setup();
    r.unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('treats the element as visible when IntersectionObserver is unavailable (jsdom, old browsers)', () => {
    vi.unstubAllGlobals();
    expect('IntersectionObserver' in globalThis).toBe(false);
    const r = setup();
    expect(r.result.current).toEqual({ inView: true, everInView: true });
  });
});
