# Server

Code: `server/` (game logic in `server/game/`). No DI framework — all services are built once in `server/container.ts` (`createGameServices()`) and passed to the gateway / message handler / world tick.

## Services

| Service | File | Role |
|---------|------|------|
| GameGateway | `game/game.gateway.ts` | Attach WS, auth on connect, initial world/self/presence/chat/quests |
| MessageHandlerService | `game/message-handler.service.ts` | All inbound WS (delegates combat to `CombatHandler`) |
| CombatHandler | `game/handlers/combat.handler.ts` | Combat logic for `enemy_hit` and `player_hit` |
| PresenceService | `game/presence.service.ts` | In-memory players + sockets |
| SectorService | `game/sector.service.ts` | 25 sectors, world, BH, safe zone |
| BroadcastService | `game/broadcast.service.ts` | Sector broadcasts |
| PlayerService | `game/player.service.ts` | Position, exp, spawn immunity |
| QuestService | `game/quest.service.ts` | Thin facade over `QuestAvailabilityService` / `QuestProgressService` / `QuestResetService` |
| ChatService | `game/chat.service.ts` | Chat |
| TournamentService | `game/tournament.service.ts` | Weekly leaderboard |
| DbService | `game/db.service.ts` | Thin facade over `PlayerRepository` + `QuestRepository`; pg Pool, cookies, user |
| DevAiBotsManager | `game/dev-ai-bots.ts` | Dev-only lifecycle manager for the AI bots child process |
| WorldTick | `game/world-tick.service.ts` | World tick, vengeance, quest reset |
| AchievementService | `game/achievement.service.ts` | 30 achievements: progress tracking, unlock checking, reward claiming |
| LoginStreakService | `game/login-streak.service.ts` | 7-day login streak: daily rewards, freeze mechanic, Moscow timezone |
| OfflineProgressService | `game/offline-progress.service.ts` | Offline resource accumulation (capped 12h, scales with level) |
| PushService | `game/push.service.ts` | Web Push subscriptions, VAPID keys, notification sending |
| BaseService | `game/base.service.ts` | Base system: levels, modules, upgrades, effects |

**Important:** no DI framework. All services are constructed once in `server/container.ts` (`createGameServices()`) and shared by the gateway, the world tick and the message handler. New service → build it in the container (dependency order) + add to `GameServices`.

Handler types live in `server/game/game/handlers/types.ts` to avoid circular imports between the message handler and specialized handlers like combat and skills. Each handler declares a narrow port type (`SkillsHandlerPorts`, `TravelHandlerPorts`, etc.) via `Pick<HandlerServices, …>` so it only depends on the services it actually uses (ISP). The full `HandlerServices` object is still passed at runtime — structural typing makes this zero-cost.

Specialized handlers:
- `CombatHandler`: thin facade delegating to `CombatPveHandler` (`enemy_hit`) and `CombatPvpHandler` (`player_hit`)
- `SkillsHandler`: handles skill_* messages (immunity, healing, fury, gravity pit, teleport) with shared safe-zone/spawn-immunity logic
- `TravelHandler`: handles `use_black_hole` and `travel_lower_grade` with sector transition logic
- `QuestWsHandler`: handles `start_quest` and `cancel_quest` WebSocket messages
- `SocialHandler`: handles chat messages, chat history requests, tournament leaderboard, and request exit
- `LifecycleHandler`: handles `player_dead`, `respawn`, `respawn_vengeance`, `update`, and `tutorial_complete` message types
- `WorldInteractHandler`: handles `pickup_collect` and `asteroid_destroy` message types
- `LifecycleHandler`: handles `player_dead`, `respawn`, `respawn_vengeance`, `update`, and `tutorial_complete` message types

## Sectors

- ID: `L{level}-{01..05}` (migration `005_add_sectors.sql`)
- Suffix = **grade**: 1 white … 5 gold. `L1-01` = white level 1
- PvP off on grade 1
- Capacity ~20
- New / level-1 players: always **`L1-01`** (`getSectorByLevelAndGrade(1, 1)` in gateway)
- Free downgrade: same level, lower grade via WS `travel_lower_grade` (HUD Сектора); upgrade still needs black hole

