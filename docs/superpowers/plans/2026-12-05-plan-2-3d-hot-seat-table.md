# Plan 2 — Playable 3D Hot-Seat Lily Leap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lily Leap is playable start to finish in the browser on one device. It supports 2–5 seats, and each seat is a human or an easy bot. It has a plain 3D table, tweened dice, hop animations, a hand-off screen and a shadcn HUD.

**Architecture:**
- **Web app.** A Next.js app (`apps/web`) hosts a landing page and a client-only hot-seat route.
- **Shared packages:**
  - `@obg/ui` holds shadcn/Tailwind v4 components and generic HUD pieces.
  - `@obg/client` is the framework-free match store: hot-seat now, a network driver later.
  - `@obg/renderer` holds the R3F table, the camera rig and a **per-instance** animation queue.
- **Component views.** Reusable component views live next to their logic as `.tsx` files in `@obg/components`. Only `.ts` files there stay pure.
- **Game view.** Lily Leap's 3D view and overlay live in `games/lily-leap/view/`, outside the pure `src/`, and are exported as `@obg/lily-leap/view`.
- **Rendering flow:**
  - The UI always renders from `playerView(state, viewer)`, never from the full state.
  - Moves go through the real engine.
  - Events are animated, and then the next state is committed.

**Tech Stack:** Next.js 16 (App Router, Turbopack), React 19, three + @react-three/fiber 9 + @react-three/drei 10, Zustand 5 (`zustand/vanilla` in `@obg/client`), Tailwind CSS 4, shadcn (CLI 4), Vitest (+ jsdom + @testing-library/react, @react-three/test-renderer), eslint-plugin-react-hooks.

**Spec:** [docs/superpowers/specs/2026-12-05-lily-leap-first-slice-design.md](../specs/2026-12-05-lily-leap-first-slice-design.md), stage 2 of §8, with §5, §5.2–5.4 and §9.
- **Builds on:** Plan 1, merged in PR #2.
- **Not in this plan:**
  - Rapier physics dice, water shader, post-processing, sinking effects beyond a simple tilt and sink, win confetti. These are Plan 4.
  - The rulebook and tutorial (Plan 3), Playwright (Plan 4) and online play.

## Global Constraints

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, ESM only (`"type": "module"`). New packages extend `tsconfig.base.json`. Packages with TSX add `"jsx": "react-jsx"` and `"lib": ["ES2022", "DOM", "DOM.Iterable"]`.
- Use current stable versions at install time. Run pnpm as `npx -y pnpm@latest …` when `pnpm` isn't on PATH (pnpm 12). If a dependency needs a build script, add it to `allowBuilds:` in `pnpm-workspace.yaml`. Never disable `strictDepBuilds`.
- Package names: `@obg/ui`, `@obg/client`, `@obg/renderer`, and the app `@obg/web`. Workspace packages export raw TypeScript; the app lists every `@obg/*` package in `transpilePackages`.
- **Purity (updated in Task 1):**
  - These are pure and must not import `react`, `react-dom`, `three`, `@react-three/*`, `next`, `@obg/renderer` or `@obg/ui` (or any of their subpaths):
    - all of `packages/engine/**`;
    - `packages/components/**/*.ts` (`.ts` only);
    - all of `packages/client/**`;
    - all of `games/*/src/**`.
  - View code may use them in these places only:
    - `packages/components/**/*.tsx`;
    - `packages/renderer/**`;
    - `packages/ui/**`;
    - `games/*/view/**`;
    - `apps/**`.
- **Secrecy in the UI:** every component that shows game state receives `def.playerView(state, viewer)`, never the raw state.
  - The viewer is the active human seat only after the hand-off is confirmed. Otherwise it is `'spectator'`.
  - A player's own color appears only through **Peek** (hold to show) or the hand-off screen.
- Original content only: procedural frogs and pads, no third-party models or textures. Frog colors: `green, blue, yellow, red, purple`.
- All user-facing strings live in `games/lily-leap/view/strings.en.ts` (game-specific) or `packages/ui/src/strings.en.ts` (generic). No literals in JSX, so a locale can be added later.
- Commit messages: Conventional Commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- CI runs `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test` and `build`. All must pass at the end of every task.

## Review Focus

1. **Input while busy:** clicks or moves submitted during an animation, during a bot turn or while the hand-off screen is up must be ignored. No double moves and no move by the wrong seat. Tests: Task 3 [RF1], Task 6 [RF1].
2. **Secret color leaks in the UI:** the table and HUD render from the spectator or active viewer's view. The hand-off screen shows only the next seat's color, and only while Peek is held. After game over, every color is shown. Tests: Task 3 [RF2], Task 7 [RF2].
3. **Seat mixes:**
   - 1 human + bots: no hand-off loop.
   - All bots: the game plays itself to the win screen.
   - 2 or more humans: a hand-off on every change of human seat.

   Tests: Task 3 [RF3].
4. **Branch choice with sunk pads, ↩ at merges, and ↩ from the bank (empty path):** the selection UI offers exactly the distinct choices `legalPaths` allows. The empty path is submitted with one confirm click. Tests: Task 6 [RF4].
5. **Bad URL or config:** an unknown `gameId` gives a 404. A bad `?seed=` or a seat count outside 2–5 is clamped or rejected with a message, never a crash. `next build` must not touch `window` (the canvas is client-only). Tests: Task 2 [RF5], Task 8 [RF5].

