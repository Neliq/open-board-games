# First slice: Lily Leap + Rulebook & Tutorial — Design

Date: 2026-12-05 · Status: draft for approval
Related: [docs/ARCHITECTURE.md](../../ARCHITECTURE.md)

## 1. Intent

Ship the first playable game of Open Board Games — **Lily Leap**, an original stacking frog race — and
the foundations every later game reuses: the monorepo, a pure rules engine, reusable components, the 3D
table, the shadcn overlay, and a **rulebook + interactive tutorial system** so every player can learn any
game on the platform.

Why: the project's goal is GitHub stars. That needs (a) something gorgeous and playable to show in a
GIF, and (b) proof that the modular architecture is real, so contributors want to add games.
Teaching the rules well matters because players at a friends' table won't read a PDF.

## 2. Goals, non-goals, anti-goals

**Goals**
- Lily Leap playable start-to-finish in the browser, **hot-seat** (one device), 2–5 seats, each seat human
  or an easy bot.
- Engine, components, renderer and UI split into packages per ARCHITECTURE.md, with the purity rule enforced.
- Rulebook: public "How to play" page + in-game side panel, illustrated from real game states.
- Tutorial: guided ~8-step lesson on the real 3D table with fixed setup and fixed dice.
- Visual quality good enough for the README GIF: physics dice, hop arcs, sinking pads, water, soft lighting.

**Non-goals (this slice)**
- Online multiplayer (Colyseus), accounts, SQLite, deployment — next slice.
- Other games, audio, contextual in-game hints, translations beyond English (structure must allow them).
- Mobile-optimized layout (must not break on mobile, but desktop is the target).

**Anti-goals** — failure even if it "works":
- Rules code importing React/Three/network code.
- A tutorial or rulebook diagram that runs on anything other than the real engine + real game rules
  (they would drift from the actual rules).
- Anything resembling a specific commercial game in name, theme, art or exact rules.
- Lily Leap logic hard-coded into engine/renderer — game-specific code lives only in `games/lily-leap`.

## 3. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A ✅ chosen** | Full monorepo from ARCHITECTURE.md; hot-seat first; engine "scenarios" power tutorial, rule diagrams and tests | Longest before first frog moves; purity and reuse are structural from day one |
| B | Single Next.js app with folders, split later | Faster start; nothing enforces purity; splitting later is painful |
| C | Vite playground first, Next.js later | Fastest visual iteration; site/rules/routing built twice |

The user picked **A**.

## 4. Lily Leap — rules (approved by the user)

**Players:** 2–5. **Frogs:** 5 colors — green, blue, yellow, red, purple.

**Setup**
- Each player secretly gets one frog color. Unassigned frogs still race (they enable bluffing).
- All 5 frogs start on the **bank**, side by side (the bank never stacks).
- 5 dice — one per frog color, faces `1, 1, 2, 2, 3, ↩` — are rolled into the shared **pool**.
- First player: random (seeded). Turns go clockwise.

**Board:** a hex-tile river of ~24 lily pads from the bank to the **Golden Lotus**, splitting into two
channels twice and rejoining. Some pads are **cracked**.

```
bank ═ ○○○ ⟨ ○○○ / ○○○○ ⟩ ○○ ⟨ ○○ / ○○○ ⟩ ○○○ ═ 🪷
```

**Turn**
1. Take any one die from the pool. Move **that die's color frog** by its value.
2. **Stacking:** the moving frog carries every frog on top of it; frogs beneath stay. The moving group
   lands **on top** of whatever is on the destination pad.
3. **Forks:** whenever the path splits (forward) or merges (backward with ↩), the mover chooses the branch.
4. **↩:** move one pad back toward the bank (carrying riders). From the first pad, ↩ returns the
   frog (and riders) to the bank, where they un-stack. A frog already on the bank: the ↩ die may still be
   taken, but nothing moves (a legal "bluff").
5. Moving from the bank: the frog leaves alone (bank frogs never carry).
6. When only **2 dice remain** in the pool at the start of a turn, all 5 are re-rolled.

**Cracked pads:** a cracked pad sinks on its **2nd landing** (a landing = a moving group ending its move
there; wash-backs don't count). When it sinks, its whole stack is **washed back** one pad (keeping order,
on top of anything there). Sunk pads become open water: frogs pass over them and they **do not count as a
step**. Washing back skips sunk pads.