## Presence

`Map<userId, PresenceEntry>`: position, HP, sectorId, vengeance/hunted, skill state, `hasPvpQuest`, `appearance` (keeper evolution cosmetics). Separate `clients: Map<userId, Set<socket>>`.

Appearance: computed by `computeKeeperAppearance(level, skillLevels)` on connect / level-up / mutation purchase (`docs/keeper-evolution.md`).

## Spawn immunity

- Sentinel `SPAWN_IMMUNITY_UNTIL_FIRST_ACTION = 1e15` until first action
- Then `SPAWN_IMMUNITY_AFTER_ACTION_MS` (5s)
- `tutorial_complete` → temporary shield (`TUTORIAL_BUFF_DURATION_MS`)

## Shared game utilities

`server/game/shared/` — single source of truth for formulas used by both client and server:

- `utils.ts` — exports `clampLevel`, `expToNextLevel`, `playerStatsForLevel`, `energyCapForLevel` from the game core
- `skills.ts`, `mutation.ts`, `gameDefaults.ts`, `recipes.ts` — game logic shared with the client

All services (REST and WS) import from these shared modules to ensure consistent behavior.

## Inbound WS (`message.type`)

`update`, `player_dead`, `respawn`, `respawn_vengeance`, `use_black_hole`, `travel_lower_grade`, `pickup_collect`, `skill_immunity`, `skill_healing`, `skill_fury`, `skill_gravity_pit`, `skill_teleport`, `enemy_hit`, `player_hit`, `start_quest`, `cancel_quest`, `asteroid_destroy`, `chat_message`, `chat_history_request`, `tournament_leaderboard`, `request_exit`, `disconnect`, `tutorial_complete`

### Free lower-grade travel

WS `travel_lower_grade` `{ targetGrade?, targetSectorId? }`: same **level**, strictly **lower grade** (e.g. L1-05 → L1-03), no black hole. Cooldown 5 s. Higher grades still require a black hole.

## Outbound (main)

`presence`, `world`, `self`, `player_update`, `chat_history`, `quest_progress`, `teleport_complete`, `exit_ready`, `sector_kill_flash`, `player_shot_result`, `tournament_leaderboard`, death/warp payloads

New message type: add a branch in `MessageHandlerService.handle`, Zod in `src/components/PhaserArena/socketSchemas.ts` if needed, and send from Phaser/UI.

## Quests

Types: `mob_kills` | `pvp_kills`. One active quest of a type per sector/day (Moscow). Table `daily_quests` (snake_case columns); `QuestService` uses `DbService` helpers / `pool.query`.

## Boot order (`server/bootstrap.ts`)

1. dotenv `.env.local` → `.env`; `uncaughtException` / `unhandledRejection` → `process.exit(1)`
2. Dev: Vite dev server (`vite.config.mts`, middleware mode, HMR WS on this server); prod: static handler for `client-dist/`
3. `createGameServices()` — all services built once, in dependency order (`server/container.ts`); `SectorService.loadSectorsFromDb` (25 sectors, DB only); ECONNREFUSED → friendly fix-hint + exit
4. `createRestRouter(services)` + `http.createServer`: `/api/*` → game REST, else client UI (Vite middleware / static)
5. `GameGateway.attachToServer(server, services, upgradeHandler)` — container services passed in
6. `setInterval(runWorldTick, 100 ms)`; hourly check → `finalizeWeek()` at Monday 00:00 (Moscow), guarded by `lastFinalizedWeekStart`
7. `server.listen(PORT)` — local 3000, Docker 4000; SIGINT/SIGTERM → `DbService.close()`

**Troubleshooting — `ECONNREFUSED` on boot:** PostgreSQL is not running. The bootstrap prints the fix steps instead of a raw stack trace:
- service (PowerShell as Administrator): `Start-Service postgresql-x64-14`
- or manually: `& 'C:\Program Files\PostgreSQL\14\bin\pg_ctl.exe' start -D 'C:\Program Files\PostgreSQL\14\data'`

## WS connection flow

