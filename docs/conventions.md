# Conventions & gotchas

## Must

1. **Yarn** (`yarn.lock`, Dockerfile Corepack). Do not add `package-lock.json`.
2. Gameplay only via **bootstrap** (UI + REST + WS in one process).
3. New level-1 players → sector **`L1-01`**, not `findOrCreateSector(1)` (that picks any grade by load).
4. Commits only when the user explicitly asks.
5. Do not commit `.env` or secrets.
6. **Keep docs and changelog in sync with code** (see Documentation & releases below).

## Documentation & releases

On any meaningful code change, in the same work session:

1. Update the matching file under `docs/` (and `AGENTS.md` if entry points change).
2. Add a bullet under `CHANGELOG.md` → `## [Unreleased]` (Added / Changed / Fixed / Removed).
3. When the user asks for a release: bump `package.json` `version`, move Unreleased notes into a new `## [X.Y.Z] — YYYY-MM-DD` section, clear Unreleased (or leave Planned).

Current version: see `package.json` (`0.6.2` at time of this docs pass).

## DI

No DI framework (Nest was removed). All game services are plain classes built once in `server/container.ts` (`createGameServices()`), in dependency order, and shared by the gateway, the world tick and the message handler. New service → construct it in the container + add to `GameServices`.

## Database / raw SQL

- `users` / `sessions` / `players`: camelCase columns → always quote (`"userId"`, `"expiresAt"`).
- `daily_quests` and other migration-created tables: snake_case.
- Do not call Sequelize model APIs (`db.Player`, `.save()`, `.findOne`) — use `DbService` / `pool.query`.

## Client / level-up

In `applyPlayerUpdate`, read `previousLevel` **before** `Object.assign`, or celebration never fires. Server patch may include `previousLevel`.

## Quest UI

Quest modals: `position: fixed`, stay inside `sceneWrapper` / viewport. `QuestPanel` clamps drag to the game container.

## WS schemas

Zod in `socketSchemas.ts` is not a full list of server types — chat, tournament, `tutorial_complete`, `respawn_vengeance` may live outside the schema. When adding messages, sync both sides.

## Balance / time

- Death penalty depends on sector grade.
- Quests/tournaments — Moscow calendar.
- World tick 100 ms.

## Refactor agents

- Local **Devstral Small 2**: `docs/prompts/refactor-devstral-small.md` (start at **DS-0a**).
- Large SOLID extracts (strong models): `docs/prompts/refactor-solid.md` (start at **WS0**).
- Tiny Flash batches: `docs/prompts/refactor-qwen.md`.
- Prefer mechanical move + facade; do not rewrite death/vengeance or WS type strings «for cleanliness».
