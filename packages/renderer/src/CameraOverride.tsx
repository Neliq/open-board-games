'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { CameraPreset } from './camera';

interface Api {
  set(p: CameraPreset | null): void;
}

const NOOP_API: Api = { set: () => undefined };
// Two contexts: the api is created once per provider (stable identity, safe in effect deps), while
// the current override lives in its own context so only the camera rig re-renders when it changes.
const ApiContext = createContext<Api>(NOOP_API);
const ValueContext = createContext<CameraPreset | null>(null);

/** Lets scene code temporarily take the camera (e.g. a celebrate glide); `null` returns it to the table preset. */
export function CameraOverrideProvider(p: { children: ReactNode }) {
  const [override, set] = useState<CameraPreset | null>(null);
  const [api] = useState<Api>(() => ({ set: (v) => set(v) }));
  return (
    <ApiContext.Provider value={api}>
      <ValueContext.Provider value={override}>{p.children}</ValueContext.Provider>
    </ApiContext.Provider>
  );
}

/** Stable for the provider's lifetime, so it is safe as an effect dependency. */
export function useCameraOverride(): Api {
  return useContext(ApiContext);
}

/** The active override, for the camera rig. */
export function useActiveCameraOverride(): CameraPreset | null {
  return useContext(ValueContext);
}
