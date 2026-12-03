# Changelog

All notable changes to **Kovax: Sector Run** are documented here.

Format based on [Keep a Changelog](https://keepachangelog.com/). Versioning follows [SemVer](https://semver.org/):

- **MAJOR** вЂ” breaking changes (API, WS protocol, save schema)
- **MINOR** вЂ” new features, backward-compatible
- **PATCH** вЂ” bug fixes, docs, small tweaks

When shipping a release: bump `package.json` `version`, add a section here, update `docs/` if behavior/architecture changed.

---
---

## [Unreleased]

### Changed

- Agent prompts: status board marks WS1f + WS5 systems done; next is WS4B/DS-4c after smoke
- PhaserArena `update()` systems: `inputMovement`, `localCombatFire`, `skillEffectsTick`, `hudWorldTick`, `remoteInterpolate`; MessageHandler is pure router via `lifecycle` + `world-interact` handlers

### Fixed

- Refactor follow-up (WS5): `deathNotified` now set (no `player_dead` spam); dead players no longer keep shooting; safe-zone player alpha restored; low-HP heartbeat/shake setters; spawn-immunity buff label; low-health speed boost constants restored to 0.25/1.12; broken `remoteInterpolate` tween syntax replaced with re-export of `remotePlayers.interpolateRemotePlayers`

### Fixed

- Refactor follow-up: skills safe-zone gate was inverted (skills worked inside zone / blocked outside); restore original allow-when-outside semantics + immunity `sendSelfUpdate`
- `startQuest` no longer returns a Promise that never resolves after a successful send (quest start UI hang)
- `inputMovement`: wall-clock `Date.now()` for safe-zone/skill timers (was Phaser `time.now`); black-hole cooldown now updates `lastHoleUseAt`; fury scale uses shared `getFuryParams`
- Auth/`gameStore` fetch helpers send `credentials: "include"`; `UserState.nickname` / `shipChoice` nullable again

### Added

- `src/store/slices/authSlice.ts` extracted auth methods: `loadSession`, `login`, `logout`, `register`, `setNickname`
- `PhaserArena/socketDispatch.ts`: consolidated `handleSocketMessage` into single delegate with `SocketDispatchContext` (removed double Zod parse, narrowed context)
- `PhaserArena.tsx`: `handleSocketMessage` now delegates to `socketDispatch` with narrow context (mechanical extract, no logic change)

### Changed

- `src/store/gameStore.ts` now delegates auth state/methods to `authSlice`; facade API unchanged
- LocalStorage key `kovax_user_cache` preserved in slice
- `/api/auth/*` endpoints unchanged

### Removed

- Keeper shell swap: Settings / ShipSelect no longer offer keeper19/keeper20; shipChoice locked to keeper19 (auth/WS migrate legacy choices; /api/user/ship returns 403)
- NativeX migration infrastructure: `src/main-native.ts`, `src/config.ts`, `src/migration.ts` removed; nativeX code is frozen draft, not part of live UI
- Ship/keeper select UI components: removed `src/components/ShipSelectScreen.tsx` and `src/components/ShipChoiceCard.tsx`; base `keeper19` only (live UI has not shown this screen since keeper20 removal)

### Changed

- Agent prompts: Devstral Small 2 micro-tasks in `docs/prompts/refactor-devstral-small.md`; SOLID WS0вЂ“WS6 in `refactor-solid.md`; index in `docs/prompts/README.md`
- Quest/Mutation HUD alerts: quest `!` only if a quest can be started; mutation `!` when buy/upgrade is affordable + highlight those skills in panel; server `available` means can-start (not "has active")
- Clarified documentation: `docs/MIGRATION.md`, `docs/frontend.md`, `AGENTS.md` now explicitly state that canonical UI is React and nativeX is a frozen experimental draft
- **Stats formulas unified**: `server/rest/playerRepo.ts` now imports from `server/game/shared/utils` (previously duplicated in REST and game core); verified identical results for levels 1вЂ“100
- **Unified global WebSocket**: created `src/lib/globalSocket.ts` as single source for WebSocket access; `QuestButton.tsx` now imports from this module instead of duplicating the logic; TournamentButton, SectorButton, useTutorial, and tutorial lib now import socket helpers directly from `@/lib/globalSocket` instead of through QuestButton
- **GameStore API documentation**: added `docs/prompts/gamestore-api.md` listing public GameStore fields and methods grouped by auth/session, player state, skills, quests, UI state, and audio
- **Travel handlers extracted**: `use_black_hole` and `travel_lower_grade` logic moved from `MessageHandlerService` to `TravelHandler`; helper methods `movePlayerToSector` and `movePlayerToSectorById` moved with them; message handler now delegates to the travel handler
- **Combat handler extracted**: `server/game/handlers/combat.handler.ts` now contains `handleEnemyHit` and `handlePlayerHit` methods; `MessageHandlerService` delegates combat messages to this handler (no behavior change)
- **Handler types refactored**: extracted `HandlerServices` interface into `server/game/game/handlers/types.ts` to eliminate circular import between message handler and combat handler
- **Socket dispatch extracted**: moved `death`, `player_update`, and `quest_progress` WebSocket message handlers from `PhaserArena.handleSocketMessage` into `src/components/PhaserArena/socketDispatch.ts` with full logic preserved (level-up celebration with `previousLevel` behavior maintained)
- **Socket dispatch complete**: moved ALL remaining `handleSocketMessage` cases (`presence`, `world`, `self`, `teleport_complete`, `exit_ready`, `sector_kill_flash`, `player_shot_result`) into `socketDispatch`; `handleSocketMessage` is now a one-liner delegate that routes to `socketDispatch`
- **CombatHandler singleton**: `MessageHandlerService` now constructs one `CombatHandler` instance and reuses it for all combat messages instead of creating new instances on every hit
- **Skill handlers extracted**: moved five skill handlers (`skill_immunity`, `skill_healing`, `skill_fury`, `skill_gravity_pit`, `skill_teleport`) into `server/game/game/handlers/skills.handler.ts` with table-driven routing; `MessageHandlerService` now delegates these message types to the `SkillsHandler`
- **Quest handlers extracted**: moved `start_quest` and `cancel_quest` handlers from `MessageHandlerService` to `server/game/game/handlers/quest-ws.handler.ts`; message handler now delegates these quest WebSocket messages to the `QuestWsHandler`
- **Social handlers extracted**: moved chat message, chat history request, tournament leaderboard, and request exit handlers from `MessageHandlerService` to `server/game/game/handlers/social.handler.ts`; message handler now delegates these social WebSocket messages to the `SocialHandler`
- **Lifecycle handlers extracted**: moved `player_dead`, `respawn`, and `respawn_vengeance` handlers from `MessageHandlerService` to `server/game/game/handlers/lifecycle.handler.ts`; message handler now delegates these lifecycle WebSocket messages to the `LifecycleHandler`
- **Quest availability helpers extracted**: moved `canTake` checks, quest list building logic, and reset time calculation helpers from `QuestButton.tsx` into `src/lib/questAvailability.ts`; UI component now imports and uses these helpers (no behavior change)
- **Quest WebSocket actions extracted**: moved `start_quest`, `cancel_quest`, and retry logic from `QuestButton.tsx` into `src/lib/questActions.ts` using `getCurrentSocket` from `lib/globalSocket`; UI component now imports and calls these functions
- **NativeX quarantine**: updated documentation to mark `src/components/nativeX/` as frozen draft with quarantine status; explicitly identified `PlayerPanel.ts` as broken (duplicate of AuthScreen) and warned against using nativeX components in production

### Fixed

- Restored working monolithic `gameStore` (bad slice split used wrong `/api/mutation`/`/api/skills` paths and dropped level-up celebration); `useGameStore` now re-renders on selector Object.is only
- Restored PhaserArena `handleSocketMessage` (stub `socketDispatch` had dropped world/presence/quests); outbound Zod adds `respawn_vengeance` / `chat_message` / `tutorial_complete` / tournament request; quest cancel via `getCurrentSocket`
- Auth/session raw SQL: quote camelCase columns (`"userId"`, `"expiresAt"`, …), set `createdAt`/`updatedAt` on insert; refresh/change-password/user settings no longer call Sequelize `.save()`
- Finished Sequelize → `pg` migration: `playerRepo` / `PlayerService` / gateway / world-tick / `QuestService` / `TournamentService` use raw SQL; REST player/skill routes keep mutate-then-`save()` via `DbService.savePlayer`
- Chat persist: `chat_messages.created_at` is BIGINT (unix ms), not timestamp — stop passing `Date`
- Sector spawn: ignore legacy DB ids `L1`…`L5`; migration `024` remaps to `L*-01` and deletes bad rows (fixes quests on `sectorId=L1`)
- Daily quest create: also set Sequelize camelCase `"createdAt"`/`"updatedAt"` (NOT NULL) — start_quest was failing silently
- Restore server `types.ts` (Sector/GameSocket/PresenceEntry) + `UserModel` export so Docker `yarn build` typechecks

### Added

- Documentation: `docs/prompts/phaser-socket-cases.md` - Complete checklist of socket message types handled by PhaserArena.tsx
- **Phaser socket dispatch**: Created `src/components/PhaserArena/socketDispatch.ts` with real handlers for `presence`, `world`, and `self` messages; `handleSocketMessage` now delegates these three types to the dispatch module (mechanical move, no behavior change)
- Local/dev: AI bots auto-start with yarn dev (spawn from bootstrap after listen; AUTO_BOTS=0 to disable, BOTS_COUNT to set count)
- Keeper evolution Phase 1–4: appearance from level + mutations + playstyle; locked base keeper; accent add-on sprites (shield/spikes/warp/heal/beam/gravity/haste) — see `docs/keeper-evolution.md`
- HUD **Сектора** (`SectorButton`): open from top-right; travel to same-level lower-grade sectors without a black hole (`travel_lower_grade` WS, 5 s cooldown; server ack `travel_lower_grade_result`)
- AI player bots (`yarn bots` / `scripts/ai-bots.ts`): farm, mob/PvP quests, all combat skills, asteroids/scrap, chat, vengeance, shelter upgrade, black-hole sector travel; PvE damage via `/api/damage-player`

### Changed

- NativeX components now support `EventEmitter` for inter-component communication
- **Database migration fixes**: Resolved "Cannot use a pool after calling end" errors
  - Fixed premature database pool closure in bootstrap
  - Made pool.close() idempotent
  - Added getUserByEmail() method to DbService
  - Updated auth routes to use DbService consistently
  - Improved error handling for database operations
  - Session/user/player columns remain camelCase in Postgres (quote in SQL); quest tables stay snake_case

### Fixed

- Database pool connection management during server startup
- Authentication endpoints (login, register, me, logout)
- Pool state checking throughout the application
- TypeScript compilation errors in modified files
- Added migration status tracking to monitor progress
- Enhanced `Component` base class with `init()`, `render()`, `destroy()` lifecycle
- Updated `nativeStore.ts` exports for better TypeScript support
- Improved migration documentation with usage examples
- Encoding issues in PlayerPanel component (now using UTF-8 compatible code)
- Missing exports in nativeX index.ts
- Native store type definitions for better TypeScript support
- Component lifecycle management (attach/detach event listeners)

### Removed

- Duplicate `[Unreleased]` section in CHANGELOG.md
- Obsolete migration-related entries: nativeX migration is frozen and not in progress

---

## [0.5.0] — 2026-08-10

## [0.5.0] вЂ” 2026-08-10

Baseline documentation and agent workflow release. Captures gameplay and infra state as of this version.

### Added

- Agent-oriented docs: `AGENTS.md`, `docs/` (architecture, server, frontend, database, conventions)
- Cursor rule `.cursor/rules/project-docs.mdc` (prefer docs before codebase scan)
- `CHANGELOG.md` and SemVer policy
- First-run tutorial: control hints (WASD / arrows, space) and panel hints; WS `tutorial_complete` grants temporary immunity
- Migration `016_add_daily_quests_timestamps.sql` (`created_at` / `updated_at` on `daily_quests`)
- Public `SectorService.getSectorByLevelAndGrade` for spawn logic

### Fixed

- New / level-1 players always spawn in white sector **`L1-01`** (not any loaded L1 grade)
- Level-up celebration: read `previousLevel` before applying `player_update` patch
- Quest modal / progress panel constrained to game viewport
- Splash / credits timing shortened (`SPLASH_VISIBLE_MS`)

### Changed

- Package manager / scripts oriented to **Yarn**
- README rewritten for current product name and stack
- Version set to **0.5.0**

### Known / infra notes

- Single-process boot: Next + Nest game context + `/ws` via `server/bootstrap.ts` (Nest removed in 0.6.0)
- Docker / GHCR deploy path documented in `.github/DEPLOY.md`
- Quest day / tournament week boundaries use Moscow (UTC+3)

---

## [0.6.0] вЂ” 2026-11-07

Nest.js removed from the game server. Services are plain classes wired once in `server/container.ts`.

### Added

- Docs completed for current stack: `docs/server.md` (boot order, WS flow, balance), `docs/frontend.md` (`src/lib/`, sockets), `docs/database.md` (migrations 001вЂ“016 + checklist)
- `server/container.ts` вЂ” `GameServices` / `createGameServices()` replaces Nest DI
- Graceful shutdown: SIGINT/SIGTERM в†’ `DbService.close()`
- ESLint ignores `server/dist/**`

### Changed

- Game server: **Nest.js removed** вЂ” services are plain classes; `MessageHandlerService` takes all deps (incl. `TournamentService`) via constructor; `GameGateway.attachToServer(server, services, upgradeHandler)`
- `server/nest/` в†’ `server/game/` (Nest modules gone); world tick is `runWorldTick()` (no `WorldTickService` class)
- Dockerfile cleanup removes `server/game` + `server/container.ts`
- `server/bootstrap.ts`: `ECONNREFUSED` prints short Postgres fix steps instead of a raw Sequelize stack

### Removed

- `@nestjs/common`, `@nestjs/core`, `reflect-metadata`, `rxjs`
- `server/nest/app.module.ts`, `server/nest/game/game.module.ts`
- `experimentalDecorators` / `emitDecoratorMetadata` from `server/tsconfig.json`

---

## [0.6.1] вЂ” 2026-11-08

REST API moved into the game process. One Sequelize / `DbService` for HTTP and WebSocket; Next serves UI only.

### Added

- `server/rest/` вЂ” game REST layer: plain router (`router.ts`), JSON/cookie helpers (`http.ts`), PBKDF2 + session (`auth.ts`), `playerRepo.ts`, 15 handlers in `routes/`
- `server/game/shared/` вЂ” pure game logic shared by client and server: `skills.ts`, `mutation.ts`, `gameDefaults.ts`, `recipes.ts`

### Changed

- **REST out of Next.js**: `bootstrap.ts` intercepts `/api/*` before Next (same URLs; client unchanged); handlers use the game `DbService` вЂ” no second Sequelize / model init
- Client imports shared logic from `server/game/shared/` (same relative pattern as `server/game/models`)
- Dockerfile cleanup also removes `server/rest`
- Docs / `AGENTS.md` updated for the new REST + shared paths

### Removed

- `src/app/api/**` (16 Next route handlers, including unused `/api/presence`)
- `src/lib/db.ts`, `modelInit.ts`, `auth.ts`, `playerRepo.ts`, `skills.ts`, `mutation.ts`, `gameDefaults.ts`, `recipes.ts`, `schemas/`
- Client-side `sequelize.sync()` / `DB_SYNC` вЂ” schema only via migrations (`yarn migrate`)

---

## [0.6.2] вЂ” 2026-11-08

Next.js removed. The client is a Vite + React SPA hosted by the game process.

### Added

- `vite.config.mts`, `index.html`, `src/main.tsx` вЂ” Vite SPA entry
- `server/static.ts` вЂ” production static serving of `client-dist/` (SPA fallback, immutable hashed assets, path-traversal guard)
- ESLint: `typescript-eslint` + `eslint-plugin-react-hooks` (+ node globals for plain `*.js` scripts) replaces `eslint-config-next`

### Changed

- **Next.js removed**: dev вЂ” Vite middleware inside the game server (same port, HMR via `vite-hmr` WebSocket); prod вЂ” `server/static.ts` serves `client-dist/`
- Client restructure: `src/app/page.tsx` в†’ `src/App.tsx`; `src/app/components/*` в†’ `src/components/`; `src/app/hooks/` в†’ `src/hooks/`; `src/app/{constants,types,page.module.css,globals.css}` в†’ `src/`; `src/app/favicon.ico` в†’ `public/favicon.ico`
- Scripts: `build` = `vite build && tsc -p server/tsconfig.json` (plus `build:client`); `build:all` removed
- Dockerfile: `yarn run build`; cleanup drops `vite.config.mts`/`index.html`; `@next/swc` + `@img/sharp` pruning removed; container user renamed to `appuser`
- Lint fixes in game services: `Number(x) ?? fallback` в†’ `Number.isFinite(...)` guards, typed `whereClause` objects, `StatRow` in tournament service

### Fixed

- Dockerfile cleanup now removes `vite.config.mts` (was wrongly `vite.config.ts`)

### Removed

- `next`, `eslint-config-next`, `concurrently`
- `src/app/layout.tsx` (Next root layout + unused `next/font` Geist fonts), `next.config.ts`, `next-env.d.ts`
- `public/{file,globe,vercel,window}.svg` (unreferenced boilerplate)

---

## [Unreleased]

### Fixed

- PlayerPanel nativeX component (temporarily disabled due to encoding issues)

### Added

- NativeX UI library: base `Component` class, `Button`, `Input`, `Card`, `AuthScreen`
- `src/native/` core modules: `ScreenManager`, `EventEmitter`
- `nativeX.config.ts` for global configuration
- Example `src/native/main.ts` with login/register flow
- Documentation in `src/components/nativeX/README.md`

### Changed

- Extracted Phaser input/movement logic from `PhaserArena.tsx` update() into `PhaserArena/inputMovement.ts`
- Partial migration from React to native JS started
- React components in `src/components/` remain alongside nativeX versions
- `nativeX/` prefix for CSS classes (configurable via `cssPrefix`)
- MessageHandlerService refactored: moved `handleUpdate` and `handleTutorialComplete` to `LifecycleHandler`, and `handlePickupCollect`/`handleAsteroidDestroy` to new `WorldInteractHandler`

### Planned

- More UI components: `PlayerPanel`, `QuestPanel`, `ChatPanel`
- Phaser game UI integration
- Full migration path documentation

### Known / infra notes

- React and nativeX components can coexist during migration
- `nativeX` prefix configurable in `nativeX.config.ts`
- Event system uses `EventEmitter` class for component communication

