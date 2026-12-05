import type { GameManifest, RuleBook } from '@obg/engine';
import { lilyLeapManifest, lilyLeapRules } from '@obg/lily-leap';

/**
 * Server-safe catalog (manifests only). The playable client modules live in `./game-modules`,
 * which pulls in three.js and is loaded only in the browser.
 */
export const CATALOG: GameManifest[] = [lilyLeapManifest];

/** Server-safe rulebooks (pure data) by game id. */
const RULEBOOKS: Record<string, RuleBook> = {
  [lilyLeapManifest.id]: lilyLeapRules,
};

export function findManifest(id: string): GameManifest | undefined {
  return CATALOG.find((g) => g.id === id);
}

export function findRuleBook(gameId: string): RuleBook | undefined {
  return Object.hasOwn(RULEBOOKS, gameId) ? RULEBOOKS[gameId] : undefined;
}