---

## File Structure

```
pnpm-workspace.yaml               (+ allowBuilds as needed)
eslint.config.js                  (react-hooks for *.tsx; purity globs updated)
.github/workflows/ci.yml          (+ pnpm build)
turbo.json                        (build outputs incl. .next/**, !.next/cache/**)
packages/config/purity.js         (PURE_GLOBS updated) + __tests__/purity.test.ts (new cases)
packages/ui/                      @obg/ui
  components.json  package.json  tsconfig.json  vitest.config.ts
  src/styles/globals.css          Tailwind v4 + shadcn theme tokens + @source globs
  src/lib/utils.ts                cn()
  src/components/*.tsx            shadcn: button card input label select dialog badge separator
  src/hud/PlayerPanel.tsx  HandOffScreen.tsx  TurnBanner.tsx  WinDialog.tsx  PeekButton.tsx
  src/strings.en.ts
packages/client/                  @obg/client (pure TS)
  src/local-match.ts              createLocalMatch(...) store
  src/handoff.ts                  needsHandoff(...)
  src/index.ts  + __tests__
packages/renderer/                @obg/renderer
  src/TableCanvas.tsx             Canvas, lights, ground, CameraRig
  src/camera.ts                   camera presets (pure)
  src/animation/queue.ts          createAnimationQueue (pure, per-instance)
  src/animation/tween.ts          easing, lerp3, hopArc (pure)
  src/animation/useAnimationQueue.ts
  src/Pickable.tsx                hover/click wrapper with highlight
  src/types.ts                    GameViewProps, GameClientModule
  src/index.ts  + __tests__
packages/components/src/
  dice/view.tsx  dice/faces.ts    Die mesh + roll tween; faceUpRotation (pure)
  boards/graph/view.tsx           HexBoard: pads from GraphBoard, highlight, sunk, onPadClick
  stack/layout.ts                 stackOffset(index) (pure)
games/lily-leap/
  src/manifest.ts                 pure: id, name, tagline, players, minutes, accent
  view/index.ts  LilyLeapTable.tsx  Frog.tsx  layout.ts  animations.ts  selection.ts
  view/LilyLeapOverlay.tsx  strings.en.ts  + view/__tests__
apps/web/                         @obg/web (Next.js 16)
  next.config.ts  postcss.config.mjs  components.json  tsconfig.json  package.json
  app/layout.tsx  app/page.tsx    landing + catalog
  app/play/local/[gameId]/page.tsx   server: validate id → <LocalGame>
  components/LocalGame.tsx        client: setup → table (dynamic import, ssr:false)
  components/SeatSetup.tsx  lib/games.ts  lib/seats.ts (pure) + __tests__
```

---

### Task 1: Purity split, lint and CI for view code, game manifest

**Files:**
- Modify: `packages/config/purity.js`, `packages/config/__tests__/purity.test.ts`, `eslint.config.js`, `turbo.json`, `.github/workflows/ci.yml`, root `package.json`, `packages/engine/src/game.ts` + `index.ts` (the `GameManifest` type)
- Create: `games/lily-leap/src/manifest.ts` (+ export from `src/index.ts`), `games/lily-leap/src/__tests__/manifest.test.ts`

**Interfaces:**
- Produces:
  - `PURE_GLOBS = ['packages/engine/**', 'packages/components/**/*.ts', 'packages/client/**', 'games/*/src/**']`.
  - `GameManifest = { id: string; name: string; tagline: string; players: { min: number; max: number }; minutes: number; accent: string }`. It's a pure type, added to `packages/engine/src/game.ts` and exported from `@obg/engine`, so generic packages such as the renderer and the app can use it without depending on a game.
  - `lilyLeapManifest: GameManifest`, in `games/lily-leap/src/manifest.ts`.

- [ ] **Step 1: Failing purity tests.** Add these cases to `purity.test.ts`:
  - `'packages/client/src/x.ts'` joins the PURE_FILES (every forbidden import errors).
  - `'packages/components/src/dice/view.tsx'`, `'games/lily-leap/view/x.tsx'` and `'packages/renderer/src/x.tsx'` importing `react` and `three` produce **0** purity errors.
  - `'packages/components/src/dice/faces.ts'` importing `three` produces 1 error.
- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/config`. Expected: the new cases FAIL.
- [ ] **Step 3: Update `PURE_GLOBS`** as given above.
- [ ] **Step 4: Add `eslint-plugin-react-hooks`.** Apply its recommended rules to `**/*.tsx` in `eslint.config.js`.
- [ ] **Step 5: Wire up the build.**
  - Turbo `build` outputs: `["dist/**", ".next/**", "!.next/cache/**"]`.
  - CI: add a `- run: pnpm build` step after test.
- [ ] **Step 6: Manifest test.** `lilyLeapManifest.id === lilyLeap.id`, `players` deep-equals `lilyLeap.players`, `name === 'Lily Leap'`, and `minutes === 15`. Write the manifest. The tagline is original copy, for example "Race, stack and bluff your frog across a sinking lily river."
- [ ] **Step 7: Run** `test`, `lint` and `typecheck`. All PASS.
- [ ] **Step 8: Commit** with the message `chore: split purity for view code, add react-hooks lint, CI build, lily-leap manifest`.

---

### Task 2: Next.js app + `@obg/ui` with Tailwind v4 and shadcn; landing page

**Files:**
- Create: `packages/ui/**` and `apps/web/**` (see File Structure). Skip `play/` and `components/LocalGame.tsx`; those come in Task 8.
- Modify: `pnpm-workspace.yaml` (allowBuilds if prompted), `pnpm-lock.yaml`

**Interfaces:**
- Consumes: `lilyLeapManifest` (Task 1).
- Produces:
  - `@obg/ui` package exports:
    - `./globals.css` → `src/styles/globals.css`
    - `./lib/utils` → `src/lib/utils.ts`
    - `./components/*` → `src/components/*.tsx`
    - `./hud` → `src/hud/index.ts`
  - The app imports `@obg/ui/globals.css` in `app/layout.tsx`.
  - `apps/web/lib/games.ts` exports `CATALOG: GameManifest[]`, which holds Lily Leap now. Task 8 extends the file with client modules.

- [ ] **Step 1: Scaffold `apps/web`.** Next 16 with the App Router, TypeScript and Turbopack.
  - `package.json` name is `@obg/web`, with scripts `dev`, `build`, `start` and `typecheck` (`next typegen && tsc --noEmit`, or `tsc --noEmit` if `typegen` isn't available).
  - `next.config.ts` has `transpilePackages: ['@obg/engine','@obg/components','@obg/lily-leap','@obg/ui','@obg/client','@obg/renderer']`. List only the packages that exist so far; add the others as their tasks land.
- [ ] **Step 2: Set up Tailwind v4 and shadcn in the monorepo**, per the shadcn monorepo docs.
  - Create `components.json` in **both** `packages/ui` and `apps/web`. Use the same `style`, `iconLibrary` and `baseColor` in both, and leave `tailwind.config` empty.
  - Aliases:
    - In `packages/ui`: `@obg/ui/components`, `@obg/ui/lib/utils`, `@obg/ui/hooks`, `@obg/ui/lib`.
    - In `apps/web`: `@/components`, and `ui: "@obg/ui/components"`.
  - Add `postcss.config.mjs` with `@tailwindcss/postcss` in the app.
  - `globals.css`:
    - Start with `@import "tailwindcss";`.
    - Add `@source` globs covering `packages/ui/src`, `packages/renderer/src`, `packages/components/src`, `games/*/view` and `apps/web`.
    - Add the shadcn theme tokens. Use a dark, water-and-lily palette; the exact colors are the builder's call.
  - Run `npx shadcn@latest add button card input label select dialog badge separator` **from `apps/web`**, so the files land in `packages/ui/src/components`.
- [ ] **Step 3: Landing page** (`app/page.tsx`, server component):
  - A hero with the project name and a one-line pitch.
  - A catalog grid of `Card`s from `CATALOG`, showing name, tagline, "2–5 players · ~15 min", and a **Play** button linking to `/play/local/lily-leap`.
  - Strings come from `apps/web/lib/strings.en.ts`.
- [ ] **Step 4: [RF5] Build check.**
  - Run `npx -y pnpm@latest build`. Expected: `next build` succeeds and `/` is prerendered static.
  - If Turbopack can't resolve the engine's `./x.js` → `x.ts` relative imports:
    - Record a Ruling.
    - Drop the `.js` suffixes in `packages/engine/src/**` to match the rest of the repo, which uses extensionless imports.
    - Re-run the build.
- [ ] **Step 5: Dev check.** Run `npx -y pnpm@latest --filter @obg/web dev`, load `/` and confirm the card renders with Tailwind styles. Stop the server afterwards.
- [ ] **Step 6: Run** `typecheck`, `lint`, `test` and `build`. All PASS.
- [ ] **Step 7: Commit** with the message `feat(web): Next.js app, @obg/ui with Tailwind v4 + shadcn, landing catalog`.

---

### Task 3: `@obg/client` — local hot-seat match store

**Files:**
- Create: `packages/client/{package.json,tsconfig.json,src/index.ts,src/local-match.ts,src/handoff.ts,src/__tests__/local-match.test.ts,src/__tests__/handoff.test.ts}`

**Interfaces:**
- Consumes: `GameDefinition`, `GameState`, `GameEvent`, `MoveRequest`, `MoveResult`, `createMatch`, `applyMove` and `createRng` from `@obg/engine`.
- Produces:

```ts
export type SeatKind = 'human' | 'bot';
export interface Seat { id: PlayerId; name: string; kind: SeatKind }
export type BotFn<G> = (s: GameState<G>, player: PlayerId, rng: Rng) => MoveRequest;
export interface LocalMatchState<G> {
  state: GameState<G>;                      // full authoritative state (never render this directly)
  pending: { events: GameEvent[]; next: GameState<G> } | null;  // being animated
  viewer: PlayerId | 'spectator';           // whose view the UI may render
  handoff: PlayerId | null;                 // seat waiting for "tap to continue"
  lastError: string | null;
  seats: Seat[];
}
export interface LocalMatch<G> {
  store: StoreApi<LocalMatchState<G>>;      // zustand/vanilla
  view(): GameState<G>;                     // def.playerView(shownState, viewer), shownState = state (pending not yet committed)
  viewFor(p: PlayerId): GameState<G>;       // for Peek / hand-off only
  canAct(): boolean;                        // human seat to move, no pending, no handoff, not game over
  submit(req: MoveRequest): MoveResult<G>;  // only when canAct(); otherwise returns {ok:false, kind:'illegal', error:'busy'}
  finishAnimation(): void;                  // commit pending → state; then recompute viewer/handoff
  confirmHandoff(): void;
  runBotTurn(): MoveResult<G> | null;       // plays one bot move if a bot is to move and nothing pending; else null
  restart(seed: number): void;
}
export function createLocalMatch<G>(o: {
  def: GameDefinition<G, any>; seats: Seat[]; seed: number; bot?: BotFn<G>; animate?: boolean; // animate:false commits immediately
}): LocalMatch<G>;
export function needsHandoff(seats: Seat[], lastHuman: PlayerId | null, next: PlayerId): boolean;
```

- **Bot randomness:** bots use their own `RngState { kind:'seeded', seed: seed ^ 0x5eed, cursor: 0 }`, kept inside the closure and never `state.ctx.rng`.
- **`needsHandoff`:**
  - Returns true only if `next` is a human seat, there are at least 2 human seats, and `next !== lastHuman`.
  - At the start of the game, `lastHuman = null`, so with at least 2 humans the first human gets a hand-off.
- **Viewer:**
  - The active human seat when no hand-off is pending.
  - `'spectator'` during a hand-off or a bot turn.
  - Also `'spectator'` once the game is over; at that point `playerView` reveals everything.

- [ ] **Step 1: Failing tests** (`local-match.test.ts`; use `lilyLeap` and `chooseBotMove` from `@obg/lily-leap` as the real game):
  - A legal human move with `animate:true` sets `pending` and leaves `state` unchanged. `finishAnimation()` commits it, and `pending` becomes null.
  - **[RF1]** These all return `{ok:false}` with no state change and no pending change:
    - `submit` while `pending` is set;
    - `submit` while `handoff` is set;
    - `submit` when the current seat is a bot;
    - `submit` after game over.
  - **[RF1]** An illegal payload sets `lastError` and keeps the state.
  - **[RF2]** In a 3-human game after `confirmHandoff()`:
    - `JSON.stringify(match.view())` contains the active seat's own role id and no other player's role id.
    - Before `confirmHandoff()`, `viewer === 'spectator'`, and the view contains no role ids at all.
  - **[RF3]** All bots (4 bot seats, seed 7): loop `runBotTurn(); finishAnimation()` until `state.ctx.gameover`, with a cap of 500 iterations. The game ends, `handoff` stays null throughout, and every view after game over shows all roles.
  - **[RF3]** 1 human + 2 bots: `handoff` is never set over a whole game where the human always plays `enumerateLegal(...)[0]`.
  - **[RF3]** 2 humans: `handoff` is set exactly when the human to move changes.
  - Determinism: two matches with the same seed and seats, both all bots, produce identical final states.
- [ ] **Step 2: Handoff tests.** Cover the truth table of `needsHandoff`:
  - 1 human → always false;
  - 2 humans, same seat again → false;
  - bot next → false;
  - `lastHuman` null with 2 humans → true.
- [ ] **Step 3: Run.** Expected: FAIL (module missing).
- [ ] **Step 4: Implement** with `createStore` from `zustand/vanilla`.
- [ ] **Step 5: Run** the tests. PASS. Also run `lint` (the purity rule covers this package).
- [ ] **Step 6: Commit** with the message `feat(client): local hot-seat match store with hand-off, bots and redacted views`.

---

### Task 4: `@obg/renderer` — table canvas, camera rig, per-instance animation queue, picking

**Files:**
- Create: `packages/renderer/**` (see File Structure) and `packages/renderer/vitest.config.ts` (environment `jsdom` for `*.test.tsx`; pure tests run in node)
- Modify: `apps/web/next.config.ts` (add the package to `transpilePackages`)

**Interfaces:**
- Produces:

```ts
// animation/tween.ts
export type Vec3 = readonly [number, number, number];
export const ease: { linear(t: number): number; inOutCubic(t: number): number; outBack(t: number): number };
export function lerp3(a: Vec3, b: Vec3, t: number): Vec3;
export function hopArc(a: Vec3, b: Vec3, t: number, height: number): Vec3; // y += 4*height*t*(1-t)
// animation/queue.ts
export interface AnimStep { duration: number /* seconds, >= 0 */; run(t: number): void /* t in [0,1] */; done?(): void }
export interface AnimationQueue { push(...s: AnimStep[]): void; tick(dt: number): void; busy(): boolean; clear(): void; onIdle(cb: () => void): () => void }
export function createAnimationQueue(): AnimationQueue;
// animation/useAnimationQueue.ts — creates one queue per component instance, ticks it in useFrame
export function useAnimationQueue(): AnimationQueue;
// camera.ts
export interface CameraPreset { position: Vec3; target: Vec3 }
export function overviewPreset(bounds: { min: Vec3; max: Vec3 }): CameraPreset;
// TableCanvas.tsx
export function TableCanvas(p: { children: ReactNode; camera: CameraPreset; className?: string }): JSX.Element;
// Pickable.tsx
export function Pickable(p: { enabled: boolean; highlighted?: boolean; onPick(): void; children: ReactNode }): JSX.Element;
// types.ts
export interface GameViewProps<G> {
  view: GameState<G>; pending: { events: GameEvent[]; next: GameState<G> } | null;
  canAct: boolean; onMove(r: MoveRequest): void; onAnimationsDone(): void;
}
export interface GameClientModule<G> {
  manifest: GameManifest; def: GameDefinition<G, any>; bot?: BotFn<G>;
  Table: ComponentType<GameViewProps<G>>; Overlay?: ComponentType<{ view: GameState<G>; seats: Seat[] }>;
}
```

- **Queue semantics:**
  - `tick` advances the current step. Leftover `dt` carries into the following steps.
  - Each step gets `run(1)` and then `done()` exactly once before the queue advances.
  - Zero-duration steps complete on the next `tick(0)`.
  - `onIdle` callbacks fire once each time the queue drains after being busy.
  - `clear()` drops pending steps without calling `done`.
  - There is no global state: two queues are independent.
- **TableCanvas:**
  - Uses `<Canvas shadows dpr={[1, 2]}>`.
  - Lights: ambient + a directional key light with shadows + a hemisphere light.
  - Includes a ground plane, drei `<OrbitControls>` limited to the upper hemisphere and 6–40 distance, and a `CameraRig` that moves to `camera` when it changes (eased).
  - The visual parameters are the builder's call.

- [ ] **Step 1: Failing pure tests.**
  - `tween.test.ts`:
    - `hopArc(a,b,0)=a`, `hopArc(a,b,1)=b`, and `hopArc` at 0.5 has `y = mid.y + height`;
    - `ease.inOutCubic(0)=0`, `ease.inOutCubic(1)=1`, monotonic.
  - `queue.test.ts`:
    - carry-over across steps: steps of 0.5 and 0.5 with `tick(0.75)` → step 1 done, step 2 at t=0.5;
    - `done` called once;
    - `onIdle` fires once after the last step, and fires again after a new push drains;
    - `clear`;
    - two queues are independent.
  - `camera.test.ts`: the overview target is the bounds center and the camera position is above it (y > max.y).
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** the pure modules, then the TSX components.
- [ ] **Step 4: Render smoke** (`TableCanvas.test.tsx` using `@react-three/test-renderer`):
  - `Pickable` with `enabled` fires `onPick` on a `click` event via `fireEvent`;
  - with `enabled=false` it doesn't.
- [ ] **Step 5: Run** test, lint and typecheck. PASS.
- [ ] **Step 6: Commit** with the message `feat(renderer): table canvas, camera rig, per-instance animation queue, picking`.

---

### Task 5: Component views — dice, hex graph board, stack layout

**Files:**
- Create:
  - `packages/components/src/dice/{faces.ts,view.tsx,faces.test.ts}`
  - `packages/components/src/boards/graph/view.tsx`
  - `packages/components/src/stack/{layout.ts,layout.test.ts}`
  - `packages/components/vitest.config.ts`, only if TSX tests are added
- Modify: `packages/components/package.json`:
  - exports `./dice/view`, `./boards/graph/view`, `./stack/layout`;
  - `react`, `three`, `@react-three/fiber` and `@react-three/drei` as `peerDependencies` and `devDependencies`;
  - the TSX tsconfig settings.

**Interfaces:**
- Consumes: `DieProps` and `dieValue` (dice logic), and `GraphBoard`, `NodeId` and `hexToPixel` (graph logic).
- Produces:

```ts
// dice/faces.ts (pure)
export function faceUpRotation(faceIndex: number): [number, number, number]; // euler XYZ so that face `faceIndex` points +Y
export function faceLabel(value: number): string; // -1 → '↩', n → String(n)
// dice/view.tsx
export function Die(p: { faces: readonly number[]; faceIndex: number; color: string; position: Vec3;
  rolling?: boolean /* tween spin then settle on faceIndex */; highlighted?: boolean; onPick?(): void; size?: number }): JSX.Element;
