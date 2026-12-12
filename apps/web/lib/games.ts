import type { GameDefinition, GameManifest, RuleBook, Tutorial } from '@obg/engine';
import { cloudwrights, cloudwrightsManifest, cloudwrightsRules } from '@obg/cloudwrights';
import { gemGuild, gemGuildManifest, gemGuildRules } from '@obg/gem-guild';
import { ironMeridian, ironMeridianManifest, ironMeridianRules } from '@obg/iron-meridian';
import { lilyLeap, lilyLeapManifest, lilyLeapRules, lilyLeapTutorial } from '@obg/lily-leap';
import { tessera, tesseraManifest, tesseraRules } from '@obg/tessera';

/**
 * Server-safe catalog (manifests only). The playable client modules live in `./game-modules`,
 * which pulls in three.js and is loaded only in the browser.
 */
export const CATALOG: GameManifest[] = [lilyLeapManifest, gemGuildManifest, tesseraManifest, cloudwrightsManifest, ironMeridianManifest];

/** Server-safe rulebooks (pure data) by game id. */
const RULEBOOKS: Record<string, RuleBook> = {
  [lilyLeapManifest.id]: lilyLeapRules,
  [gemGuildManifest.id]: gemGuildRules,
  [tesseraManifest.id]: tesseraRules,
  [cloudwrightsManifest.id]: cloudwrightsRules,
  [ironMeridianManifest.id]: ironMeridianRules,
};

/** Server-safe tutorials (pure data) by game id. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TUTORIALS: Record<string, Tutorial<any>> = {
  [lilyLeapManifest.id]: lilyLeapTutorial,
};

/** Server-safe rule definitions by game id (online rooms run them on the server). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DEFINITIONS: Record<string, GameDefinition<any, any>> = {
  [lilyLeapManifest.id]: lilyLeap,
  [gemGuildManifest.id]: gemGuild,
  [tesseraManifest.id]: tessera,
  [cloudwrightsManifest.id]: cloudwrights,
  [ironMeridianManifest.id]: ironMeridian,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function findDefinition(gameId: string): GameDefinition<any, any> | undefined {
  return Object.hasOwn(DEFINITIONS, gameId) ? DEFINITIONS[gameId] : undefined;
}

/** Games with a recorded homepage preview in `public/previews/` (see `scripts/capture-previews.mjs`). */
const PREVIEWS = new Set([lilyLeapManifest.id, gemGuildManifest.id, tesseraManifest.id, cloudwrightsManifest.id]);

export interface Preview {
  poster: string;
  webm: string;
  mp4: string;
}

export function findPreview(gameId: string): Preview | undefined {
  if (!PREVIEWS.has(gameId)) return undefined;
  const base = `/previews/${gameId}`;
  return { poster: `${base}.webp`, webm: `${base}.webm`, mp4: `${base}.mp4` };
}

export function findManifest(id: string): GameManifest | undefined {
  return CATALOG.find((g) => g.id === id);
}

export function findRuleBook(gameId: string): RuleBook | undefined {
  return Object.hasOwn(RULEBOOKS, gameId) ? RULEBOOKS[gameId] : undefined;
}

export function hasTutorial(gameId: string): boolean {
  return Object.hasOwn(TUTORIALS, gameId);
}
