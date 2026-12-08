<div align="center">

<img src="docs/assets/banner.svg" alt="Open Board Games — beautiful 3D board games in your browser" width="100%" />

<h3>Beautiful 3D board games in your browser. Play with friends. Build your own.</h3>

<p>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-7c5cff?style=flat-square"></a>
  <img alt="Status: pre-alpha" src="https://img.shields.io/badge/status-pre--alpha-ff5d8f?style=flat-square">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-R3F-000000?style=flat-square&logo=threedotjs&logoColor=white">
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-36d1dc?style=flat-square"></a>
</p>

<p>
  <a href="#-why">Why</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-building-a-game">Build a game</a> ·
  <a href="#%EF%B8%8F-roadmap">Roadmap</a> ·
  <a href="#-contributing">Contributing</a>
</p>

<img src="docs/assets/lily-leap-turn.gif" alt="A Lily Leap turn: a die lifts out of the tray, a frog hops onto the first lily pad with a splash, and the bot replies" width="800" />

<img src="docs/assets/screenshots/plan-4-island.png" alt="The Lily Leap table: a low-poly floating island with a river of lily pads, a plank dock, a dice tray and the Golden Lotus" width="800" />

</div>

---

> [!NOTE]
> **Open Board Games is in early development.** The architecture is designed ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) and the engine is being built in the open.
> ⭐ **Star the repo** to follow progress — and come help shape it!

## 💡 Why

Playing board games online usually means choosing between **flat, dated UIs** or **closed platforms** where you can't add your own games.

**Open Board Games** is different:

- 🎲 **Gorgeous by default** — real 3D tables, physics dice, card flips, cinematic cameras, particles and sound.
- 🧩 **Built from LEGO bricks** — dice, decks, hands, boards, meeples, coins and win conditions are reusable modules. A new game is mostly *composition*, not code.
- 🧑‍🤝‍🧑 **Made for friends** — share a link, sit at the table, play. No installs.
- 🔓 **Open source & self-hostable** — MIT licensed, runs on a single cheap VPS with SQLite.

## ✨ Features

| | |
|---|---|
| 🎲 **Physics dice that are provably fair** | The server decides the result; the client plays a real physics throw that lands on it. |
| 🃏 **Cards, decks & hands** | Shuffle, deal, draw, peek, reveal — with fan layouts, flips and hidden information handled for you. |
| ⬡ **Any board shape** | Square grids, hex grids, node graphs, regions, tracks, mancala pits, freeform — one shared API. |
| ♟️ **Pieces, tiles, tokens & coins** | Drag & drop with snapping, legal-move highlights, stacking, wallets and banks. |
| 🏆 **Composable win conditions** | `anyOf(reachScore(10), lastStanding())` — mix and match instead of rewriting. |
| 🌐 **Online multiplayer** | Server-authoritative rooms, invite links, spectators, reconnect, chat. |
| 🎬 **Replays & history** | Every match is an event log — replay any game move by move. |
| 🤖 **Bots** | Fill empty seats with AI that uses the same legal-move API as players. |
| 🎨 **Themes** | Per-game table environments and UI themes (tavern, felt, space, …). |

## 🧠 How it works

```
 games/<your-game>      definition.ts  ──►  rules: pure TypeScript, runs on server, client, tests & bots
                        view.tsx       ──►  3D table composed from reusable component views

 packages/engine        zones · entities · moves · phases · turn order · seeded RNG · events
 packages/components    dice · deck · hand · pieces · resources · tiles · boards · win · mechanics
 packages/renderer      table scene · camera rig · drag & drop · animation queue · effects
 packages/ui            shadcn/ui overlay: HUD, hand dock, log, chat, dialogs
```

Three ideas make it modular:

1. **Everything is an entity in a zone.** Drawing a card, placing a meeple, paying coins — all the same "move entity between zones" operation. One animation system and one drag & drop system serve every game.
2. **Logic emits events, visuals animate them.** Rules never touch rendering. Swap a card-draw animation without touching game rules.
3. **The server owns truth.** All randomness and hidden information live server-side; clients only see their own view.

👉 Full design: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

## 🛠 Building a game

The goal: a new game is a small, readable file.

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

> This is the **target API** — it's being built now. Feedback welcome in [Discussions](../../discussions).

## 🧰 Tech stack

**TypeScript** · **Next.js** · **React Three Fiber** + drei · **Rapier** physics · postprocessing · **shadcn/ui** + Tailwind · Motion · Zustand · **Colyseus** · **SQLite** + Drizzle · Better Auth · Vitest · Playwright · Docker + Caddy

## 🚀 Self-hosting

The web app is a plain Next.js server with no database or env vars yet. [`railpack.json`](railpack.json) tells [Railpack](https://railpack.com) how to build and start it, so a Coolify deploy is just:

1. **New Resource → Public/Private Repository**, pick this repo and the `main` branch.
2. **Build Pack: Railpack** (base directory `/`).
3. **Ports Exposes: `3000`**, set your domain, and **Deploy**. Pushes to `main` redeploy automatically once the GitHub App or webhook is connected.

Railpack runs `pnpm install` and `pnpm build` (Turbo builds `apps/web`), then starts it with `pnpm --filter @obg/web start`, which listens on `$PORT` (default 3000).

Online rooms (create one from a game's setup page, join with its 5-letter code or invite link) live in that server's memory and stream updates over Server-Sent Events. Run a **single instance**: a restart or redeploy ends every open online game.

## 🗺️ Roadmap

- [x] Architecture & component catalog
- [ ] **Engine core** — zones, moves, phases, RNG, events, player views (headless tic-tac-toe)
- [ ] **Renderer** — 3D table, camera, drag & drop, animation queue, shadcn overlay
- [ ] **Multiplayer** — Colyseus rooms, invite links, reconnect, SQLite persistence
- [ ] **Component pack 1** — physics dice, track boards, resources → first original roll-and-move game
- [ ] **Component pack 2** — cards, decks, hands, hidden info → first original card game
- [x] **Component pack 3** — hex boards, tiles, trading → first original strategy game: **Cloudwrights**
- [ ] **Polish** — post-processing, effects, audio, themes, bots, replays, spectators
- [ ] **Public alpha** 🚀

Classic public-domain games (chess, checkers, backgammon, Go, mancala…) are planned too — they make great showcases for the component system.

## 🤝 Contributing

Contributions of every size are welcome — code, 3D models, sound, game designs, docs or ideas.

- Read the **[Contributing guide](CONTRIBUTING.md)**
- Propose a game or component via **[issues](../../issues/new/choose)**
- Chat about design in **[Discussions](../../discussions)**

Good first areas: board topologies, win-condition helpers, card templates, dice skins, table environments.

## ⭐ Support

If this project sounds fun, **give it a star** — it genuinely helps more people discover it and keeps development going.

## 📄 License

[MIT](LICENSE) © Jakub Koszyka