1. Cookie `session` → `DbService.resolveUser`; missing → `close(1008, "Unauthorized")`
2. Restore position/rotation/health/level from `players` (per-monster `monsterProgress[keeper19|keeper20]`)
3. Sector assignment: live presence → its sector; **level 1 → `L1-01`**; else saved `players.sectorId` (fallback `L1-01` / `findOrCreateSector(1, …)`)
4. Initial payloads in order: `world` → `self` (+ `vengeance` / `hunted` if active) → `chat_history` (sector) → `chat_history` (global) → `quest_progress` (per active quest, or availability)
5. `message` → `MessageHandlerService.handle(user, msg, ws, resolved)`; invalid JSON ignored
6. `close` → remove presence, `savePlayerPosition`, broadcast presence to the sector

## REST API (`server/rest/`)

Served by the game process: `bootstrap.ts` intercepts `/api/*` **before** the client UI (same port, same origin — client URLs unchanged). Router: `router.ts` (path+method table, JSON body reader with 1 MB cap, 404/500 fallback).

| File | Role |
|------|------|
| `http.ts` | `readJsonBody`, `sendJson`, session cookie headers (httpOnly, SameSite=Lax) |
| `auth.ts` | PBKDF2 (120 000 iter, sha256, `salt:hash`), sessions (30 d TTL, sliding refresh on `me`/`player`), `getUserFromSession`, `revokeSession` |
| `playerRepo.ts` | `getOrCreatePlayer` (+ mutation state migration, monster-progress sync, passive HP regen on `player` GET only), `statsForLevel`, `expToNextLevel` |
| `routes/auth.routes.ts` | `POST login/register/logout`, `GET me`, `POST change-password` |
| `routes/user.routes.ts` | `POST user/nickname` (unique, ≥3), `user/settings` (volumes, chat position/size/opacity), `user/ship` (keeper19/keeper20, saves per-form progress) |
| `routes/player.routes.ts` | `GET player` (applyRegen), `POST collect` (scrap capped `10+3·(lvl−1)`), `consume-energy`, `craft`, `damage-player` (death: random 1–30% exp/tokens loss), `upgrade-shelter` (cost `12·level` scrap) |
| `routes/skill.routes.ts` | `GET/POST mutation` (purchase level 1 / upgrade 2–5, timed upgrades via absolute `endsAt`), `POST/PUT skills` (9 slots, purchased-only) |
| `routes/dev.routes.ts` | Admin-only `/api/dev/bots` status/start/stop/restart controls for the dev AI bots process |
| `routes/retention.routes.ts` | `GET/POST /api/achievements` (list + claim), `GET/POST /api/login-streak` (info + claim + freeze), `GET/POST /api/offline-progress` (preview + claim) |
| `routes/push.routes.ts` | `POST/DELETE /api/push/subscribe`, `GET /api/push/vapid-key`, `POST /api/push/test` |
| `routes/base.routes.ts` | `GET /api/base`, `POST /api/base/upgrade`, `POST /api/base/module/upgrade`, `GET /api/base/view/:userId` |

All handlers use `DbService` / raw SQL. The old Sequelize/`sequelize.sync()` path is gone: **migrations (`yarn migrate`) are the only schema source**.

## Balance

Source of truth: `server/game/config/constants.ts` + `server/game/game/utils.ts`. Combat analysis: [MOB_BALANCE_ANALYSIS.md](./MOB_BALANCE_ANALYSIS.md).

### World

| Param | Value |
|-------|-------|
| Sector size | 4400×3200 (base 2200×1600 ×2); capacity 20 |
| Population | base consts × area (×4 for current sectors): pickups 48 (base 12), enemies 32 (base 8), asteroids **64** (base **16**, was 52→208); enemy respawn 12 s, pickup 7 s |
| Enemies | speed 90, vision 520, roam radius 260 (roam speed ×0.5); HP `90 + (lvl−1)×40`, damage `4 + (lvl−1)` |
| Black holes | ≤6 per sector; appear after 6 s, live 60 s; warp only to adjacent levels; target-grade weights white 1 / green 0.5 / yellow ⅓ / purple 0.25 / gold 0.2 |
| Safe zone | radius 120, 60 s, cooldown 5 min; +4 HP/s inside; 5 s immunity on exit |
| Gravity pits | radius 180, 5 s, ×0.35 slow (owners excluded) |
| Spawn immunity | until first action (sentinel `1e15`), then 5 s; `tutorial_complete` grants 5–15 s shield |

