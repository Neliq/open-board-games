import type { ComponentType } from 'react';
import type { BotFn, GameDefinition, GameManifest, GameState, PlayerId, Scenario, Seat, Tutorial } from '@obg/engine';
import type { CameraPreset, GameViewProps, TableLighting } from '@obg/renderer';
import { chooseBotMove as chooseCloudwrightsBotMove, cloudwrights, cloudwrightsManifest, cloudwrightsScenarios } from '@obg/cloudwrights';
import { CLOUDWRIGHTS_STAGE, CloudwrightsOverlay, CloudwrightsReveal, CloudwrightsScene, CloudwrightsTable } from '@obg/cloudwrights/view';
import { chooseBotMove as chooseIronMeridianBotMove, ironMeridian, ironMeridianManifest, ironMeridianScenarios } from '@obg/iron-meridian';
import { IRON_MERIDIAN_STAGE, IronMeridianOverlay, IronMeridianReveal, IronMeridianScene, IronMeridianTable } from '@obg/iron-meridian/view';
import { chooseBotMove as chooseGemGuildBotMove, gemGuild, gemGuildManifest, gemGuildScenarios } from '@obg/gem-guild';
import { GEM_GUILD_STAGE, GemGuildOverlay, GemGuildReveal, GemGuildScene, GemGuildTable } from '@obg/gem-guild/view';
import { chooseBotMove, lilyLeap, lilyLeapManifest, lilyLeapScenarios, lilyLeapTutorial } from '@obg/lily-leap';
import { chooseBotMove as chooseTesseraBotMove, tessera, tesseraManifest, tesseraScenarios } from '@obg/tessera';
import { TESSERA_STAGE, TesseraOverlay, TesseraReveal, TesseraScene, TesseraTable } from '@obg/tessera/view';
import { LILY_LEAP_STAGE, LilyLeapOverlay, LilyLeapReveal, LilyLeapScene, LilyLeapTable, SecretCard } from '@obg/lily-leap/view';

/** What the web app needs from a game to host it: engine definition, bot and 3D views. */
export interface GameClientModule<G> {
  manifest: GameManifest;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  def: GameDefinition<G, any>;
  bot?: BotFn<G>;
  Table: ComponentType<GameViewProps<G>>;
  /** The scene without table chrome or input, for rulebook diagrams and the tutorial. */
  Scene: ComponentType<GameViewProps<G>>;
  /** The scene's default camera and the width it needs in view, plus its ground, background and light colours. */
  stage: { camera: CameraPreset; fitWidth?: number; ground?: boolean; background?: string; lighting?: TableLighting };
  /** Teaching scenarios by id (the rulebook's diagrams and the tutorial replay them). */
  scenarios: Record<string, Scenario<G>>;
  /** The guided tutorial, if the game has one (`/learn/<id>`). */
  tutorial?: Tutorial<G>;
  Overlay?: ComponentType<{ view: GameState<G>; seats: Seat[]; peekFor?(p: PlayerId): GameState<G> }>;
}

/**
 * Client-only game modules (they pull in three.js / React Three Fiber). Server code uses the
 * manifest-only `CATALOG` from `./games` instead; this file is imported only behind
 * `next/dynamic(..., { ssr: false })`.
 */
export interface WebGameModule<G> extends GameClientModule<G> {
  /** `false` = never show hand-off screens (all hands public / no hidden info). */
  handoff?: false;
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
    Scene: LilyLeapScene,
    stage: LILY_LEAP_STAGE,
    scenarios: lilyLeapScenarios,
    tutorial: lilyLeapTutorial,
    Overlay: LilyLeapOverlay,
    Secret: SecretCard,
    Reveal: LilyLeapReveal,
  },
  [gemGuildManifest.id]: {
    manifest: gemGuildManifest,
    def: gemGuild,
    bot: chooseGemGuildBotMove,
    Table: GemGuildTable,
    Scene: GemGuildScene,
    stage: GEM_GUILD_STAGE,
    scenarios: gemGuildScenarios,
    Overlay: GemGuildOverlay,
    Reveal: GemGuildReveal,
  },
  [tesseraManifest.id]: {
    manifest: tesseraManifest,
    def: tessera,
    bot: chooseTesseraBotMove,
    Table: TesseraTable,
    Scene: TesseraScene,
    stage: TESSERA_STAGE,
    scenarios: tesseraScenarios,
    Overlay: TesseraOverlay,
    Reveal: TesseraReveal,
  },
  [cloudwrightsManifest.id]: {
    manifest: cloudwrightsManifest,
    def: cloudwrights,
    bot: chooseCloudwrightsBotMove,
    Table: CloudwrightsTable,
    Scene: CloudwrightsScene,
    stage: CLOUDWRIGHTS_STAGE,
    scenarios: cloudwrightsScenarios,
    Overlay: CloudwrightsOverlay,
    Reveal: CloudwrightsReveal,
    handoff: false,
  },
  [ironMeridianManifest.id]: {
    manifest: ironMeridianManifest,
    def: ironMeridian,
    bot: chooseIronMeridianBotMove,
    Table: IronMeridianTable,
    Scene: IronMeridianScene,
    stage: IRON_MERIDIAN_STAGE,
    scenarios: ironMeridianScenarios,
    Overlay: IronMeridianOverlay,
    Reveal: IronMeridianReveal,
  },
};
