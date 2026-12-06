# Cloudwrights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Cloudwrights, an original 2–4 player sky-island building and trading game, playable hot-seat with bots, with a rulebook and a diorama table.

**Architecture:** The engine gains an "awaiting answers" state so other seats can answer during a turn (trade offers, Levy). Generic hex-board, resource-bag and trade logic go into `packages/components`. The game lives in `games/cloudwrights` in the same shape as `games/gem-guild` (pure `src/`, React Three Fiber `view/`) and is wired into `apps/web` like Tessera.

**Tech Stack:** TypeScript strict, Immer, Zod, Vitest, React Three Fiber + drei, Playwright, pnpm + Turborepo.

**Spec:** [docs/superpowers/specs/2026-12-05-cloudwrights-design.md](../specs/2026-12-05-cloudwrights-design.md)

## Global Constraints

- Game id `cloudwrights`, display name `Cloudwrights`, package `@obg/cloudwrights`, players 2–4.
- Purity rule: nothing under `packages/engine`, `packages/components/**/*.ts`, `packages/client`, `games/*/src` imports `react`, `three`, `next`, `@obg/renderer`, `@obg/ui` (`pnpm lint` enforces it).
- Lily Leap, Gem Guild and Tessera tests stay green with no edits to their game packages.
- Original content only: no Catan names, 19-hex hexagon footprint, 2–12 tokens, robber theft, longest road / largest army, hidden dev cards, harbours.
- Numbers from the spec: tiles forest 5, fields 5, quarry 5, crystal 4, gold 2 (21); core 7 face up + frontier 14 face down; pieces 13 bridges, 5 camps, 4 villages; bridge = 1 timber + 1 stone; camp = 2 timber + 1 grain; village = 2 stone + 2 grain + 1 crystal; win 12 points; hold limit 10 (Granary 14); trading post 3→1 (Trade Guild 2→1), non-gold input; max 3 offers per turn; one event per turn; Pathfinder banner at 3 flips, worth 2; market 4 face up from a 30-card deck.
- Commit after every task; messages in the repo's style (`feat(cloudwrights): …`, `feat(engine): …`), ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Verification commands: `pnpm vitest run <path>`, `pnpm typecheck`, `pnpm lint`; e2e: `pnpm --filter @obg/web exec playwright test`.

## Review Focus

1. **A responder who cannot pay tries to accept** — rejected with a reason; they can still decline. (Task 8 test `answer: cannot accept without the wanted resources`.)
2. **Levy or an offer to "all" when some or all players hold nothing** — empty-handed players are skipped for Levy; `awaitAnswers([])` is a no-op so the turn never hangs. (Task 1 test `awaitAnswers with no players changes nothing`, Task 9 test `levy skips players with empty hands`.)
3. **A bot as responder, in discard, or with no pieces left** — the bot always returns a legal move; simulated games never stall. (Task 10 tests.)
4. **Nudge edge cases** — nudging past 1–6 or without gold is rejected; nudging a double away cancels the storm and nudging into a double triggers it. (Task 6 tests.)
5. **Bridges through a rival's building and corners touching only face-down tiles** — a bridge does not connect through a rival-occupied corner; camps need at least one face-up tile. (Task 7 tests.)

---

## File Structure

```
packages/engine/src/game.ts            + Ctx.awaiting, MoveApi.awaitAnswers
packages/engine/src/runtime.ts         + actorOf, awaiting rules in applyMove/enumerateLegal
packages/client/src/local-match.ts     actor instead of currentPlayer; `handoff` option
apps/web/lib/useBotTurns.ts            actor instead of currentPlayer
apps/web/lib/game-modules.ts           WebGameModule.handoff?: false; register cloudwrights
apps/web/components/Match.tsx          pass handoff flag; banner shows waiting-for
packages/components/src/boards/hex/logic.ts   axial hexes, corners, edges, adjacency
packages/components/src/resources/logic.ts    counter bags, wild payment
packages/components/src/trade/logic.ts        offers and swaps
games/cloudwrights/
  src/constants.ts state.ts map.ts cards.ts setup.ts queries.ts
  src/moves/{setup,roll,build,cards,trade,turn}.ts  definition.ts bot.ts scenarios.ts
  src/rules.en.ts manifest.ts index.ts scripts/simulate.ts  __tests__/*
  view/{theme,layout,cameras,pieces,Islands,Sky,CloudwrightsTable,ActionPanel,
        TradePanel,selection,steps,animations,CloudwrightsOverlay,strings.en,index}.ts(x)
```

---

### Task 1: Engine — awaiting answers

**Files:**
- Modify: `packages/engine/src/game.ts`, `packages/engine/src/runtime.ts`, `packages/engine/src/index.ts`
- Test: `packages/engine/src/__tests__/awaiting.test.ts` (new; uses a tiny inline test game, not the tictactoe fixture)

