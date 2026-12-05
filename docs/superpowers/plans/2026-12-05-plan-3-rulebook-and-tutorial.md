# Plan 3 — Rulebook & Tutorial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can learn Lily Leap without reading a PDF. There is a public "How to play" page with short looping 3D diagrams, the same rulebook in a side panel during play, and an 8-step guided tutorial on the real 3D table.

**Architecture:**
- **Two new packages**, each split into a pure core and a view subpath:
  - `@obg/rules` holds the rulebook schema and validation. `@obg/rules/view` renders the text. `@obg/rules/diagram` holds the looping 3D diagrams.
  - `@obg/tutorial` holds the step schema, validation and a framework-free runner. `@obg/tutorial/view` holds the coach bubble.
- **Shared engine path.** Diagrams and the tutorial run on engine **scenarios** (`createScenarioMatch` / `runScript`), the real Lily Leap definition and the real `LilyLeapScene`. Nothing re-implements rules.
- **One canvas per page for diagrams.** All diagrams on a page share one WebGL canvas through drei `<View>` + `<View.Port />`. Off-screen diagrams pause through an animation-clock context read by `useAnimationQueue`.
- **The tutorial wraps the hot-seat store.** `createTutorialRunner` owns a `LocalMatch` started from the scenario. It gates moves by wrapping `canAct` / `submit`, so the store stays the single source of the busy check. Scripted opponent moves play through a bot seat.
- **Game data stays pure.** Lily Leap's rulebook, tutorial and scenarios are pure data in `games/lily-leap/src/` (`rules.en.ts`, `tutorial.en.ts`, `scenarios.ts`).

**Tech Stack:** as Plan 2 (Next.js 16, React 19, three 0.187, R3F 9, drei 10, Zustand 5, Tailwind 4, shadcn CLI 4, Vitest + jsdom + Testing Library + @react-three/test-renderer), plus `react-markdown` (current stable) for rulebook and coach text.

