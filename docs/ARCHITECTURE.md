# Open Board Games — Architecture & Plan

A web platform for playing board games online with friends: 3D tables, rich animations, polished visuals,
and a **modular core** so every new game reuses existing mechanics (dice, cards, boards, pieces, coins,
win conditions…) instead of rebuilding them.

---

## 1. Goals & principles

1. **Modularity first.** A new game should mostly be *configuration + composition* of existing components.
   If a game needs lots of bespoke code, something is missing from the shared packages.
2. **Logic ≠ visuals ≠ networking.** Rules are pure TypeScript with zero rendering or network dependencies.
3. **Server-authoritative.** The server validates every move and owns all randomness and hidden information.
4. **Event-driven presentation.** The engine emits events; the client animates them through a queue.
5. **Deterministic & replayable.** Seeded RNG + an action log = reproducible matches, replays, crash recovery.
6. **Original content.** Public-domain classics (chess, checkers, backgammon, Go, mancala…) are fine;
   commercial titles are not recreated — we design original games with similar mechanics.

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Language | **TypeScript** (`strict`, `noUncheckedIndexedAccess`) | One language for client, server and shared rules |
| Monorepo | **pnpm workspaces + Turborepo** | Each game, and each shared layer, is a package |
| Web app | **Next.js (App Router)** | Site, catalog, auth, profiles, lobby. Game table is client-only |
| 3D rendering | **React Three Fiber** + **drei** | Declarative Three.js, component-based |
| Physics | **@react-three/rapier** | Dice, coin flips, sliding cards, collisions |
| Post-processing | **@react-three/postprocessing** | Bloom, DOF, SSAO, vignette |
| Animation | **GSAP** / **react-spring** (scripted), **Theatre.js** (camera cinematics), **Motion** (2D UI) | |
| 2D overlay UI | **shadcn/ui** (Radix + Tailwind v4) | Themed per game via CSS variables |
| Client state | **Zustand** | |
| Validation | **Zod** | Move payloads, manifests, config |
| Realtime | **Colyseus** (separate Node process) | Rooms, matchmaking, reconnection |
| Database | **SQLite** (WAL) + **Drizzle ORM** (`better-sqlite3`) | Accounts, friends, matches, action logs |
| Auth | **Better Auth** (Drizzle/SQLite adapter) | |
| Assets | Blender → **glTF/GLB**, Draco/Meshopt, **KTX2** textures, `gltfjsx` | |
| Testing | **Vitest** (rules, components), **Playwright** (E2E) | |
| Hosting | **Single VPS**: Docker Compose + **Caddy** + **Litestream** | See §9 |

### Why Next.js (and its limits)
- ✅ SEO-friendly game pages, auth, server actions for CRUD, routing, image/font optimization.
- ⚠️ No long-lived WebSockets in Next → realtime lives in the separate Colyseus server.
- ⚠️ Three.js cannot SSR → table is loaded with `dynamic(() => import(...), { ssr: false })` + `"use client"`.

---

## 3. Repository layout

```
open-board-games/
├─ apps/
│  ├─ web/            # Next.js: landing, catalog, auth, profiles, lobby, /play/[roomId]
│  └─ server/         # Colyseus: rooms run the authoritative engine; persists to SQLite
├─ packages/
│  ├─ engine/         # pure TS: state, zones/entities, moves, phases, turn order, RNG, events, views
│  ├─ components/     # reusable mechanics — each with logic.ts (pure) + view.tsx (3D) + ui.tsx (2D, optional)
│  │  ├─ dice/
│  │  ├─ deck/
│  │  ├─ hand/
│  │  ├─ pieces/
│  │  ├─ resources/
│  │  ├─ tiles/
│  │  ├─ boards/      # square-grid, hex-grid, graph, regions, track, pits, freeform
│  │  ├─ tracks/
│  │  ├─ timers/
│  │  ├─ win/         # composable end conditions
│  │  └─ mechanics/   # drafting, auction, trading, worker placement, area control, …
│  ├─ renderer/       # table scene, camera rig, lighting, animation queue, drag & drop, effects
│  ├─ ui/             # shadcn components + game overlay pieces (HUD, hand dock, log, chat)
│  ├─ net/            # client ↔ server protocol, Colyseus client wrapper, reconnect
│  ├─ db/             # Drizzle schema + client (shared by web & server)
│  ├─ assets/         # shared models, materials, HDRIs, sounds
│  └─ config/         # tsconfig, eslint, tailwind presets
├─ games/
│  └─ <game-id>/
│     ├─ manifest.json    # id, name, players, theme, assets, thumbnail
│     ├─ definition.ts    # rules (uses engine + components logic)
│     ├─ view.tsx         # 3D table composition (uses components views)
│     ├─ overlay.tsx      # optional game-specific 2D UI
│     ├─ assets/
│     └─ definition.test.ts
├─ infra/             # docker-compose.yml, Caddyfile, litestream.yml, deploy scripts
└─ docs/
```