**Interfaces:**
- Produces: `Ctx.awaiting?: { players: PlayerId[]; moves: string[] }`; `MoveApi.awaitAnswers(players: PlayerId[], moves: string[]): void`; `actorOf(ctx: Ctx): PlayerId` (exported from `@obg/engine`).

- [ ] **Step 1: Write failing tests** with a test game: moves `ask {to: string[]}` (calls `api.awaitAnswers(to, ['reply'])`), `reply {}` (pushes `player` to `g.replies`), `pass {}` (`endTurn`), `bad {}` (awaited move that calls `endTurn`). Players `['a','b','c']`, current `a`.

```ts
test('after ask, only the first awaited player may act, and only awaited moves', ...)
  // ask {to:['b','c']} → actorOf(ctx)==='b'; applyMove(a,'pass') → {ok:false, error:'not your turn'}
  // applyMove(c,'reply') → 'not your turn'; enumerateLegal(s,'b') deep-equals [{move:'reply',payload:{}}]
test('answers pop the queue in order, then the active player acts again', ...)
  // b reply → actorOf==='c'; c reply → ctx.awaiting undefined, actorOf==='a', g.replies==['b','c'], ctx.turn unchanged
test('awaitAnswers with no players changes nothing', ...)   // ask {to:[]} → ctx.awaiting undefined
test('awaitAnswers rejects the current player and duplicates', ...) // to:['a'] and to:['b','b'] → {ok:false, kind:'engine'}
test('an awaited move may not end the turn', ...)          // awaitAnswers(['b'],['bad']); b bad → {ok:false, kind:'engine'}
test('awaited moves are allowed even if the phase does not list them', ...)
```

- [ ] **Step 2: Run** `pnpm vitest run packages/engine/src/__tests__/awaiting.test.ts` — Expected: FAIL (`actorOf` not exported).
- [ ] **Step 3: Implement.** In `applyMove`: actor check uses `actorOf(s.ctx)`; when `s.ctx.awaiting` is set, the move must be in `awaiting.moves` (phase list ignored); after a successful awaited move, shift `players`, delete `awaiting` when empty. `awaitAnswers` validates (no current player, no duplicates, known players; empty list → no-op) and sets `draft.ctx.awaiting` after `apply` returns; an awaited move calling `endTurn` throws `EngineError('an awaited move cannot end the turn')`. During an awaited move's `apply`, `ctx.awaiting.players[0]` is still the answering player (the pop happens after). `enumerateLegal` follows the same rules.
- [ ] **Step 4: Run** the new test plus `pnpm vitest run packages/engine games` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(engine): awaiting answers from other players during a turn`.

### Task 2: Client and web — follow the actor; hand-off opt-out

**Files:**
- Modify: `packages/client/src/local-match.ts`, `apps/web/lib/useBotTurns.ts`, `apps/web/lib/game-modules.ts`, `apps/web/components/Match.tsx`
- Test: `packages/client/src/__tests__/local-match.test.ts`, `apps/web/lib/__tests__/useBotTurns.test.tsx`

**Interfaces:**
- Consumes: `actorOf` (Task 1).
- Produces: `createLocalMatch({..., handoff?: boolean})` (default `true`; `false` = never show hand-off screens); `WebGameModule.handoff?: false`.

- [ ] **Step 1: Write failing tests** (reuse Task 1's test-game shape inline in each test file):
  - `submit acts as the awaited human`: seats a,b human; a asks b → `canAct()` true, `submit({move:'reply'})` is applied as `b`.
  - `runBotTurn answers for an awaited bot`: b is a bot → `runBotTurn()` applies the bot's move as `b`.
  - `handoff:false never sets handoff and views as the actor`: two humans → `store.getState().handoff === null`, `viewer === actor` after every move.
  - `useBotTurns schedules when the awaited seat is a bot even if the current seat is human`.
- [ ] **Step 2: Run** `pnpm vitest run packages/client apps/web/lib` — Expected: the four new tests FAIL.
- [ ] **Step 3: Implement.** Replace `ctx.currentPlayer` with `actorOf(ctx)` in `turnInfo`, `canAct`, `submit`, `runBotTurn` and in `useBotTurns`'s `current`. With `handoff: false`, `turnInfo` returns `{viewer: actor, handoff: null}` for human actors. `Match.tsx` passes `handoff: mod.handoff !== false`; the fallback `TurnBanner` keeps `currentPlayer` (whose turn it is).
- [ ] **Step 4: Run** `pnpm vitest run packages/client apps/web` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(client): follow the awaited player; games can opt out of hand-offs`.

### Task 3: Components — hex board

**Files:**
- Create: `packages/components/src/boards/hex/logic.ts`, `.../hex/logic.test.ts`; Modify: `packages/components/package.json` (export `./boards/hex`)

