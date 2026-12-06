# Cloudwrights — Design

Date: 2026-12-05 · Status: draft for approval
Related: [docs/ARCHITECTURE.md](../../ARCHITECTURE.md) · roadmap item "Component pack 3 — hex boards, tiles, trading"

## 1. Intent

Add the platform's first **hex-island building and trading game**, in the genre the user loves Catan
for (build on a hex island, dice produce resources, trade with each other, race to a score), but as an
**original game**: our own theme, map, production rule, buildings, cards, scoring and visuals.

The user asked for it after pointing at the Catan rulebook. Copying that game (name, layout, piece and
card set, look — even renamed) is out: it breaks ARCHITECTURE.md §1.6 and is not something we build.
The user's own additions, kept as decided: **original visuals**, **gold** as a wild resource
(1 gold pays for any 1 resource), **unique cards**, and **player-to-player trading**.

Name: **Cloudwrights** (checked 2026-12-05: no board or video game by that name; "Driftlands" was dropped because of the floating-island video game *Driftland: The Magic Revival*).

## 2. Goals, non-goals, anti-goals

**Goals**
- Cloudwrights playable start to finish, hot-seat, 2–4 seats, each seat human or easy bot.
- Player-to-player trade offers that other seats (human or bot) answer during the active player's turn.
- An engine primitive for "waiting on other players' answers", reusable by later games and online play.
- A reusable hex board module (tiles, corners, edges, adjacency) in `packages/components`.
- Rulebook with diagrams from real scenarios; diorama table good enough for screenshots.

**Non-goals (this slice)**
- Tutorial (Gem Guild and Tessera ship without one too), online play, second map, audio.
- Counter-offers, trade negotiation chat, multi-player (3-way) trades.
- Smart bots — easy bots that play legally and sensibly are enough.

**Anti-goals** — failure even if it works:
- Anything that reads as Catan with new names: 19-hex hexagon footprint, 2–12 number tokens, robber that
  steals, discard-half-on-7, longest road / largest army, hidden blind-drawn development cards,
  2:1 harbour ports, Catan's resource set or costs.
- Game-specific code in the engine, or engine changes that break the three existing games.
- Rules code importing React/Three/network code (purity rule).

## 3. Approaches considered

### 3.1 How different from Catan
The only acceptable approach is an original core (§4). A reskin with gold and cards bolted on was ruled
out; the market-only trading variant was offered and the user chose player trading as well.

### 3.2 How answers from other players work (chosen: A)

| | Approach | Trade-off |
|---|---|---|
| **A ✅ chosen** | Engine learns an **awaiting** state: during a turn it waits on listed players for listed moves | Engine + hot-seat client + bot loop change; generic, needed for online and for any future "respond" mechanic |
| B | Cloudwrights swaps `currentPlayer` to the partner and back | Less engine work; turn counter, banner and bots misread it; every later game redoes it |
| C | Trades agreed out loud; active player enters both sides | Trivial; no bots, no online, only works face to face |

The user picked **A**.

## 4. Cloudwrights — rules

### 4.1 Theme and components
Settlers of a **floating sky archipelago**: island tiles drift in the clouds, linked by rope bridges.

- **Island tiles (21):** Forest → timber ×5, Fields → grain ×5, Quarry → stone ×5, Crystal spire →
  crystal ×4, Gold vein → gold ×2. Every tile produces; there is no barren tile. Each tile carries a
  **die face 1–6** (printed on the tile, so it is revealed with it).
- **Resources:** timber, grain, stone, crystal, plus **gold** (wild). Supply is unlimited counters.
- **Per player:** 13 bridges, 5 camps, 4 villages (piece limits).
- **Storm cloud** (one), **two six-sided dice**, **card deck** (§4.7), **Pathfinder banner** (§4.8).