**Wash-back target (builder's call, rule clarification):** every pad has one designated `back` pad in the
board data. Board layout never places a cracked pad on the first pad or on a merge pad, so washing back is
never ambiguous and never reaches the bank. (`↩` keeps the mover's choice at merges, as above.)

**Lotus:** moves stop at the Lotus even with steps left over.

**Winning:** as soon as any frog reaches the Lotus the game ends. **The frog whose die was played wins**
(even if it carried others in). If that frog has no owner, the owned frog **closest to the Lotus** wins
(distance = fewest remaining non-sunk steps); tie on the same pad → higher in the stack; tie on different
pads → shared win. Then all colors are revealed.

## 5. Architecture for this slice

```
apps/web/                    Next.js (App Router)
  app/page.tsx               landing + game catalog (one game)
  app/games/[gameId]/rules   public rulebook page (SSR text; diagrams client-side)
  app/play/local/[gameId]    hot-seat setup → table (client-only, ssr:false)
  app/learn/[gameId]         tutorial (client-only)
packages/
  engine/       defineGame, state, zones/entities, moves, turn order, seeded RNG, events,
                player views, end conditions, scenarios (fixed setup + forced RNG)
  components/   dice/ (logic+view), boards/graph-hex (logic+view), stack/ (logic+view),
                hidden-role/ (logic+ui), win/ (composable end conditions)
  renderer/     table scene, camera rig, picking & highlights, animation queue, diagram renderer
  ui/           shadcn components, HUD, player panels, rules panel, coach bubble, hand-off screen
  rules/        rulebook schema + renderer (page and panel)
  tutorial/     tutorial step schema + runner
  config/       tsconfig / eslint / tailwind presets
games/lily-leap/
  manifest.ts definition.ts board.ts view.tsx overlay.tsx bot.ts
  rules.en.ts tutorial.en.ts scenarios.ts  + tests
```

**Purity enforcement:** ESLint `no-restricted-imports` (or dependency-cruiser) blocks `react`, `three`,
`@react-three/*`, `next`, and `packages/renderer|ui` from `packages/engine`, `components/*/logic.ts`,
and `games/*/{definition,board,bot,scenarios}.ts`. CI fails on violation.

### 5.1 Engine essentials
- **Genericity (builder's call):** build the general model from ARCHITECTURE.md §4 now — all Lily Leap state
  (bank, pads, stacks, dice pool, secret roles) is expressed as entities in zones; phases are supported
  (Lily Leap uses one). A headless **tic-tac-toe test fixture** in `packages/engine` proves the engine is
  not Lily-Leap-shaped. Undo/confirm, timers and stages are deferred.
- `defineGame({ id, players, setup, turnOrder, moves, playerView, endIf })`.
- A move: `(state, ctx, payload) => { state, events } | Invalid`, payload validated with Zod.
  `enumerateLegal(state, player)` returns all legal moves (used for highlights, bots, tutorial checks).
- **Multi-step choices** (fork choice mid-move) are modeled as part of the payload: the move payload
  includes the chosen branch path; the UI collects it before submitting (preview path → choose → commit).
- **RNG:** seeded PRNG in state; all randomness via `ctx.rng`. **Scenario mode** replaces it with a
  forced sequence of outcomes.
- **Scenario:** `{ id, setup: Partial state / builder, forcedRolls: [...], scriptedMoves?: {seat: moves[]} }`.
  Used by tutorial, rulebook diagrams, and tests.
- **Events:** e.g. `DiceRolled`, `DieTaken`, `GroupMoved{path, frogs}`, `PadSank`, `StackWashedBack`,
  `GameWon`. Renderer animates events; state is committed after animation.
- **Player view:** secret colors hidden except own; in hot-seat the client holds full state but the UI
  only shows the active viewer's secret through the hand-off flow (below).

### 5.2 Components (logic + view)
- **dice:** custom faces, pool, take-from-pool, reroll rule helpers; view = Rapier physics throw with
  **outcome remap** (server/engine decides value; client finds the landed face and remaps textures).
- **boards/graph-hex:** board as a directed graph of pads placed on hex coordinates; `next(pad)`,
  `prev(pad)`, branches, distance-to-goal, sunk state. View = hex lily pads on water, highlights.
- **stack:** ordered stacks per zone; `takeFrom(entity)` (entity + everything above), `placeOnTop`.
  View = stacked frogs with hop-arc animations.
- **hidden-role:** secret assignment, reveal-at-end; UI = "peek" card and hand-off screen.
- **win:** `endIf` combinators used by Lily Leap.

### 5.3 Renderer & visuals
- R3F scene: stylized water (shader or drei `MeshReflectorMaterial`), soft lighting + HDRI, post-processing (bloom, vignette, subtle DOF).
- Frogs: procedural low-poly models built from primitives for now (no external assets needed);
  glTF slot for later.
- Animation queue consumes events: dice throw → die lifted to the frog → hop arcs pad-by-pad →
  sink (pad tilts, bubbles) → wash-back → win confetti + camera to Lotus.
- Camera rig: overview, follow moving group, focus targets (used by tutorial).
- Interaction: click die in pool → legal path preview → at forks click a glowing branch → confirm.

### 5.4 Hot-seat & bots
- Setup screen: number of seats (2–5), each seat human/bot, names.
- **Hand-off screen** between human turns ("Pass to Anna — tap to continue"); a "Peek my frog" button
  shows the secret color only while held.
- Easy bot: weighted random over `enumerateLegal` preferring its own frog ~50%. Bot moves animate like human moves.

## 6. Rulebook system

- Per game: `rules.<locale>.ts` exporting `{ sections: [{ id, title, body (markdown), diagram? }] }`
  with fixed section order: Overview → Components → Setup → Your turn → Special rules → Winning.
- `diagram` references a **scenario id** + optional camera preset + optional highlighted entities. Diagrams
  are **short looping animations** (decided by the user): the scenario's scripted moves run through the
  real engine and the animation queue, then reset and loop (e.g. a frog carrying a stack; a pad sinking and
  washing its stack back). Rendered as small 3D views (drei `<View>` sharing one canvas, mounted lazily
  when scrolled into view, paused off-screen).
- Consequence for the renderer: the **animation queue and table scene are per-instance** (no global
  singleton store) so several diagrams, the tutorial and a game can each run their own.
- Rendered in two places: `/games/[gameId]/rules` (text SSR'd for SEO; diagrams hydrate client-side) and a
  shadcn `Sheet` side panel during play/tutorial.
- Locale: English only now; all strings live in the locale file so Polish etc. can be added by a new file.

## 7. Tutorial system

- Per game: `tutorial.<locale>.ts` = `{ scenario, steps: Step[] }`.
- `Step = { id, coach (markdown), camera?, highlight? (entity ids / UI ids), expect?: MoveMatcher,
  opponentMoves?: Move[], continue?: 'click' }`.
- The runner loads the scenario (fixed setup, forced dice), shows coach bubble + highlight + camera, and
  **only accepts moves matching `expect`** (others gently rejected with a hint). Scripted opponent moves
  play between steps. Everything runs through the real engine + game definition.
- Controls: progress dots, Skip, Restart, open Rules panel. Completion stored in `localStorage`.
- Lily Leap steps: (1) your secret frog, (2) the dice pool, (3) take a die & move, (4) carrying a stack,
  (5) choosing at a fork, (6) a cracked pad sinks, (7) the ↩ die, (8) reaching the Lotus & winning.

## 8. Build order (decided by the user: playable first, then polish)

1. Monorepo scaffold, CI, purity lint; engine core + tic-tac-toe fixture; Lily Leap rules with full tests.
2. Plain but fully playable 3D hot-seat Lily Leap (simple materials, tweened dice, basic hop animation,
   hand-off screen, shadcn HUD).
3. Rulebook (page + panel, animated diagrams) and tutorial runner + Lily Leap tutorial.
4. Polish: Rapier dice with outcome remap, water, post-processing, sinking/wash-back effects, win
   celebration; easy bots; Playwright smoke tests.

If the slice runs long, later polish is what slips — every earlier stage must leave a working product.

## 9. Testing

- Vitest: engine (moves, RNG determinism, scenarios, player views), each component's logic, and Lily Leap
  rules (stacking, forks, ↩ from first pad and from bank, sinking + wash-back, sunk pads skipped, reroll at
  2 dice, all win/tie branches).
- Tutorial validity test: run every tutorial step's expected/scripted moves through the engine headlessly.
- Rulebook test: every diagram's scenario id exists and builds a valid state.
- Playwright smoke: finish the tutorial; play a seeded hot-seat game (with bots) to a win screen.
- Lint check for purity rule in CI (GitHub Actions: install, typecheck, lint, test, build).

## 10. Constraints

- TypeScript strict; pnpm + Turborepo; Next.js App Router; R3F + drei + Rapier + postprocessing;
  shadcn/ui + Tailwind; Zustand; Zod; Vitest; Playwright. Use current stable versions at build time.
- Original content only; no third-party assets unless CC0/permissive with source noted.
- Must run locally with `pnpm install && pnpm dev`.

## 11. Left to the builder

- Exact board layout (pad coordinates, which ~4–5 pads are cracked) — tune for a ~15-minute game and
  test with bot-vs-bot simulations (e.g. 1000 seeded games: average length, win spread by color).
- Visual details: palette, frog design, water look, animation timings.
- Internal API naming, file splits within packages.
- Whether purity is enforced via ESLint or dependency-cruiser.