**Interfaces:**
- Produces:
```ts
export interface Hex { q: number; r: number }
export type HexKey = string;      // `${q},${r}`
export type CornerId = string;    // 'c:' + the 3 HexKeys meeting there, sorted, joined by '|'
export type EdgeId = string;      // 'e:' + the 2 HexKeys sharing it, sorted, joined by '|'
export const DIRECTIONS: readonly Hex[]; // (1,0),(1,-1),(0,-1),(-1,0),(-1,1),(0,1)
export function hexKey(h: Hex): HexKey; export function parseHex(k: HexKey): Hex;
export function neighbors(h: Hex): Hex[];
export function hexDistance(a: Hex, b: Hex): number;
export interface HexBoard {
  tiles: HexKey[];
  corners: Record<CornerId, { hexes: HexKey[] /* placed tiles only */; edges: EdgeId[]; adjacent: CornerId[] }>;
  edges: Record<EdgeId, { corners: [CornerId, CornerId]; hexes: HexKey[] /* placed tiles only */ }>;
}
export function buildHexBoard(tiles: Hex[]): HexBoard;  // corners/edges of placed tiles only
export function cornersOf(h: Hex): CornerId[]; export function edgesOf(h: Hex): EdgeId[]; // 6 each, in DIRECTIONS order
export function hexToPixel(h: Hex, size: number): { x: number; z: number }; // pointy-top
export function cornerToPixel(c: CornerId, size: number): { x: number; z: number }; // mean of its 3 hex centres
```
- [ ] **Step 1: Write failing tests:** a single hex has 6 corners, 6 edges, each edge's corners are both in `cornersOf`; two neighbouring hexes share exactly 2 corners and 1 edge (`buildHexBoard` of 2 tiles has 10 corners, 11 edges); the 7-hex flower has 24 corners and 30 edges; every corner's `adjacent` are the other ends of its edges; ids are independent of tile order; `hexDistance({q:2,r:1},{q:0,r:0}) === 3`.
- [ ] **Step 2: Run** `pnpm vitest run packages/components/src/boards/hex` — FAIL.
- [ ] **Step 3: Implement.** Corner `i` of hex `h` is shared by `h`, `h+DIRECTIONS[i]`, `h+DIRECTIONS[(i+1)%6]`; edge `i` by `h` and `h+DIRECTIONS[i]`.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(components): hex board with corners and edges`.

### Task 4: Components — resource bags and trades

**Files:**
- Create: `packages/components/src/resources/logic.ts` + `.test.ts`, `packages/components/src/trade/logic.ts` + `.test.ts`; Modify: `packages/components/package.json` (exports `./resources`, `./trade`)

**Interfaces:**
```ts
// resources
export type Bag<K extends string> = Partial<Record<K, number>>;
export function total<K extends string>(b: Bag<K>): number;
export function add<K extends string>(into: Bag<K>, b: Bag<K>): void;          // mutates (Immer drafts)
export function subtract<K extends string>(from: Bag<K>, b: Bag<K>): void;     // throws EngineError if any count would go below 0
export function covers<K extends string>(have: Bag<K>, need: Bag<K>): boolean; // exact, no wild
export function isBag(b: Record<string, number>): boolean;                    // non-negative integers only
export function payWithWild<K extends string>(have: Bag<K>, cost: Bag<K>, wild: K): Bag<K> | null;
  // the exact payment: each cost key from `have` first, the shortfall from `wild`; null if unaffordable
// trade
export interface Offer<K extends string> { from: string; give: Bag<K>; want: Bag<K> }
export function offerProblem<K extends string>(o: Offer<K>, fromHand: Bag<K>): string | null; // null = valid
export function swap<K extends string>(a: Bag<K>, b: Bag<K>, aGives: Bag<K>, bGives: Bag<K>): void;
```
- [ ] **Step 1: Write failing tests:** `payWithWild({timber:1,gold:2},{timber:2,grain:1},'gold')` → `{timber:1,gold:2}`; unaffordable → `null`; a cost containing the wild key itself is paid only from the wild key; `subtract` below zero throws; `offerProblem` returns a reason for an empty give, an empty want, a zero or fractional count, and a give the hand cannot cover; `swap` moves both sides.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS) — `pnpm vitest run packages/components/src/resources packages/components/src/trade`.
- [ ] **Step 5: Commit** `feat(components): resource bags and trade offers`.

### Task 5: Cloudwrights — package, map, setup and placement

**Files:**
- Create: `games/cloudwrights/{package.json,tsconfig.json,vitest.config.ts}` (copy Gem Guild's, rename), `src/constants.ts`, `src/state.ts`, `src/map.ts`, `src/cards.ts` (card data and `hasCharter`; the card moves come in Task 9), `src/setup.ts`, `src/queries.ts`, `src/moves/setup.ts`, `src/definition.ts`, `src/manifest.ts`, `src/index.ts`
- Test: `src/__tests__/{map,setup,placement,view}.test.ts`

**Interfaces:**
```ts
// constants.ts
export const RESOURCES = ['timber','grain','stone','crystal','gold'] as const; export type Resource
export const BASE = ['timber','grain','stone','crystal'] as const; export type Base
export const TILE_KINDS = ['forest','fields','quarry','crystal','gold'] as const; export type TileKind
export const YIELD: Record<TileKind, Resource>; export const TILE_COUNTS: Record<TileKind, number>;
export const COSTS: { bridge: Bag<Resource>; camp: Bag<Resource>; village: Bag<Resource> };
export const PIECES = { bridge: 13, camp: 5, village: 4 };
export const WIN_POINTS = 12, HOLD_LIMIT = 10, GRANARY_LIMIT = 14, MAX_OFFERS = 3,
             BANNER_MIN = 3, BANNER_POINTS = 2, BANK_RATE = 3, GUILD_RATE = 2, MARKET_SIZE = 4;
