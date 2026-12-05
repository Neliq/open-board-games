import type { ComponentType } from 'react';
import type { Seat } from '@obg/client';
import type { GameState, PlayerId } from '@obg/engine';
import type { GameClientModule } from '@obg/renderer';
import { chooseBotMove, lilyLeap, lilyLeapManifest } from '@obg/lily-leap';
import { LilyLeapOverlay, LilyLeapReveal, LilyLeapTable, SecretCard } from '@obg/lily-leap/view';

/**
 * Client-only game modules (they pull in three.js / React Three Fiber). Server code uses the
 * manifest-only `CATALOG` from `./games` instead; this file is imported only behind
 * `next/dynamic(..., { ssr: false })`.
 */
export interface WebGameModule<G> extends GameClientModule<G> {
  /** One seat's secret, read from that seat's view (hand-off peek). */
  Secret?: ComponentType<{ view: GameState<G>; player: PlayerId }>;
  /** Everyone's secrets, read from the game-over view (win dialog). */
  Reveal?: ComponentType<{ view: GameState<G>; seats: Seat[] }>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Record<string, WebGameModule<any>> = {
  [lilyLeapManifest.id]: {
    manifest: lilyLeapManifest,
    def: lilyLeap,
    bot: chooseBotMove,
    Table: LilyLeapTable,
    Overlay: LilyLeapOverlay,
    Secret: SecretCard,
    Reveal: LilyLeapReveal,
  },
};
