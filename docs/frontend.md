# Frontend

> **Canonical UI = React**: `index.html` → `src/main.tsx` → `src/App.tsx`.
> Native-ветка (`src/components/nativeX/`, `src/native/`) — **замороженный экспериментальный черновик**,
> в приложении не используется: [MIGRATION.md](./MIGRATION.md).
> 
> NativeX migration is **frozen and not in progress**.

## Build / dev

- Entry: `index.html` → `src/main.tsx` (React `createRoot`), config: `vite.config.mts`
- **Dev:** the game server hosts Vite as middleware (same port as REST/WS, HMR enabled — the `vite-hmr` WebSocket is upgraded by Vite's listener on the game server)
- **Build:** `yarn build` = `vite build` (→ `client-dist/`) + `tsc -p server/tsconfig.json` (→ `server/dist/`)
- **Prod:** `server/static.ts` serves `client-dist/` (SPA fallback to `index.html`; hashed `/assets/*` immutable, `index.html` no-cache)

## PWA

- **Plugin:** `vite-plugin-pwa` (Workbox `generateSW`), config in `vite.config.mts`
- **Register:** `virtual:pwa-register` in `src/main.tsx` — **production only**; `onNeedRefresh` → auto reload
- **Manifest:** generated from Vite config; icons in `public/` (placeholder PNGs)
- **Icon generator:** `node scripts/generate-pwa-icons.js` — creates solid-color placeholder PNGs; replace with real art later
- **Offline:** precaches all JS/CSS/HTML/images; API calls use NetworkFirst (5-min cache); `/api` and `/ws` are excluded from navigate fallback
- **Dev:** PWA / service worker **off** (`devOptions.enabled: false`) — SW auto-update was reloading the tab after launch and fighting Vite HMR

## Orchestration

`src/App.tsx`:

1. Auth (`AuthScreen`)
2. Nickname
3. Splash → Intro story
4. **Lobby** (`LobbyScreen`): 3D preview (`KeeperPreview3D` = same `createKeeperMesh` as Arena3D; appearance from `/api/player` / store, not empty-playstyle fallback), stats, buttons (Играть / Эволюция / Боты / Настройки / Выход)
5. Game: `SpaceArena` + HUD (quests, chat, player panel, menu, overlays)
   - Кнопка 🏠 в правом верхнем углу HUD — возврат в лобби
   - Кнопка 🧬 — открытие конструктора эволюции
   - Кнопка 🤖 — открытие панели управления AI-ботами

Styles: `src/page.module.css`. UI constants: `src/constants.ts`.

## State

`src/store/gameStore.ts` — vanilla store facade (`createStore`) + React `useGameStore` selector (Object.is):

- Auth: delegates to `src/store/slices/authSlice.ts` (`loadSession`, `login`, `logout`, `register`, `setNickname`)
- Player: delegates to `src/store/slices/playerSlice.ts` (`loadPlayer`, `applyPlayerUpdate`, mutation/skill REST, death/respawn, `triggerSkillSlot`)
- UI: delegates to `src/store/slices/uiSlice.ts` (quests, sector info, exit countdown, kill flash, vengeance, hunted, keeper appearance)
- Retention: delegates to `src/store/slices/retentionSlice.ts` (achievements, login streak, offline progress, reward popups, push notifications)
- `user`, `player`
- Skills / mutations / cooldowns
- Death, vengeance, hunted
- Quests / tournament UI state
- `applyPlayerUpdate` — level-up celebration via `previousLevel` **before** merging the patch

`src/store/nativeStore.ts` — Native store (frozen nativeX draft, не используется в React):

- `createNativeStore<T>` — create store with initial state
- `subscribeToStore` — subscribe to state changes
- `getStoreState` — get current state
- `setStoreState` — update state
- `useStoreSelector` — extract selector from state

REST calls go to `/api/*` (served by the game process, `server/rest/`).

## Phaser + Arena3D

| File | Role |
|------|------|
| `src/components/SpaceArena.tsx` | Mounts Phaser.Game (+ optional `Arena3DView`); pause on menu/tutorial |
| `src/components/Arena3D/` | Three.js arena view (always on). Phaser canvas is invisible sim/input only. Details: [graphics-3d.md](./graphics-3d.md) |
| `src/components/PhaserArena.tsx` | Scene, input, shooting, sync (sim backend when 3D on) |
| `PhaserArena/socketSchemas.ts` | Zod for inbound messages |
| `PhaserArena/socketHandlers.ts` | Presence/world helpers (modular handlers) |
| `PhaserArena/socketDispatch.ts` | Central socket dispatch with single parse point and narrow `SocketDispatchContext` (requires `setInvulnerableUntil` — do not assign `invulnerableUntil` on the context object; presence must not overwrite local spawn immunity) |
| `PhaserArena/remotePlayers.ts` | Other players |
| `PhaserArena/constants.ts` | Client spawn-immunity sentinel |
| `PhaserArena/inputMovement.ts` | Input and movement handling (extracted from PhaserArena.tsx update()); now handles safe-zone state and death/respawn logic |
| `PhaserArena/localCombatFire.ts` | Local combat: tap Venom whip lash + continuous tentacles (`continuous_laser`); publishes Arena3D `whips` |
| `PhaserArena/skillEffectsTick.ts` | Skill buff timers and hotkeys. Cast graphics are Arena3D (`skillAuraMesh.ts`), not the hidden Phaser canvas. |
| `PhaserArena/hudWorldTick.ts` | HUD world tick: exit/safe-zone/BH countdowns + low-HP vignette/shake/heartbeat (no tension BGM) |
| `PhaserArena/pendingSkillEffects.ts` | Pending server skill effects processing (immunity, healing, fury, teleport, gravity_pit); extracted from update() start |
| `PhaserArena/playerStateSync.ts` | Player state sync from store (health, level scale, server position); extracted from update() |
| `PhaserArena/keyboardCapture.ts` | Keyboard capture toggle based on chat input focus; extracted from update() |
| `PhaserArena/chatExitMinimalUpdate.ts` | Minimal update during chat focus or exit countdown (stop movement, HUD, skill ticks); extracted from update() early return |
| `PhaserArena/finalSync.ts` | Final sync at end of update() (background tile, depth, healthBar, nameText, FPS, audio volumes); extracted from update() tail |
| `PhaserArena/safeExitRequest.ts` | Safe exit request handling (send request_exit once when user clicked Exit); extracted from update() |
| `PhaserArena/deathRecovery.ts` | Death recovery (restore visibility, animation, scale, physics after respawn); extracted from update() |
| `PhaserArena/audio.ts` | Sector-grade BGM + SFX; single active main track (dispose on switch); low-HP tension track disabled |
| `PhaserArena/monsterDefs.ts` | Enemy HUD names (from `enemyRoster.ts`; procedural space meshes in Arena3D) |
| `PhaserArena/remoteInterpolate.ts` | Re-exports `interpolateRemotePlayers` from `remotePlayers.ts` + `updateEnemyDepthAndHealth` helper for the update() loop |

Global WS for UI buttons: unified module `src/lib/globalSocket.ts` exports `getGlobalSocket`, `setGlobalSocket`, `getCurrentSocket`, `isSocketAvailable`, `sendSocketMessage`. All UI components now import directly from this module instead of from QuestButton.

## UI components (`src/components/`)

PlayerPanel, QuestPanel, QuestButton, ChatPanel, SettingsMenu, TournamentButton, MutationButton, SectorButton (lower-grade travel), Death/LevelUp/Exit/QuestComplete overlays, TutorialOverlay, Splash, IntroStory, Nickname screen, **AchievementPanel** (category-filtered achievement list with progress bars), **LoginRewardPopup** (daily streak reward), **OfflineRewardPopup** (offline resource accumulation), **Push notification card** (lobby info card for managing browser push notifications with permission request, subscribe/unsubscribe). **Removed**: Ship/keeper select UI components (ShipSelectScreen, ShipChoiceCard) — base `keeper19` only. **Cleaned**: `SettingsMenu.tsx.bak` deleted (dead code).

HUD alerts: Quest `!` only when a quest can be started now; Mutation `!` when a skill can be bought/upgraded (affordable) — those skills are highlighted in the panel. WS for HUD: `getCurrentSocket()` from `src/lib/globalSocket.ts` (OPEN only).

Keeper visual evolution: see [docs/keeper-evolution.md](./keeper-evolution.md). Phases 1–4: appearance, locked base keeper, playstyle archetype, accent sprite add-ons (`public/assets/keepers/addons/`). Admin/dev tools are gated by `user.isAdmin && devMode`; the bots panel uses `/api/dev/bots`.

Hooks: `src/hooks/` — `useChat`, `useSplash`, `useIntroStory`, `useTutorial`, skill hotkeys, cooldown.

## Native hooks (`src/hooks/`) — frozen draft

Native JS hooks замороженного черновика (в React-потоке не используются):

| File | Role |
|------|------|
| `nativeIntroStory.ts` | Intro story machine (аналог useIntroStory) |
| `nativeSplash.ts` | Splash machine (аналог useSplash) |
| `nativeTutorial.ts` | Tutorial machine (аналог useTutorial) |

All native hooks provide `createXMachine()` functions that return machines with `getState()`, `subscribe()`, and lifecycle methods (`enter`, `leave`, `destroy`).

## Native UI (`src/components/nativeX/`) — frozen draft

⚠️ **QUARANTINE STATUS**: This code is a **frozen experimental draft** and **NOT PART OF LIVE GAME UI**. 
Do not import or use these components in production code.

Known issues:
- **`PlayerPanel.ts` is a duplicate of `AuthScreen.ts`** - it implements login/register functionality, not a player HUD
- **Unfinished components** - many components are stubs or incomplete
- **No integration** - these components are not connected to game state or WebSocket
- **Encoding**: Russian comments display correctly (UTF-8), but some files may have mixed encoding

Components marked as "❌ BROKEN" should not be used:

| File | Role | Status |
|------|------|--------|
| `Component.ts` | Base class | ✅ OK (foundation) |
| `Button.ts` | Button component | ✅ OK (basic) |
| `Input.ts` | Input field | ✅ OK (basic) |
| `Card.ts` | Card container | ✅ OK (basic) |
| `AuthScreen.ts` | Login/register screen | ✅ OK (functional) |
| `PlayerPanel.ts` | **Player status panel** | ❌ BROKEN (actually auth duplicate) |
| `QuestPanel.ts` | Quest tracking | ⚠️ UNTESTED |
| `ChatPanel.ts` | In-game chat | ⚠️ UNTESTED |
| `NicknameScreen.ts` | Nickname selection | ⚠️ UNTESTED |
| `ShipSelectScreen.ts` | Ship selector | ⚠️ UNTESTED |
| `DeathOverlay.ts` | Death screen | ⚠️ UNTESTED |
| `LevelUpOverlay.ts` | Level-up screen | ⚠️ UNTESTED |
| `ExitOverlay.ts` | Exit overlay | ⚠️ UNTESTED |
| `QuestCompleteOverlay.ts` | Quest completion | ⚠️ UNTESTED |
| `TutorialOverlay.ts` | Tutorial hints | ⚠️ UNTESTED |
| `QuestButton.ts` | Quest button | ⚠️ UNTESTED |
| `TournamentButton.ts` | Tournament button | ⚠️ UNTESTED |
| `MutationButton.ts` | Mutation button | ⚠️ UNTESTED |
| `SplashScreen.ts` | Splash screen | ⚠️ UNTESTED |
| `SettingsMenu.ts` | Settings | ⚠️ UNTESTED |
| `ShipChoiceCard.ts` | Ship card | ⚠️ UNTESTED |

**DO NOT USE in production code.** See `docs/MIGRATION.md` for React-based UI architecture.

Core modules (`src/native/`):

| File | Role |
|------|------|
| `ScreenManager.ts` | Screen transitions |
| `EventEmitter.ts` | Event system |
| `main.ts` | Quarantined entry stub (не point входа) |

Details: [docs/native.md](./native.md).

## Tutorial

localStorage:

- `kovax_tutorial_controls_seen`
- `kovax_tutorial_panels_seen` (JSON array of panel ids)

After all hints: WS `tutorial_complete` + UI “newbie shield”.

## REST API (served by the game process)

`/api/*` is handled by `server/rest/` (intercepted before the UI handler in `bootstrap.ts`); the client just fetches relative URLs. Endpoints: `auth/*` (login, register, logout, me, change-password), `player` (GET), `collect`, `consume-energy`, `craft`, `damage-player`, `mutation` (GET/POST), `skills` (POST/PUT), `upgrade-shelter`, `user/nickname|ship|settings`. Details: [server.md](./server.md#rest-api-serverrest).

## lib (`src/lib/`)  

| File | Role |  
|------|------|  
| `gameBranding.ts` | Game/studio names (title, intro) |  
| `questAvailability.ts` | Quest availability helpers (canTake, build list, reset time) |  
| `questActions.ts` | WebSocket actions for quest operations (start/cancel/retry) |

Shared game logic (skills, mutations, defaults, recipes) lives in **`server/game/shared/`** and is imported by the client via relative paths (`../../server/game/shared/...`) — single source of truth for client and server.

## Socket details

- `ReconnectingWebSocket` (`socketHandlers.ts`): 800–5000 ms backoff (×1.2), 10 s connection timeout, unlimited retries
- Clock sync: `serverTime` in `world` / `presence` payloads → smoothed client offset (lerp 0.1)
- Client → server `update` is throttled; server persists position at most every 2 s
- Zod: `socketMessageSchema` (inbound) + `outgoingMessageSchema` (outbound) in `socketSchemas.ts`; chat, tournament and `tutorial_complete` payloads are parsed raw outside the union
- UI buttons (quests, tournament) reuse the arena socket via `getGlobalSocket` / `setGlobalSocket` in `QuestButton.tsx`