export const ids: { island(k: HexKey): string; frontier(k: HexKey): string; DECK: 'deck';
                    slot(i: number): string; cards(p: PlayerId): string; DISCARD: 'discard' };
// state.ts
export interface TileProps { kind: TileKind; face: number }        // entity type 'tile', id `tile:<n>`
export interface Building { owner: PlayerId; kind: 'camp' | 'village' }
export interface OpenOffer { from: PlayerId; give: Bag<Resource>; want: Bag<Resource>; to: PlayerId[]; accepted: PlayerId[] }
export interface CloudwrightsG {
  hands: Record<PlayerId, Bag<Resource>>;
  buildings: Record<CornerId, Building>;
  bridges: Record<EdgeId, PlayerId>;
  storm: HexKey | null;
  dice: [number, number] | null;
  flips: Record<PlayerId, number>;
  banner: PlayerId | null;
  offer: OpenOffer | null;
  turn: { offers: number; eventPlayed: boolean; ferryUsed: boolean; lensUsed: boolean; freeBridges: number };
}
// map.ts
export const ARCHIPELAGO: { core: Hex[]; frontier: Hex[] };
export const BOARD: HexBoard;   // buildHexBoard(core ∪ frontier)
// queries.ts
export function tileAt(s: GameState<CloudwrightsG>, k: HexKey): TileProps | null; // null when face down or unknown
export function isFaceUp(s, k: HexKey): boolean;
export function pointsOf(s, p: PlayerId): number;
export function piecesLeft(s, p: PlayerId): { bridge: number; camp: number; village: number };
export function handOf(s, p: PlayerId): Bag<Resource>;
// moves/setup.ts
export function isPlaceLegal(s, p, pl: { corner: CornerId; edge: EdgeId }): true | string;
export function enumeratePlace(s, p): { corner: CornerId; edge: EdgeId }[];
export function applyPlace(d, api): void;
export const snakeOrder: TurnOrder;
// cards.ts (data used from Task 6 on)
export type CardKey = 'skyFerry'|'crystalLens'|'granary'|'tradeGuild'|'stormWard'|'prospector'|'timberMill'
  |'tailwind'|'windfall'|'gale'|'expedition'|'levy'|'skyShrine'|'greatBeacon';
