# Lily Leap Diorama Graphics Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Lily Leap's table into a floating low-poly island diorama with richer code-built pieces, characterful animations, idle life, post-processing, a lite mode for phones, and finish with Playwright smoke tests and a README GIF.

**Architecture:**
- **Shared visual infrastructure** lives in `@obg/renderer`:
  - quality tiers (per canvas);
  - seeded randomness;
  - the clocked frame hook;
  - reduced motion;
  - camera override;
  - water material;
  - post-processing.
- **The rounded die** moves into `@obg/components`.
- **Lily-Leap-only scenery** lives in `games/lily-leap/view`: island, pads, dock, Lotus, props, frog, particles, choreography. Placement and choreography math go in pure, unit-tested modules, and thin R3F components render them.
- **The existing seams stay:** `AnimPlan`/`toSteps`, the `AnimationClock`, snap-to-rest and `GameViewProps`.

**Tech Stack:**
- three 0.187, R3F 9, drei 10;
- `@react-three/postprocessing` (new);
- Vitest with jsdom and `@react-three/test-renderer`;
- `@playwright/test` (new, apps/web dev);
- Next.js 16.

**Spec:** `docs/superpowers/specs/2026-12-05-lily-leap-diorama-polish-design.md`. The reference look is `docs/superpowers/specs/assets/2026-12-05-diorama-mockup.html`, variant C.

## Global Constraints

- **Look:** the mockup's variant C. Pads are "lily pads resting on low mossy hex stepping stones". The bank is a plank dock, and the dice tray sits on the near shore.
- **Everything is built in code.** No model files, texture packs or third-party assets. Canvas-drawn textures are fine.
- **New runtime dependency:** only `@react-three/postprocessing` (and its `postprocessing` peer). New dev dependency: only `@playwright/test`.
- **Purity:** `games/*/src/*.ts` and the other pure globs in `packages/config/purity.js` must stay free of React, three and DOM. New visual code goes only in view folders.
- **Quality tiers:**
  - The type is `'high' | 'lite' | 'diagram'`, and it is set per canvas.
  - The rulebook canvas is always `diagram`, overriding any stored choice.
  - Match and tutorial canvases use the user's choice, `auto | high | lite`, stored at localStorage key `obg:quality` with storage errors swallowed.
- **What each tier contains:**
  - `lite`: no post-processing, a 1024 shadow map, half the props, simpler water, no dragonflies or petals.
  - `diagram`: lite, plus no ambient life.
- **Timing:**
  - Each `DURATIONS` entry may grow by at most 20 % over today's: `dieLift 0.35, hop 0.32, sink 0.7, wash 0.5, reroll 0.8`.
  - `celebrate` may be up to 3 s.
  - Under reduced motion, no duration exceeds today's value (`celebrate 1.6`).
- **Clock and seeding:**
  - All motion, idle motion included, runs through the `AnimationClock` (`clockedDelta`), so a paused clock freezes everything.
  - All randomness (props, idle phases, particles, pad notch rotation) is seeded. No `Math.random()` in view code.
- **Snap to rest:** after a cancelled batch, every frog and die is at its exact rest pose with scale 1, there are no live particles, and no camera override remains.
- **Readability:** pads, cracks, forks, dice faces, the dock and highlights must stay readable with bloom on, at 1280×800, 768×1024 and 390×844. At 390×844 the default framing must keep all pads, the dock and the dice in view; the island rim may be cropped.
- **Strings:** UI strings go in locale files (`packages/ui/src/strings.en.ts`, `apps/web/lib/strings.en.ts`). No JSX string literals.
- **Commits:** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `apps/web/next-env.d.ts`, `.claude/` or `.playwright-mcp/`.
- **Commands:**
  - `npx -y pnpm@latest vitest run` (root);
  - `npx -y pnpm@latest turbo typecheck build`;
  - root `npx -y pnpm@latest eslint .`;
  - after adding dependencies, `npx -y pnpm@latest install`.

## Review Focus

1. **Cancellation mid-flourish.** Restart or Skip in the tutorial, a rulebook loop restart, or a turn ending while a splash, confetti, squash or celebrate camera glide is in flight. Expected: everything lands at rest with scale 1, particles are gone, and the camera is back on the table preset. The test is in Task 6.
2. **A crowded diagram canvas.** About 7 rulebook diagrams on one canvas, and diagrams in the in-match Rules sheet. Expected: diagram tier, no post-processing, no ambient life, and every motion frozen while paused, water time included. Tests are in Tasks 1 and 4.
3. **Post-processing failing on a weak or odd GPU.** For example, the effect composer throws, or frame rate collapses. Expected: the canvas never goes blank. It falls back to `lite`, through an error boundary or the performance monitor. Tests are in Tasks 1 and 7.
4. **Reduced-motion users.** Expected: no camera glide, no confetti burst (a short sparkle instead), minimal idle motion, and durations no longer than today. Tests are in Tasks 1 and 6.
5. **Readability under bloom on a phone.** A 390×844 viewport with bloom on. Expected: highlighted pads, dice and dock are distinct from plain ones, cracked pads read as cracked, and die faces are legible. Checked in a WebGL browser in Tasks 3, 5 and 7, with screenshots saved for review.