**Spec:** [docs/superpowers/specs/2026-12-05-lily-leap-first-slice-design.md](../specs/2026-12-05-lily-leap-first-slice-design.md): stage 3 of §8, with §4 (rules text source), §6 (rulebook), §7 (tutorial) and §9 (tests).
- **Builds on:** Plans 1 and 2, merged (PRs #2 and #3).
- **Also folds in** the Plan 3 carry-overs from the Plan 2 final review:
  - split `TableCanvas` into a canvas shell and a stage;
  - an animation clock with pause;
  - scene reset when a batch is cancelled;
  - the tutorial gates moves by wrapping the store;
  - CameraRig snaps on its first fit and doesn't re-ease on resize after the user orbited;
  - the Pickable cursor moves to `gl.domElement`;
  - `'use client'` on `TableCanvas`;
  - the placeholder Rules dialog is replaced.
- **Not in this plan:**
  - Graphics polish (Rapier dice, water, post-processing, the diorama look) and Playwright. These are Plan 4.
  - Translations beyond English.

## Global Constraints

- TypeScript `strict: true`, `noUncheckedIndexedAccess: true`, ESM only. New packages extend `tsconfig.base.json`. Packages with TSX add `"jsx": "react-jsx"` and `"lib": ["ES2022", "DOM", "DOM.Iterable"]`. They get their own `vitest.config.ts` (jsdom where they render DOM), like `@obg/ui`.
- Use current stable versions at install time. Run pnpm as `npx -y pnpm@latest …` (pnpm 12). If a dependency needs a build script, add it to `allowBuilds:` in `pnpm-workspace.yaml`. Never disable `strictDepBuilds`.
- New package names: `@obg/rules` and `@obg/tutorial`. Workspace packages export raw TypeScript. The app lists every `@obg/*` package in `transpilePackages`.
- **Purity (extended in Task 4):**
  - These are pure and must not import `react`, `react-dom`, `three`, `@react-three/*`, `next`, `@obg/renderer` or `@obg/ui` (or their subpaths):
    - all of `packages/engine/**`;
    - `packages/components/**/*.ts`;
    - all of `packages/client/**`;
    - all of `games/*/src/**`;
    - **new:** `packages/rules/src/*.ts` and `packages/tutorial/src/*.ts` (top level only).
  - View code lives in `packages/rules/src/view/**`, `packages/rules/src/diagram/**`, `packages/tutorial/src/view/**`, plus every place Plan 2 already allowed.
- **Secrecy:** every game state shown on screen passes through `def.playerView`.
  - Diagrams render the `'spectator'` view.
  - The tutorial renders the learner's view. The opponent's color stays hidden until game over.
- **Rules accuracy:** the rulebook text states exactly the rules of spec §4. That covers dice faces `1, 1, 2, 2, 3, ↩`, the reroll when 2 dice remain, stacking, forks, ↩ from the first pad and from the bank, cracked pads sinking on the 2nd landing, wash-back, sunk pads not counting as a step, moves stopping at the Lotus, and every win and tie branch. No rule appears that the engine doesn't implement.
- **Strings:**
  - Game copy (rulebook and coach text) lives in `games/lily-leap/src/rules.en.ts` and `tutorial.en.ts`.
  - Generic UI strings live in each package's `strings.en.ts` (`packages/rules/src/view/strings.en.ts`, `packages/tutorial/src/view/strings.en.ts`) or in `apps/web/lib/strings.en.ts`.
  - No string literals in JSX.
- Original content only, no third-party assets.
- Commit messages: Conventional Commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- CI runs `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test` and `build`. All must pass at the end of every task.

## Review Focus

1. **Off-script and busy input in the tutorial:** these must be refused and must never advance a step, start the opponent early or advance twice:
   - a wrong die or a wrong branch;
   - a click during an animation or during the opponent's turn;
   - a double click on the last pad.

   A wrong move shows the step's hint. Tests: Task 7 [RF1].
2. **Restart or Skip mid-animation:** the table snaps to the scenario start, with no frog left mid-arc. A stale `onAnimationsDone` from the cancelled run must not advance the new run. Tests: Task 3 [RF2], Task 7 [RF2].
3. **Many diagrams on one page:**
   - the page has exactly one WebGL canvas for all its diagrams;
   - diagrams off-screen don't tick;
   - a diagram scrolled back into view resumes its loop and never desyncs (a frog left on the wrong pad).

   Tests: Task 5 [RF3].
4. **No-JS and bad URLs:**
   - `/games/lily-leap/rules` is prerendered and shows every section's text without JavaScript.
   - An unknown `gameId` on `/games/[id]/rules` or `/learn/[id]` gives a 404.
   - `next build` never touches `window`.

   Tests: Task 6 [RF4], Task 8 [RF4].
5. **Secrets and storage:**
   - Diagrams never show a seat's color.
   - The tutorial never shows the opponent's color before game over.
   - `localStorage` throwing (private mode, quota) never crashes the tutorial.

   Tests: Task 5 [RF5], Task 7 [RF5], Task 8 [RF5].

---

## File Structure

```
packages/config/purity.js                 PURE_GLOBS + rules/tutorial cores (Task 4)
packages/renderer/src/
  TableStage.tsx                          lights, ground, camera (rig or fixed); mounts in Canvas or View
  TableCanvas.tsx                         'use client'; Canvas + TableStage
  clock.ts / AnimationClock.tsx           { paused, timeScale } context + clockedDelta()
  camera.ts                               + cameraMoveKind()
  CameraRig.tsx                           snap on first fit; no re-ease on resize after an orbit
  Pickable.tsx                            cursor on gl.domElement
  types.ts                                GameViewProps + focus?, highlight?
packages/client/src/local-match.ts        + initial?, reset()
games/lily-leap/src/scenarios.ts          arrange() + lilyLeapScenarios
games/lily-leap/src/rules.en.ts           lilyLeapRules: RuleBook
games/lily-leap/src/tutorial.en.ts        lilyLeapTutorial: Tutorial<LilyLeapG>
games/lily-leap/view/                     LilyLeapScene: optional sel, highlight, cancel snap; LILY_LEAP_STAGE
packages/ui/src/components/sheet.tsx      shadcn Sheet
packages/ui/src/markdown/Markdown.tsx     react-markdown wrapper (export "./markdown")
packages/rules/                           @obg/rules
  src/index.ts schema.ts validate.ts      pure
  src/view/RuleBookView.tsx strings.en.ts
  src/diagram/useScriptLoop.ts RuleDiagram.tsx DiagramHost.tsx
packages/tutorial/                        @obg/tutorial
  src/index.ts schema.ts validate.ts runner.ts   pure
  src/view/CoachBubble.tsx useUiHighlight.ts strings.en.ts
apps/web/
  app/games/[gameId]/rules/page.tsx       public rulebook (SSG)
  app/learn/[gameId]/page.tsx             tutorial route
  components/RulesButton.tsx              Sheet with the rulebook (replaces the placeholder)
  components/ClientDiagram*.tsx           client islands for diagrams
  components/LearnGame.tsx Tutorial.tsx   tutorial screen
  lib/games.ts                            + findRuleBook()
  lib/game-modules.ts                     + Scene, stage, scenarios, tutorial
  lib/progress.ts                         tutorial completion in localStorage
```

---

### Task 1: Renderer — stage split, animation clock, camera and cursor fixes

**Files:**
- Create: `packages/renderer/src/TableStage.tsx`, `packages/renderer/src/clock.ts`, `packages/renderer/src/AnimationClock.tsx`, `packages/renderer/src/clock.test.ts`
- Modify: `packages/renderer/src/TableCanvas.tsx`, `CameraRig.tsx`, `camera.ts`, `camera.test.ts`, `Pickable.tsx`, `types.ts`, `animation/useAnimationQueue.ts`, `index.ts`

**Interfaces:**
- Produces:
  - `TableStage(p: { camera: CameraPreset; fitWidth?: number; controls?: boolean; children: ReactNode })`. It holds today's lights and ground.
    - With `controls` (default `true`) it renders `CameraRig`.
    - With `controls={false}` it renders a drei `<PerspectiveCamera makeDefault fov={40}>` at the fitted preset, looking at its target, with no orbit controls. This is for diagrams inside a `<View>`.
  - `TableCanvas(p: { children; camera; fitWidth?; className? })`. It starts with `'use client'` and is `<Canvas shadows dpr={[1,2]}>` + `<TableStage>`.
  - `interface AnimationClock { paused: boolean; timeScale: number }`. Default `{ paused: false, timeScale: 1 }`.
  - `clockedDelta(c: AnimationClock, dt: number): number`. Returns 0 when paused, else `dt * timeScale`.
  - `AnimationClockProvider(p: { value: AnimationClock; children })`.
  - `useAnimationQueue()` ticks with `clockedDelta(useContext(clock), dt)`.
  - `cameraMoveKind(prev: { base: CameraPreset; fitted: CameraPreset } | null, next: same, userOrbited: boolean): 'snap' | 'ease' | 'none'`.
  - `GameViewProps<G>` gains `focus?: CameraPreset` (overrides the game's own camera) and `highlight?: readonly string[]` (entity ids to glow).

- [ ] **Step 1: Write failing tests**

`clock.test.ts`:
```ts
expect(clockedDelta({ paused: true, timeScale: 1 }, 0.016)).toBe(0);
expect(clockedDelta({ paused: false, timeScale: 2 }, 0.016)).toBeCloseTo(0.032);
```

`camera.test.ts`, with `A`, `B` presets and `fit(A)` a fitted variant:
```ts
expect(cameraMoveKind(null, { base: A, fitted: A }, false)).toBe('snap');
expect(cameraMoveKind({ base: A, fitted: A }, { base: A, fitted: A }, false)).toBe('none');
expect(cameraMoveKind({ base: A, fitted: A }, { base: B, fitted: B }, true)).toBe('ease');           // focus change wins over an orbit
expect(cameraMoveKind({ base: A, fitted: A }, { base: A, fitted: fitA2 }, false)).toBe('ease');      // resize, user didn't orbit
expect(cameraMoveKind({ base: A, fitted: A }, { base: A, fitted: fitA2 }, true)).toBe('none');       // resize after orbit
```

`TableCanvas.test.tsx`: render `<TableStage camera={P} controls={false}>` under the test renderer. Assert the scene's default camera position equals `P.position` after one frame. This proves no ease from a stale position.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/renderer`. Expected: FAIL (missing exports).

- [ ] **Step 3: Implement**
  - **CameraRig:**
    - Keep `{ base, fitted }` of the last applied move in a ref.
    - `'snap'` sets the camera position and controls target immediately. `'ease'` keeps today's 0.9 s ease. `'none'` does nothing.
    - Set `userOrbited` from the OrbitControls `start` event. Clear it whenever the base preset changes.
  - **Pickable:** take `gl` from `useThree` and set `gl.domElement.style.cursor` instead of `document.body`.

- [ ] **Step 4: Run** the renderer tests, `typecheck` and `lint`. Expected: PASS. The existing Lily Leap table still renders through `TableCanvas` unchanged.

- [ ] **Step 5: Commit** `feat(renderer): table stage split, animation clock, camera snap/orbit fixes`

---

### Task 2: Match from a scenario + Lily Leap scenarios

**Files:**
- Modify: `packages/client/src/local-match.ts`, `packages/client/src/__tests__/local-match.test.ts`
- Create: `games/lily-leap/src/scenarios.ts`, `games/lily-leap/src/__tests__/scenarios.test.ts`
- Modify: `games/lily-leap/src/index.ts` (export scenarios)

**Interfaces:**
- Consumes: `Scenario<G>`, `createScenarioMatch` and `runScript` from `@obg/engine`.
- Produces:
  - `createLocalMatch({ …, initial?: GameState<G> })`. `initial` replaces `createMatch(def, {players, seed})` as the start state.
  - `LocalMatch.reset(): void`. Returns to the start state (`initial`, or the original seeded match). It clears `pending`, `lastError`, `handoff` and `lastHuman`, and re-seeds the bot rng from the original seed.
  - `SCENARIO_PLAYERS = ['p0', 'p1'] as const`.
  - `arrange(draft: GameState<LilyLeapG>, a: Arrangement): void`, with:
    ```ts
    interface Arrangement {
      stacks?: Partial<Record<NodeId, FrogColor[]>>;      // bottom → top; unlisted frogs stay on the bank
      dice?: Partial<Record<FrogColor, number>>;          // die value (−1 = ↩); sets faceIndex to the first face with that value
      pool?: FrogColor[];                                 // dice not listed move to USED
      roles?: Partial<Record<PlayerId, FrogColor>>;       // re-deals role entities; unassigned colors go to UNUSED_ROLES
      current?: PlayerId;                                 // whose turn it is (the engine's turn-order position too, so turns continue from there)
      landings?: Partial<Record<NodeId, number>>;
      sunk?: NodeId[];
    }
    ```
  - `lilyLeapScenarios: Record<LilyLeapScenarioId, Scenario<LilyLeapG>>`, where `LilyLeapScenarioId = 'setup' | 'first-hop' | 'carry-stack' | 'fork' | 'crack-sink' | 'back-die' | 'reach-lotus'`. Every scenario uses `players: [...SCENARIO_PLAYERS]`, a `setup` that calls `arrange`, and a `script` of 1–3 moves. Rerolls during a script need `forcedRolls`.

- [ ] **Step 1: Write failing tests**

`local-match.test.ts`:
- `[initial] starts from the given state`: `view().g.sunk` equals the sunk list of a hand-made initial state.
- `reset() after two moves restores the initial table, pending null, lastError null`.
- `[RF2] reset() while pending drops the pending batch`. After that, `finishAnimation()` is a no-op and the state still equals `initial`.

`scenarios.test.ts`, with `const run = (id) => runScript(lilyLeap, lilyLeapScenarios[id])` and `evts = run(id).flatMap(s => s.events)`:
```ts
// every scenario builds and its whole script is legal
for (const id of Object.keys(lilyLeapScenarios)) expect(() => run(id)).not.toThrow();
expect(run('setup')).toEqual([]);
expect(evts('first-hop').find(e => e.type === 'GroupMoved')).toMatchObject({ from: 'bank', frogs: [expect.any(String)] });
expect(evts('carry-stack').some(e => e.type === 'GroupMoved' && (e.frogs as string[]).length >= 2)).toBe(true);
expect(evts('fork').some(e => e.type === 'GroupMoved' && (e.path as string[]).includes('x1'))).toBe(true); // took the upper channel at a3
expect(evts('crack-sink').map(e => e.type)).toEqual(expect.arrayContaining(['PadSank', 'StackWashedBack']));
expect(evts('back-die')).toContainEqual(expect.objectContaining({ type: 'DieTaken', value: -1 }));
expect(evts('reach-lotus').some(e => e.type === 'GameWon')).toBe(true);
```
Also, `arrange` places a stack bottom-to-top: `stacks: { a1: ['red','blue'] }` gives the zone entities `['frog:red','frog:blue']` and leaves the bank with 3 frogs.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/client games/lily-leap`. Expected: FAIL.
- [ ] **Step 3: Implement** `initial` / `reset`, then `arrange` and the seven scenarios. Each scenario teaches exactly the rule its name says, with as few moves as possible.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: local match from a start state; Lily Leap teaching scenarios`

---

### Task 3: Lily Leap scene — highlights, focus, cancel snap, stage export

**Files:**
- Modify: `games/lily-leap/view/LilyLeapTable.tsx`, `games/lily-leap/view/selection.ts`, `games/lily-leap/view/index.ts`
- Create: `games/lily-leap/view/__tests__/scene.test.tsx`
- Modify: `games/lily-leap/view/__tests__/selection.test.ts`

**Interfaces:**
- Consumes: `GameViewProps.focus` and `highlight` (Task 1), `TableStage`.
- Produces:
  - `LilyLeapScene(p: GameViewProps<LilyLeapG> & { sel?: Selection; onSelect?(s: Selection): void })`. `sel` defaults to idle and `onSelect` to a no-op.
  - `sceneHighlights(ids: readonly string[] | undefined): { frogs: Set<FrogColor>; dice: Set<FrogColor>; pads: Map<NodeId, HighlightKind> }`. It lives in `selection.ts`:
    - `frog:<c>` → frogs;
    - `die:<c>` → dice;
    - `pad:<n>` → pads with kind `'destination'`;
    - unknown ids are ignored.
  - Highlights from `highlight` show even when input is off, with no click handlers. They merge with selection highlights, and selection wins on the same pad.
  - `LilyLeapTable` uses `focus ?? CAMERA`.
  - `LILY_LEAP_STAGE: { camera: CameraPreset; fitWidth: number }`, the current `CAMERA` and `TABLE_WIDTH`, exported.
  - **Cancel snap:** when the batch effect's cleanup runs for an unfinished batch (`pending` set to null or replaced mid-animation), the scene re-places frogs and dice at the committed view's rest positions and clears the transient fx.

- [ ] **Step 1: Write failing tests**
  - `selection.test.ts`: `sceneHighlights(['frog:red','die:blue','pad:a2','nope'])` gives frogs `{red}`, dice `{blue}` and pads `a2 → 'destination'`. `sceneHighlights(undefined)` is all empty.
  - `scene.test.tsx` (test renderer):
    - `[RF2] cancelling a batch mid-hop snaps frogs to rest`. Render `<LilyLeapScene view={v0} pending={{events, next}} canAct={false} …/>` with a `first-hop` batch. Advance 5 frames (the frog is mid-arc). Re-render with `pending={null}`. Advance 1 frame. The frog's group position equals `frogRestPositions(v0)[color]`.
    - `cancelled batch never calls onAnimationsDone`: the spy has 0 calls after the cancel and 30 more frames.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run games/lily-leap`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS. A hot-seat game in the browser (`pnpm dev`, `/play/local/lily-leap`) still plays.
- [ ] **Step 5: Commit** `feat(lily-leap): scene highlights, camera focus, snap to rest on cancel`

---

### Task 4: `@obg/rules` core + view, Markdown, Lily Leap rulebook

**Files:**
- Create: `packages/engine/src/rulebook.ts` (schema + `validateRuleBook`, exported from `@obg/engine`), `packages/engine/src/__tests__/rulebook.test.ts`
- Create: `packages/rules/{package.json,tsconfig.json,vitest.config.ts}`, `packages/rules/src/index.ts` (re-exports the rulebook types from `@obg/engine`)
- Create: `packages/rules/src/view/{index.ts,RuleBookView.tsx,strings.en.ts}`, `packages/rules/src/view/__tests__/RuleBookView.test.tsx`
- Create: `packages/ui/src/markdown/Markdown.tsx` (+ `"./markdown"` export), with a test
- Create: `games/lily-leap/src/rules.en.ts`, `games/lily-leap/src/__tests__/rules.test.ts`
- Modify: `packages/config/purity.js`, `packages/config/__tests__/purity.test.ts`, `packages/rules/package.json` (devDependency `@obg/lily-leap` for the view test), `apps/web/next.config.ts` (`transpilePackages`)

**Dependency direction (pre-flight ruling):** `@obg/lily-leap` depends only on `@obg/engine` and `@obg/components` for its pure data. It never depends on `@obg/rules` or `@obg/tutorial`, which would close a workspace cycle through their tests and `@obg/client`'s Lily Leap devDependency. That's why the rulebook schema lives in the engine.

**Interfaces:**
- Produces (`@obg/engine`, `src/rulebook.ts`, pure; `@obg/rules` re-exports it):
  ```ts
  export const SECTION_ORDER = ['overview', 'components', 'setup', 'turn', 'special', 'winning'] as const;
  export type SectionId = (typeof SECTION_ORDER)[number];
  export type Vec3 = [number, number, number];
  export interface DiagramRef { scenario: string; caption: string; camera?: { position: Vec3; target: Vec3 }; highlight?: string[] }
  export interface RuleSection { id: SectionId; title: string; body: string /* markdown */; diagrams?: DiagramRef[] }
  export interface RuleBook { gameId: string; title: string; intro: string; sections: RuleSection[] }
  export function validateRuleBook(book: RuleBook, scenarioIds: readonly string[]): string[];
  ```
  - `diagrams` is a list, not the spec's single `diagram?`. Ruling: the "Special rules" section teaches forks, ↩ and cracked pads, one diagram each.
  - Error strings:
    - `missing section <id>`;
    - `section <i>: expected <id>, got <id>`;
    - `duplicate section <id>`;
    - `<sectionId>: unknown scenario <scenario>`.
- Produces (`@obg/ui/markdown`): `Markdown(p: { children: string; className?: string })`. It is react-markdown with no raw HTML and is server-renderable.
- Produces (`@obg/rules/view`): `RuleBookView(p: { book: RuleBook; renderDiagram?(d: DiagramRef, section: SectionId, index: number): ReactNode })`. It renders:
  - an `<h1>` title and the intro;
  - a table-of-contents `<nav>` linking `#<sectionId>`;
  - one `<section id={id} aria-labelledby>` per section, with an `<h2>`, the Markdown body, and the diagrams (`renderDiagram` output with a caption `<figcaption>`).

  It uses no hooks or effects, so it renders on the server.
- Produces (Lily Leap): `lilyLeapRules: RuleBook`, written from spec §4. Diagrams:
  - `overview` → `first-hop`;
  - `setup` → `setup`;
  - `turn` → `carry-stack`;
  - `special` → `fork`, `back-die`, `crack-sink`;
  - `winning` → `reach-lotus`.

- [ ] **Step 1: Write failing tests**
  - `packages/engine/src/__tests__/rulebook.test.ts`:
    - a valid 6-section book gives `[]`;
    - swapping `setup` and `turn` gives `section 2: expected setup, got turn`;
    - dropping `winning` gives `missing section winning`;
    - a diagram scenario `'nope'` gives `special: unknown scenario nope`.
  - `rules.test.ts`:
    - `validateRuleBook(lilyLeapRules, Object.keys(lilyLeapScenarios))` gives `[]`;
    - the joined section bodies contain `1, 1, 2, 2, 3` and `↩`, and match `/2 dice/`, `/second time|2nd landing/i` and `/shared/i` (the shared-win tie).
  - `RuleBookView.test.tsx`: `renderToString(<RuleBookView book={lilyLeapRules} />)` contains six `<h2`, `id="special"`, and no `<script`. Markdown `**bold**` renders `<strong>`.
  - `purity.test.ts`: `packages/rules/src/schema.ts` is pure; `packages/rules/src/view/RuleBookView.tsx` and `packages/rules/src/diagram/x.tsx` are not; `packages/tutorial/src/runner.ts` is pure.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/engine packages/rules packages/ui packages/config games/lily-leap`. Expected: FAIL.
- [ ] **Step 3: Implement.** Scaffold the package like `@obg/renderer` (exports `"."`, `"./view"`, `"./diagram"`). Add `react-markdown` to `@obg/ui`. Write the rulebook copy in plain, friendly English for players at a friends' table.
- [ ] **Step 4: Run** the tests, `typecheck`, `lint` and `build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(rules): rulebook schema, view and the Lily Leap rulebook`

---

### Task 5: Looping 3D diagrams on one shared canvas

**Files:**
- Create: `packages/rules/src/diagram/{index.ts,useScriptLoop.ts,RuleDiagram.tsx,DiagramHost.tsx,useInView.ts}`, `packages/rules/src/diagram/__tests__/useScriptLoop.test.tsx`
- Modify: `packages/rules/package.json` (dependencies `@obg/renderer`, `@react-three/fiber`, `@react-three/drei`, `three`)
- Modify: `apps/web/lib/game-modules.ts` (+ `Scene`, `stage`, `scenarios`), with its test

**Interfaces:**
- Consumes: `TableStage`, `AnimationClockProvider` and `GameViewProps` (Task 1); `LilyLeapScene` and `LILY_LEAP_STAGE` (Task 3); `lilyLeapScenarios` (Task 2).
- Produces:
  - `LOOP_TIMING = { startMs: 700, gapMs: 400, endMs: 1600 }`.
  - `useScriptLoop<G>(o: { def; scenario: Scenario<G>; paused: boolean }): { view: GameState<G>; pending: { events; next } | null; onAnimationsDone(): void }`:
    - It runs `runScript` once (memoized per scenario).
    - It shows the initial state, waits `startMs`, then offers step 0 as `pending`.
    - `onAnimationsDone` commits the step, waits `gapMs`, then offers the next step.
    - After the last step it waits `endMs` and returns to the initial state, then loops.
    - `view` and `pending.next` are `def.playerView(…, 'spectator')`.
    - While `paused`, no timer runs. Unpausing resumes the phase it was in.
    - An empty script shows the static initial state.
  - `DiagramHost(p: { children: ReactNode; className?: string })` is `'use client'`. It renders `children`, then one `<Canvas eventSource={container}>` with `<View.Port />`, styled to cover the visible viewport with `pointer-events: none`, above the page content. It must also work inside the rules Sheet (Task 6).
  - `RuleDiagram<G>(p: { diagram: DiagramRef; def; scenario: Scenario<G>; Scene: ComponentType<GameViewProps<G>>; stage: { camera: CameraPreset; fitWidth?: number } })` renders:
    - a 16:9 box, which is the drei `<View>`;
    - the View's contents, mounted only after the box first enters the viewport (IntersectionObserver, 200px root margin);
    - `paused` = not intersecting;
    - inside the View: `<AnimationClockProvider value={{ paused, timeScale: 1 }}>` → `<TableStage controls={false} camera={diagram.camera ?? stage.camera} fitWidth={stage.fitWidth}>` → `<Scene view pending canAct={false} onMove={noop} onAnimationsDone highlight={diagram.highlight} />`.
  - `GameClientModule` gains:
    - `Scene: ComponentType<GameViewProps<G>>`;
    - `stage: { camera: CameraPreset; fitWidth?: number }`;
    - `scenarios: Record<string, Scenario<G>>`.

- [ ] **Step 1: Write failing tests** (`useScriptLoop.test.tsx`, `renderHook` + fake timers, on the `carry-stack` scenario):
```ts
// starts at the initial spectator view, nothing pending
expect(r.current.pending).toBeNull();
act(() => vi.advanceTimersByTime(700));
expect(r.current.pending?.events.map(e => e.type)).toContain('GroupMoved');
act(() => r.current.onAnimationsDone());
expect(r.current.pending).toBeNull();                          // committed
// after the last step + endMs, back to the initial state, then step 0 again after startMs
```
- `[RF3] paused`: with `paused: true`, `advanceTimersByTime(10_000)` leaves `pending` null. After unpausing, step 0 arrives within 700 ms.
- `[RF3] a stale onAnimationsDone while nothing is pending is a no-op`: it doesn't skip a step.
- `[RF5] spectator only`: `r.current.view.table.zones['secret:p0']?.entities` is empty or opaque `hidden:` ids. The same holds for `pending.next`.
- `game-modules.test.ts`: the lily-leap module has `Scene`, `stage.camera` and every scenario id referenced by `lilyLeapRules`.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/rules apps/web`. Expected: FAIL.
- [ ] **Step 3: Implement.** Check the drei `View` / `View.Port` API against the installed drei 10 (inline Views, `eventSource` on a parent that holds the canvas and the content).
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(rules): looping scenario diagrams sharing one canvas`

---

### Task 6: Rulebook page, in-game rules panel, landing links

**Files:**
- Create: `apps/web/app/games/[gameId]/rules/page.tsx`, `apps/web/components/ClientDiagramHost.tsx`, `apps/web/components/ClientDiagram.tsx`
- Create: `packages/ui/src/components/sheet.tsx` (via `npx shadcn@latest add sheet` run in `packages/ui`)
- Modify: `apps/web/components/RulesButton.tsx`, `apps/web/components/Match.tsx`, `apps/web/app/page.tsx`, `apps/web/lib/games.ts`, `apps/web/lib/strings.en.ts`
- Test: `apps/web/lib/__tests__/games.test.ts`, `apps/web/components/__tests__/RulesButton.test.tsx`

**Interfaces:**
- Consumes: `RuleBookView` (Task 4); `DiagramHost`, `RuleDiagram` and `GameClientModule.Scene` / `stage` / `scenarios` (Task 5).
- Produces:
  - `findRuleBook(gameId: string): RuleBook | undefined` in `apps/web/lib/games.ts` (server-safe, `RULEBOOKS` map).
  - `/games/[gameId]/rules`:
    - a server component with `generateStaticParams` from `CATALOG`;
    - `generateMetadata` → `How to play <name>`;
    - `notFound()` for an unknown id;
    - body: `<ClientDiagramHost><RuleBookView book renderDiagram={(d) => <ClientDiagram gameId={id} diagram={d} />} /></ClientDiagramHost>`.
    - `ClientDiagramHost` / `ClientDiagram` are `'use client'` islands. They load the canvas and `GAMES[gameId]` with `next/dynamic(…, { ssr: false })` and render a same-size placeholder box until loaded.
  - `RulesButton(p: { gameId: string })`:
    - a shadcn `Sheet` (side `right`, scrollable) with the same `RuleBookView` + diagrams;
    - an "Open full rules" link to `/games/<id>/rules`;
    - the trigger carries `data-tutorial-id="rules"`.
  - Landing cards show three actions: Play (`/play/local/<id>`), Learn (`/learn/<id>`) and How to play (`/games/<id>/rules`).

- [ ] **Step 1: Write failing tests**
  - `games.test.ts`: `findRuleBook('lily-leap')?.sections.length === 6`; `findRuleBook('nope') === undefined`.
  - `RulesButton.test.tsx` (jsdom; mock `next/dynamic` to render the placeholder): clicking "Rules" opens a dialog whose text contains every section title of `lilyLeapRules`.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run apps/web`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify**
  - Tests pass.
  - `[RF4]` `npx -y pnpm@latest turbo build` lists `/games/[gameId]/rules` as prerendered (SSG, with `/games/lily-leap/rules`).
  - `[RF4]` `curl -s localhost:3000/games/lily-leap/rules` after `next start` contains all six section titles. `curl -so /dev/null -w '%{http_code}' localhost:3000/games/nope/rules` prints `404`.
  - **In the browser:**
    - scroll the rules page: every diagram loops;
    - `[RF3]` `document.querySelectorAll('canvas').length === 1`;
    - open the Rules panel in a hot-seat match: the diagrams draw inside the sheet, aligned with their boxes while it scrolls. The page then has 2 canvases, the table's and the panel's.
- [ ] **Step 5: Commit** `feat(web): public rulebook page, in-game rules panel, landing links`

---

### Task 7: `@obg/tutorial` core + Lily Leap tutorial

**Files:**
- Create: `packages/engine/src/tutorial.ts` (schema, `movesMatch`, `validateTutorial`; exported from `@obg/engine`), `packages/engine/src/__tests__/tutorial.test.ts`
- Create: `packages/tutorial/{package.json,tsconfig.json,vitest.config.ts}`, `packages/tutorial/src/{index.ts,runner.ts,strings.en.ts}`, `packages/tutorial/src/__tests__/runner.test.ts`, `packages/tutorial/src/__tests__/lily-leap.test.ts` (devDependency `@obg/lily-leap`)
- Create: `games/lily-leap/src/tutorial.en.ts`, `games/lily-leap/src/__tests__/tutorial.test.ts`
- Modify: `apps/web/next.config.ts` (`transpilePackages`). Same dependency direction as Task 4: Lily Leap never depends on `@obg/tutorial`.

**Interfaces:**
- Consumes: `createLocalMatch({ initial })` and `reset()` (Task 2); `createScenarioMatch`, `applyMove` and `MoveRequest` / `MoveResult` from `@obg/engine`.
- Produces (`@obg/engine` `src/tutorial.ts`: the types, `movesMatch` and `validateTutorial`; `@obg/tutorial`, pure: the runner types and `createTutorialRunner`, and it re-exports the engine's tutorial types):
  ```ts
  // Vec3 comes from the engine's rulebook.ts (Task 4)
  export interface ScriptedMove { player: PlayerId; move: string; payload: unknown }
  export interface TutorialStep {
    id: string;
    coach: string;                                  // markdown
    camera?: { position: Vec3; target: Vec3 };
    highlight?: string[];                           // entity ids, or 'ui:<data-tutorial-id>'
    expect?: { move: string; payload: unknown };    // the one move accepted (deep-equal, key order ignored)
    hint?: string;                                  // shown when another move is tried
    opponentMoves?: ScriptedMove[];                 // played after this step's move or click, before the next step
    continue?: 'click';
  }
  export interface Tutorial<G> {
    gameId: string; title: string; learner: PlayerId;
    scenario: Scenario<G>; steps: TutorialStep[];
    finish: { title: string; body: string };
  }
  export function movesMatch(req: MoveRequest, expect: { move: string; payload: unknown }): boolean;
  export function validateTutorial<G>(def: GameDefinition<G, any>, t: Tutorial<G>): string[];
  export type TutorialPhase = 'move' | 'click' | 'animating' | 'opponents' | 'done';
  export interface TutorialState { stepIndex: number; phase: TutorialPhase; hint: string | null; run: number }
  export interface TutorialRunner<G> {
    match: LocalMatch<G>;
    store: StoreApi<TutorialState>;
    step(): TutorialStep | undefined;
    canAct(): boolean;                         // phase === 'move' && match.canAct()
    submit(req: MoveRequest): MoveResult<G>;
    next(): void;                              // 'click' steps only
    onAnimationsDone(): void;
    runOpponentTurn(): MoveResult<G> | null;   // 'opponents' phase, nothing pending
    restart(): void;                           // match.reset(); stepIndex 0; run + 1
    skip(): void;                              // phase 'done'
  }
  export function createTutorialRunner<G>(o: { def: GameDefinition<G, any>; tutorial: Tutorial<G> }): TutorialRunner<G>;
  ```
  - **Seats:** the learner is `human`. Every other scenario player is a `bot` whose `BotFn` returns the next queued `opponentMoves` entry. The match starts from `createScenarioMatch(def, tutorial.scenario)`.
  - **`submit` rules:**
    - outside `'move'` it returns `{ ok: false, kind: 'illegal', error: 'busy' }` and changes nothing;
    - a mismatch sets `hint = step.hint ?? strings.offScript`, returns `{ ok: false, kind: 'illegal', error: 'off-script' }` and doesn't touch the match;
    - a match goes to `match.submit` and the phase becomes `'animating'`.
  - **`onAnimationsDone`:** commits the match, then moves on:
    - to `'opponents'` while queued opponent moves remain;
    - otherwise to the next step, whose phase is `'move'` if it has `expect`, else `'click'`;
    - after the last step, or at game over, to `'done'`.
    - It ignores calls while nothing is pending.
  - **`validateTutorial`** replays every step headlessly from the scenario. It reports:
    - `step <id>: needs exactly one of expect / continue`;
    - `step <id>: expected move rejected: <error>`;
    - `step <id>: opponent move <i> rejected: <error>`;
    - `step <id>: not the learner's turn`.
- Produces (Lily Leap): `lilyLeapTutorial: Tutorial<LilyLeapG>`, with `learner: 'p0'`. It has 8 steps with ids `secret`, `pool`, `first-move`, `carry`, `fork`, `sink`, `back`, `lotus`, teaching the spec §7 list in order:
  - `secret` and `pool` are click steps. `secret` highlights `ui:peek`. `pool` highlights the pool dice.
  - Every move step highlights the die to take and its destination pad, and has a hint.
  - `lotus` ends the game with the learner's frog winning.

- [ ] **Step 1: Write failing tests**
  - `packages/engine/src/__tests__/tutorial.test.ts`, on the engine's tic-tac-toe fixture:
    - a 2-step tutorial with a legal `expect` and one opponent move gives `[]`;
    - an illegal `expect` gives `step s1: expected move rejected: …`;
    - a step with both `expect` and `continue` gives the "exactly one" error.
  - `runner.test.ts`, on the tic-tac-toe fixture (copy the small fixture into the test folder if it isn't exported):
    - `[RF1] off-script move`: `submit(wrong)` → `error: 'off-script'`, `store.hint` set, match state unchanged, `stepIndex` unchanged.
    - `[RF1] busy`: after a correct submit, a second `submit(sameMove)` → `error: 'busy'`. `canAct()` is false until animations are done.
    - `[RF1] opponents only after the animation`: `runOpponentTurn()` returns `null` while the phase is `'animating'`. After `onAnimationsDone()` it plays the scripted move.
    - `[RF1] no double advance`: two `onAnimationsDone()` calls in a row advance `stepIndex` by exactly 1.
    - `[RF2] restart mid-animation`: after `restart()`, the match equals the scenario start, `stepIndex` is 0, `run` went up by 1, and a stale `onAnimationsDone()` leaves `stepIndex` 0.
    - `[RF5] learner view`: `match.view()` never exposes the opponent's role before game over.
  - `games/lily-leap/src/__tests__/tutorial.test.ts`:
    - `validateTutorial(lilyLeap, lilyLeapTutorial)` gives `[]`;
    - the step ids equal the 8 listed.
  - `packages/tutorial/src/__tests__/lily-leap.test.ts`:
    - driving the runner through every step (submit `expect` → `onAnimationsDone` → `runOpponentTurn` / `onAnimationsDone` until the next step) reaches `'done'` with `GameWon` winners `['p0']`;
    - per-step events: `carry` moves a group of 2 or more; `fork`'s path takes a branch node right after a fork; `sink` emits `PadSank`; `back` takes a die with value −1.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/engine packages/tutorial games/lily-leap`. Expected: FAIL.
- [ ] **Step 3: Implement** the runner, then design the Lily Leap tutorial scenario and steps. Use `arrange` and, for rerolls, `forcedRolls`, so that every step teaches one idea with no surprises in between.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(tutorial): tutorial schema, validator, runner and the Lily Leap tutorial`

---

### Task 8: Tutorial screen, `/learn` route, completion; end-to-end check

**Files:**
- Create: `packages/tutorial/src/view/{index.ts,CoachBubble.tsx,useUiHighlight.ts,strings.en.ts}`, `packages/tutorial/src/view/__tests__/CoachBubble.test.tsx`
- Create: `apps/web/app/learn/[gameId]/page.tsx`, `apps/web/components/LearnGame.tsx`, `apps/web/components/Tutorial.tsx`, `apps/web/lib/progress.ts`, `apps/web/lib/__tests__/progress.test.ts`
- Modify: `apps/web/lib/game-modules.ts` (+ `tutorial?: Tutorial<G>`), `packages/ui/src/hud/PeekButton.tsx` (`data-tutorial-id="peek"`), `packages/ui/src/styles/globals.css` (highlight ring for `[data-tutorial-highlight]`)
- Create: `docs/assets/screenshots/plan-3-{rulebook,rules-panel,tutorial-coach,tutorial-finish}.png`

**Interfaces:**
- Consumes: `createTutorialRunner` (Task 7), `RulesButton` (Task 6), `GameViewProps.focus` / `highlight` (Task 1).
- Produces:
  - `CoachBubble(p: { step: TutorialStep; index: number; total: number; phase: TutorialPhase; hint: string | null; onNext(): void; onSkip(): void; onRestart(): void; extra?: ReactNode })`. It renders:
    - the coach Markdown;
    - progress dots with `aria-label` "Step 3 of 8";
    - Next only in the `'click'` phase;
    - the hint in a `role="status"` region;
    - Skip and Restart buttons.
  - `useUiHighlight(ids: readonly string[] | undefined): void`. It sets `data-tutorial-highlight` on `[data-tutorial-id="<x>"]` for every `ui:<x>` id and removes it on change or unmount.
  - `/learn/[gameId]`: a server page that calls `notFound()` for an unknown id or a game without a tutorial. It renders `LearnGame` (client, `next/dynamic` `ssr: false`), which renders `Tutorial`:
    - the game `Table`, given:
      - `view = runner.match.view()`;
      - the pending batch redacted for the viewer (as `Match.tsx` does);
      - `canAct = runner.canAct()`;
      - `onMove = runner.submit`;
      - `onAnimationsDone = runner.onAnimationsDone`;
      - `focus = step.camera`;
      - `highlight` = the step's non-`ui:` ids.
    - the game `Overlay` with `peekFor` for the learner;
    - `CoachBubble` (its `extra` holds `<RulesButton gameId>`).
    - Opponent turns run `OPPONENT_DELAY_MS = 700` after the phase becomes `'opponents'` with nothing pending.
    - `key={state.run}` on the `Table` remounts the scene on restart.
    - In the `'done'` phase it shows a finish card with `finish.title` / `finish.body` and two actions: "Play a real game" (`/play/local/<id>`) and Home.
  - `markTutorialDone(gameId: string): void` and `isTutorialDone(gameId: string): boolean` use key `obg:tutorial:<gameId>`. Both swallow storage errors (`isTutorialDone` → `false`). The finish screen calls `markTutorialDone`.

- [ ] **Step 1: Write failing tests**
  - `CoachBubble.test.tsx`:
    - Next is shown only in phase `'click'`;
    - the hint text appears in `role="status"`;
    - the dots' label is `Step 3 of 8` for `index={2} total={8}`;
    - Skip and Restart call their handlers.
  - `progress.test.ts`:
    - after `markTutorialDone('lily-leap')`, `isTutorialDone('lily-leap')` is `true`;
    - `[RF5]` with `localStorage.setItem` / `getItem` stubbed to throw, neither function throws and `isTutorialDone` is `false`.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/tutorial apps/web`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Verify**
  - Full suite: `typecheck`, `lint`, `test` and `build` are green. `[RF4]` The build lists `/learn/[gameId]`, and `/learn/nope` returns 404.
  - **In the browser, at `/learn/lily-leap`:**
    - finish the tutorial;
    - `[RF1]` try a wrong die: the hint shows and the step doesn't change;
    - `[RF1]` click during a hop: nothing happens;
    - `[RF2]` press Restart mid-hop: the table snaps to the start;
    - `[RF5]` the opponent's color is never visible before the end;
    - the finish card shows;
    - reloading `/learn/lily-leap` starts fresh;
    - `localStorage['obg:tutorial:lily-leap']` is set.
  - Save the four `plan-3-*.png` screenshots (rulebook page, rules panel in a match, a coach step, the finish card).
- [ ] **Step 5: Commit** `feat(web): guided tutorial at /learn with completion tracking`