**Dependency rule:** `engine` ← `components/*/logic` ← `games/*/definition` must never import React, Three,
or network code. That code runs identically on server, client, in tests and in bots.

---

## 4. Engine core

### 4.1 Universal model: entities in zones

Almost every board game is "things in places":

- **Entity** — card, die, meeple, coin, tile, token. `{ id, type, owner?, props }` (face-up, value, rotation…).
- **Zone** — a named container with rules: ordered/unordered, capacity, visibility.
  Examples: `deck`, `discard`, `hand:p1`, `board:cell:3,4`, `bank`, `wallet:p2`, `bag`.
- **Every action is moving entities between zones** (draw card, place piece, pay coins, capture).
  This lets one animation system and one drag-and-drop system serve every game.

### 4.2 Building blocks

| Concept | Responsibility |
|---|---|
| `defineGame()` | Entry point: setup, phases, moves, views, end conditions |
| Players & seats | Colors, teams, seat order, bot seats |
| Turn order | clockwise, reverse, snake, simultaneous, initiative, pass-to-skip |
| Phases & stages | State machine with `onBegin`/`onEnd`; stages for interrupts/reactions |
| Moves | Zod-validated payloads, `isLegal()`, `enumerateLegal()` (highlights + bots) |
| RNG | Seeded, server-side only: `shuffle`, `roll`, `pick` |
| Events | Every move returns `{ state, events[] }` — feeds animation, log, replays |
| Player views | `playerView(state, playerId)` strips hidden information |
| Undo / confirm | Optional per game: pending-turn with confirm button |
| Timers | Turn timers, chess clocks |
| End conditions | Composable predicates (see §5.A) |

### 4.3 Example definition (target API)

```ts
export default defineGame({
  id: 'example',
  players: { min: 2, max: 4 },
  setup: ({ players, rng }) => ({
    zones: {
      deck: deck.create(standard52(), { shuffle: rng }),
      ...perPlayer(players, p => ({ [`hand:${p}`]: hand.create() })),
      board: hexBoard.create({ radius: 3 }),
    },
    resources: wallet.forPlayers(players, { coins: 5 }),
  }),
  turnOrder: turnOrder.clockwise(),
  phases: {
    roll: { moves: { roll: dice.rollMove({ count: 2, sides: 6 }) }, next: 'act' },
    act:  { moves: { place, draw: deck.drawMove('deck', 'hand') }, endTurnWhen: movesMade(1) },
  },
  playerView: hideZones(['deck', 'hand:*'], { exceptOwner: true }),
  endIf: anyOf(reachScore(10), deckEmpty('deck').then(highestScore())),
});
```

### 4.4 Randomness & physics dice

Physics is not deterministic across machines, so **the server decides results**:
1. Server rolls with seeded RNG → emits `DieRolled { dieId, value }`.
2. Client simulates the throw offscreen (Rapier), finds which face landed up.
3. Client remaps the die's face textures/orientation so the server's value is on top, then plays it.

Result: real-looking physics, provably fair outcome. Same technique for coin flips and spinners.

---

## 5. Reusable component catalog

Each component = **logic** (pure, tested) + **view** (3D, animations, sounds) + optional **ui** (2D overlay).
Halves are usable independently.

### A. Engine-level helpers
- Turn order strategies, phase/stage helpers, `perPlayer()`, `movesMade(n)`
- **Win/end conditions (composable):** `anyOf`, `allOf`, `reachScore(n)`, `lastStanding()`,
  `patternInLine(n)`, `occupyAll(zones)`, `firstToGoal()`, `roundLimit(n)`, `deckEmpty()`,
  tie-breakers (`highestScore`, `mostOf(resource)`, `sharedVictory`)