export interface CardDef { key: CardKey; kind: 'charter'|'event'|'monument'; cost: Bag<Resource>; count: number; points?: number }
export const CARDS: Record<CardKey, CardDef>;  // counts and costs exactly as the spec's §4.7 table (sum 30)
export interface CardProps { key: CardKey }    // entity type 'card', id `card:<key>:<n>`
export function hasCharter(s, p, key: CardKey): boolean; // a charter of that key is in `cards:<p>`
```
`scenarios.ts` starts here with `arrange(draft, a: Arrangement)` (hands, buildings, bridges, flipped tiles, cards per player, storm, dice, current player, phase), used by every later task's tests.
Map coordinates (axial): core = (0,0) and its 6 neighbours. Frontier = (2,0),(2,-1),(1,-2),(0,-2),(-1,-1),(-2,1),(-2,2),(-1,2),(1,1) and (3,-1),(1,-3),(-2,-1),(-3,2),(2,1). Gaps at (2,-2),(-2,0),(0,2) keep it from being a filled hexagon.

Setup: tiles are entities `tile:<n>`; core tiles go to public zones `island:<k>`, frontier tiles to `hidden` zones `frontier:<k>` (flipping = moving the entity to `island:<k>`). Core: 7 non-gold tiles, each base kind at least once; both gold tiles in the frontier. Faces: each 1–6 appears 3 or 4 times across 21 tiles; no two adjacent core tiles share a face (re-draw with the RNG until it holds). Card deck is built here from `cards.ts` data (Task 9 fills in effects), shuffled into `deck` (hidden, ordered), 4 dealt to `market:0..3`. Phase `setup`; `snakeOrder.first` = `rng.pick(players)`; `snakeOrder.next(ctx)` with n players and `t = ctx.turn`: `t<n` → next seat, `t===n` → same, `n<t<2n` → previous seat, `t===2n` → same, `t>2n` → next seat. `playerView` = `redactForViewer` (frontier zones and deck are already hidden).

- [ ] **Step 1: Write failing tests:**
  - `map`: 21 distinct hexes, 7 core + 14 frontier, every frontier hex has a neighbour in the set, the set is connected, no hex beyond distance 3, `(2,-2),(-2,0),(0,2)` are absent.
  - `setup`: counts per kind match `TILE_COUNTS`; gold never in the core; every base kind in the core; face counts all in {3,4}; no adjacent core tiles share a face (over seeds 0–49); deck 30 − 4, market 4; hands empty; phase `setup`.
  - `placement`: 3 players starting `p1` → setup order `p1,p2,p0,p0,p2,p1` then `p1` rolls (`ctx.phase === 'roll'`); camp needs a core tile and no building on an adjacent corner; the bridge must touch that camp; setup bridges never flip tiles (`flips` all 0, frontier zones unchanged); the second camp pays 1 of each face-up adjacent tile's resource, the first pays nothing.
  - `view`: `playerView(s,'p0')` hides every frontier tile's kind and face and the deck order, shows market and islands.
- [ ] **Step 2: Run** `pnpm vitest run games/cloudwrights` — FAIL.
- [ ] **Step 3: Implement** the files above; `definition.ts` registers `place` only for now (`phases: { setup: ['place'], roll: [], ... }` filled in by later tasks).
- [ ] **Step 4: Run** — PASS; `pnpm typecheck && pnpm lint` clean.
- [ ] **Step 5: Commit** `feat(cloudwrights): archipelago map, setup and opening placement`.

### Task 6: Cloudwrights — roll, nudge, production, storm, end of turn

**Files:**
- Create: `src/moves/roll.ts`, `src/moves/turn.ts`; Modify: `src/definition.ts`; Test: `src/__tests__/{production,turn}.test.ts`

**Interfaces:**
- Moves and phases: `roll {}` (phase `roll`) → sets `g.dice`, phase `nudge`. `nudge {die: 0|1, delta: -1|1}` (phase `nudge`): costs 1 gold, except the first nudge of the turn is free with Crystal Lens (`turn.lensUsed`). `produce {}` (phase `nudge`) → production, then phase `storm` on a double, else `act`. `moveStorm {hex: HexKey | null}` (phase `storm`) → phase `act`; target must be face up or `null`, and differ from the current storm. `endTurn {discard?: Bag<Resource>}` (phase `act`): the discard must bring the hand exactly to the limit (10, or 14 with Granary), must be empty when under it; resets `g.turn`, `g.dice = null`, `g.offer = null`, phase `roll`, `api.endTurn()`.
- Produces: `holdLimit(s, p): number`, `production(s): Record<PlayerId, Bag<Resource>>` in `queries.ts`.
- Events: `Rolled {dice}`, `Nudged {die, value}`, `Produced {gains}`, `StormMoved {hex}`, `Discarded {player, bag}`.

- [ ] **Step 1: Write failing tests** (build states with a small `arrange()` helper in `scenarios.ts`, like Gem Guild's):
  - each distinct number produces once; a double produces once and leads to phase `storm`; camps get 1, villages 2; the storm tile produces nothing; Storm Ward holders still produce there; Timber Mill adds +1 timber once per roll; gold tiles give gold.
  - nudge: 6+1 and 1−1 are rejected; no gold → rejected; Crystal Lens first nudge free, second costs gold; nudging 3,4 to 4,4 → storm; nudging 4,4 to 4,5 → no storm.
  - endTurn: 12 cards with limit 10 requires a discard totalling exactly 2 of held resources; under the limit a non-empty discard is rejected; the next player starts in `roll`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS) — `pnpm vitest run games/cloudwrights`.
- [ ] **Step 5: Commit** `feat(cloudwrights): dice, nudging, production, storm and turn end`.

### Task 7: Cloudwrights — building, exploring, banner and winning

**Files:**
- Create: `src/moves/build.ts`; Modify: `src/definition.ts`, `src/queries.ts`; Test: `src/__tests__/{build,explore,winning}.test.ts`

**Interfaces:**
- Move `build {kind: 'bridge'|'camp'|'village', at: EdgeId | CornerId}` (phase `act`), paid with `payWithWild(hand, cost, 'gold')`; the first bridge each turn with Sky Ferry costs `{timber: 1}`; `turn.freeBridges > 0` makes a bridge free (Tailwind, Task 9).
- Produces: `connectedCorners(s, p): Set<CornerId>` (corners reachable through the player's bridges, not passing through rival-occupied corners), `explore(d, p, edge, api): void` (flips each face-down tile of the edge, +1 gold each or +2 with Prospector, `flips[p]++` per tile, updates `banner`), used again by Expedition.
- `endIf`: phase ≠ `setup` and `pointsOf(current) >= 12` → `{winners: [current], reason: 'points'}`.
- Events: `Built {player, kind, at}`, `Flipped {hex, tile, player}`, `BannerTaken {player}`.

- [ ] **Step 1: Write failing tests:**
  - bridge: must touch own building or own bridge; a bridge does not extend through a corner holding a rival's camp; no bridges left → rejected.
  - camp: needs a face-up tile, an own bridge touching it, and empty adjacent corners; a corner touching only face-down tiles is rejected; no camps left → rejected.
  - village: only on own camp; returns the camp to supply (`piecesLeft.camp` +1).
  - gold pays missing resources one for one; nothing else is wild.
  - explore: a bridge on one face-down tile's edge flips it and pays 1 gold; on an edge between two face-down tiles flips both, `flips` +2; a flipped tile does not produce in the current turn's production (it already ran) — assert `Produced` on the next roll includes it.
  - banner: first to 3 flips takes it (+2 points); a rival with equal flips does not take it; with more flips does.
  - winning: reaching 12 on own turn ends the game with that player as sole winner.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(cloudwrights): bridges, camps, villages, exploring, banner and winning`.

