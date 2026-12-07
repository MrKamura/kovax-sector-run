# Database

## Connection

- `DATABASE_URL` (or `DB_*`) in `.env.local` / `.env`
- Raw `pg` Pool via `server/game/game/db.service.ts` — shared by the game and the REST API (`server/rest/`)
- Schema is managed by migrations only (no ORM sync)

## Column naming (important)

Legacy Sequelize left a **mixed** schema. Raw SQL must match it:

| Tables | Style | In SQL |
|--------|-------|--------|
| `users`, `sessions`, `players` | camelCase (`userId`, `expiresAt`, `passwordHash`, …) | **Quote** identifiers: `"userId"`, `"expiresAt"` |
| `daily_quests`, `user_quest_completions`, `chat_messages`, tournament tables | snake_case (`user_id`, …) | Unquoted snake_case |

`chat_messages.created_at` is **BIGINT** (unix ms), not a timestamp.

`daily_quests` has **both** snake_case `created_at`/`updated_at` and camelCase `"createdAt"`/`"updatedAt"` (NOT NULL). Inserts must set the camelCase pair.

Unquoted camelCase becomes lowercase in Postgres (`userId` → `userid`) and fails with `column does not exist`.

`createdAt` / `updatedAt` on users/sessions/players are **NOT NULL** without defaults — inserts must set them.

Access layer: `DbService` (`getPlayerByUserId`, `createPlayer`, `updatePlayer`, `savePlayer`, session/user/quest helpers). REST `playerRepo.getOrCreatePlayer` returns a plain row with `.save()` / `.toJSON()` / `.get`/`.set` shims for routes.

## Tables

| Table | Notes |
|-------|-------|
| users | nick, ship, audio (camelCase cols) |
| sessions | cookie session (`"userId"`, `"expiresAt"`) |
| players | resources, position, `sectorId`, mutations JSON |
| sectors | 25 fixed |
| daily_quests | snake_case + timestamps |
| user_quest_completions | history |
| chat_messages | snake_case |
| player_tournament_stats / tournament_winners / user_titles | tournaments |

## Migrations

- Directory: `server/migrations/*.sql` (001…016+)
- Run: `yarn run migrate` or `node server/run-migrations.js`
- Docker entrypoint runs migrations on start
- **Runner does not keep an applied table** — every file runs every time → SQL must be idempotent (`IF NOT EXISTS`, `ON CONFLICT`, `DO $$ …`)

### Important migrations

| File | Purpose |
|------|---------|
| `005_add_sectors.sql` | 25 sectors L1-01…L5-05 |
| `006_add_player_sector.sql` | player sectorId |
| `009` / `011` | daily_quests + types |
| `013`–`014` | tournaments / ratings |
| `015` | mutations |
| `025` | players.playstyle JSONB (keeper evolution skill-use counters) |
| `028` | achievements catalog + user_achievements |
| `032` | base system (base_modules, user_bases, user_base_modules) |
| `016_add_daily_quests_timestamps.sql` | `created_at` / `updated_at` for Sequelize timestamps |
| `024_remove_legacy_sector_ids.sql` | drop legacy L1…L5; remap refs to L*-01 |

Error `column created_at does not exist` on `daily_quests` → apply `016`.

### All migrations (001–030)

| File | What it does |
|------|--------------|
| `001_add_player_levels.sql` | players: level, exp, expToNext, damage, skills |
| `002_add_user_audio_settings.sql` | users: musicVolume, sfxVolume |
| `003_add_chat_messages.sql` | chat_messages table (scope/sector/user/nickname/text/created_at) |
| `004_add_player_monster_progress.sql` | players.monsterProgress JSONB (per-ship progress) |
| `005_add_sectors.sql` | sectors table + 25 predefined sectors (L1-01…L5-05) |
| `006_add_player_sector.sql` | players.sectorId → sectors |
| `007_add_chat_target_user_id.sql` | chat_messages.target_user_id (private scope) |
| `008_add_user_chat_settings.sql` | users: chat layout (position/size/opacity) |
| `009_add_daily_quests.sql` | daily_quests + quest_type CHECK + partial unique index on active quests |
| `010_reset_user_quests.sql` | **no-op**: only commented-out manual reset SQL (real reset: `yarn reset-quests`) |
| `011_add_quest_types_and_multiple_quests.sql` | daily_quests: quest_type/failed_at, indexes |
| `012_add_user_quest_completions.sql` | user_quest_completions history table |
| `013_add_tournament_tables.sql` | player_tournament_stats, tournament_winners, user_titles |
| `014_add_rating_columns.sql` | tournament rating columns (pve/pvp/social × total/week) |
| `015_add_player_mutations.sql` | players.mutations JSONB |
| `016_add_daily_quests_timestamps.sql` | daily_quests created_at/updated_at |
| `024_remove_legacy_sector_ids.sql` | delete L1…L5; remap players/quests/chat to L*-01 |
| `025_add_player_playstyle.sql` | players.playstyle JSONB |
| `026_add_user_is_admin.sql` | users.is_admin |
| `027_add_player_appearance.sql` | players.appearance JSONB + GIN index |
| `028_add_achievements.sql` | achievements catalog + user_achievements table, 30 seeded achievements |
| `029_add_login_streaks.sql` | user_login_streaks table (streak tracking) |
| `030_add_offline_progress.sql` | players.last_offline_progress_at column |
| `031_add_push_subscriptions.sql` | push_subscriptions table (Web Push API) |
| `032_add_base_system.sql` | base_modules catalog + user_bases + user_base_modules, 8 modules seeded, shelterLevel migration |

### New migration checklist

1. Next free number: `NNN_short_name.sql` in `server/migrations/`.
2. Idempotent: `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `DO $$ … IF NOT EXISTS …`, `ON CONFLICT DO NOTHING`.
3. Test on a fresh DB **and** an existing one (`yarn migrate` runs everything every time).