### 4.2 Map ("Archipelago", the only map this slice)
- A **core of 7 face-up tiles** (a centre tile and its six neighbours) plus **14 frontier tiles placed
  face down** at fixed positions around it. The frontier is irregular, with **open-sky gaps**, and
  reaches past radius 2 in places, so the footprint is not a filled hexagon. Exact coordinates are the
  builder's call within those constraints; layout lives in data like Lily Leap's maps.
- Setup deals the 21 tiles seeded: the core gets 7 non-gold tiles with each of the four base types at
  least once; the frontier gets the rest (both gold veins are always in the frontier).
- Die faces: seeded, so each face 1–6 appears 3–4 times overall, and no two adjacent core tiles share a
  face.
- **Corners** and **edges** are those of the placed tiles (face up or down). Sky-gap positions have none.

### 4.3 Setup
1. Deal the map as above. The storm cloud starts **off the map** (blocks nothing).
2. Seat order is random (seeded); the first seat starts.
3. **Placement:** in seat order each player places 1 camp + 1 bridge touching it; then in **reverse**
   order a second camp + bridge. Setup camps must touch at least one **core** tile. Each player takes
   1 of each resource produced by tiles next to their **second** camp.
   *Builder's call:* setup bridges may lie on edges of face-down tiles but **do not explore**: no flip,
   no gold, no Pathfinder progress. Starting income counts face-up tiles only. A face-down tile next to
   a setup bridge is flipped later by the first bridge built on any of its edges during play.
4. Deal 4 cards face up as the **market**.