### Task 8: Cloudwrights — trading post and player offers

**Files:**
- Create: `src/moves/trade.ts`; Modify: `src/definition.ts`; Test: `src/__tests__/trade.test.ts`

**Interfaces:**
- `bankTrade {give: Base, get: Resource}` — takes 3 (2 with Trade Guild) of `give`, gives 1 of `get`; `get !== give`.
- `offer {give: Bag<Resource>, want: Bag<Resource>, to: PlayerId | 'all'}` — `offerProblem` must be null; `turn.offers < 3`; no open offer; `to` ≠ self. Sets `g.offer` (`to` = addressed players in seat order starting after the active player), `turn.offers++`, `api.awaitAnswers(to, ['answer'])`.
- `answer {accept: boolean}` — only an addressed player; `accept` needs `covers(hand, want)`. If this is the last awaited answer (`ctx.awaiting.players.length === 1`) and nobody accepted, the offer closes (`g.offer = null`, event `OfferClosed`).
- `pickPartner {partner: PlayerId | null}` — only while `g.offer` has accepters; partner must be in `accepted`; `swap` then `g.offer = null`. While `g.offer` is open, every other `act` move of the active player is illegal (`'settle the open offer first'`).
- Events: `BankTraded`, `OfferMade`, `OfferAnswered {player, accept}`, `Traded {from, to, give, want}`, `OfferClosed`.

- [ ] **Step 1: Write failing tests:** trading post 3→1 and 2→1 with Trade Guild, gold can't be given; offer to `'all'` asks the others in seat order; `answer: cannot accept without the wanted resources` (reason returned, decline still legal); everyone declines → offer closed, active player acts again; two accept → active player picks the second, hands swap exactly; a fourth offer in one turn is rejected; active player cannot build while an offer awaits a pick; gold in an offer is ordinary (a responder without the wanted grain but with gold cannot accept).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(cloudwrights): trading post and player trade offers`.

### Task 9: Cloudwrights — card market, charters, events, monuments

**Files:**
- Modify: `src/definition.ts`; Create: `src/moves/cards.ts`; Test: `src/__tests__/cards.test.ts`

**Interfaces:**
- Consumes: `CARDS`, `CardKey`, `hasCharter` (Task 5), `explore` (Task 7), `awaitAnswers` (Task 1).
- `buyCard {card: EntityId}` — card in a market slot; paid with `payWithWild`; a charter the player already holds is rejected; card moves to `cards:<p>`; the slot refills from the deck top (or stays empty).
- `playEvent {card, hex?: HexKey, edges?: EdgeId[], take?: Bag<Base>}` — own unplayed event; one per turn (`turn.eventPlayed`). Tailwind: `turn.freeBridges += 2` (free bridges then built with `build`); Windfall: `take` totals 2; Gale: `hex` as `moveStorm`; Expedition: `hex` face down and a corner of it is on one of the player's bridges → `explore`; Levy: `api.awaitAnswers(others with a non-empty hand, ['levyGive'])`. Card → `discard`.
- `levyGive {resource: Resource}` — awaited player gives 1 of a resource they hold to the active player.

