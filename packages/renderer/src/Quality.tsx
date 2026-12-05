'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { QualityTier } from './quality';

const QualityContext = createContext<QualityTier>('high');

/** Sets the quality tier for everything below it (one per canvas). */
export function QualityProvider(p: { value: QualityTier; children: ReactNode }) {
  return <QualityContext.Provider value={p.value}>{p.children}</QualityContext.Provider>;
}

export function useQuality(): QualityTier {
  return useContext(QualityContext);
}
