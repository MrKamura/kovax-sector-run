# AGENTS.md — context for AI

Before exploring code, open **`docs/`**. Do not walk the whole repo if these files are enough.

| Doc | When to read |
|-----|----------------|
| [docs/architecture.md](docs/architecture.md) | Start of any task, boot, deploy |
| [docs/server.md](docs/server.md) | WS, game services, balance |
| [docs/frontend.md](docs/frontend.md) | UI, Zustand, Phaser / Arena3D |
| [docs/graphics-3d.md](docs/graphics-3d.md) | Three.js hybrid arena (flag, coords, phases) |
| [docs/database.md](docs/database.md) | Sequelize, migrations |
| [docs/conventions.md](docs/conventions.md) | Before commits / risky changes |
| [docs/keeper-evolution.md](docs/keeper-evolution.md) | Keeper visual evolution roadmap + appearance contract |
| [docs/roadmap/retention-mechanics.md](docs/roadmap/retention-mechanics.md) | Planned retention features (achievements, base, sector ownership, PWA, etc.) |
| [docs/prompts/refactor-devstral-small.md](docs/prompts/refactor-devstral-small.md) | Local **Devstral Small 2** micro-tasks (`DS-*`); next **`DS-4c`** after WS5 smoke |
| [docs/prompts/refactor-solid.md](docs/prompts/refactor-solid.md) | Large SOLID workstreams (`WS*`) + status board; next **`WS4B`** after WS5 smoke |
| [docs/prompts/refactor-qwen.md](docs/prompts/refactor-qwen.md) | Tiny Flash-sized refactor batches |
| [docs/prompts/README.md](docs/prompts/README.md) | Prompt index |

## Hard project rules

- **Yarn**, not npm.
- **Canonical UI is React** (`index.html` → `src/main.tsx` → `src/App.tsx`). NativeX / `src/native/` is a **frozen experimental draft** (quarantined stubs) — do not port UI to native. See [docs/MIGRATION.md](docs/MIGRATION.md).
- NativeX migration is **frozen and not in progress**. The nativeX code is a parallel draft, not live UI.
- Game, `/ws`, REST and the UI live in **one process** (`server/bootstrap.ts`). Do not run the UI separately from the game server.
- Local `yarn dev` auto-starts AI bots after listen (`AUTO_BOTS=0` to disable). See `docs/server.md`.
- New level-1 players → sector **`L1-01`** (white).
- Migrations are idempotent; the runner does **not** track applied history.
- Do not commit secrets (`.env.local`).
- After code changes: update **`docs/`** and append to **`CHANGELOG.md`** (`[Unreleased]`). On release: bump `package.json` version + dated changelog section. See [docs/conventions.md](docs/conventions.md).

## Where to edit most often

| Area | Paths |
|------|-------|
| WS handlers | `server/game/game/message-handler.service.ts` |
| Connect / spawn | `server/game/game/game.gateway.ts` |
| Balance / tick | `server/game/config/constants.ts`, `world-tick.service.ts` |
| Client socket | `src/components/PhaserArena.tsx`, `PhaserArena/socketSchemas.ts` |
| Arena view | `src/components/Arena3D/` (always on; Phaser is invisible sim) |
| UI state | `src/store/gameStore.ts` |
| REST API | `server/rest/` (served by the game process) |
| Screen orchestration | `src/App.tsx` |
| Native UI (**frozen draft**) | `src/components/nativeX/` — not live, do not extend |
| Native core (**frozen draft**) | `src/native/` — not live, do not extend |