### 4.4 Building rules
| Build | Cost | Where |
|---|---|---|
| **Bridge** | 1 timber, 1 stone | an empty edge that touches your camp/village or your bridge (not through a rival's building) |
| **Camp** (1 pt) | 2 timber, 1 grain | an empty corner touching at least one **face-up** tile, connected to your bridge, with no building on any adjacent corner |
| **Village** (2 pts) | 2 stone, 2 grain, 1 crystal | upgrade one of your camps (camp returns to your supply) |
| **Card** | printed on the card | from the market (§4.7) |

**Gold** pays for any one missing resource, 1 gold each, when paying a **build or card cost**.
*Builder's call:* in trades gold is an ordinary resource, never a wildcard. An offer's give side, the
wanted side a responder must hold, and the trading post's 3 inputs all need the exact resources.
The trading post takes 3 of one **non-gold** resource.

**Exploring:** when you build a bridge on an edge of a face-down tile, flip that tile: it becomes face
up with its resource and die face, and you take **1 gold**. A bridge between two face-down tiles flips
both.

### 4.5 Turn
1. **Roll** both dice.
2. **Nudge** (optional): pay 1 gold per step to move a die up or down by one (stays within 1–6). Any
   number of steps, before production.
3. **Produce:** only the **roller** collects. For each **distinct** number showing, every face-up tile
   with that face and no storm gives each of the roller's adjacent camps 1 and villages 2 of its
   resource. Other players' buildings produce nothing on someone else's roll.
4. **Storm** (only if the dice show a **double** after nudging): the roller moves the storm to any
   face-up tile, or off the map. The storm's tile produces nothing until it moves. Nobody is robbed.
5. **Act**, in any order, any number of times: build, buy cards, play one event card (max one per
   turn), trade with the **trading post** (3 of one resource → 1 of any; gold can be received but not
   given 3-for-1), make **trade offers** (§4.6).
6. **End:** if you hold more than **10** resources (gold counts), return the excess of your choice.
   Then the turn passes clockwise.

Changed 2026-12-05 after simulation: with everyone collecting on every roll, bot games ended in 5–8 turns per player; roller-only production gives ~15 at every player count.

### 4.6 Player trading
- During step 5 the active player may post an **offer**: give a non-empty set, want a non-empty set
  (gold allowed on both sides), to **one named player** or to **everyone**. The offer must be payable now.
- Each addressed player, in seat order from the active player, **accepts or declines**. A player who
  cannot pay the wanted side can only decline.
- If anyone accepted, the active player **picks one** of them, or cancels. The trade happens at once.
- At most **3 offers per turn**. Only the active player makes offers; no counter-offers (non-goal).
- Hands are **public** (§4.10), so offers are made with full information.

### 4.7 Cards
A shuffled deck of **30**; **4 face up** in the market. Buying pays the printed cost; the market refills
from the deck (empty deck → empty slots). Three kinds:
- **Charters** — kept face up in front of you, permanent ability.
- **Events** — played on the turn you buy them or later (they wait face up in front of you); max one
  event per turn; then discarded.
- **Monuments** — kept face up, worth points.

Starting list (names and costs are proposals; balance numbers are the builder's to tune with the
simulation script; counts in brackets):

| Card | Kind | Cost | Effect |
|---|---|---|---|
| Sky Ferry (2) | Charter | 1 timber, 1 crystal | Once per turn, a bridge costs only 1 timber |
| Crystal Lens (2) | Charter | 2 crystal | Once per turn, one free nudge step |
| Granary (2) | Charter | 1 grain, 1 stone, 1 crystal | Your hold limit is 14 |
| Trade Guild (2) | Charter | 1 grain, 2 crystal | The trading post gives you 2 → 1 |
| Storm Ward (1) | Charter | 1 stone, 1 crystal | The storm does not stop production for your buildings |
| Prospector (2) | Charter | 1 timber, 1 crystal | Flipping a tile gives you 2 gold |
| Timber Mill (1) | Charter | 2 timber, 1 crystal | Whenever you get timber from production, +1 timber (once per roll) |
| Tailwind (3) | Event | 1 grain, 1 crystal | Build up to 2 bridges free |
| Windfall (3) | Event | 1 crystal | Take any 2 resources (not gold) |
| Gale (3) | Event | 1 crystal | Move the storm |
| Expedition (2) | Event | 1 grain, 1 crystal | Flip any face-down tile next to one of your bridges' corners; take its gold |
| Levy (2) | Event | 2 crystal | Each other player gives you 1 resource of their choice (if they have any) |
| Sky Shrine (3) | Monument | 2 crystal, 1 stone, 1 grain | 1 point |
| Great Beacon (2) | Monument | 3 crystal, 2 stone, 1 gold | 2 points |

Levy needs each other player's choice: it uses the same awaiting mechanism as offers (§5.1).

### 4.8 Scoring and winning
- Camp 1, village 2, monuments as printed.
- **Pathfinder banner, 2 points:** the first player to have flipped **3** tiles takes it; another player
  takes it by flipping **more** tiles than the holder.
- You **win** the moment you have **12 points** on your own turn. If someone reaches 12 off-turn (not
  possible this slice), it counts on their next turn.

### 4.9 Edge cases (builder's call unless the user objects)
- Doubles nudged into non-doubles: no storm. Non-doubles nudged into doubles: storm.
- A tile flipped mid-turn produces only from the next roll on.
- Piece limits: no camps left → cannot build camps; upgrading returns a camp to supply.
- Event bought from an empty-deck market: fine. Deck and market both empty: no card buys.

### 4.10 Hidden information
Everything is public except **face-down tiles** and the **card deck order**. This keeps trading honest and
means hot-seat play needs **no hand-off screens** (see §5.2).
*Builder's call:* hidden for real, not just unrendered. The contents of each face-down tile (resource,
die face) live as an entity in a **hidden zone** per frontier position, and the deck is a hidden ordered
zone, so `redactForViewer` strips them; the map data itself only lists positions. Bots still receive the
full state this slice (already deferred to the online slice in the project notes); the easy bot must not
read face-down contents.

## 5. Architecture

