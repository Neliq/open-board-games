# Plan 1 — Monorepo, Engine & Lily Leap Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pnpm/Turborepo monorepo with a pure, general rules engine, reusable component logic (dice, stack, graph board, hidden roles, win), and the complete Lily Leap rules + easy bot — all headless and fully tested.

**Architecture:** `packages/engine` holds the generic entities-in-zones model, immutable state via Immer, seeded/forced RNG, a move runtime that returns `{ state, events }`, player views and scenarios. `packages/components` holds pure logic modules on top of the engine. `games/lily-leap` composes them. Nothing here imports React/Three/Next; a lint rule enforces it.

**Tech Stack:** TypeScript (strict), pnpm workspaces, Turborepo, Vitest, Immer, Zod, ESLint (flat config, typescript-eslint), GitHub Actions.

**Spec:** [docs/superpowers/specs/2026-12-05-lily-leap-first-slice-design.md](../specs/2026-12-05-lily-leap-first-slice-design.md) (stage 1 of §8). Later plans: Plan 2 = playable 3D hot-seat table; Plan 3 = rulebook + tutorial; Plan 4 = polish + Playwright.

## Global Constraints

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: false`, ESM only (`"type": "module"`).
- Use current stable versions of all dependencies at install time (`pnpm add <pkg>` without pinning old majors).
- If `pnpm` is not on PATH, run every `pnpm …` command as `corepack pnpm …` (run `corepack enable pnpm` once if allowed). Root `package.json` declares `"packageManager": "pnpm@<current>"`.
- Package names: `@obg/config`, `@obg/engine`, `@obg/components`, `@obg/lily-leap`.
- **Purity:** files in `packages/engine/**`, `packages/components/**`, `games/*/src/**` must not import `react`, `react-dom`, `three`, `@react-three/*`, `next`, `next/*`, `@obg/renderer`, `@obg/ui`.
- Original content only. Frog colors: `green, blue, yellow, red, purple`. Die faces: `1, 1, 2, 2, 3, ↩` (↩ stored as `-1`). Players 2–5.
- Commit messages: Conventional Commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Illegal or forged move payloads** (die not in pool, path not among legal paths, unknown color) → rejected with an error, state unchanged.
2. **Moves out of turn or after game over** → rejected; no state change, no events.
3. **Forced RNG running out** in a scenario → throws a clear error naming the scenario cursor, never silently falls back to random.
4. **Movement across sunk pads and forks** (a fork branch whose next pad is sunk; ↩ from a pad whose `prev` is sunk) → sunk pads are skipped, never landed on.
5. **Player view leaks** → another player's secret color is never present anywhere in a redacted state (including entity props and zone lists).

Tests for each are added in the owning tasks (marked **[RF n]**).

---

## File Structure

```
package.json  pnpm-workspace.yaml  turbo.json  tsconfig.base.json  eslint.config.js  vitest.workspace.ts
.github/workflows/ci.yml
packages/config/        eslint purity rule export + test
packages/engine/src/
  types.ts        core types
  table.ts        entities/zones operations
  rng.ts          seeded + forced RNG
  turn-order.ts   clockwise turn order
  game.ts         defineGame + definition types
  runtime.ts      createMatch, applyMove, enumerateLegal
  views.ts        redactForViewer
  scenario.ts     Scenario type, createScenarioMatch, runScript
  index.ts
  __tests__/…     incl. tic-tac-toe fixture
packages/components/src/
  stack/logic.ts  dice/logic.ts  boards/graph/logic.ts  hidden-role/logic.ts  win/logic.ts
games/lily-leap/src/
  constants.ts board.ts state.ts setup.ts movement.ts sinking.ts winning.ts definition.ts bot.ts
  scripts/simulate.ts   __tests__/…
```

---

### Task 1: Monorepo scaffold, purity lint, CI

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.js`, `vitest.workspace.ts`, `.github/workflows/ci.yml`
- Create: `packages/config/package.json`, `packages/config/purity.js`, `packages/config/__tests__/purity.test.ts`
- Create: `packages/engine/package.json`, `packages/engine/tsconfig.json`, `packages/engine/src/index.ts` (empty export)

**Interfaces:**
- Produces: root scripts `pnpm build | typecheck | lint | test` (via turbo); `@obg/config/purity` exporting `purityRestrictedImports` (an ESLint `no-restricted-imports` options object) and `PURE_GLOBS: string[]`.

- [ ] **Step 1: Write workspace files.** `pnpm-workspace.yaml` includes `packages/*`, `games/*`, `apps/*`. `turbo.json` tasks: `build` (dependsOn `^build`), `typecheck`, `lint`, `test`. Packages are consumed as TS source (`"exports": { ".": "./src/index.ts" }`), so no build step is needed for engine/components/games yet. `tsconfig.base.json` per Global Constraints, `moduleResolution: "Bundler"`, `target: "ES2022"`.
- [ ] **Step 2: Write the failing test** `packages/config/__tests__/purity.test.ts`: lint, via the ESLint Node API with the repo's `eslint.config.js`, two in-memory files at path `packages/engine/src/x.ts`:
  - `import React from 'react'` → expect 1 error with ruleId `no-restricted-imports`
  - `import { produce } from 'immer'` → expect 0 errors
  - same React import at path `apps/web/x.ts` → expect 0 errors
- [ ] **Step 3: Run** `pnpm install && pnpm vitest run packages/config` → FAIL (purity.js missing).
- [ ] **Step 4: Implement** `purity.js` (paths list from Global Constraints, also patterns `@react-three/*`, `next/*`) and `eslint.config.js` applying it to `PURE_GLOBS = ['packages/engine/**', 'packages/components/**', 'games/*/src/**']`.
- [ ] **Step 5: Run** `pnpm vitest run packages/config` → PASS; `pnpm lint` → exit 0.
- [ ] **Step 6: CI.** `.github/workflows/ci.yml` on push/PR: checkout, setup pnpm + Node LTS, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- [ ] **Step 7: Commit** `chore: scaffold monorepo with purity lint and CI`.

---

### Task 2: Engine — types and table operations

**Files:** Create `packages/engine/src/types.ts`, `packages/engine/src/table.ts`; Test `packages/engine/src/__tests__/table.test.ts`

**Interfaces — Produces:**
```ts
export type PlayerId = string; export type EntityId = string; export type ZoneId = string;
export interface Entity<P = Record<string, unknown>> { id: EntityId; type: string; owner?: PlayerId; props: P }
export type Visibility = 'public' | 'owner' | 'hidden';
export interface Zone { id: ZoneId; ordered: boolean; visibility: Visibility; owner?: PlayerId; entities: EntityId[] } // ordered: index 0 = bottom
export interface Table { entities: Record<EntityId, Entity>; zones: Record<ZoneId, Zone> }
export type Position = 'top' | 'bottom' | number;

// table.ts — all functions mutate the given (draft) table and throw EngineError on misuse
export class EngineError extends Error {}
export function createTable(): Table
export function addZone(t: Table, z: Omit<Zone, 'entities'> & { entities?: EntityId[] }): void
export function addEntity(t: Table, e: Entity, zone: ZoneId, at?: Position): void
export function zoneOf(t: Table, id: EntityId): ZoneId          // throws if not found
export function moveEntities(t: Table, ids: EntityId[], to: ZoneId, at?: Position): void // keeps given order; default 'top'
export function entitiesIn(t: Table, zone: ZoneId): Entity[]
```

- [ ] **Step 1: Failing tests:** `addEntity` puts entity in zone; `moveEntities(['a','b'], 'z2')` removes both from their zones and appends `['a','b']` to the top of `z2` preserving order; `at: 'bottom'` prepends; `zoneOf` on unknown id throws `EngineError`; `addZone` with duplicate id throws; `addEntity` with duplicate id throws.
- [ ] **Step 2: Run** `pnpm vitest run packages/engine` → FAIL.
- [ ] **Step 3: Implement** `types.ts` and `table.ts`. `zoneOf` may scan zones (tables are small).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(engine): entities and zones table model`.

---

### Task 3: Engine — RNG (seeded and forced)

**Files:** Create `packages/engine/src/rng.ts`; Test `packages/engine/src/__tests__/rng.test.ts`

**Interfaces — Produces:**
```ts
export type RngState =
  | { kind: 'seeded'; seed: number; cursor: number }
  | { kind: 'forced'; values: number[]; cursor: number; label?: string };
export interface Rng { int(min: number, max: number): number; pick<T>(items: readonly T[]): T; shuffle<T>(items: readonly T[]): T[] }
export function createRng(state: RngState): Rng   // advances state.cursor in place (pass a draft)
```

- Seeded: mulberry32 over `seed + cursor` (deterministic per draw; `cursor++` each `int`).
- Forced: `int(min,max)` returns `values[cursor++]`; if exhausted throw `EngineError("Forced RNG exhausted at cursor N (label)")` **[RF 3]**; if value outside `[min,max]` throw `EngineError`.
- `pick` = `items[int(0, len-1)]`; `shuffle` = Fisher–Yates using `int`.

- [ ] **Step 1: Failing tests:** same seed → same 20 ints; different seeds differ; cursor increments by number of draws; forced `[3,1]` gives `int(1,6)` → 3 then 1; forced exhausted throws message containing `exhausted` **[RF 3]**; forced out-of-range throws; `shuffle` with forced `[0,0,0]` on `[a,b,c,d]` is deterministic and a permutation.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(engine): seeded and forced RNG`.

---

### Task 4: Engine — game definition, runtime, turn order, phases (+ tic-tac-toe fixture)

**Files:** Create `packages/engine/src/game.ts`, `turn-order.ts`, `runtime.ts`; update `index.ts`; Test `packages/engine/src/__tests__/tictactoe.fixture.ts`, `runtime.test.ts`

**Interfaces — Consumes:** Task 2 types/table, Task 3 RNG. **Produces:**
```ts
export interface GameEvent { type: string; [k: string]: unknown }
export interface GameOver { winners: PlayerId[]; reason?: string }
export interface Ctx { players: PlayerId[]; currentPlayer: PlayerId; turn: number; phase: string; rng: RngState; gameover?: GameOver }
export interface GameState<G> { table: Table; g: G; ctx: Ctx }
export interface MoveApi<P> { player: PlayerId; payload: P; rng: Rng; emit(e: GameEvent): void; endTurn(): void; setPhase(p: string): void; endGame(o: GameOver): void }
export interface MoveDef<G, P> {
  payload: z.ZodType<P>;
  isLegal?(s: GameState<G>, player: PlayerId, payload: P): true | string;   // string = reason
  enumerate(s: GameState<G>, player: PlayerId): P[];
  apply(draft: GameState<G>, api: MoveApi<P>): void;                       // draft = Immer draft
}
export interface TurnOrder { first(players: PlayerId[], rng: Rng): PlayerId; next(ctx: Ctx): PlayerId }
export interface GameDefinition<G, M extends Record<string, unknown>> {
  id: string; players: { min: number; max: number };
  setup(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: G };
  moves: { [K in keyof M]: MoveDef<G, M[K]> };
  phases?: Record<string, { moves: (keyof M)[] }>; startPhase?: string;  // default single phase 'main' allowing all moves
  turnOrder?: TurnOrder;                                                  // default clockwise
  endIf?(s: GameState<G>): GameOver | undefined;                          // checked after every move
  playerView?(s: GameState<G>, viewer: PlayerId | 'spectator'): GameState<G>;
}
export function defineGame<G, M extends Record<string, unknown>>(d: GameDefinition<G, M>): GameDefinition<G, M>
export const turnOrder: { clockwise(): TurnOrder }       // first = rng.pick(players)
export type MoveRequest = { move: string; payload: unknown };
export type MoveResult<G> = { ok: true; state: GameState<G>; events: GameEvent[] } | { ok: false; error: string };
export function createMatch<G>(def: GameDefinition<G, any>, o: { players: PlayerId[]; seed: number }): GameState<G>
export function applyMove<G>(def: GameDefinition<G, any>, s: GameState<G>, player: PlayerId, req: MoveRequest): MoveResult<G>
export function enumerateLegal<G>(def: GameDefinition<G, any>, s: GameState<G>, player: PlayerId): MoveRequest[]
```
- `applyMove` order: reject if `gameover` ("game over") **[RF 2]**, if `player !== currentPlayer` ("not your turn") **[RF 2]**, unknown move, move not allowed in phase, Zod parse failure, `isLegal` string **[RF 1]**; then `produce` with Immer, run `apply`, then `endIf`; `endTurn()` advances `currentPlayer` via turn order and `turn++`, emits `{type:'TurnEnded'}`. On rejection, the input state object is returned untouched (no events).
- `createMatch` validates player count against `def.players` (throws `EngineError`).

- [ ] **Step 1: Write the fixture** `tictactoe.fixture.ts`: zones `cell:0..8` (ordered, public), one entity per placed mark; move `place: {cell: number}` legal iff cell empty; `endIf` = three in a row → winner, full board → `winners: []`, `reason: 'draw'`.
- [ ] **Step 2: Failing tests** (`runtime.test.ts`): `createMatch` with seed 1 picks a deterministic first player; legal `place` returns `ok`, emits `TurnEnded`, switches player; occupied cell → `ok:false`, original state `===` returned; wrong player → `"not your turn"` **[RF 2]**; payload `{cell:'x'}` → `ok:false` **[RF 1]**; X wins row 0-1-2 → `ctx.gameover.winners` = [X] and further moves → `"game over"` **[RF 2]**; `enumerateLegal` on empty board → 9 requests; 3 players for a 2-player def → throws.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement.** **Step 5: Run** → PASS.
- [ ] **Step 6: Commit** `feat(engine): game definitions, move runtime and turn order`.

---

### Task 5: Engine — player views and scenarios

**Files:** Create `packages/engine/src/views.ts`, `scenario.ts`; Test `views.test.ts`, `scenario.test.ts`

**Interfaces — Produces:**
```ts
export function redactForViewer<G>(s: GameState<G>, viewer: PlayerId | 'spectator'): GameState<G>
// zones with visibility 'hidden', or 'owner' where owner !== viewer: each entity replaced by { id: <same>, type: 'hidden', props: {} } and owner removed
export interface Scenario<G> {
  id: string; players: PlayerId[]; seed?: number;              // seed default 0
  setup?(draft: GameState<G>): void;                            // runs after def.setup, before forcing
  forcedRolls?: number[];                                       // if present, ctx.rng becomes forced after setup
  script?: Array<{ player: PlayerId; move: string; payload: unknown }>;
}
export function createScenarioMatch<G>(def: GameDefinition<G, any>, sc: Scenario<G>): GameState<G>
export function runScript<G>(def: GameDefinition<G, any>, sc: Scenario<G>): Array<{ state: GameState<G>; events: GameEvent[] }>  // throws EngineError naming step index if a scripted move is rejected
```
- [ ] **Step 1: Failing tests:** redaction hides owner zone from other player and spectator but not from owner; **no string of the hidden entity's props appears in `JSON.stringify(redacted)`** **[RF 5]**; scenario with `forcedRolls` yields `ctx.rng.kind === 'forced'`; `runScript` on a tic-tac-toe script returns one entry per step and final gameover; script with an illegal step throws mentioning the step index.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (entity ids of hidden entities stay stable so the renderer can animate them). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(engine): player views and scenarios`.

---

### Task 6: Components — stack, dice, win

**Files:** Create `packages/components/package.json` (exports `./stack`, `./dice`, `./boards/graph`, `./hidden-role`, `./win` → `src/<name>/logic.ts`), `src/stack/logic.ts`, `src/dice/logic.ts`, `src/win/logic.ts`; Tests alongside in `src/*/logic.test.ts`

**Interfaces — Consumes:** engine `Table`, `Rng`, `GameState`, `GameOver`. **Produces:**
```ts
// stack
export function groupFrom(t: Table, zone: ZoneId, entity: EntityId): EntityId[]   // entity + everything above, bottom→top
export function moveGroup(t: Table, group: EntityId[], to: ZoneId): void           // onto top, order kept
export function heightOf(t: Table, entity: EntityId): number                       // 0 = bottom
// dice
export interface DieProps { faces: (number)[]; faceIndex: number; [k: string]: unknown }
export function dieValue(e: Entity<DieProps>): number
export function rollDice(t: Table, ids: EntityId[], rng: Rng): Record<EntityId, number> // sets faceIndex, returns values
// win
export type EndCondition<G> = (s: GameState<G>) => GameOver | undefined
export function anyOf<G>(...c: EndCondition<G>[]): EndCondition<G>                // first non-undefined
```
- [ ] **Step 1: Failing tests:** `groupFrom` on middle of `[a,b,c]` → `[b,c]`; `moveGroup` onto `[x]` → `[x,b,c]`, source left `[a]`; `heightOf`; `rollDice` with forced `[5,0]` on two dice with faces `[1,1,2,2,3,-1]` → values `-1` and `1`; `anyOf` returns the first defined result.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(components): stack, dice and win logic`.