// boards/graph/view.tsx
export function HexBoard(p: { board: GraphBoard; size: number; sunk: ReadonlySet<NodeId>; tagColors?: Record<string, string>;
  highlight?: ReadonlyMap<NodeId, 'destination' | 'branch' | 'path'>; onPadClick?(n: NodeId): void }): JSX.Element;
// stack/layout.ts (pure)
export function stackOffset(index: number, pieceHeight: number): number; // index 0 = bottom → 0
```

- **Face order:** cube faces map to indices 0..5 as `+Y, -Y, +X, -X, +Z, -Z`.
- **Die labels:** each face is a `CanvasTexture`, drawn once and cached by `(label, color)`, showing the label.
- **HexBoard:**
  - One flat hexagonal cylinder per node at `hexToPixel(node.hex, size)`.
  - Pads tagged `cracked` show a visible crack (a darker inset ring is enough).
  - Sunk pads are not rendered, or are drawn as translucent water rings.
  - Highlighted pads glow with an emissive color per kind.
  - Clicking a pad calls `onPadClick` only when the pad is highlighted.

- [ ] **Step 1: Failing pure tests.**
  - For each faceIndex 0..5, rotating the matching face normal by `faceUpRotation(i)` gives approximately `(0,1,0)`. Use a small local rotation helper in the test; don't import `three` in the `.ts` file under test.
  - `faceLabel(-1) === '↩'` and `faceLabel(3) === '3'`.
  - `stackOffset(0,h) === 0` and `stackOffset(2,h) === 2h`.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** `faces.ts`, `layout.ts` and then the two views.
- [ ] **Step 4: Render smoke with test-renderer.**
  - `HexBoard` with `BOARD` from Lily Leap renders 22 pad meshes when no pads are sunk, and 21 when `sunk={a2}` (if sunk pads aren't rendered).
  - Clicking a non-highlighted pad doesn't call `onPadClick`.
- [ ] **Step 5: Run** test, lint (purity: the `.ts` files must not import `three`) and typecheck. PASS.
- [ ] **Step 6: Commit** with the message `feat(components): dice and hex board views, stack layout`.

---

### Task 6: Lily Leap 3D view — layout, frogs, selection, event animations

**Files:**
- Create: `games/lily-leap/view/{index.ts,layout.ts,selection.ts,animations.ts,Frog.tsx,LilyLeapTable.tsx,strings.en.ts}` and `games/lily-leap/view/__tests__/{layout,selection,animations}.test.ts`
- Modify: `games/lily-leap/package.json`:
  - export `"./view": "./view/index.ts"`;
  - peer and dev deps: react, three, R3F, drei, `@obg/renderer`, `@obg/components`;
  - tsconfig include `view` with the TSX settings.

**Interfaces:**
- Consumes:
  - `legalPaths`, `frogNode`, `dieAvailable`, `BOARD`, `FROG_COLORS`, `ids` and `LilyLeapG` from `src`;
  - `Die`, `HexBoard` and `stackOffset` (Task 5);
  - `GameViewProps`, `useAnimationQueue`, `hopArc`, `TableCanvas` and `overviewPreset` (Task 4).
- Produces:

```ts
// layout.ts (pure)
export const PAD_SIZE: number; export const FROG_HEIGHT: number;
export function padPosition(n: NodeId): Vec3;                       // hexToPixel, y = pad top
export function bankSlot(c: FrogColor): Vec3;                        // bank frogs side by side, never stacked
export function frogRestPositions(view: GameState<LilyLeapG>): Record<FrogColor, Vec3>;
export function poolSlot(i: number, n: number): Vec3;                // dice pool row beside the river
// selection.ts (pure)
export type Selection =
  | { kind: 'idle' }
  | { kind: 'die'; color: FrogColor; paths: NodeId[][] }            // destinations highlighted
  | { kind: 'branch'; color: FrogColor; paths: NodeId[][] };        // several paths share the clicked destination
