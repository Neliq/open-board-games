import type { GameManifest } from '@obg/engine';
import { lilyLeapManifest } from '@obg/lily-leap';

/**
 * Server-safe catalog (manifests only). The playable client modules live in `./game-modules`,
 * which pulls in three.js and is loaded only in the browser.
 */
export const CATALOG: GameManifest[] = [lilyLeapManifest];

export function findManifest(id: string): GameManifest | undefined {
  return CATALOG.find((g) => g.id === id);
}