---

### Task 7: Components — graph board and hidden roles

**Files:** Create `src/boards/graph/logic.ts`, `src/hidden-role/logic.ts`; Tests alongside

**Interfaces — Produces:**
```ts
export type NodeId = string;
export interface Hex { q: number; r: number }
export interface GraphNode { id: NodeId; hex: Hex; next: NodeId[]; prev: NodeId[]; back?: NodeId; tags: string[] }
export interface GraphBoard { nodes: Record<NodeId, GraphNode>; start: NodeId; goal: NodeId }
export type Skip = (id: NodeId) => boolean
export function forwardPaths(b: GraphBoard, from: NodeId, steps: number, skip: Skip): NodeId[][]
  // every distinct path of `steps` counted (non-skipped) nodes; skipped nodes are passed over and NOT included;
  // a path reaching b.goal stops there (may be shorter); paths exclude `from`
export function backwardTargets(b: GraphBoard, from: NodeId, skip: Skip): NodeId[] // one counted step via prev, skipping skipped nodes
export function backTarget(b: GraphBoard, from: NodeId, skip: Skip): NodeId        // follow `back` links past skipped nodes
export function distanceToGoal(b: GraphBoard, from: NodeId, skip: Skip): number     // fewest counted steps (BFS over next)
export function hexToPixel(h: Hex, size: number): { x: number; z: number }         // pointy-top axial
// hidden-role
export function assignRoles<R>(players: PlayerId[], roles: readonly R[], rng: Rng): Record<PlayerId, R> // distinct roles via shuffle
```
- [ ] **Step 1: Failing tests** on a small fixture graph `S→a→{b1,c1}; b1→m; c1→c2→m; m→G`: `forwardPaths(S,2)` = `[[a,b1],[a,c1]]`; `forwardPaths(a,2)` = `[[b1,m],[c1,c2]]`; with `b1` skipped `forwardPaths(a,1)` = `[[m],[c1]]` **[RF 4]**; overshoot `forwardPaths(m,3)` = `[[G]]`; `backwardTargets(m)` = `[b1,c2]`, with `c2` skipped → `[b1,c1]` **[RF 4]**; `distanceToGoal(S)` = 4 (S→a→b1→m→G); `assignRoles` gives distinct roles and is deterministic for a seed.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(components): graph board and hidden roles`.

---

### Task 8: Lily Leap — constants, board and state shape

**Files:** Create `games/lily-leap/package.json` (`@obg/lily-leap`, deps `@obg/engine`, `@obg/components`, `zod`, `immer`), `src/constants.ts`, `src/board.ts`, `src/state.ts`; Test `src/__tests__/board.test.ts`

**Interfaces — Produces:**
```ts
// constants.ts
export const FROG_COLORS = ['green','blue','yellow','red','purple'] as const; export type FrogColor = typeof FROG_COLORS[number];
export const DIE_FACES = [1,1,2,2,3,-1] as const; export const BACK = -1;
export const SINK_ON_LANDING = 2; export const REROLL_WHEN_POOL_SIZE = 2;
export const ids = { frog: (c: FrogColor) => `frog:${c}`, die: (c: FrogColor) => `die:${c}`, role: (c: FrogColor) => `role:${c}`,
                     pad: (n: NodeId) => `pad:${n}`, secret: (p: PlayerId) => `secret:${p}`,
                     BANK: 'bank', POOL: 'pool', USED: 'used', UNUSED_ROLES: 'roles:unused' };
