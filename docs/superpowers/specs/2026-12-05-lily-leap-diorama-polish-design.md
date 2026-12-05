# Lily Leap — diorama graphics polish — Design

Status: approved approach, 2026-12-05. Follows Plan 3 (rulebook + tutorial, PR #4). Implements stage 4 ("Polish") of
`2026-12-05-lily-leap-first-slice-design.md` §8, with the art direction the user chose afterwards.

## 1. Intent

The user asked for "really beautiful animations, high quality models and little details". As a target look they
pointed to a stylized 3D Catan-style board: a floating low-poly diorama. The table should look *crafted*. The
README GIF is the project's main pitch for GitHub stars, and a friend opening a match link should get the
"oh, that's cute" reaction before reading a single rule.

Today every piece is built from primitive spheres, cylinders and boxes. The board is a flat blue rectangle with
green hexes on it. There is no water effect and no post-processing, and the motion is functional but bare
(arc hops, simple sink).

## 2. Goals, non-goals, anti-goals

**Goals**
- The table becomes a **floating island diorama**. The reference mockup is
  `assets/2026-12-05-diorama-mockup.html`, variant **C**, with a screenshot in
  `assets/2026-12-05-diorama-mockup.png`. Its elements:
  - a chunky island with thick earth sides in a glowing turquoise sea;
  - the river cut through it;
  - pads that are **lily pads resting on low mossy hex stepping stones** (the user's pick);
  - a wooden dock as the bank;
  - reeds, rocks, little trees, and signposts at the two forks;
  - the dice tray on the near shore;
  - the Lotus at the river's end.
- **Richer pieces, all built in code.** Frogs get smoother bodies, bellies, mouths and toes. Dice get
  rounded edges and carved numerals. The Lotus has layered petals with a soft glow.
- **Animations with character:**
  - **Hop:** squash and stretch; a splash and a ripple ring on landing.
  - **Stacks:** carried riders wobble.
  - **Sinking:** the pad tilts, bubbles rise, and it slips under.
  - **Wash-back:** a small wave pushes the stack back one pad.
  - **Reroll:** a hand-animated tumble in the tray.
  - **Win:** the camera glides to the Lotus, confetti falls, and the winner does a victory hop.
- **Idle life (little details):**
  - frogs blink and breathe;
  - pads drift gently;
  - water shimmers, and foam rings pulse around pads and the island;
  - dragonflies or fireflies and drifting petals.
- **Atmosphere.** Warm key light with soft shadows, hemisphere fill, bloom on the water and Lotus, a vignette,
  and a subtle depth-of-field falloff at the far edges.
- **Runs on phones.**
  - An automatic **lite mode** on weak devices, with a manual toggle. Lite mode means fewer props, cheaper water,
    no post-processing and lower shadow resolution.
  - `prefers-reduced-motion` turns down camera moves, confetti and idle motion. The game stays fully
    readable either way.
- **Plan 3 leftovers.**
  - The tutorial coach bubble must not cover the bank or dock at desktop sizes.
  - The bank (dock) must read clearly as a click target when it is the thing to click: it glows when it is
    a legal or coached destination.
- **Finishing.** Playwright smoke tests (a hot-seat match starts and a move plays; `/learn` reaches step 2;
  `/games/lily-leap/rules` shows a diagram), refreshed README screenshots, and a README GIF of one full turn.

**Non-goals**
- Physics dice (Rapier). Decided: hand-animated tumble instead.
- Model files, texture packs or third-party asset packs. Decided: everything stays procedural in code.
- Sound. That is a later slice.
- Rule or engine changes. Lily Leap's logic (`games/lily-leap/src`) is untouched apart from what views need.
- Online multiplayer.

**Anti-goals (a failure even if it "works")**
- Prettiness that hurts readability. You must still tell at a glance which pad a frog is on, which pads are
  cracked, where the forks split, which dice are in the pool and what they show, and what is highlighted.
- Animations that slow play down. A turn's full animation must stay snappy. The current per-step durations
  are the budget (hop 0.32 s/pad and so on); polish may change the easing and add flourishes, but not
  meaningfully lengthen a turn.
- A phone that stutters or overheats. Lite mode must hold a smooth frame rate on a mid-range phone.
- Anything recognisably Catan. Only the *style* is borrowed: no Catan layout, names or assets.
- Breaking the tutorial or the rulebook diagrams. They render the same scene with highlights, focus and paused
  clocks, and must keep working, including many diagrams on one canvas.

## 3. Constraints

- **Stack.** three 0.187 / R3F 9 / drei 10 as today. The new dependency is `@react-three/postprocessing` (and its
  `postprocessing` peer) only. Nothing else without a reason in the plan.
- **Purity.** The rule core stays pure: the purity lint over `games/*/src/*.ts` and others must keep passing.
  All new visual code lives in view folders (`games/lily-leap/view/**`, `packages/renderer/src/**`,
  `packages/components/src/**/view.tsx`).
- **Reusable before bespoke** (project rule). Pieces that any board game could use go to `@obg/renderer` or
  `@obg/components`:
  - the stylized water material;
  - the post-processing stack;
  - quality tiers and lite mode;
  - idle/ambient helpers;
  - the rounded die.

  Lily-Leap-only pieces stay in `games/lily-leap/view`: the island shape, the dock, the Lotus, the frog,
  and the pad-on-stone.
- **Existing seams stay.**
  - The `AnimPlan` steps (`dieLift`, `hop`, `sink`, `wash`, `reroll`, `celebrate`) and `DURATIONS` remain the
    contract between events and visuals.
  - `AnimationClock` pause and timeScale must keep governing all motion, including the new idle motion, so
    off-screen diagrams freeze.
  - Snap-to-rest on a cancelled batch must still land everything exactly.
- **Determinism for tests and tutorial.** Prop placement and idle phases are seeded, not `Math.random()`, so
  screenshots and diagrams are stable.
- **Performance budget.** Draw calls stay modest: instancing for reeds, rocks, foam rings and pads. One shadow-casting
  light. The rulebook page can host about 7 diagrams on one canvas, so diagrams render in a **diagram quality**
  mode: no post-processing, reduced props, shared materials.
- **Accessibility.** Colour is never the only signal (frog colours already carry names in the HUD). Reduced motion
  is respected.
- **Originality.** All geometry and materials are written in this repo. If any free asset slips in later it
  needs its source and licence noted, though the decision for this slice is none.

## 4. Approaches

**Models.** The user chose **all in code** over (B) code-built hero pieces with a CC0 scenery pack and (C) authored
Blender models. Reasons: fully original, nothing to license, contributors can tweak everything in TypeScript. The
cost is that detail is capped at a "crafted toy" look rather than a sculpted one.

**Dice motion.** The user chose a **hand-animated tumble** over a Rapier physics throw. Reasons: rerolls happen often
and must be quick and readable; it is deterministic for the tutorial and tests; it adds no ~1 MB physics download.
The effort goes to the island and water instead.

**Pad style** (chosen in the browser mockup). The user chose **C: lily pads on hex stepping stones** over
(A) chunky grass hex tiles and (B) free-floating round lily pads. C keeps the crisp hex grid's readability and
is still clearly lily pads.

**Effects stack.** The user chose **A: standard add-ons**:
- `@react-three/postprocessing` for bloom, vignette and depth of field;
- drei for contact shadows, sparkles and instancing;
- one small custom shader for water and foam.

This was preferred over (B) hand-writing every effect, which is several times the work and fiddly, and (C)
baking shading into vertex colours, which is cheapest on phones but leaves light and shadow unable to react to
animation and loses the warmth. Lite mode simply turns the post stack off.

## 5. Design — what was decided

### 5.1 Scene layout
- The island is an organic, slightly jittered outline enclosing the whole play area: the river, the dock and the
  near-shore dice tray. It has a grass top with a dark rim, and thick earth sides with a sandy band and a darker
  base, extruded.
- The sea plane extends past the island, fading out radially into the page background. A foam ring runs around
  the island's waterline.
- The river is a rounded channel cut into the grass from just past the dock to past the Lotus. It holds the
  turquoise glowing water, with a darker bed visible through it.
- **Pads.** Each node is a low mossy hex stone (pointy-top, as the current layout) with a notched lily pad on
  top. Each pad gets a random seeded rotation of the notch and visible veins.
  - **Cracked pads:** a dark jagged crack across the pad and a chipped stone, readable from the default camera.
  - **Sunk pads:** gone below water, leaving only a faint ripple.
  - The odd pad carries a small flower (seeded).
- **Bank.** A plank dock jutting into the river's start. Frogs at the bank stand on it side by side, using the
  current `bankSlot` positions adjusted to the dock. The dock is the bank's click target and gets a clear glow or
  outline when highlighted or legal.
- **Lotus.** A bigger stone and pad with a layered pink flower, a yellow centre and a soft bloom glow.
- **Props**, all seeded and instanced where repeated:
  - reed clusters with cattails along the banks;
  - rocks;
  - 4–8 little low-poly trees on the island's back half;
  - two signposts at the forks (after `a3` and after `c2`);
  - a few pebbles in the river;
  - drifting petals;
  - 1–3 dragonflies (fireflies at a dusk palette are not in scope).
- **Dice tray.** A wooden tray on the near shore holding the pool, in the current `poolSlot` positions, re-based
  onto the tray.
- **Camera.** The default framing shows the whole island slightly from the front-above, as in the mockup.
  The existing fit and orbit limits are kept, and the user can still orbit.

### 5.2 Pieces
- **Frog.** Smoother, rounder bodies:
  - higher segment counts with smooth shading, but a slightly faceted look kept on purpose;
  - a lighter belly, a mouth line, toes on all four feet, and bigger glossy eyes with highlights.

  Colours stay as `FROG_HEX`. Idle life: blink (seeded intervals), breathing scale, and an occasional throat
  puff. A highlighted frog keeps a clear glow.
- **Die.** A rounded cube (bevelled box) in `DIE_HEX`, with carved light numerals and the ↩ symbol readable from
  the default camera. The value-to-face mapping is unchanged. This lives in `@obg/components` dice view so other
  games can use it.
- **Lotus.** As above. The goal state gets the celebration.

### 5.3 Animation choreography (within the current `DURATIONS` budget)
- **Die lift.** The die pops up, spins a quarter turn and settles out of the pool.
- **Hop.** Anticipation squash, stretched arc, squash on landing, then a splash (a few droplets) plus an expanding
  ripple ring at the landing pad. The pad bobs down slightly under the weight. Riders in a stack follow with a
  small delay and wobble.
- **Sink.** The pad tilts, bubbles rise, the stone and pad slip under, and the ripple fades. The frogs on it ride
  the wash-back.
- **Wash-back.** A small wave crest travels back one pad, carrying the stack in a low arc with an order-preserving
  wobble.
- **Reroll.** The dice hop up out of the tray, tumble (hand-keyframed rotations) and land on the rolled faces.
  Final orientation must match the face exactly.
- **Celebrate.**
  - The camera glides to the Lotus and the winner's frog does a victory hop.
  - Confetti in frog colours falls, the Lotus blooms brighter, then the camera returns to an overview for the
    reveal.
  - Under reduced motion: no camera glide, and a short sparkle instead of confetti.
- **Snap to rest.** A cancelled batch (Restart, Skip, scenario loop) still snaps every frog and die to the exact
  rest pose and kills in-flight particles.

### 5.4 Atmosphere and quality tiers
- **Lighting.** A warm directional key light (one shadow caster, soft PCF), a hemisphere fill (warm sky, teal
  ground), and contact shadows under pieces.
- **Water.** A custom shader with:
  - a gentle animated shimmer;
  - a brighter emissive band that bloom picks up;
  - foam where water meets pads and island (foam rings are acceptable; a depth-based approach is the builder's
    choice);
  - a slight transparency over the bed.
- **Post-processing.** Bloom (water highlights, Lotus, confetti), vignette and subtle depth of field focused on
  the play area.
- **Tiers.** All are driven by one quality value, readable by any component.
  - **high**: everything.
  - **lite**: no post-processing, 1024 shadow map, half the props, simpler water, no dragonflies or petals.
  - **diagram**: lite, plus no ambient life and a paused-clock friendly setup.
- **Choosing the tier.** Automatic: lite when the device reports few cores or memory, a small screen with high
  DPR, or a measured slow frame rate during the first seconds. The user can override it with a toggle in the
  table's HUD; the choice is stored in localStorage and wrapped so storage errors are swallowed.
  `prefers-reduced-motion` applies on top of any tier.

### 5.5 Plan 3 leftovers
- **Coach bubble.** At ≥ `lg` it must not overlap the dock or bank or the pool. It may move (for example to the
  right side or the top-left above the island) as long as Peek and the selection hint stay reachable at
  390×844, 768×1024 and 1280×800, re-verified in a WebGL browser.
- **The ↩-to-bank step.** The dock glows as the coached or legal target, and clicking anywhere on the dock
  counts.

### 5.6 Finishing
- **Playwright smoke tests** in the repo, run against a production build in CI headless Chromium (SwiftShader
  WebGL):
  1. the landing page loads;
  2. a hot-seat match starts and one move completes;
  3. `/learn/lily-leap` reaches step 2;
  4. `/games/lily-leap/rules` draws at least one diagram (a non-blank canvas).
- **README.** New screenshots and a short GIF of one full turn (take a die, hop, land with a splash), recorded
  from the production build.

### 5.7 Settled after the builder check (designer's calls)
- **Tier scope.**
  - The quality tier is **per canvas**: a `quality` prop on `TableCanvas` / `TableStage`, provided through a
    renderer context. It is not global state.
  - The rulebook canvas (page and Rules sheet) always uses `diagram`, which overrides any stored user choice.
  - Match and tutorial canvases use the user's choice (auto, high or lite).
- **Tutorial look.** `/learn` uses the same tier as a match, so by default it gets the full look with post-processing.
- **Timing.**
  - Flourishes overlap inside the existing steps: anticipation, splash, ripple and wobble play during or just
    after the arc and do not block the next step.
  - `DURATIONS` may grow by at most **20 % per step**.
  - `celebrate` is exempt and may run up to about **3 s** (glide, hop, confetti, return).
  - Under reduced motion, durations never exceed today's.
- **Layout.**
  - `games/lily-leap/view/layout.ts` is view code (not the rule core). `bankSlot`, `poolSlot`, `tableBounds` and
    the camera fit may change freely, with their tests updated.
  - Pickable hit areas follow the new meshes.
  - The default framing must still fit the playable area at 390×844 (the island margin may be cropped on
    narrow screens, but never pads, the dock or the dice).
- **Smoke tests.**
  - `@playwright/test` as a devDependency of `apps/web`, with specs in `apps/web/e2e/`.
  - A new CI job builds the app, runs `next start` and the specs in headless Chromium.
  - The README GIF is recorded with Playwright's video capture from the production build and converted with
    ffmpeg, with a script committed under `scripts/`.
- **Coach bubble.** Only its CSS position or size changes. Tutorial steps, text and highlight ids stay as they are.
- **Acceptance of the look.** Screenshot review at 1280×800, 768×1024 and 390×844 against the mockup and the
  anti-goals: pads, cracks, forks, dice faces and highlights must stay readable with bloom on. Reviewers judge
  this from screenshots taken in a WebGL browser.

## 6. Left to the builder
- Exact shader math, colours within the mockup's palette, particle counts, and easing curves.
- How the island outline is generated, provided it is seeded and encloses the play area with margin.
- The precise heuristics for automatic lite mode, provided a mid-range phone lands in lite and a desktop with a
  discrete or integrated GPU lands in high.
- Where the quality toggle sits in the HUD, following existing `@obg/ui` HUD patterns, with strings in the locale
  files.
- Splitting the work into tasks. Suggested order: atmosphere and island first (the biggest visual jump, and it
  unblocks screenshots), then pieces, then choreography, then idle life and tiers, then the leftovers, smoke
  tests and README.