### B. Physical components
| Component | Logic | View |
|---|---|---|
| **Dice** | dN, custom symbol faces, pools, reroll, lock/keep, sums/sets/straights | Physics roll into tray, guaranteed outcome, kept-dice highlight |
| **Cards / deck** | create, shuffle, draw, deal, burn, peek, reveal, discard, reshuffle, card schema | Flip, fan, deal arcs, hover zoom, procedural card templates |
| **Hand** | limits, sort, privacy | Curved fan dock, drag-to-play, opponents' card backs |
| **Pieces / meeples / figures** | owner, position, stacking, movement rules | Hop/arc moves, snap, capture FX, glTF model slot |
| **Resources (coins/tokens)** | wallet, bank, transfer, `canAfford(cost)` | Instanced coin stacks, payment animations, counters |
| **Tiles** | placement, rotation, edge matching | Ghost preview, rotate gizmo |
| **Tracks / meters** | score track, round track, dials | Marker along a path |
| **Spinner / bag** | weighted pick, draw-without-replacement | Spinning wheel, bag draw |
| **Timers** | countdown, per-player clocks | Sand timer, clock UI |

### C. Board topologies (shared interface)
`cells`, `neighbors(cell)`, `distance(a,b)`, `path(a,b)`, `cellToWorld(cell)`, `worldToCell(pos)`

- **Square grid** — 4/8 neighbors, rays, line-of-sight
- **Hex grid** — axial coords, rings, pathfinding
- **Graph / node map** — routes, connections
- **Regions** — territories with adjacency
- **Track** — loops, spirals (roll-and-move)
- **Pits** — mancala-style sowing
- **Freeform** — snap points, no grid

Generic rules (move up to N, N in a row, reachability) work on every topology.

### D. Mechanics
Roll-and-move · worker placement · drafting · auction/bidding · trading offers · set collection ·
area control/majority · capture & elimination · pattern detection · push-your-luck · hidden roles/secret goals ·
deck-building · simultaneous select-then-reveal

### E. Renderer (`packages/renderer`)
- **Table scene** — environment presets (tavern, felt, space…), HDRI, shadows
- **Camera rig** — overview, active-player focus, cinematic moments, seat view
- **Interaction** — raycast picking, drag & drop with snapping, legal-target highlighting, touch support
- **Animation queue** — events → timelines; skip / fast-forward; spectator catch-up
- **Effects** — confetti, capture particles, active glow, roll shake
- **Audio** — SFX per event type, music per theme
- **Performance** — instancing, LOD, asset preloading, loading screens

### F. Platform
Lobby & rooms with invite links · friends · chat · spectators · reconnection · match history & replays ·
bots (random → heuristic → MCTS via `enumerateLegal`) · rules/tutorial overlay

---

## 6. Client architecture

```
 server ──(state patch + events)──► net client ──► Zustand store
                                                     │
                       ┌─────────────────────────────┼──────────────────────┐
                       ▼                             ▼                      ▼
               animation queue                 2D overlay (shadcn)     game log
               (renderer, 3D)                  reacts to same events
```

- State updates are applied **after** their events finish animating, so the table never "jumps".
- 2D overlay and 3D scene subscribe to the **same event stream** (e.g. coin flies → wallet badge pulses).
- Player input → `enumerateLegal()` highlights → move sent to server → server responds with events.

---

## 7. 2D overlay with shadcn/ui

Layering: full-screen canvas, overlay above with `pointer-events-none`, panels opt back in with
`pointer-events-auto`. Labels anchored to 3D objects use drei `<Html>` with the same Tailwind classes.

```tsx
<div className="relative h-dvh">
  <GameCanvas />
  <div className="pointer-events-none absolute inset-0 grid grid-rows-[auto_1fr_auto]">
    <TopBar className="pointer-events-auto" />
    <SidePanels className="pointer-events-auto" />
    <HandDock className="pointer-events-auto" />
  </div>
</div>
```

