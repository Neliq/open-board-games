'use client';

import dynamic from 'next/dynamic';

/** One rulebook diagram; a same-size box until the canvas code has loaded (browser only). */
export const ClientDiagram = dynamic(() => import('./DiagramInner'), {
  ssr: false,
  loading: () => <div aria-hidden className="aspect-video w-full rounded-lg bg-muted" />,
});