### Progression

- Levels 1–100; `expToNext = 100 + (lvl−1)×60`
- `maxHealth = 100 + (lvl−1)×8`; `damage = 12 + (lvl−1)×2` (runtime `playerStatsForLevel`; legacy DB default from migration 001 was 18 + 2×(lvl−1))
- Monster mods: Phase 2 — ×1.0; progression + `shipChoice` locked to `keeper19`
- Energy cap `10 + floor((lvl−1)/3)`; mob drops `10 + (mobLvl−1)×5` tokens
- Progress in `players.monsterProgress` under base keeper; shell swap removed

### Death

- Penalty = random 30–50% + grade add (2/5/8/12/15), capped at 100% — applied to exp **and** tokens
- PvP death: ×1.5 extra
- PvP kill cycle: victim gets **vengeance** (5 min, damage ×1.15, `respawn_vengeance` near the killer); killer marked **hunted** (5 min)

### Quests (daily, per sector, Moscow day)

| Type | Goal | Time limit | Reward |
|------|------|-----------|--------|
| `mob_kills` | 20 kills | 5 min | 250 exp, 75 tokens |
| `pvp_kills` | 3 kills | 10 min | 500 exp, 150 tokens |

One completion per day/sector/type (Moscow UTC+3); cancelled quests are deleted; expiring quests are cleaned by the world tick at date rollover (hour 0); dying to mobs fails an active PvP quest (system chat message).

### Tournament (weekly, Moscow Monday)

- Points: PvE `10 × mobLvl`; PvP `50 + 20 × victimLvl`; quest `100`
- 10 categories (`tournament.constants.ts`); leaderboard top 50 via WS `tournament_leaderboard`
- `finalizeWeek()`: top 3 per category → `tournament_winners` + title `tournament_{cat}_rank_{1..3}` in `user_titles`; weekly columns reset

### Sectors

- 25 = 5 levels (DB `level` column) × 5 grades (ID suffix `-01…-05`; 1 white … 5 gold); config (color, enemy range, PvP, black-hole weight) is keyed by **grade**
- PvP disabled only for grade 1 (white)
- Min player level per sector level: 1 / 25 / 50 / 75 / 100
- Enemy level range per grade: 1–5 / 5–10 / 10–15 / 15–20 / 20–25
- Black-hole spawn weight per grade: 1 / 0.75 / 0.5 / 0.3 / 0.15

## Quests availability

`QuestService.getQuestInfo` / `isQuestAvailable`: `available` means **can start a new quest** of that type (not already active, not completed today). An in-progress quest does **not** set `available: true`.

## AI bots (dev)

Script: `scripts/ai-bots.ts` — fake accounts that play via the same REST + `/ws` path as real clients.

**Auto-start:** with `yarn dev` (non-production), bootstrap spawns bots after the server listens. Opt out: `AUTO_BOTS=0`. Count: `BOTS_COUNT` (default 3). Base URL: `BOTS_BASE_URL` or `http://localhost:$PORT`.

```bash
yarn dev                          # server + bots (local)
AUTO_BOTS=0 yarn dev              # server only
yarn bots                         # manual / second terminal still works
yarn bots --count 3 --base http://localhost:3000
```

Bots: register/login, nickname/ship, farm mobs, start `mob_kills` / `pvp_kills` quests, loot tokens/scrap, smash asteroids, buy/use mutations (heal/fury/immunity/teleport/gravity pit), take **PvE contact damage** via `POST /api/damage-player`, `player_dead` / `respawn` / `respawn_vengeance`, chat + tournament poll, shelter upgrade, and **sector travel** via `use_black_hole` (dwell ~40s+, then warp when level allows).

Admins can manage the running bots process from the lobby/game dev panel. The UI calls admin-only REST endpoints:

- `GET /api/dev/bots` — status and configured count
- `POST /api/dev/bots/start` — start with `{ count }` (1–10)
- `POST /api/dev/bots/stop` — stop the child process
- `POST /api/dev/bots/restart` — restart with `{ count }`

