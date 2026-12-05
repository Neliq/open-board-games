import type { GameManifest, RuleBook, Tutorial } from '@obg/engine';
import { cloudwrightsManifest, cloudwrightsRules } from '@obg/cloudwrights';
import { gemGuildManifest, gemGuildRules } from '@obg/gem-guild';
import { lilyLeapManifest, lilyLeapRules, lilyLeapTutorial } from '@obg/lily-leap';
import { tesseraManifest, tesseraRules } from '@obg/tessera';

/**
 * Server-safe catalog (manifests only). The playable client modules live in `./game-modules`,
 * which pulls in three.js and is loaded only in the browser.
 */
export const CATALOG: GameManifest[] = [lilyLeapManifest, gemGuildManifest, tesseraManifest, cloudwrightsManifest];

/** Server-safe rulebooks (pure data) by game id. */
const RULEBOOKS: Record<string, RuleBook> = {
  [lilyLeapManifest.id]: lilyLeapRules,
  [gemGuildManifest.id]: gemGuildRules,
  [tesseraManifest.id]: tesseraRules,
  [cloudwrightsManifest.id]: cloudwrightsRules,
};

/** Server-safe tutorials (pure data) by game id. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TUTORIALS: Record<string, Tutorial<any>> = {
  [lilyLeapManifest.id]: lilyLeapTutorial,
};

export function findManifest(id: string): GameManifest | undefined {
  return CATALOG.find((g) => g.id === id);
}

export function findRuleBook(gameId: string): RuleBook | undefined {
  return Object.hasOwn(RULEBOOKS, gameId) ? RULEBOOKS[gameId] : undefined;
}

export function hasTutorial(gameId: string): boolean {
  return Object.hasOwn(TUTORIALS, gameId);
}