// board.ts
export const BOARD: GraphBoard     // start 'bank', goal 'lotus'
export const CRACKED: ReadonlySet<NodeId>
// state.ts
export interface LilyLeapG { landings: Record<NodeId, number>; sunk: NodeId[]; lastMover?: FrogColor }
```
**Board (from spec diagram)** — node ids, `next` links:
`bank→a1→a2→a3`; `a3→{x1,y1}`; `x1→x2→x3→c1`; `y1→y2→y3→y4→c1`; `c1→c2`; `c2→{u1,v1}`; `u1→u2→d1`; `v1→v2→v3→d1`; `d1→d2→d3→lotus`. `prev` is the inverse. `back` = the single `prev`, except merge nodes `c1.back = x3`, `d1.back = u2`. Initial `CRACKED = {a2, y3, u1, d2}` (tunable in Task 12). Hex coords: builder's choice, unique, adjacent along every link.

- [ ] **Step 1: Failing tests:** 20 pads excluding bank/lotus; `next`/`prev` are inverse; every link joins hex-adjacent cells; `distanceToGoal(bank)` = 14 (via `x` and `u` channels); **layout constraint:** no cracked node is `a1`, has more than one `prev`, or has a `back` that is cracked or `bank`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(lily-leap): board, constants and state`.