| Need | shadcn |
|---|---|
| Player panels | `Card`, `Avatar`, `Badge` |
| Turn timer | `Progress` |
| Log, chat | `Sheet`, `ScrollArea` |
| Rules, settings, results | `Dialog`, `Tabs` |
| Action choices | `Popover`, `ToggleGroup`, `Slider` |
| Event toasts | `Sonner` |
| Hover info | `Tooltip`, `HoverCard` |
| Lobby / search | `Command`, `Table`, `Input` |
| Mobile hand | `Drawer` |
| Menus | `DropdownMenu`, `Menubar` |

**Not generic-looking:** per-game themes via CSS variables (`data-theme="tavern"` set from the manifest),
glassy translucent panels (`bg-background/60 backdrop-blur`), display fonts, Motion for transitions.

---

## 8. Server & persistence

- **Colyseus rooms** host one match each, running `engine` + the game's `definition`.
- Clients receive only their `playerView`; hidden info never leaves the server.
- **Action log:** every accepted move is appended to SQLite (`match_actions`).
  - On restart/deploy: unfinished matches are rebuilt by replaying actions from seed.
  - Same log powers replays and match history.

### Initial schema (Drizzle / SQLite)
- `users`, `sessions`, `accounts` (Better Auth)
- `friendships` (user_id, friend_id, status)
- `matches` (id, game_id, seed, status, created_at, finished_at, result_json)
- `match_players` (match_id, user_id, seat, is_bot, final_score, placement)
- `match_actions` (match_id, seq, player_id, move, payload_json, created_at)

SQLite runs in **WAL mode**, shared by `web` and `server` via a mounted volume.

---

## 9. Deployment (single VPS)

```
              Internet :443 (HTTPS + WSS)
                     │
                 ┌───▼───┐
                 │ Caddy │  auto TLS, compression, cache headers
                 └┬─────┬┘
        /*  ──────┘     └──────  /ws/*
   ┌──────▼─────┐         ┌──────▼─────┐
   │ Next.js    │         │ Colyseus   │
   │ :3000      │         │ :2567      │
   └──────┬─────┘         └──────┬─────┘
          └────────┬─────────────┘
           /data/app.db (SQLite, WAL)
                   │
             Litestream ──► S3 / Backblaze B2
```

- **Docker Compose** services: `caddy`, `web`, `game`, `litestream`.
- Next.js built with `output: "standalone"`.
- Hashed static assets (GLB/KTX2) cached for 1 year; optional Cloudflare in front (supports WebSockets).
- Size to start: 2 vCPU / 4 GB.
- **CI/CD:** GitHub Actions → build images → GHCR → SSH `docker compose pull && up -d`
  (or **Kamal** for zero-downtime + rollbacks).
- **Hardening:** `ufw` (22/80/443), SSH keys only, `unattended-upgrades`, optional Uptime Kuma.
- **Local dev:** `pnpm dev` (Turborepo runs web + server) with a local `app.db`, or the same Compose file.

---

## 10. Roadmap

| # | Milestone | Proves |
|---|---|---|
| 1 | Monorepo scaffold, tooling, `engine` core (zones, moves, phases, RNG, events, views) | Headless tic-tac-toe passes tests |
| 2 | `renderer` basics: table, camera, drag & drop, animation queue; shadcn overlay shell | Tic-tac-toe in 3D (hot-seat) |
| 3 | Colyseus server, `net`, SQLite + auth, lobby & invite links, reconnect + action-log recovery | Online play with friends |
| 4 | Component pack 1: **dice** (physics, guaranteed outcome) + **track board** + resources | An original roll-and-move game |
| 5 | Component pack 2: **cards / deck / hand**, hidden info | An original card game |
| 6 | Component pack 3: **hex board**, tiles, trading | An original resource/strategy game |
| 7 | Polish: post-processing, FX, audio, themes, bots, replays, spectators | Release-quality feel |
| 8 | Deployment to VPS, backups, monitoring | Public alpha |

**Rule of thumb:** each new game may introduce at most one new shared component; everything else is reuse.

---

## 11. Adding a new game (target workflow)

1. `pnpm new:game <id>` — scaffolds `games/<id>/` from a template.
2. Write `definition.ts` by composing engine + component logic; write tests against it.
3. Compose `view.tsx` from component views (board, pieces, deck…), pick a table environment.
4. Optionally add `overlay.tsx` for game-specific 2D UI; set the theme in `manifest.json`.
5. Register in the catalog — server and web pick it up automatically from the games registry.