### 5.1 Engine: awaiting answers (approach A)
- `Ctx` gains `awaiting?: { players: PlayerId[]; moves: string[] }` — a queue answered **in order**.
- `MoveApi` gains `awaitAnswers(players, moves)`; called from a move's `apply`.
- New helper `actorOf(ctx)` = `awaiting?.players[0] ?? currentPlayer` (exported).
- `applyMove` / `enumerateLegal`: the acting player must be `actorOf(ctx)`; while awaiting, only the
  awaited moves are allowed. After an awaited player's move succeeds, they are removed from the queue;
  an empty queue clears `awaiting`. An awaited move calling `endTurn` is an engine error.
- Existing games never set `awaiting`, so their behaviour is unchanged (their tests must stay green).
- Online slice later: may answer in parallel; this slice is strictly sequential.

### 5.2 Client and web
- `local-match.ts`, `useBotTurns.ts`, `Match.tsx`: use `actorOf` instead of `ctx.currentPlayer` for who
  may act and which bot runs. The turn banner keeps showing whose **turn** it is, plus "waiting for X".
- Hand-off: a game can opt out of hand-off screens (e.g. a flag on the definition or a local-match option
  — builder's call). Cloudwrights opts out because nothing is secret; Lily Leap and Gem Guild keep theirs.
- Register the game in `apps/web/lib/games.ts` and `game-modules.ts` like Tessera.

### 5.3 Components
- `packages/components/src/boards/hex/logic.ts` (pure): axial coords, tile → corners/edges, corner ↔
  edge ↔ tile adjacency, stable corner/edge ids. Generic, tested, no Cloudwrights names.
- `packages/components/src/resources/logic.ts` (pure): counter bags (add, subtract, can-afford with a
  wild resource, total).
- `packages/components/src/trade/logic.ts` (pure): offer shape, validity, executing a swap between bags.

### 5.4 Game package `games/cloudwrights/`
Same shape as `games/gem-guild`: `src/` (constants, state, setup, map data, moves, queries, turn,
definition, bot, scenarios, rules.en, manifest, index, tests) and `view/` (table, overlay, layout,
pieces, selection, animations, cameras, theme, strings.en). Moves roughly: `place` (setup), `roll`,
`nudge`, `build`, `buyCard`, `playEvent`, `bankTrade`, `offer`, `answer`, `pickPartner`, `levyGive`,
`moveStorm`, `discard`, `endTurn`. Exact move split is the builder's call.

**Bot (easy):** setup corners by expected production (sum of dice odds × resource variety); then
priority village > camp > monument > charter > bridge toward the best corner/frontier; bank-trades
toward its current goal; answers offers by accepting when the trade lets it afford something it
cannot now and doesn't give away its last unit of a goal resource; posts at most one 1-for-1 offer per
turn for a missing resource. Must play out full games in a simulation script (like Lily Leap's
`simulate.ts`) without stalling.

### 5.5 Visuals (original)
Diorama style shared with Lily Leap: chunky floating island chunks with rocky undersides and little
waterfalls into the clouds; each tile dressed with low-poly props (pines, wheat, stone blocks, crystal
spires, glittering gold seams); die face carved on a small standing stone. Face-down tiles are
**cloud-wrapped** and dissolve when flipped. Rope bridges, tents for camps, cottages with windmills for
villages, a dark storm cloud with rain over its tile, dice rolling in a floating tray. Overlay: public
hands panel per player, card market strip, trade offer composer and answer prompt, gold nudge buttons.

## 6. Done when
- All Cloudwrights rules above enforced by the engine and covered by unit tests; scenario tests for
  production, nudging, storm, exploring, trading, levy, banner, winning.
- Engine awaiting change unit-tested; Lily Leap, Gem Guild and Tessera suites green unchanged.
- A 2–4 seat hot-seat game with any mix of humans and bots plays to a winner in the browser; bots answer
  offers; Playwright smoke covers one Cloudwrights match start and a trade answer.
- Rulebook page renders with at least 4 scenario diagrams; screenshots added to `docs/assets/screenshots`.

## 7. Left to the builder
Exact map coordinates, card balance numbers, move split, hand-off opt-out shape, diorama props and
animations, bot heuristics within §5.4.
