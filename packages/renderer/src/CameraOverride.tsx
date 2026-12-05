'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CameraPreset } from './camera';

interface Ctx {
  override: CameraPreset | null;
  api: { set(p: CameraPreset | null): void };
}

const NOOP: Ctx = { override: null, api: { set: () => undefined } };
const CameraOverrideContext = createContext<Ctx>(NOOP);

/** Lets scene code temporarily take the camera (e.g. a celebrate glide); `null` returns it to the table preset. */
export function CameraOverrideProvider(p: { children: ReactNode }) {
  const [override, set] = useState<CameraPreset | null>(null);
  const value = useMemo<Ctx>(() => ({ override, api: { set } }), [override]);
  return <CameraOverrideContext.Provider value={value}>{p.children}</CameraOverrideContext.Provider>;
}

export function useCameraOverride(): { set(p: CameraPreset | null): void } {
  return useContext(CameraOverrideContext).api;
}

/** The active override, for the camera rig. */
export function useActiveCameraOverride(): CameraPreset | null {
  return useContext(CameraOverrideContext).override;
}
