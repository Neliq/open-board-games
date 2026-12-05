'use client';

import { useEffect, useState, type ComponentProps, type ComponentType, type ReactNode } from 'react';

type HostComponent = typeof import('@obg/rules/diagram').DiagramHost;

/**
 * Renders its (server-rendered) children as-is, so the page text is in the HTML and works without
 * JS. Once the canvas code has loaded in the browser, wraps them in the single `DiagramHost`
 * canvas that every diagram below draws into.
 */
export function ClientDiagramHost(p: { children: ReactNode; mode?: ComponentProps<HostComponent>['mode']; className?: string }) {
  const [Host, setHost] = useState<ComponentType<ComponentProps<HostComponent>> | null>(null);
  useEffect(() => {
    let live = true;
    void import('@obg/rules/diagram').then((m) => {
      if (live) setHost(() => m.DiagramHost);
    });
    return () => {
      live = false;
    };
  }, []);
  const { children, ...rest } = p;
  if (!Host) return <div className={p.className}>{children}</div>;
  return <Host {...rest}>{children}</Host>;
}