- [ ] **Step 1: Write failing tests:** card counts sum to 30 and match the spec table; buying refills the slot, empty deck leaves it empty; a second copy of a held charter is rejected; second event in a turn rejected; each event's effect (Tailwind two free bridges then normal cost; Windfall exactly 2 non-gold; Gale; Expedition needs adjacency and pays gold; `levy skips players with empty hands`, and with every hand empty creates no awaiting); monuments add printed points to `pointsOf`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(cloudwrights): card market with charters, events and monuments`.

### Task 10: Cloudwrights — bot and simulation

**Files:**
- Create: `src/bot.ts`, `src/scripts/simulate.ts`; Test: `src/__tests__/bot.test.ts`

**Interfaces:**
- Produces: `chooseBotMove(s: GameState<CloudwrightsG>, player: PlayerId, rng: Rng): MoveRequest` (a `BotFn`); `simulate(o: {players: number; seed: number; maxTurns?: number}): {winner: PlayerId | null; turns: number}`.
- Heuristics per spec §5.4. The bot never reads `frontier:*` zones.

- [ ] **Step 1: Write failing tests:**
  - every returned move is in `enumerateLegal` across 30 seeded full games (2, 3, 4 players);
  - all those games end with a winner within 600 turns (`simulate`);
  - the bot answers offers (accepts an offer that makes a village affordable, declines one giving away its last stone when it is saving for a village);
  - the bot returns a legal `endTurn` discard when over the limit, and a legal `levyGive`;
  - `chooseBotMove(s, p, rngA)` equals `chooseBotMove(playerView(s, p), p, rngA')` for 20 mid-game states (same seed for both rngs) — the bot ignores hidden tiles.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS). Tune card costs in `cards.ts` if the average game is under 60 or over 300 turns; note any change in the commit message.
- [ ] **Step 5: Commit** `feat(cloudwrights): easy bot and simulation`.

### Task 11: Cloudwrights — scenarios and rulebook

**Files:**
- Modify: `src/scenarios.ts`; Create: `src/rules.en.ts`; Test: `src/__tests__/{scenarios,rules,manifest}.test.ts`

**Interfaces:**
- Produces: `cloudwrightsScenarios: Record<string, Scenario<CloudwrightsG>>` with at least `setup`, `production`, `nudge`, `storm`, `explore`, `trade`, `market`, `winning`; `cloudwrightsRules: RuleBook` (sections in `SECTION_ORDER`); `cloudwrightsManifest` (`accent: '#5b8fd9'`, `minutes: 45`, tagline about building bridges across floating islands and trading with rivals).

- [ ] **Step 1: Write failing tests:** every scenario's script runs (`runScript`) without rejection; `validateRuleBook(cloudwrightsRules, Object.keys(cloudwrightsScenarios))` returns `[]`; the rulebook states the numbers from the spec (test that the text contains `12 points`, `10`, `3 offers`, `1 gold`); at least 4 diagrams.
- [ ] **Step 2–4:** run (FAIL), write scenarios and rules, run (PASS). Rulebook prose: plain English, short sentences, same voice as `games/gem-guild/src/rules.en.ts`.
- [ ] **Step 5: Commit** `feat(cloudwrights): teaching scenarios and rulebook`.

### Task 12: View — the sky-island diorama (static scene)

**Files:**
- Create: `view/theme.ts`, `view/layout.ts`, `view/cameras.ts`, `view/Islands.tsx`, `view/pieces.tsx`, `view/Sky.tsx`, `view/CloudwrightsTable.tsx` (exports `CloudwrightsScene`, `CLOUDWRIGHTS_STAGE`), `view/index.ts`, `view/strings.en.ts`
- Test: `view/__tests__/{layout,scene}.test.ts(x)`

**Interfaces:**
- Produces: `tileWorld(k: HexKey): {x,y,z}`, `cornerWorld(c)`, `edgeWorld(e): {x,y,z,angle}` (from `hexToPixel`/`cornerToPixel`, tile size from `theme.ts`); `CloudwrightsScene(p: GameViewProps<CloudwrightsG>)`; `CLOUDWRIGHTS_STAGE` in the `WebGameModule.stage` shape.
- Look (spec §5.5): floating island chunks with rocky undersides and small waterfalls, props per kind (pines, wheat, stone blocks, crystal spires, gold seams), die face on a standing stone, face-down tiles wrapped in cloud, rope bridges, tents, cottages with windmills, storm cloud with rain, dice tray platform, sky gradient background. Seeded prop placement like Lily Leap's `props.ts`.