---

### Task 9: Lily Leap — setup and movement

**Files:** Create `src/setup.ts`, `src/movement.ts`, `src/definition.ts`; Test `src/__tests__/movement.test.ts`

**Interfaces — Consumes:** Tasks 2–8. **Produces:**
```ts
export type TakeDiePayload = { color: FrogColor; path: NodeId[] }  // path of nodes traversed; [] = no movement
export function setupLilyLeap(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: LilyLeapG }
export function frogNode(t: Table, c: FrogColor): NodeId            // 'bank' | pad node | 'lotus'
export function legalPaths(s: GameState<LilyLeapG>, c: FrogColor): NodeId[][] // [] option only for ↩ on bank
export const lilyLeap: GameDefinition<LilyLeapG, { takeDie: TakeDiePayload }>
```
- Setup: zones `bank` (unordered, public), `pad:<id>` for every node incl. `lotus` (ordered, public), `pool`/`used` (unordered public), `secret:<p>` (visibility `owner`), `roles:unused` (`hidden`). 5 frogs in bank, 5 dice in pool rolled with `rng`, roles via `assignRoles`; unassigned role entities go to `roles:unused`. Emits nothing (setup).
- `takeDie` legality **[RF 1]**: die `die:<color>` in `pool`; `path` deep-equals one of `legalPaths`. Value `v = dieValue`; `v>0` → `forwardPaths(BOARD, node, v, isSunk)`; `v=-1` → bank: `[[]]`, else `backwardTargets(...)` each wrapped as `[t]`.
- Apply: die `pool→used`; group = `[frog]` if in bank else `groupFrom(pad zone, frog)`; destination `bank` → move to bank (un-stacked, unordered) else `moveGroup` onto `pad:<last>`. Emit `DieTaken {color, value}`, `GroupMoved {frogs, path}`. Set `g.lastMover`. (Sinking, reroll, winning in Tasks 10–11; `endTurn()` here.)