---

### Task 1: Renderer foundations (quality tiers, seeded randomness, clocked frames, reduced motion, camera override, post-processing)

**Files:**
- Create: `packages/renderer/src/quality.ts`, `packages/renderer/src/Quality.tsx`, `packages/renderer/src/random.ts`, `packages/renderer/src/motion.ts`, `packages/renderer/src/useClockedFrame.ts`, `packages/renderer/src/CameraOverride.tsx`, `packages/renderer/src/TableEffects.tsx`
- Modify: `packages/renderer/src/TableStage.tsx`, `packages/renderer/src/TableCanvas.tsx`, `packages/renderer/src/CameraRig.tsx`, `packages/renderer/src/types.ts`, `packages/renderer/src/index.ts`, `packages/renderer/package.json`, `packages/rules/src/diagram/RuleDiagram.tsx`
- Test: `packages/renderer/src/quality.test.ts`, `packages/renderer/src/random.test.ts`, `packages/renderer/src/Quality.test.tsx`, `packages/renderer/src/useClockedFrame.test.tsx`, `packages/renderer/src/TableCanvas.test.tsx`, `packages/rules/src/diagram/__tests__/` (the existing RuleDiagram test file)

**Interfaces:**
- Produces:
  - `type QualityTier = 'high' | 'lite' | 'diagram'`
  - `type QualityChoice = 'auto' | 'high' | 'lite'`
  - `detectQuality(env: { cores?: number; memoryGb?: number; screenWidth: number; dpr: number }): 'high' | 'lite'`
  - `resolveQuality(choice: QualityChoice, detected: 'high' | 'lite'): 'high' | 'lite'`
  - `QualityProvider({ value: QualityTier; children })`, `useQuality(): QualityTier` (default `'high'`)
  - `qualityProfile(t: QualityTier): { post: boolean; shadowMap: number; propDensity: 1 | 0.5; ambient: boolean; simpleWater: boolean }`
  - `mulberry32(seed: number): () => number`, `hashSeed(s: string): number`
  - `useReducedMotion(): boolean` (in `motion.ts`)
  - `useClockedFrame(cb: (time: number, dt: number) => void): void`. `time` is the accumulated clocked seconds since mount.
  - `CameraOverrideProvider` (mounted by `TableStage`), `useCameraOverride(): { set(p: CameraPreset | null): void }`. `CameraRig` follows the override while one is set.
  - `TableEffects()`: bloom, vignette and depth of field, mounted by `TableCanvas` only when `qualityProfile(tier).post`.
  - `TableCanvas` gains `quality?: 'high' | 'lite'` (default `'high'`) and `onEffectsFailed?(): void`.
  - `TableStage` gains `background?: string`, `ground?: boolean` (default `true`) and `lighting?: { key: string; sky: string; ground: string }` (default: today's colours).
  - `GameViewProps` gains `quality?: 'high' | 'lite'`.

- [ ] **Step 1: Write failing tests**
  - `quality.test.ts`:
    - `detectQuality({cores: 4, memoryGb: 2, screenWidth: 390, dpr: 3})` returns `'lite'`.
    - `detectQuality({cores: 8, memoryGb: 8, screenWidth: 1440, dpr: 2})` returns `'high'`.
    - `detectQuality({screenWidth: 1280, dpr: 1})` returns `'high'` (missing hints default to high).
    - `resolveQuality('lite', 'high')` returns `'lite'`; `resolveQuality('auto', 'lite')` returns `'lite'`.
    - `qualityProfile('lite')` equals `{ post: false, shadowMap: 1024, propDensity: 0.5, ambient: true, simpleWater: true }`.
    - `qualityProfile('diagram').ambient === false` and `.post === false`.
    - `qualityProfile('high')` equals `{ post: true, shadowMap: 2048, propDensity: 1, ambient: true, simpleWater: false }`.
  - `random.test.ts`:
    - The same seed gives the same first 5 values.
    - Values fall in [0, 1).
    - `hashSeed('a') !== hashSeed('b')`.
  - `Quality.test.tsx`: `useQuality()` returns `'high'` with no provider and `'diagram'` inside `<QualityProvider value="diagram">`.
  - `useClockedFrame.test.tsx`, rendered with the R3F test renderer and advanced by `advanceFrames`:
    - `time` advances under `DEFAULT_CLOCK`.
    - `time` stays at 0 under `<AnimationClockProvider value={{ paused: true, timeScale: 1 }}>`. This is Review Focus 2.
  - `TableCanvas.test.tsx`: `TableEffects` is not mounted when `quality="lite"`. Check by mocking `@react-three/postprocessing` and asserting `EffectComposer` is not called.
  - Review Focus 3: when `EffectComposer` throws during render, `onEffectsFailed` is called once and the scene children still render.

- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/renderer`. Expected: FAIL (modules missing).

- [ ] **Step 3: Add the dependency.** Add `@react-three/postprocessing` (the latest release compatible with R3F 9 and three 0.187) to `packages/renderer` dependencies, then run `npx -y pnpm@latest install`.

- [ ] **Step 4: Implement the modules.** All hooks read the existing `AnimationClockContext`.
  - **`detectQuality`:** returns `lite` when `cores <= 4`, or `memoryGb <= 4`, or (`screenWidth < 768` and `dpr >= 2.5`); otherwise `high`.
  - **`useReducedMotion`:** uses `matchMedia('(prefers-reduced-motion: reduce)')` with a change listener, and returns false without `window`.
  - **`TableEffects`:**
    - `<EffectComposer>` containing `<Bloom luminanceThreshold≈0.85 intensity≈0.6 mipmapBlur/>`, `<Vignette offset≈0.3 darkness≈0.55/>` and a subtle `<DepthOfField/>` focused at the table centre. The numbers are tuning, and the builder may adjust them.
    - Wrap it in an error boundary that calls `onEffectsFailed` and renders nothing.
  - **`TableStage`:**
    - Reads `qualityProfile(useQuality())` to set the shadow map size.
    - Keeps today's lights unless the game overrides them, and renders the ground plane only when `ground`.
    - Mounts `CameraOverrideProvider`.
  - **`TableCanvas`:** wraps the stage in `QualityProvider value={quality}` and mounts `TableEffects` after the stage when the profile has `post`.
  - **`RuleDiagram`:** wraps its `TableStage` in `<QualityProvider value="diagram">`.
  - **Exports:** add everything to `index.ts`.

- [ ] **Step 5: Run** `npx -y pnpm@latest vitest run packages/renderer packages/rules`. Expected: PASS. Then run the full suite, typecheck and lint.

- [ ] **Step 6: Commit** with the message `feat(renderer): quality tiers, seeded rng, clocked frames, reduced motion, camera override, post effects`.

---

### Task 2: Stylized water and the island

**Files:**
- Create: `packages/renderer/src/WaterMaterial.tsx`, `games/lily-leap/view/island.ts`, `games/lily-leap/view/Island.tsx`
- Modify: `games/lily-leap/view/layout.ts` (dock and tray re-base, `tableBounds`), `games/lily-leap/view/LilyLeapTable.tsx` (remove `River`, mount `<Island/>`, pass `ground={false}`, the background and warm `lighting` (key `#ffe7c2`, sky `#fff4dc`, ground `#2a4a44`, as in the mockup) through the stage), `games/lily-leap/view/index.ts` (`LILY_LEAP_STAGE` gains `ground: false, background, lighting`), `packages/renderer/src/index.ts`
- Test: `games/lily-leap/view/__tests__/island.test.ts`, `games/lily-leap/view/__tests__/layout.test.ts`, `packages/renderer/src/WaterMaterial.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `mulberry32`, `useClockedFrame`, `useQuality`, `qualityProfile`.
- Produces:
  - `WaterMaterial(p: { color: string; glow: string; foam?: string; opacity?: number; edgeFade?: boolean })`, an R3F material element. Its `uTime` follows `useClockedFrame`, and it uses the simple variant when `qualityProfile(tier).simpleWater`.
  - `type Vec2 = [number, number]`
  - `islandOutline(seed: number): Vec2[]`: a closed x/z polygon with at least 32 points.
  - `riverChannel(): { x0: number; x1: number; z0: number; z1: number; radius: number }`
  - `DOCK: { x0: number; x1: number; z0: number; z1: number; top: number }`
  - `TRAY: { center: Vec3; width: number; depth: number }`
  - `ISLAND_SEED = 7`
  - `<Island/>`: the earth slab, the grass top with the river cut, the river bed, the river water, the sea and the island foam ring.

- [ ] **Step 1: Write failing tests** in `island.test.ts`:
  - `islandOutline(ISLAND_SEED)` is identical across two calls.
  - Every `padPosition(n)` for every `BOARD` node, every `bankSlot(c)`, every `poolSlot(i, 5)` and all four `DOCK` corners lie inside the outline, at least `1.0` from its edge (point-in-polygon plus distance-to-segment helpers in the test).
  - Every pad position except `bank` lies inside `riverChannel()`, at least `PAD_SIZE` from its edges.
  - Every `poolSlot` lies inside the `TRAY` rectangle.
- [ ] **Step 2: Extend `layout.test.ts`:**
  - `bankSlot(c)` positions lie on the dock top: `y === DOCK.top`, with x and z inside the dock.
  - `tableBounds()` contains the dock and the tray.
  - The existing bounds and fit tests are updated for the new values.
- [ ] **Step 3: Write `WaterMaterial.test.tsx`:**
  - It mounts under the R3F test renderer.
  - `uTime` advances over frames and stays at 0 under a paused clock (Review Focus 2).
- [ ] **Step 4: Run** `npx -y pnpm@latest vitest run games/lily-leap packages/renderer`. Expected: FAIL.
- [ ] **Step 5: Implement.**
  - **Island shape:** a jittered ellipse from `mulberry32(seed)` that encloses `tableBounds()` with a 1.0 margin, plus a sea disc fading radially.
  - **Island body:** `Island` extrudes the outline with `ExtrudeGeometry`: an earth body with a sandy band, and a grass top with `riverChannel()` as a hole, following the mockup's construction and palette.
  - **Water:** the river and sea use `WaterMaterial`. The water's glow band must reach the bloom threshold.
  - **Camera fit:** update the `LILY_LEAP_STAGE` camera and fit width so that at 390×844 all pads, the dock and the tray are in view.
- [ ] **Step 6: Run** the full suite, `turbo typecheck build` and lint. Expected: PASS.
- [ ] **Step 7: Browser check.** Load a hot-seat match (`/play/local/lily-leap`) in headless Chromium with WebGL at 1280×800 and 390×844. The island and water show, and all pads, the dock and the dice are in frame. Save `docs/assets/screenshots/plan-4-island.png` (1280×800).
- [ ] **Step 8: Commit** with the message `feat(lily-leap): floating island, river and sea with stylized water`.

---

### Task 3: Pads on stepping stones, the dock and the Lotus

**Files:**
- Create: `games/lily-leap/view/Pad.tsx`, `games/lily-leap/view/Dock.tsx`, `games/lily-leap/view/Lotus.tsx`
- Modify: `packages/components/src/boards/graph/view.tsx` (a `Pad` render prop), `games/lily-leap/view/LilyLeapTable.tsx` (use `Pad`, `Dock` and `Lotus`; delete `LotusFlower`, `BankGlow` and the old `SinkingPad` body)
- Test: `packages/components/src/boards/graph/view.test.tsx`, `games/lily-leap/view/__tests__/scene.test.tsx`

**Interfaces:**
- Produces:
  - `HexBoard` accepts `Pad?: ComponentType<PadProps>`, where `PadProps = { node: GraphNode; size: number; cracked: boolean; highlight: 'destination' | 'branch' | 'path' | undefined; tagColor: string | undefined }`. With no `Pad` it renders today's cylinder.
  - `LilyPad(p: PadProps)`: a low mossy hex stone plus a notched lily pad. The notch rotation is seeded by `hashSeed(node.id)`. Cracked pads get a jagged crack and a chipped stone. Highlights use an emissive rim plus the existing Pickable ring. A seeded few carry a small flower. Each pad has a soft foam ring at the waterline. Unless the tier is `diagram`, the lily pad drifts gently (±0.03 bob, ±2° turn, seeded phase, through `useClockedFrame`); the stone stays still.
  - `Dock(p: { highlighted: boolean })`: the planks and posts at `DOCK`. `LilyPad` returns `<Dock/>` for the node `BOARD.start`, so the whole dock is the bank's Pickable target, and it glows when `highlight` is set or when the coached `bank` highlight is on.
  - `Lotus()`: the larger stone and pad with layered petals and a glowing centre.
  - `SinkingPad` renders `LilyPad` geometry, so the sink animation shows the real pad.

- [ ] **Step 1: Write failing tests:**
  - In `view.test.tsx`: with a stub `Pad`, `HexBoard` renders one `Pad` per unsunk node and passes `cracked === true` exactly for nodes tagged `cracked`.
  - In `scene.test.tsx`:
    - Clicking the dock mesh (any child of the `bank` Pickable) when `bank` is a legal destination calls `onMove` with the same payload as clicking the bank pad did before.
    - The `Dock` gets `highlighted === true` when `highlight` includes `'bank'`.
- [ ] **Step 2: Run** `npx -y pnpm@latest vitest run packages/components games/lily-leap`. Expected: FAIL.
- [ ] **Step 3: Implement** the files above, following the mockup's `stonePad`/`lilyPad`/`lotus` construction (smooth-shaded pad top with veins, stone sides flat-shaded). Reuse geometries and materials across pads with module-level `useMemo` or cache.
- [ ] **Step 4: Run** the full suite, typecheck, build and lint. Expected: PASS.
- [ ] **Step 5: Browser check (Review Focus 5).** At 390×844 and 1280×800 in a hot-seat match:
  - Select a die and check that destination pads read as highlighted.
  - Check that cracked pads read as cracked.
  - On the tutorial "back" step, check that the dock glows and that a click on the dock advances.

  Save `docs/assets/screenshots/plan-4-pads-390.png`.
- [ ] **Step 6: Commit** with the message `feat(lily-leap): lily pads on stepping stones, plank dock bank, lotus`.

---

### Task 4: Scenery props and ambient life

**Files:**
- Create: `games/lily-leap/view/props.ts`, `games/lily-leap/view/Props.tsx`, `games/lily-leap/view/Ambient.tsx`
- Modify: `games/lily-leap/view/LilyLeapTable.tsx` (mount `<Props/>` and `<Ambient/>`)
- Test: `games/lily-leap/view/__tests__/props.test.ts`, `games/lily-leap/view/__tests__/scene.test.tsx`

**Interfaces:**
- Consumes (from Task 2): `islandOutline`, `riverChannel`, `DOCK`, `TRAY`.
- Consumes (from Task 1): `mulberry32`, `qualityProfile`, `useQuality`, `useClockedFrame`.
- Produces:
  - `type PropKind = 'reeds' | 'rock' | 'tree' | 'signpost' | 'pebble'`
  - `placeProps(seed: number, density: 1 | 0.5): { kind: PropKind; position: Vec3; rotation: number; scale: number }[]`
  - `<Props/>`: instanced reeds, rocks and pebbles, plus individual trees and two signposts.
  - `<Ambient/>`: drifting petals and 1–3 dragonflies, mounted only when `qualityProfile(tier).ambient` and not in `lite`.

- [ ] **Step 1: Write failing tests** in `props.test.ts`:
  - The result is deterministic per seed.
  - It contains exactly 2 `signpost`, one within 1.5 of the fork after `a3` and one within 1.5 of the fork after `c2`, on the far bank.
  - No prop lies within `PAD_SIZE` of any pad, inside `DOCK` or `TRAY`, or (except `pebble`) inside `riverChannel()`.
  - Every prop lies inside `islandOutline`.
  - Tree count is between 4 and 8.
  - With `density 0.5`, the non-signpost count is ≤ 55 % of the count at density 1.
- [ ] **Step 2: Write the scene test (Review Focus 2).** `scene.test.tsx`: under `<QualityProvider value="diagram">`, the scene contains no object named `ambient`.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement:**
  - Props use drei `<Instances>` for repeated kinds.
  - `Ambient` animates through `useClockedFrame`, so it freezes when paused, and is seeded.
  - Name its root group `ambient`.
- [ ] **Step 5: Run** the full suite, typecheck, build and lint. Expected: PASS.
- [ ] **Step 6: Browser check.**
  - `/games/lily-leap/rules` still draws all diagrams on one canvas, with no ambient life.
  - Frames stay smooth while scrolling.
  - A hot-seat match shows props and dragonflies.
- [ ] **Step 7: Commit** with the message `feat(lily-leap): seeded island props, signposts at forks, petals and dragonflies`.

---

### Task 5: Richer frog and rounded die

**Files:**
- Modify: `games/lily-leap/view/Frog.tsx`, `packages/components/src/dice/view.tsx`
- Create: `games/lily-leap/view/frogIdle.ts`
- Test: `games/lily-leap/view/__tests__/frogIdle.test.ts`, `packages/components/src/dice/view.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `useClockedFrame`, `useReducedMotion`, `hashSeed`, `mulberry32`.
- Produces:
  - `Frog(p: { color: FrogColor; highlighted?: boolean; idle?: boolean })`: same origin and facing as today. `idle` defaults to true.
  - `blinkAt(seed: number, time: number): number`: eyelid closure in [0, 1].
  - `breath(seed: number, time: number): number`: a body y-scale in [0.97, 1.03].
  - `Die` keeps its props and face mapping, now with a rounded body and carved numerals.

- [ ] **Step 1: Write failing tests:**
  - `frogIdle.test.ts`:
    - `blinkAt` returns 0 for most of each period, with each blink lasting ≤ 0.15 s and blink intervals between 2 and 6 s.
    - Results are deterministic per seed.
    - `breath` stays within [0.97, 1.03].
  - `dice/view.test.tsx`: the existing face-up orientation tests still pass, and a die with `faceIndex` k shows face k on +Y after settling.
- [ ] **Step 2: Run.** Expected: FAIL for `frogIdle`.
- [ ] **Step 3: Implement the frog:**
  - Smooth-shaded, higher-segment body.
  - A lighter belly, a mouth line, toes on all four feet, and glossy eyes with highlight specks and eyelids driven by `blinkAt`.
  - Breathing through `breath`.
  - A throat puff every 8–14 s, seeded.
  - Idle motion is reduced to breathing only under `useReducedMotion()` or in `diagram` tier.
  - Keep `FROG_HEX`, and keep the highlight glow at least as visible as today.
- [ ] **Step 4: Implement the die:**
  - A drei `RoundedBox` body with six slightly inset face planes, each carrying the canvas texture.
  - The numerals are drawn "carved": a darker inner shadow plus a lighter rim. The ↩ face is drawn the same way.
- [ ] **Step 5: Run** the full suite, typecheck, build and lint. Expected: PASS.
- [ ] **Step 6: Browser check (Review Focus 5).** At 390×844 all five die faces are legible from the default camera. Save `docs/assets/screenshots/plan-4-pieces.png` (1280×800, a close orbit on a frog stack and the tray).
- [ ] **Step 7: Commit** with the message `feat: expressive frogs with idle life; rounded carved dice`.

---

### Task 6: Animation choreography and particles

**Files:**
- Create: `games/lily-leap/view/choreography.ts`, `games/lily-leap/view/Particles.tsx`
- Modify: `games/lily-leap/view/animations.ts` (`DURATIONS`), `games/lily-leap/view/LilyLeapTable.tsx` (`toSteps`, `Fx` gains `bursts`, celebrate camera)
- Test: `games/lily-leap/view/__tests__/choreography.test.ts`, `games/lily-leap/view/__tests__/animations.test.ts`, `games/lily-leap/view/__tests__/scene.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `useCameraOverride`, `useReducedMotion`, `useClockedFrame`, `mulberry32`.
- Consumes (from Task 5): `Frog`.
- Produces:
  - `squash(t: number): { sx: number; sy: number }`: anticipation, stretch at the arc's top, and squash on landing. Volume-preserving (`sx * sx * sy ≈ 1`). Returns exactly `{1, 1}` at t = 0 and t = 1.
  - `tumble(t: number, seed: number, target: Quaternion): Quaternion`: equals `target` exactly at t = 1.
  - `riderDelay(i: number): number`: the seconds of lag of the i-th rider. `riderDelay(0) === 0`.
  - `type Burst = { id: number; kind: 'splash' | 'ripple' | 'bubbles' | 'wave' | 'confetti' | 'sparkle'; at: Vec3; seed: number }`
  - `Fx` gains `bursts: Burst[]`.
  - `<Particles bursts={fx.bursts}/>` renders each burst for its own lifetime through `useClockedFrame`.
  - `LOTUS_CAMERA: CameraPreset`

- [ ] **Step 1: Write failing tests:**
  - `choreography.test.ts`:
    - `squash(0)` and `squash(1)` equal `{sx: 1, sy: 1}`.
    - `squash` keeps `|sx*sx*sy - 1| < 0.05` for t in [0, 1].
    - `tumble(1, s, q).equals(q)` for 3 seeds and 3 target quaternions.
    - `riderDelay(0) === 0`, and `riderDelay` is non-decreasing.
  - `animations.test.ts`:
    - Each of `dieLift`, `hop`, `sink`, `wash` and `reroll` in `DURATIONS` is ≤ 1.2× of `{0.35, 0.32, 0.7, 0.5, 0.8}`.
    - `DURATIONS.celebrate` ≤ 3.
    - `reducedDurations()`, a new export, returns every value ≤ today's (`celebrate ≤ 1.6`). This is Review Focus 4.
  - `scene.test.tsx`, with the R3F test renderer:
    - A pending batch with a hop pushes a `splash` and a `ripple` burst at the landing pad.
    - **Review Focus 1:** unmount the pending batch mid-hop (set `pending` to null after 0.1 s of frames). Then every frog group is at `frogRestPositions(view)` with `scale` (1, 1, 1), and `fx.bursts` is empty (no object named `burst:*`). With a celebrate step cancelled mid-glide, `useCameraOverride().set` was last called with `null`.
    - **Review Focus 4:** with `matchMedia` mocked to reduced motion, the celebrate step never calls the camera override with a preset and pushes a `sparkle` burst instead of `confetti`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the choreography in `toSteps`:**
  - **dieLift:** pop up, a quarter spin and a shrink toward the frog.
  - **hop:** squash and stretch on the jumping frog. Riders follow with `riderDelay` and a decaying wobble. On landing, push `splash` and `ripple`, and bob the landing pad slightly.
  - **sink:** tilt, push `bubbles`, then the pad slips under.
  - **wash:** push `wave` at `from`, then a low arc keeping order.
  - **reroll:** dice hop out of the tray and `tumble` onto their target faces. `Die` with `rolling` is replaced by step-driven rotation, so the final orientation is exact.
  - **celebrate:**
    1. Set the camera override to `LOTUS_CAMERA`.
    2. The winner's frog does a victory hop, `confetti` in frog colours falls, and the Lotus brightens.
    3. Set the override back to `null` at the end and in `snapToRest`.

    Under reduced motion: no override, and `sparkle`.
  - **snapToRest:** clears bursts, resets scales and rotations, and clears the camera override.
- [ ] **Step 4: Run** the full suite, typecheck, build and lint. Expected: PASS.
- [ ] **Step 5: Browser check.** Play a hot-seat match to a win at 1280×800. Watch a hop with a stack, a sink with a wash-back, a reroll and the celebration. In `/learn/lily-leap`, Restart during a hop and confirm everything snaps back. Save `docs/assets/screenshots/plan-4-celebrate.png`.
- [ ] **Step 6: Commit** with the message `feat(lily-leap): squash-and-stretch hops, splashes, sinking bubbles, wash wave, dice tumble, lotus celebration`.

---

### Task 7: Lite mode wiring, quality toggle, and the tutorial coach layout

**Files:**
- Create: `apps/web/lib/quality.ts`, `packages/ui/src/hud/QualityToggle.tsx`
- Modify:
  - `packages/ui/src/hud/index.ts`, `packages/ui/src/strings.en.ts`;
  - `apps/web/components/Match.tsx`, `apps/web/components/Tutorial.tsx` (pass `quality`, mount the toggle, move the coach bubble);
  - `games/lily-leap/view/LilyLeapTable.tsx` (pass `p.quality` and `onEffectsFailed` to `TableCanvas`; mount drei `<PerformanceMonitor onDecline>` that demotes to lite once).
- Test: `apps/web/lib/__tests__/quality.test.ts`, `packages/ui/src/hud/__tests__/QualityToggle.test.tsx`, `apps/web/components/__tests__/Tutorial.test.tsx`

**Interfaces:**
- Consumes (from Task 1): `QualityChoice`, `detectQuality`, `resolveQuality`, `TableCanvas.onEffectsFailed`, `GameViewProps.quality`.
- Produces:
  - `readQualityChoice(): QualityChoice`, which defaults to `'auto'` and returns `'auto'` on storage error.
  - `writeQualityChoice(c: QualityChoice): void`, which swallows errors. Key: `obg:quality`.
  - `useQualitySetting(): { choice: QualityChoice; tier: 'high' | 'lite'; setChoice(c: QualityChoice): void; demote(): void }`. `demote()` switches the session to `lite` without overwriting a stored explicit choice.
  - `QualityToggle(p: { choice: QualityChoice; onChange(c: QualityChoice): void })` cycles auto → high → lite, with labels from `strings.en.ts`.

- [ ] **Step 1: Write failing tests:**
  - `quality.test.ts`:
    - Write then read round-trips.
    - With `localStorage.getItem` throwing, read returns `'auto'` and write does not throw.
  - `QualityToggle.test.tsx`: clicking cycles through the three choices and calls `onChange` with the next one. The visible label comes from strings.
  - `Tutorial.test.tsx` (extending the existing file): the coach bubble container no longer has the classes `sm:bottom-28 sm:right-auto` at `lg`. Assert that the class list includes the new `lg:` placement chosen in Step 3.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement:**
  - `tier = resolveQuality(choice, detectQuality({cores: navigator.hardwareConcurrency, memoryGb: navigator.deviceMemory, screenWidth: innerWidth, dpr: devicePixelRatio}))`.
  - Both `onEffectsFailed` and the performance monitor's `onDecline` call `demote()`.
  - Mount the toggle in the Match HUD and the Tutorial HUD, top-right next to the frog-progress chip.
  - **Coach bubble:**
    - Below `sm`: keep today's top dock.
    - From `sm` to below `lg`: keep today's.
    - At `lg` and up: dock it to the **right** side (`lg:right-3 lg:left-auto lg:top-[8.5rem] lg:bottom-auto lg:w-[22rem]`), clear of the dock, the bank and the tray. The tutorial steps, texts and highlight ids are unchanged.
- [ ] **Step 4: Run** the full suite, typecheck, build and lint. Expected: PASS.
- [ ] **Step 5: Browser check on a production build** (`next build && next start -p 3219`):
  - At 1280×800, 768×1024 and 390×844, on `/learn/lily-leap` steps 2, 3 and the back step: the coach never covers the dock, tray, Peek or the selection hint.
  - Toggle lite: the post-processing is gone and the props are reduced.
  - Reload: the choice persists.

  Save `docs/assets/screenshots/plan-4-lite-390.png`. Stop the server.
- [ ] **Step 6: Commit** with the message `feat: quality setting with auto lite mode, HUD toggle; tutorial coach docks right on desktop`.

---

### Task 8: Playwright smoke tests, CI job, README screenshots and GIF

**Files:**
- Create: `apps/web/playwright.config.ts`, `apps/web/e2e/smoke.spec.ts`, `scripts/record-readme-gif.mjs`
- Modify: `apps/web/package.json` (devDependency `@playwright/test`; script `"e2e": "playwright test"`), `.github/workflows/ci.yml` (a new `e2e` job), `README.md`, `.gitignore` (`apps/web/test-results/`, `apps/web/playwright-report/`)
- Create: `docs/assets/screenshots/plan-4-*.png` (refreshed), `docs/assets/lily-leap-turn.gif`

**Interfaces:**
- Consumes: the app routes `/`, `/play/local/lily-leap`, `/learn/lily-leap`, `/games/lily-leap/rules`; `data-tutorial-id` attributes; the Next button.

- [ ] **Step 1: Write `smoke.spec.ts`:**
  1. `/` shows the Lily Leap card with Play, Learn and How to play links.
  2. Start a hot-seat match with the default seats. After the hand-off screens, take a die and click a highlighted pad, then wait until the turn banner changes player. Pick through the canvas using known screen positions from the default camera at 1280×800, or with a `data-testid` helper, whichever proves stable.
  3. `/learn/lily-leap`: click Next once and the progress dots show step 2.
  4. `/games/lily-leap/rules`: the canvas has non-blank pixels. Read them with `page.evaluate` through `toDataURL` on a preserved buffer, or compare a screenshot against a solid-colour image.
- [ ] **Step 2: Write `playwright.config.ts`:**
  - `webServer: { command: 'npx -y pnpm@latest start -p 3300', port: 3300, reuseExistingServer: !process.env.CI }`
  - Chromium only, `--use-angle=swiftshader --enable-unsafe-swiftshader`, viewport 1280×800.
- [ ] **Step 3: Run** `npx -y pnpm@latest --filter @obg/web build`, then `npx -y pnpm@latest --filter @obg/web e2e`. Expected: 4 passed.
- [ ] **Step 4: Add the CI `e2e` job.** It needs `ci`, and its steps are:
  1. install;
  2. `pnpm --filter @obg/web exec playwright install --with-deps chromium`;
  3. `pnpm build`;
  4. `pnpm --filter @obg/web e2e`;
  5. upload `playwright-report` on failure.
- [ ] **Step 5: Write `scripts/record-readme-gif.mjs`:**
  - It starts from a running production server URL (an argument).
  - It records a 1280×720 Playwright video of one full turn: take a die, hop with a splash, land.
  - It converts the video with `ffmpeg` (palettegen and paletteuse, 15 fps, 800 px wide) to `docs/assets/lily-leap-turn.gif` (under 6 MB).
  - Run it.
- [ ] **Step 6: README.** Retake `plan-4-island.png`, `plan-4-pads-390.png`, `plan-4-pieces.png`, `plan-4-celebrate.png` and `plan-4-lite-390.png` from the final production build if earlier tasks changed the look. Add the GIF and the island screenshot near the top of `README.md`. Look at every image before committing.
- [ ] **Step 7: Run** the full suite, typecheck, build, lint and e2e. Expected: PASS.
- [ ] **Step 8: Commit** with the message `test: Playwright smoke tests in CI; docs: diorama screenshots and README turn GIF`.