- [ ] **Step 1: Write failing tests:** every board corner/edge has a distinct world position; neighbouring tiles' centres are one tile-width apart; the scene renders one mesh group per tile, cloud wrap only on face-down tiles, a building per `g.buildings`, a bridge per `g.bridges`, the storm only when `g.storm` is set (react-three test renderer, like `games/gem-guild/view/__tests__/scene.test.tsx`).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS). The look is checked by eye in the browser after Task 15 wires the game in.
- [ ] **Step 5: Commit** `feat(cloudwrights): sky-island diorama scene`.

### Task 13: View — interaction, action panel and trade UI

**Files:**
- Create: `view/selection.ts`, `view/ActionPanel.tsx`, `view/TradePanel.tsx`; Modify: `view/CloudwrightsTable.tsx`
- Test: `view/__tests__/{selection,hud}.test.ts(x)`

**Interfaces:**
- `selection.ts` (pure): `type Mode = 'idle'|'bridge'|'camp'|'village'|'storm'|'event'`; `targetsFor(view, actor, mode): string[]` (from `enumerateLegal`, so highlights never disagree with the rules); `moveFor(mode, target, extra?): MoveRequest`.
- `ActionPanel`: Roll; nudge ± per die with gold cost; Produce; build buttons with costs (disabled when unaffordable); market strip (4 cards, Buy); own cards with Play for events; trading post; End turn with a discard picker when over the limit.
- `TradePanel`: composer (give/want steppers, recipient select incl. "Everyone", Offer); answer prompt for the awaited player ("Mara offers 2 timber for 1 crystal — Accept / Decline", Accept disabled with reason when they can't pay); partner picker for the active player.
- Copy in `strings.en.ts`.

- [ ] **Step 1: Write failing tests:** `targetsFor` equals the legal `at`s from `enumerateLegal` for each mode; the answer prompt shows for the awaited human and its Accept submits `{move:'answer', payload:{accept:true}}`; Accept is disabled with a reason when the hand can't pay; End turn with 12 resources opens the discard picker and submits exactly 2.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(cloudwrights): action panel, building picks and trade UI`.

### Task 14: View — animations

**Files:**
- Create: `view/steps.ts`, `view/animations.ts`; Modify: `view/CloudwrightsTable.tsx`; Test: `view/__tests__/animations.test.ts`

**Interfaces:**
- `planSteps(events: GameEvent[]): Step[]` mapping `Rolled` (dice tumble), `Produced` (resource icons float from tiles to player panels), `Flipped` (cloud dissolves, tile rises), `Built` (piece drops in), `StormMoved` (cloud drifts), `Traded` (icons cross between panels); unknown events → no step. Uses the renderer animation queue and reduced-motion like Gem Guild's `animations.ts`; `onAnimationsDone` fires once per batch.

- [ ] **Step 1: Write failing tests:** each event type maps to its step with the right ids; an empty batch calls `onAnimationsDone` immediately; reduced motion yields zero-duration steps.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(cloudwrights): dice, harvest, flip, build and storm animations`.

### Task 15: Overlay, web wiring, smoke test and docs

**Files:**
- Create: `view/CloudwrightsOverlay.tsx` (exports `CloudwrightsOverlay`, `CloudwrightsReveal`)
- Modify: `apps/web/package.json` (dep `@obg/cloudwrights`), `apps/web/lib/games.ts`, `apps/web/lib/game-modules.ts` (`handoff: false`), `apps/web/e2e/smoke.spec.ts`, `README.md` (game list + screenshot), `docs/assets/screenshots/cloudwrights.png`
- Test: `apps/web/lib/__tests__/{games,game-modules}.test.ts`, `view/__tests__/hud.test.tsx`

**Interfaces:**
- Overlay: turn banner (whose turn, plus "waiting for X" while `ctx.awaiting` is set), per-player panel with public hand counts by resource, points, pieces left, cards held, banner holder.

- [ ] **Step 1: Write failing tests:** catalogue lists `cloudwrights`; `findRuleBook('cloudwrights')` is defined; the module has `handoff: false`; overlay shows "Waiting for Bo" when `ctx.awaiting.players[0] === 'p1'`.
- [ ] **Step 2: Add the Playwright smoke test:** start a 2-seat match (human vs bot) at `/play/local/cloudwrights`, complete the opening placement by clicking highlighted spots (or a fixed seed's spots), roll, make an offer to the bot and see an "accepted" or "declined" result in the log/panel.
- [ ] **Step 3: Run** `pnpm vitest run apps/web games/cloudwrights` and `pnpm --filter @obg/web exec playwright test` — Expected: PASS. Then `pnpm typecheck && pnpm lint && pnpm vitest run` for the whole repo — PASS.
- [ ] **Step 4:** Take a 1280×800 screenshot of a mid-game table into `docs/assets/screenshots/cloudwrights.png`; add Cloudwrights to the README.
- [ ] **Step 5: Commit** `feat(cloudwrights): HUD, web wiring, smoke test and README`.