- [ ] **Step 1: Failing tests** (use `createScenarioMatch` with `setup` placing frogs/dice and `forcedRolls`):
  - first move from bank with value 2 → path `[a1,a2]`, frog alone on `a2`
  - stacking: `a2=[green, blue]`; move green by 1 → `a3=[...,green,blue]`; move blue only → green stays
  - landing on occupied pad puts group on top
  - fork: from `a3` value 1 → legal paths `[[x1],[y1]]`; payload `[x1]` accepted
  - ↩ from `a1` with `[green,blue]` → both in bank; ↩ while on bank → path `[]`, nothing moves, die used
  - ↩ at merge `c1` → choices `x3`, `y4`
  - forged path `[a3]` for value 2 → `ok:false`, state unchanged **[RF 1]**; die already used → `ok:false` **[RF 1]**; unknown color → `ok:false` **[RF 1]**
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(lily-leap): setup and frog movement`.

---

### Task 10: Lily Leap — sinking pads and dice reroll

**Files:** Create `src/sinking.ts`; modify `src/definition.ts`; Test `src/__tests__/sinking.test.ts`

**Interfaces — Produces:** `export function resolveLanding(draft: GameState<LilyLeapG>, node: NodeId, emit: (e: GameEvent) => void): void` and `export function maybeReroll(draft, rng, emit): void`.
- Landing counts only when a moving group ends on a pad (not bank/lotus, not wash-back). On a `CRACKED` pad reaching `SINK_ON_LANDING`: push to `g.sunk`, move whole stack to `backTarget(...)` on top, emit `PadSank {node}`, `StackWashedBack {from, to, frogs}`.
- After each move, if `pool` has exactly `REROLL_WHEN_POOL_SIZE` dice: move all `used` back to `pool`, `rollDice` all 5, emit `DiceRolled {values}`.

- [ ] **Step 1: Failing tests:** first landing on `a2` → not sunk, `landings.a2 = 1`; second → `a2` sunk, its stack now on top of `a1` in order, events `PadSank`, `StackWashedBack`; washed-back arrival on `a1` doesn't increment `landings.a1`; once sunk, from `a1` value 1 → path `[a3]` (skips `a2`) **[RF 4]**; ↩ from `a3` with `a2` sunk → `[a1]` **[RF 4]**; after 3rd die taken (pool 2) → pool 5, `used` 0, `DiceRolled` emitted; after 2nd die taken (pool 3) → no reroll.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(lily-leap): sinking pads and dice reroll`.

