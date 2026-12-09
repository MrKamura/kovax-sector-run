# Changelog

All notable changes to **Kovax: Sector Run** are documented here.

Format based on [Keep a Changelog](https://keepachangelog.com/). Versioning follows [SemVer](https://semver.org/):

- **MAJOR** — breaking changes (API, WS protocol, save schema)
- **MINOR** — new features, backward-compatible
- **PATCH** — bug fixes, docs, small tweaks

When shipping a release: bump `package.json` `version`, add a section here, update `docs/` if behavior/architecture changed.

---
---

## [Unreleased]

### Changed

- **Renamed "cyst" → "cosmic cell"**: Updated terminology across codebase to reflect cosmic life-form theme. Renamed `buildCyst` → `buildCosmicCell`, `preloadKeeperCystGlb` → `preloadCosmicCellGlb`, `loadKeeperCystTemplate` → `loadCosmicCellTemplate`. Updated GLB file to `cosmic_cell.glb`.
- **Base cosmic cell GLB**: Rewrote `scripts/blender_generate_cosmic_cell.py` as a minimal sealed starter form (shell + core + eye + six named `CystBud_*` attachment points). Removed veins/crystal clutter so later evolution tiers can grow complexity off the buds. Regenerated `public/assets/keepers/cosmic_cell.glb`.
- **Cosmic cell GLB transparency**: Stop converting the shell to opaque Lambert on load. `prepareCystGltf` assigns MeshPhysical shell/buds (transmission + low opacity) and emissive core/eye; `buildCosmicCell` clones mats per instance and tints by `cystPart` so the core stays visible through the membrane.
- **Cosmic cell anatomy**: Added animated jaw (opens on attack with teeth), multiple eyes (5 eyes with blink animation and subtle look-around movement), and segmented tail (wags when moving, tapers to crystal tip). All elements are procedurally generated and work with both GLB and fallback paths.
- **Blender GLB model updated**: Created `scripts/blender_generate_cosmic_cell.py` that generates GLB model with jaw (5 teeth), 5 eyes (with pupils and highlights), segmented tail (4 segments + crystal tip), and 6 buds. Model exports to `public/assets/keepers/cosmic_cell.glb`.
- **3D model generation docs**: Added `docs/3d-model-generation.md` with instructions for generating cosmic cell, lightning, and speed effect models via Blender.
- **Haste accent redesigned**: Replaced complex speed effects with **smooth translucent trail** behind the body. Grade 1-5 controls: trail length (0.6-1.4), width (0.075-0.135), opacity (0.33-0.65), segments (8-16 for smoothness). Uses elongated spheres for smooth appearance. Trail fades in/out with eased movement speed, subtle flickering (±15%), gentle wave animation, and scale pulsing.

### Fixed

- Cosmic cell GLB looked solid/opaque in Arena3D — inside core and eye were unreadable.
- **Dev tab reload loop**: disabled PWA service worker in `yarn dev` (`devOptions.enabled: false`) and gated `registerSW` auto-reload to production so `onNeedRefresh` no longer reloads the page right after launch.

### Added

- **Push notification UI**: Lobby info card for managing browser push notifications. Shows permission status (Не включены / Разрешены / Включены / Заблокированы) with contextual buttons to enable, subscribe, or unsubscribe. Integrated with retention slice (`pushPermission`, `pushSubscribed`, `pushLoading` state + `requestPushPermission`, `subscribePush`, `unsubscribePush`, `loadPushState` actions). Uses `src/lib/pushNotifications.ts` helpers with dynamic imports. CSS state classes (`.pushGranted`, `.pushDenied`, `.pushDefault`) for future color-coded status display.
- **PWA support**: Service worker via `vite-plugin-pwa` (auto-update, offline caching, API NetworkFirst strategy). Web app manifest with Kovax branding, placeholder icons (`pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png`), PWA meta tags in `index.html`, icon generator script (`scripts/generate-pwa-icons.js`)
- **Achievements system**: 30 achievements across 6 categories (PvE, PvP, Exploration, Social, Survival, Special) with token and cosmetic rewards. Server service (`achievement.service.ts`), shared definitions (`achievement-defs.ts`), REST API (`/api/achievements`, `/api/achievements/claim`), client store slice (`retentionSlice.ts`), and lobby UI panel (`AchievementPanel.tsx`)
- **Login streak**: 7-day reward cycle (50–200 tokens + scrap + chest on day 7). Streak freeze mechanic (100 tokens). Server service (`login-streak.service.ts`), REST API (`/api/login-streak`, `/api/login-streak/claim`, `/api/login-streak/freeze`), lobby indicator with 🔥 badge and reward popup
- **Offline progress**: Resources accumulate while offline (capped at 12h, scales with level). Stale-connection detection with warning message. Server service (`offline-progress.service.ts`), REST API (`/api/offline-progress`, `/api/offline-progress/claim`), lobby card + reward popup
- **Redesigned lobby**: Quick info cards (login streak, achievements progress, offline progress), streak badge in header, auto-claim daily reward on mount, category-filtered achievement panel
- **Base system**: 8 upgradeable modules across 5 categories (production, research, defense, social, utility). Server service (`base.service.ts`), shared definitions (`base-defs.ts`), REST API (`/api/base`, `/api/base/upgrade`, `/api/base/module/upgrade`, `/api/base/view/:userId`), client store slice (`baseSlice.ts`), lobby UI panel (`BasePanel.tsx`) with category filters and upgrade timers
- **Migrations**: `028_add_achievements.sql` (achievements catalog + user_achievements, 30 seeded), `029_add_login_streaks.sql` (user_login_streaks table), `030_add_offline_progress.sql` (players.last_offline_progress_at column), `031_add_push_subscriptions.sql` (push_subscriptions table for Web Push API), `032_add_base_system.sql` (base_modules catalog, user_bases, user_base_modules, 8 modules seeded), `032_add_base_system.sql` (base_modules catalog + user_bases + user_base_modules, 8 modules seeded, shelterLevel → user_bases migration)
- **Base system definitions**: Shared TypeScript definitions (`server/game/shared/base-defs.ts`) with 8 module types (hangar, laboratory, workshop, turret, shield_generator, radar, storage, club), upgrade cost/time formulas, effect calculations, and unlock logic
- **Roadmap**: `docs/roadmap/retention-mechanics.md` — detailed design for 10 retention mechanics (achievements, login streak, offline progress, base with modules, sector ownership, friends, clans, referrals, PWA, sector bosses). Planned, not implemented.
- **Enhanced keeper evolution graphics**: Rebuilt Циста (tier 1), Росток (tier 2), and Венец (tier 3) with multi-layered organic forms, PBR materials, procedural veins, crystal growths, and animated tendrils. Each stage now has 5–6 visual layers instead of simple primitives.
- **Balanced evolution pacing**: Redistributed level thresholds for even progression — Циста (1–16), Росток (17–32), Венец (33–48), Веретено (49–64), Реликт (65–99), Разлом (100). Early stages no longer rush through 2–6 levels.
- **Whip attack mechanic change**: Main tentacle attack now uses **HOLD spacebar** instead of tap. Continuous damage every 150ms while held (60% base damage). **Energy cost**: 0.33 scrap per tick (~2.2 energy/sec). Tap strike disabled for simpler combat flow.
- **Energy distribution**: Balanced MAX_PICKUPS to 20 per sector (reduced from 40). Faster pickup respawn (3s instead of 7s) for better flow.
- **Energy regeneration**: Added passive energy regen (0.5 energy/sec) for all players. Energy slowly refills over time, reducing the need to constantly collect pickups.
- **Passive white sector**: Enemies in level 1 (white) sector no longer auto-attack. They only become aggressive after the player attacks them first. Other sectors remain unchanged.
- **Enhanced cyst graphics**: Added procedural texture (veins, bioluminescent spots), breathing animation, micro-movements when idle, and fresnel edge glow effect for more organic appearance.
- **Simplified starfield**: Removed complex effects (nebulae, galaxies, black holes, twinkle animation). Now uses simple Poisson-like star distribution with realistic colors for a cleaner, more performant space background.
- **Minimalist cyst redesign**: Simplified tier 1 (cyst) to clean, high-quality minimal design — single shell, glowing core, central eye. Removed complex layers (veins, crystals, filaments, fresnel). Created visual evolution roadmap for progressive complexity as player develops skills, base, and inventory.
- **Energy bar HUD**: Added energy bar above player head (blue/cyan, thinner than HP bar). Shows current/max energy from `player.resources.scrap`. Updates in real-time as energy is consumed.
- **Lightning tentacles**: VERY THIN electric arcs (radius 0.4–1.2) with jagged motion, random jitter, white-blue core, electric blue/violet glow, rapid strobing (60Hz), sprite-based spark particles (10–21) with additive glow + 2–4 branching side arcs. Lightning crack sound on attack.
- **Enhanced whip visuals**: Very angular curves (tension 0.08), ultra-thin radius, opaque (0.99), intense emissive (3.5–6.7), procedural spark sprites with rays/halo, branching discharge arcs, electric crack SFX.

- Arena3D mobs are rebuilt per silhouette (bell with radial tentacles, spore ring, hex pod, saucer with rim lights, swept fighter, hoop drone, crystal star, delta skimmer). The shared haze is gone so the outline stays readable from above
- Skill casts render in Arena3D: shield shell, haste streaks, rising heal motes, fury embers, warp rings, beam core, and a gravity vortex. Body skill motifs are crystals and short ribbons instead of flat planks. Whip attacks are brighter and thicker
- Keeper evolution is one alien organism, not Earth animals: Циста, Росток, Венец, Веретено, Реликт, Разлом. The constructor shows the live name. At level 100 the relic ruptures into the rift; LevelUpOverlay says «Разлом!»

### Fixed

- WS connect loads keeper appearance again when it is missing or behind the player's level
- Lobby keeper preview no longer mismatches Arena3D: `/api/player` returns the same persisted/computed `appearance` as WS spawn; lobby store loads it; `KeeperPreview3D` uses Arena3D top-down camera, keeper facing (`−π/2`), mesh lean, and `tickKeeperMesh` idle motion
- Keeper life-form mesh flattened for top-down readability (longer XZ oval, larger dorsal eye, thicker tail, wider haste/beam fins); lobby preview locked to arena camera tilt; in-arena keeper visual scale 1.15→1.55
- Arena keeper looked like a default blue embryo while lobby showed the real form: Zod `presenceEntrySchema` stripped `appearance` from WS presence — schema now keeps it; Phaser applies store appearance on create/death recovery/frame publish fallback

### Changed

- **WS6A**: narrow handler service ports — each handler (`SkillsHandler`, `TravelHandler`, `SocialHandler`, `QuestWsHandler`, `WorldInteractHandler`, `CombatHandler`, `LifecycleHandler`) now declares a `Pick<HandlerServices, …>` type in `handlers/types.ts` instead of the full kitchen-sink `HandlerServices`. Types-only change; no runtime wiring, SQL, or method body changes. `startSpawnImmunityIfNeeded` utility also narrowed to `{ presence, broadcast }`.
- **WS6B**: split `combat.handler.ts` into `combat-pve.handler.ts` (enemy_hit) and `combat-pvp.handler.ts` (player_hit). `CombatHandler` is now a thin facade delegating to both. Mechanical move — no logic, formula, or protocol changes.
- **WS6C**: split `QuestService` into `QuestAvailabilityService` (getQuestInfo/isQuestAvailable), `QuestProgressService` (createQuest/incrementKills/completeQuest/cancelQuest/etc.), and `QuestResetService` (resetExpiredQuests). `QuestService` is now a thin facade. Shared types and mappers extracted to `quest-types.ts` / `quest-mappers.ts`. Mechanical move — no SQL, formula, or protocol changes.
- **WS6D**: split `DbService` into `PlayerRepository` (players table SQL) and `QuestRepository` (daily_quests + user_quest_completions SQL). `DbService` is now a thin facade that constructs both repositories and delegates player/quest methods. Same SQL, same columns, no schema change.
- **Docs**: audit refactor status boards against code; marked DS-1e/1f/1g, DS-4c, DS-5a–5e as done in `refactor-devstral-small.md`; updated stale audit table in `refactor-qwen.md`; fixed mojibake in CHANGELOG header.
- **WS5-остаток**: extracted seven inline blocks from `PhaserArena.update()` into dedicated modules: `pendingSkillEffects.ts` (server skill effect processing), `playerStateSync.ts` (health/level scale/server position sync), `keyboardCapture.ts` (chat focus keyboard toggle), `chatExitMinimalUpdate.ts` (minimal update during chat/exit), `finalSync.ts` (background/depth/HUD/audio sync), `safeExitRequest.ts` (request_exit handling), `deathRecovery.ts` (respawn visibility/animation/physics restore). `update()` is now a thin orchestrator delegating to extracted systems. Mechanical move — no logic, formula, or protocol changes.
- **Cleanup**: deleted dead file `src/components/SettingsMenu.tsx.bak`; removed duplicate `## [Unreleased]` section from CHANGELOG (stale nativeX migration notes). Note: `server/rest/playerRepo.ts` restored — it was still imported by REST routes.
- **Docs**: updated SOLID status board (WS5 → done, SOLID score ~4.0–4.2/5); updated qwen audit table (P1 Phaser, P2 Sequelize/mojibake → closed).
- **Cleanup P3**: removed unused deps (`immer`, `zustand`) from `package.json`; deleted stale `server/dist/` build artifacts; deleted broken `server/check-constraints.js` (syntax error + hardcoded password).
- **Fix**: removed duplicate `side` key in `createBlackHoleMesh.ts` (vite build error).
- **P2 Sequelize wrapper**: проверен `server/rest/playerRepo.ts` — методы `get/set/toJSON` в `PlayerRecord` используются в REST routes (`player.routes.ts`, `skill.routes.ts`), удалить нельзя. Файл остаётся в текущем виде.
- **Fix**: исправлена ошибка уникального индекса `idx_daily_quests_unique_active` при сбросе квестов. `QuestResetService.resetExpiredQuests()` больше не сбрасывает `completedAt = null` (что вызывало конфликт с активными квестами), а просто удаляет старые выполненные квесты, оставляя только самые свежие для каждой комбинации.
- **Feature**: добавлена панель конструктора эволюции персонажа (`KeeperEvolutionPanel`) с 3D превью (`KeeperPreview3D`). Позволяет вручную настраивать визуальные параметры: размер (sizeTier), масштаб, свечение, архетип, цвет (tint), акценты и DNA seed. 3D превью показывает персонажа в реальном времени при изменении параметров. Кнопка 🧬 в правом верхнем углу HUD. Изменения пока не сохраняются на сервер (TODO).
- **Feature**: добавлено лобби (`LobbyScreen`) — экран между авторизацией и игрой. Показывает 3D превью персонажа (320px), статистику аккаунта (уровень, опыт, энергия, токены, архетип, размер), кнопки «Играть», «Эволюция», «Настройки», «Выход». Игра не запускается, пока пользователь не нажмёт «Играть».
- **Feature**: 3D превью персонажа (`KeeperPreview3D`) теперь поддерживает управление камерой: вращение мышью (зажать ЛКМ и двигать) и зум колесом (от 1.5 до 8 единиц). Добавлена подсказка по управлению внизу превью.
- **Feature**: автоматическая эволюция персонажа при повышении уровня. При достижении новых tier-порогов (15, 35, 55, 80) визуал персонажа автоматически пересчитывается и показывается в `LevelUpOverlay` с 3D превью и информацией об эволюции.
- **Feature**: кнопка 🏠 в HUD для возврата в лобби из игры.
- **Feature**: режим разработчика для админов. Чекбокс "Режим разработчика" в лобби (только для `isAdmin`). Конструктор эволюции и кнопка 🧬 в игре доступны только при `isAdmin && devMode`. Миграция `026_add_user_is_admin.sql` добавляет колонку `isAdmin` в таблицу `users`.
- **Feature**: admin-only панель управления AI-ботами в лобби и HUD (`🤖`). Позволяет запускать, останавливать и перезапускать dev-ботов через `/api/dev/bots/*`; процесс ботов вынесен в `DevAiBotsManager`.

### Added

- Arena3D keeper attacks: Venom-style multi-tentacle whips (`FrameWhip` + thin continuous membrane tubes that coil around nearby foes and asteroids) — tap stretch→hit→retract; `continuous_laser` holds living tentacles (same hit cadence / server protocol)
- Enemies are procedural space hostiles (jelly/spore/EVA suit/saucer/fighter/drone/crystal/ray) — no arms/legs fantasy bipeds; Quaternius GLBs retired from live path
- Enemy roster expanded (`enemyRoster.ts` + per-grade spawn pools) with space-themed HUD names
- Arena3D HUD: FPS label also shows live triangle count (`renderer.info.render.triangles`)
- Arena3D hybrid (Three.js top-down): `src/components/Arena3D/`, frame bridge from Phaser, enable via `VITE_ARENA_3D=1` or `localStorage kovax_arena_3d`; docs in `docs/graphics-3d.md`
- `EntityMesh3D`: volumetric entities (procedural hulls + Kenney Space Kit asteroid GLBs in `public/assets/asteroids/glb/`, CC0)
- Arena3D asteroids: tevy CC0 two-lobed GLB + procedural cratered rocks (removed Kenney rockTrack “barrel” meteors)
- Arena3D black holes: procedural accretion mesh (`createBlackHoleMesh.ts`) — horizon, layered disk, photon ring, jets; warp/same palettes + sector tint
- Arena3D pickups: procedural energy bolts + gold token stars (`createPickupMesh.ts`) instead of flat Kenney power-up sprites / simple octahedron
- Removed 2D arena view and raster/SVG sprite assets (Kenney, keeper sheets, skill icons). Arena3D is always on; Phaser only simulates with generated blank textures. 3D GLB and audio files stay
- Arena3D sky: world-locked stars, constellation lines and faint nebulae (cell window); repeating backdrop texture removed so the sky shifts as you move
- Arena3D keeper faces travel: mesh forward (+Z) offset by −π/2 so the embryo no longer flies sideways relative to movement
- Arena3D keepers: procedural life-form (`createKeeperMesh.ts`) — embryo (head, eye, wagging tail) grows tentacles/glow by `sizeTier` + accents; `dnaSeed` from `userId` makes each account unique
- Arena3D safe zone: spherical bubble mesh (`createSafeZoneMesh.ts`)
- Arena3D keepers: procedural Wächter (`createKeeperMesh.ts`) grades via `KeeperAppearance` (sizeTier detail, tint/glow, 3D accents); replaces ship-hull placeholder
- Arena3D enemies: Quaternius Ultimate Monsters GLB pack (`public/assets/mobs/glb/`, CC0) mapped by texture key; procedural `createEnemyMesh` fallback — no more ship-hull mobs
- `ArenaSimWorld` / `physics2d` scaffold for retiring Arcade from the live client

### Changed

- Local keeper fire no longer spawns laser bolts in Arena3D — combat FX are whip ribbons; body tentacles lean via `attackLean` on the frame
- Arena3D safe zone: simple sphere bubble (volume + soft shell) instead of rings/beacons/dome clutter
- Asteroid Arcade hitbox: apply circle **after** `refreshBody` (was reset to full blank pad); fraction 0.09→0.05 so you can hug 3D rocks
- Arena3D asteroid hitbox tighter again (0.17→0.09 of sprite size) so collision matches smaller 3D rocks
- Arena3D view streaming: only camera AABB enters the frame (`viewBounds`); local floor/stars pad follows cam; off-screen mobs/rocks/BH skipped
- Asteroids: `ASTEROID_COUNT` 52→16 (~64/sector); restore Lambert + detail-3 + slow tumble; sector trims excess on populate
- Arena3D: asteroid jitter fixed (keep pool ids on cull); DPR=1, bake skinned mobs, skip Phaser enemy HUD when 3D on
- Arena3D perf (prior): fewer lights, Lambert mats, HUD dirty DOM, leaner starfield/BH/safe-zone, Phaser `clearBeforeRender: false` when 3D on
- Arena3D enemy HUD: name + level labels and HP bars in the HTML overlay (`buildArenaFrame`); monster roster renamed to creature names (Зероид, Инферний, …) in `monsterDefs.ts`
- Arena3D view uses lit 3D meshes instead of flat billboards
- Arena3D black holes no longer use flat star sprites / simple torus; frame bridge maps hole type + targetColor into 3D style
- Arena3D: chat + player panel z-index above Three canvas; HTML overlay restores names, HP bars, sector/FPS/buff labels muted with Phaser camera
- Arena3D floor padded beyond play bounds + softer tilt/cam clamp so the map no longer falls off-screen
- Arena3D plane rotation `+π/2` so play bounds align with Phaser Y (was mirrored; map looked “out of bounds”)
- `SpaceArena.tsx`: when Arena3D is on, Phaser runs Canvas (sim/input only) under a Three WebGL view
- Agent prompts: status board marks WS1f + WS5 systems done; next is WS4B/DS-4c after smoke
- PhaserArena `update()` systems: `inputMovement`, `localCombatFire`, `skillEffectsTick`, `hudWorldTick`, `remoteInterpolate`; MessageHandler is pure router via `lifecycle` + `world-interact` handlers

### Fixed

- Sector BGM no longer overlaps on grade change (dispose + generation guard on `HTMLAudioElement.play`)
- Low-HP tension music disabled (main sector track stays at full volume; vignette/heartbeat remain)
- Arena3D map bounds follow sector size (`mapWidth`/`mapHeight` in frame); play outline + cam clamp were stuck at 2200×1600 while physics used 4400×3200 (could walk past the right/bottom visual edge)
- Arena3D enemies invisible: Quaternius skinned GLBs now clone via `SkeletonUtils`; procedural placeholder until GLB ready; min enemy scale raised
- Arena3D asteroid hitboxes tightened (0.35→0.17 of sprite size) so collision matches smaller 3D rocks instead of padded 2D PNG bounds
- Spawn immunity stuck forever after socketDispatch extract: `self` now applies via `setInvulnerableUntil`; presence no longer overwrites local invuln; client starts the post-spawn 5s countdown on first `update` publish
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
- `PhaserArena.tsx` WS5-polish: early-return `chatFocused || exiting` block now delegates buff/invuln/teleport HUD to `handleSkillEffectsTick()` instead of duplicating inline (keeps stop-velocity, remote-interp, health-bar, name, fps, publishArena3DFrame)
- **WS4B**: player-related state and methods extracted from `gameStore.ts` into `store/slices/playerSlice.ts` (`loadPlayer`, `applyPlayerUpdate`, mutation/skill REST helpers, death/respawn, `triggerSkillSlot`). Facade `gameStore` + `useGameStore` unchanged; `PlayerState` re-exported from `gameStore`
- **WS4C**: quest/sector/exit/kill-flash/HUD state extracted from `gameStore.ts` into `store/slices/uiSlice.ts` (`dailyQuest`, `activeQuests`, `currentSectorQuestInfo`, `currentSectorMeta`, `exitCountdown`, `sectorKillFlash`, `vengeance`, `hunted`, etc.). Facade unchanged; `DailyQuest`, `SectorQuestInfo`, `SectorMeta` re-exported from `gameStore`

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



