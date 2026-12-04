# Contributing to Open Board Games

Thanks for your interest! 🎲 This project is early, so ideas and design feedback are just as valuable as code.

## Ways to help

- 💬 **Discuss the design** — read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and share thoughts in Discussions.
- 🧩 **Build a component** — dice, decks, board topologies, win conditions, mechanics.
- 🎮 **Propose or build a game** — use the *Game proposal* issue template.
- 🎨 **Art & audio** — 3D models (glTF), textures, table environments, sound effects.
- 🐛 **Report bugs** and 📝 **improve docs**.

## Ground rules

- **Original content only.** Public-domain classics (chess, checkers, backgammon, Go, mancala…) are welcome.
  Commercial games must not be recreated — no copied names, art, rulebooks or trade dress.
  Original games with similar mechanics are great.
- **Assets must be yours or permissively licensed** (CC0, CC-BY, MIT…). Include the source and license.
- **Rules stay pure.** Code in `packages/engine`, `packages/components/*/logic.ts` and `games/*/definition.ts`
  must not import React, Three.js or networking code.
- **Prefer reuse.** If your game needs a new mechanic, consider adding it as a shared component.

## Development workflow

> The codebase is being scaffolded. These steps will apply once the monorepo lands.

```bash
pnpm install
pnpm dev        # web + game server
pnpm test       # unit tests (Vitest)
pnpm lint
```

1. Fork and create a branch: `feat/hex-board`, `fix/deck-shuffle`, `game/my-game`.
2. Keep PRs focused. Add tests for rule logic — it's pure, so it's easy to test.
3. Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(dice): add custom faces`.
4. Open a PR and fill in the template. Screenshots or short clips are very welcome for visual changes.

## Adding a game (target workflow)

1. `pnpm new:game <id>` scaffolds `games/<id>/`.
2. Write `definition.ts` by composing engine + component logic, with tests.
3. Compose `view.tsx` from component views and pick a table environment.
4. Optionally add `overlay.tsx` and a theme in `manifest.json`.

## Code of Conduct

By participating you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