---

### Task 11: Lily Leap — winning and player view

**Files:** Create `src/winning.ts`; modify `src/definition.ts`; Test `src/__tests__/winning.test.ts`

**Interfaces — Produces:** `export function decideWinners(s: GameState<LilyLeapG>, mover: FrogColor): GameOver` and `lilyLeap.playerView = redactForViewer`; `export function ownerOf(t: Table, c: FrogColor): PlayerId | undefined`.
- When the moving group's destination is `lotus`: `endGame(decideWinners(...))`, emit `GameWon {winners, mover}` and `RolesRevealed {roles: Record<PlayerId, FrogColor>}`.
- Owned mover → `[owner]`. Unowned → owned frog(s) with min `distanceToGoal` (bank counts from `bank`); same node → higher `heightOf` wins; different nodes tied → all of them (shared).

- [ ] **Step 1: Failing tests:** owned mover carrying others wins alone; unowned mover → closest owned frog wins; same-pad tie → top frog's owner; different-pad tie → both owners; moves after win → `"game over"` **[RF 2]**; `playerView(state,'p1')` JSON contains p1's color role but not p2's, spectator sees none **[RF 5]**; after game over, `RolesRevealed` event lists all roles.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(lily-leap): winning rules and player view`.

---

### Task 12: Lily Leap — easy bot and balance simulation