export function selectDie(view: GameState<LilyLeapG>, c: FrogColor): Selection;
export function destinations(paths: NodeId[][]): Map<NodeId, NodeId[][]>; // key = last node, '' for the empty path
export function clickPad(sel: Selection, n: NodeId): { sel: Selection; submit?: TakeDiePayload };
export function confirmEmpty(sel: Selection): TakeDiePayload | undefined; // ↩ bluff from the bank
export function highlights(sel: Selection): Map<NodeId, 'destination' | 'branch' | 'path'>;
// animations.ts (pure planning; the view turns plans into AnimSteps)
export type AnimPlan =
  | { kind: 'dieLift'; color: FrogColor; duration: number }
  | { kind: 'hop'; frogs: FrogColor[]; from: NodeId; to: NodeId; baseIndex: number; duration: number }
  | { kind: 'sink'; node: NodeId; duration: number }
  | { kind: 'wash'; frogs: FrogColor[]; from: NodeId; to: NodeId; baseIndex: number; duration: number }
  | { kind: 'reroll'; values: Record<string, number>; duration: number }
  | { kind: 'celebrate'; winners: PlayerId[]; duration: number };
export const DURATIONS: { dieLift: number; hop: number; sink: number; wash: number; reroll: number; celebrate: number };
export function planAnimations(before: GameState<LilyLeapG>, events: GameEvent[]): AnimPlan[];
// LilyLeapTable.tsx
export function LilyLeapTable(p: GameViewProps<LilyLeapG>): JSX.Element;
```

- **Selection:**
  - `selectDie` returns `idle` when `canAct` is false (the caller checks it), when the game is over or when the die isn't in the pool.
  - With exactly one path, the user still clicks its destination; with the empty path, they click Confirm.
  - When several paths end at the same node, `clickPad` moves to `branch` and highlights the first node where those paths differ. The next `clickPad` on one of them submits.
  - `baseIndex` is the stack height on `to` before the group lands, excluding the moving group. Planning tracks pad stacks through the event list, starting from `before`.
- **LilyLeapTable:**
  - Renders `HexBoard`, frogs at `frogRestPositions(view)`, and the pool dice from `view.table.zones.pool` (die props come from the view).
  - Clicking a pool die calls `selectDie` when `canAct`.
  - While `pending`, it plans `planAnimations(view, pending.events)` and pushes one `AnimStep` per plan, mutating frog and die refs (hop arcs pad by pad, a simple tilt and drop for sinking).
  - When the queue goes idle it calls `onAnimationsDone()` once.
  - Input is disabled while the queue is busy.
- **Frog:** procedural low-poly, built from spheres for the body and eyes in the frog's color. Original design.

- [ ] **Step 1: Failing tests.**
  - `layout.test.ts`:
    - At setup, all 5 frogs sit at distinct bank slots with y equal to bank height.
    - A state with frogs stacked green-under-blue on `a1` gives blue `y = green.y + FROG_HEIGHT`.
  - `selection.test.ts` (build states with `createScenarioMatch` and forced dice, as in Plan 1's tests):
    - A die value of 2 from `a3` gives destinations `{x2, y2}`. Clicking `x2` submits `{color, path:['x1','x2']}`.
    - **[RF4]** After `y3` sinks, a 3 from `a3` along the y channel skips `y3`. The highlighted destinations equal the last nodes of `legalPaths`, and the submitted path deep-equals one returned by `legalPaths`.
    - **[RF4]** ↩ from `c1`, where c1 is a merge, highlights `{x3, y4}`, and the click submits `[x3]` or `[y4]`.
    - **[RF4]** ↩ with the frog on the bank: `destinations` has key `''` and `confirmEmpty` returns `{color, path:[]}`.
    - **[RF4]** Two paths with the same end node lead to a `branch` selection. The highlights contain only the differing nodes, and the second click submits the matching full path. Test `destinations`/`clickPad` directly on synthetic paths `[[p,q,z],[r,s,z]]` if no real board state produces this.
    - **[RF1]** `clickPad` on `idle` returns no submit.
  - `animations.test.ts`:
    - `DieTaken` + `GroupMoved{path:[a1,a2,a3]}` plans `dieLift` and then 3 `hop`s, a1→a2→a3 (the first starts from `from`).
    - The `baseIndex` of the final hop equals the frogs already on `a3` in `before`.
    - `PadSank` + `StackWashedBack` plan `sink` and then `wash` with the right `baseIndex`.
    - `DiceRolled` plans `reroll`.
    - `GameWon` plans `celebrate` last.
    - Unknown events are ignored.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** the pure modules, then `Frog.tsx` and `LilyLeapTable.tsx`.
- [ ] **Step 4: Render smoke with test-renderer.** `LilyLeapTable` with a fresh match view renders 5 frog groups and 5 dice. With `canAct=false`, clicking a die changes no highlight.
- [ ] **Step 5: Run** test, lint and typecheck. PASS.
- [ ] **Step 6: Commit** with the message `feat(lily-leap): 3D table view with path selection and event animations`.

---

### Task 7: HUD — player panel, hand-off with Peek, turn banner, win dialog; Lily Leap overlay

**Files:**
- Create:
  - `packages/ui/src/hud/{index.ts,PlayerPanel.tsx,HandOffScreen.tsx,PeekButton.tsx,TurnBanner.tsx,WinDialog.tsx}`
  - `packages/ui/src/strings.en.ts`
  - `packages/ui/vitest.config.ts` (jsdom)
  - `packages/ui/src/hud/__tests__/{HandOffScreen,WinDialog,PlayerPanel}.test.tsx`
  - `games/lily-leap/view/LilyLeapOverlay.tsx` and its test

**Interfaces:**
- Produces (generic; no Lily Leap knowledge in `@obg/ui`):

```ts
export function PlayerPanel(p: { seats: Seat[]; current: PlayerId; winners?: PlayerId[] }): JSX.Element; // bot badge, current highlight
export function PeekButton(p: { renderSecret(): ReactNode; label?: string }): JSX.Element;               // secret shown only while pointer/key held
export function HandOffScreen(p: { name: string; onContinue(): void; peek?: ReactNode }): JSX.Element;    // full-screen; "Pass to {name}" + continue button
export function TurnBanner(p: { name: string; isBot: boolean }): JSX.Element;
export function WinDialog(p: { open: boolean; winnerNames: string[]; reveal: ReactNode; onPlayAgain(): void; onHome(): void }): JSX.Element;
// games/lily-leap/view
export function LilyLeapOverlay(p: { view: GameState<LilyLeapG>; seats: Seat[]; peekFor?: (p: PlayerId) => GameState<LilyLeapG> }): JSX.Element;
export function SecretCard(p: { view: GameState<LilyLeapG>; player: PlayerId }): JSX.Element; // the player's frog color from a view where it is visible
```

- **`PeekButton`** hides the secret on `pointerup`, `pointerleave`, `keyup` and `blur`. Nothing secret is in the DOM unless the button is held.
- **`LilyLeapOverlay`:**
  - Shows the dice pool summary: values per color, from the view.
  - Shows a Peek for the current human seat, through `peekFor`.
  - After game over, shows a reveal grid of seat name → frog color, read from the game-over view.

- [ ] **Step 1: Failing tests** (jsdom + @testing-library/react):
  - **[RF2]** `HandOffScreen` with a `peek` containing a `SecretCard` for `green`:
    - "green" isn't in the DOM initially;
    - it is during `pointerDown` on Peek;
    - it disappears after `pointerUp`, and also after `pointerLeave`.
  - `HandOffScreen` "Continue" calls `onContinue` once.
  - **[RF2]** `SecretCard` given `viewFor(p2)` of a 3-player match shows only p2's color. Given the spectator view it renders a neutral "hidden" state and no color name.
  - `WinDialog` shows the winner names and the reveal content; its buttons fire their callbacks.
  - `PlayerPanel` marks the current seat (`aria-current="true"`) and shows a "Bot" badge for bot seats.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** with the shadcn components from Task 2: `Dialog`, `Card`, `Badge` and `Button`. Strings come from the strings files.
- [ ] **Step 4: Run** test, lint and typecheck. PASS.
- [ ] **Step 5: Commit** with the message `feat(ui): HUD, hand-off with hold-to-peek, win dialog; lily-leap overlay`.

---

### Task 8: Hot-seat route — seat setup, wiring, bots; end-to-end check

**Files:**
- Create: `apps/web/app/play/local/[gameId]/page.tsx`, `apps/web/components/{LocalGame.tsx,SeatSetup.tsx}`, `apps/web/lib/seats.ts` and `apps/web/lib/__tests__/seats.test.ts`, plus `apps/web/components/__tests__/SeatSetup.test.tsx` (jsdom)
- Modify: `apps/web/lib/games.ts` (add `GAMES: Record<string, GameClientModule<any>>`), `apps/web/next.config.ts`

**Interfaces:**
- Consumes: everything above. `GameClientModule` (Task 4) imports `GameManifest` from `@obg/engine`, and `Seat` and `BotFn` from `@obg/client`.
- Produces:

```ts
// lib/seats.ts (pure)
export interface SeatConfig { name: string; kind: SeatKind }
export function defaultSeats(n: number): SeatConfig[];             // "Player 1".., first human, rest human
export function validateSeats(s: SeatConfig[], players: { min: number; max: number }): { ok: true; seats: Seat[] } | { ok: false; error: string };
export function parseSeed(q: string | null): number;               // integer from ?seed=, else random 32-bit; NaN/garbage → random
```

- **`page.tsx`** is a server component. It awaits `params`. If `gameId` isn't in `GAMES`, it calls `notFound()`. Otherwise it renders `<LocalGame gameId=…/>`.
- **`LocalGame`** is a client component. It loads the table with `next/dynamic(..., { ssr: false })` and moves through `setup → playing`.
  - **`SeatSetup`:**
    - a seat count select clamped to the manifest's min–max;
    - per seat, a name input and a human/bot select;
    - a Start button, disabled while invalid, that shows the error text.
  - **Playing:**
    - Calls `createLocalMatch({def, seats, seed, bot})`.
    - Subscribes with `useStore`.
    - Renders `Table` with `view()`, `pending`, `canAct()`, `submit` and `finishAnimation`.
    - Renders `Overlay` and `PlayerPanel`, plus `TurnBanner` and `HandOffScreen` (with `SecretCard` peek) when `handoff` is set.
    - Renders `WinDialog` on game over. Play again calls `restart(newSeed)` with the same seats; Home links to `/`.
    - When a bot is to move, nothing is pending and there is no hand-off, it schedules `runBotTurn()` after `BOT_DELAY_MS = 700`, and clears the timer on unmount and on state change.
  - A "Rules" button is a placeholder that opens a `Dialog` with "Rulebook coming soon". Plan 3 replaces it.

- [ ] **Step 1: Failing tests.**
  - `seats.test.ts` **[RF5]**:
    - `validateSeats` rejects 1 seat and 6 seats, rejects empty or duplicate names (trimmed), and accepts 2–5 seats.
    - Valid output seat ids are `p1..pn`.
    - `parseSeed('42') === 42`; `parseSeed('abc')` and `parseSeed(null)` return a finite integer.
  - `SeatSetup.test.tsx`:
    - Changing the count to 4 shows 4 rows.
    - Clearing a name disables Start and shows the error.
    - Submitting calls `onStart` with the validated seats.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** `seats.ts`, `SeatSetup`, `LocalGame`, `page.tsx` and the registry.
- [ ] **Step 4: [RF5] Build check.**
  - `npx -y pnpm@latest build` passes.
  - `/play/local/lily-leap` is dynamic, with no prerender errors and no `window` access on the server.
  - `/play/local/nope` returns 404, checked with `next start` and `curl -I`.
- [ ] **Step 5: End-to-end check in a real browser.** Run the dev server and open `/play/local/lily-leap?seed=7`.
  - Play 1 human + 2 bots to the win dialog:
    - click a die, click a destination and watch the hops;
    - make at least one fork choice;
    - watch the bots move by themselves.
  - Start a 2-human game:
    - confirm the hand-off appears between the humans;
    - confirm Peek shows only that seat's color while held.
  - Take screenshots of the table mid-game and of the win dialog. Save them under `docs/assets/screenshots/plan-2-*.png` and commit them; they're useful for the README.
  - Record any visual bug found and fix it in this task.
- [ ] **Step 6: Run** `typecheck`, `lint`, `test` and `build`. All PASS.
- [ ] **Step 7: Commit** with the message `feat(web): hot-seat Lily Leap — seat setup, bots, hand-off, win screen`.