**Files:** Create `src/bot.ts`, `src/scripts/simulate.ts`, `src/index.ts`; Test `src/__tests__/bot.test.ts`; add script `"simulate": "tsx src/scripts/simulate.ts"` to the package.

**Interfaces — Produces:**
```ts
export function chooseBotMove(s: GameState<LilyLeapG>, player: PlayerId, rng: Rng): MoveRequest
// with probability 0.5 (rng.int(0,1)===0) pick uniformly among legal moves of the bot's own color if any; otherwise uniformly among all legal moves
export { lilyLeap, FROG_COLORS, BOARD, CRACKED, legalPaths, frogNode, ownerOf, chooseBotMove } // index.ts
```
- [ ] **Step 1: Failing tests:** bot move is always in `enumerateLegal`; same seed → same move; full bot-vs-bot game for seeds 1..50 with 2–5 players always ends with `gameover` within 200 turns.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Simulate.** `pnpm --filter @obg/lily-leap simulate -- --games 1000` prints average turns, average game length, win share per seat and per frog color, % shared wins. Target: average ≤ 45 turns (~15 min), no seat > 1.5× its fair share. If off target, adjust `CRACKED` (and only that) and re-run; record the final numbers in the commit message.
- [ ] **Step 6: Full check** `pnpm typecheck && pnpm lint && pnpm test` → all green.
- [ ] **Step 7: Commit** `feat(lily-leap): easy bot and balance simulation`.
