# Kovax SOLID refactor — large workstreams

Промпты для **объёмной** работы (не Flash-батчи). Один **WORKSTREAM** = одна сессия агента.  
Микрозадачи для Small: [`refactor-devstral-small.md`](./refactor-devstral-small.md).  
Старые Flash-батчи: [`refactor-qwen.md`](./refactor-qwen.md).

## Status board (аудит)

Оценка SOLID сейчас **~4.0–4.2/5** (было ~2.3 → ~3.4–3.6 → ~4.0–4.2).  
Урок: сплит `gameStore` / stub `socketDispatch` уже ломали игру → только **механический extract + facade**.

**WS5 завершён**: `PhaserArena.update()` разбит на 11 модулей — больше не монолит.

| WS | Статус | Заметки |
|----|--------|---------|
| **WS0** seams | **done** | `globalSocket`, `handlers/types.ts`, Combat singleton |
| **WS1** MH domain handlers | **done** | skills/travel/quest-ws/social/lifecycle/world-interact |
| **WS1f** MH pure router | **done** | MH ~160 строк, только route |
| **WS2** socketDispatch | **done** | `socketDispatch(payload, this)` one-liner; single Zod parse |
| **WS3** QuestButton SRP | **done** | `questAvailability` + `questActions` |
| **WS4A** auth slice | **done** | `store/slices/authSlice.ts` + facade |
| **WS4B** player slice | **done** | `store/slices/playerSlice.ts`; facade unchanged |
| **WS4C** quests-ui slice | **done** | `store/slices/uiSlice.ts`; facade unchanged |
| **WS5** `update()` systems | **done** | 11 modules extracted: inputMovement / localCombatFire / skillEffectsTick / hudWorldTick / remoteInterpolate / pendingSkillEffects / playerStateSync / keyboardCapture / chatExitMinimalUpdate / finalSync / safeExitRequest / deathRecovery |
| **WS6A** narrow handler ports | **done** | `Pick<HandlerServices,…>` per handler; types-only, no runtime change |
| **WS6B** combat split | **done** | `combat-pve.handler.ts` + `combat-pvp.handler.ts`; `CombatHandler` = thin facade |
| **WS6C** QuestService split | **done** | `QuestAvailabilityService` / `QuestProgressService` / `QuestResetService`; `QuestService` = thin facade |
| **WS6D** repository split | **done** | `PlayerRepository` + `QuestRepository`; `DbService` = thin facade |
| **WS6** Db/Quest ISP | **done** | A/B/C/D all complete |

**Главный следующий ход:** stop or new workstream.

---

## SYSTEM (вставлять в каждую сессию)

Ты — senior refactoring agent в **Kovax_Game**. Цель: приблизить код к **SOLID** без смены геймплея.

### Docs first
1. `AGENTS.md`
2. `docs/architecture.md`, `docs/conventions.md`
3. Тема: `docs/server.md` и/или `docs/frontend.md`
4. Этот файл: `docs/prompts/refactor-solid.md` (смотри **Status board**)

### Hard rules
- Yarn only. Один процесс `server/bootstrap.ts` (UI+REST+WS).
- Canonical UI = React. NativeX frozen — не портируй.
- L1 → `L1-01`. `shipChoice` = `keeper19` (UI выбора не возвращать).
- SQL: camelCase `"userId"` quote; no Sequelize API.
- Не меняй баланс/числа. Не переименовывай WS `message.type`.
- `applyPlayerUpdate`: `previousLevel` **до** merge.
- После кода: `docs/*` + `CHANGELOG.md` `[Unreleased]`.
- **Не коммить** без явной просьбы пользователя.
- Если рискованно / неясно — **стоп и вопросы**, не угадывай.

### SOLID method (обязательно)
| Буква | Как применять в этом репо |
|-------|---------------------------|
| **S** | Один модуль = один домен (skills / travel / quests / socket / auth). God-файл → thin router + handlers. |
| **O** | Новые типы сообщений/скиллов — через registry/table, не раздувая `if (type ===)`. |
| **L** | Почти нет наследования — не вводи глубокие иерархии «для SOLID». |
| **I** | Узкие ctx/ports вместо fat `HandlerServices` там, где handler не использует всё. |
| **D** | Зависимости на типы/интерфейсы рядом с handlers; Phaser не должен знать REST детали; UI socket только через `lib/globalSocket`. |

### Anti-patterns (запрещено)
- Несколько workstream в одном PR/сессии.
- Stub dispatch, который молча дропает `presence`/`world`/`quest_progress`.
- Переписывание формул death/vengeance/spawn immunity.
- Big-bang store rewrite без стабильного `useGameStore` facade.
- «Заодно» NativeX / миграции / bootstrap split.
- Массовый prettier всего репо.
- Инверсия safe-zone / «улучшение» skill gates (уже ломали).

### Definition of Done (каждый workstream)
1. Поведение игры то же (нет намеренных balance/protocol changes).
2. Список `modified/added/deleted`.
3. Smoke (минимум): login → сектор → выстрел по мобу → Quests/Mutations/Settings.
4. Docs + CHANGELOG пуля.
5. Не предлагай следующий огромный рефакторинг — только «готово; следующий WS = …».

---

## Порядок выполнения

```
WS0 ✓ → WS1 (~85%) → WS1f (добить router) → WS2 ✓ → WS3 ✓ → WS4A ✓
  → WS5a…WS5e (update systems) → WS4B → WS4C → WS6
```

Не прыгай к WS4B/WS6 пока WS1f + хотя бы WS5b не зелёные по smoke.

---

## WS0 — Stabilize seams — DONE

См. Status board. Prompt оставлен как reference.

### Prompt blob (исторический)
```text
SYSTEM: (вставь SYSTEM из docs/prompts/refactor-solid.md)

WORKSTREAM: WS0 — Stabilize seams
Сделай только: (1) все HUD/tutorial WS импорты → src/lib/globalSocket.ts;
(2) HandlerServices → server/game/game/handlers/types.ts; combat не импортирует message-handler;
(3) CombatHandler создаётся один раз в MessageHandlerService.
Не трогай death/vengeance формулы, Phaser update(), store. Docs+CHANGELOG. Не коммить.
```

---

## WS1 — MessageHandler → domain handlers — MOSTLY DONE

### Target layout
```
server/game/game/handlers/
  types.ts
  combat.handler.ts
  skills.handler.ts
  travel.handler.ts
  quest-ws.handler.ts
  social.handler.ts
  lifecycle.handler.ts   # dead/respawn (+ после WS1f: update, tutorial)
  world.handler.ts       # NEW in WS1f: pickup_collect, asteroid_destroy
  index.ts               # optional registry
message-handler.service.ts  # route only
```

### Prompt blob (исторический — полный WS1)
```text
SYSTEM: (refactor-solid.md SYSTEM)
Предварительно: WS0 должен быть уже сделан.

WORKSTREAM: WS1 — MessageHandler domain split
Вынеси skills (table-driven), travel, quest-ws, social в server/game/game/handlers/*.
MessageHandlerService = router. lifecycle (dead/respawn/update) — только механический перенос в конце, формулы не трогать.
Не переименовывай message.type. Docs+CHANGELOG. Не коммить.
Smoke: mob kill, skill, quest, sector travel.
```

---

## WS1f — Finish MessageHandler pure router — **NEXT (server)**

### Goal
**S + O:** в MH не остаётся private domain methods — только route.

### In scope
- `handleUpdate` → `lifecycle.handler.ts` (механический перенос; spawn immunity **не** трогать).
- `handleTutorialComplete` → `lifecycle.handler.ts`.
- `handlePickupCollect` + `handleAsteroidDestroy` → новый `world.handler.ts` (или `world-interact.handler.ts`).
- MH.handle = route-only (~100–180 lines). Optional: `handlers/index.ts` registry `type → handler`.

### Out of scope
Death %, vengeance, skills safe-zone rewrite, combat formulas, Phaser, store.

### AC
- [ ] В `message-handler.service.ts` нет `private handleUpdate|Pickup|Asteroid|Tutorial`.
- [ ] Все бывшие `message.type` ветки всё ещё роутятся.
- [ ] Docs `server.md` + CHANGELOG.
- [ ] Smoke: move/`update`, pickup, asteroid, tutorial buff, die/respawn.

### Prompt blob
```text
SYSTEM: (docs/prompts/refactor-solid.md SYSTEM)
Prerequisite: WS1 handlers already exist (skills/travel/quest-ws/social/lifecycle dead+respawn).

WORKSTREAM: WS1f — Finish MessageHandler router only
Move remaining private methods out of message-handler.service.ts WITHOUT behavior change:
- handleUpdate → lifecycle.handler.ts (mechanical move; spawn immunity untouched)
- handleTutorialComplete → lifecycle.handler.ts
- handlePickupCollect + handleAsteroidDestroy → world.handler.ts (new file)
MH.handle becomes route-only (~100–180 lines). Optional handlers/index registry.
FORBIDDEN: death %, vengeance rewrite, skill safe-zone changes, protocol renames, Phaser, store.
Docs server.md + CHANGELOG. Do not commit.
Smoke: move, pickup, asteroid, tutorial buff, die/respawn.
Say next: WS5a.
```

---

## WS2 — Phaser socket dispatch — DONE

One-liner `socketDispatch(payload, this)` + single parse in `PhaserArena/socketDispatch.ts`.

Опциональный polish (не блокер WS5): явный object-ctx вместо передачи всей сцены `this` — только если отдельно попросит пользователь (**WS2g**, не в основной очереди).

### Prompt blob (исторический)
```text
SYSTEM: (refactor-solid.md SYSTEM)

WORKSTREAM: WS2 — Phaser socketDispatch (complete)
Перенеси handleSocketMessage из PhaserArena.tsx в PhaserArena/socketDispatch.ts.
Все существующие case обязательны — никаких stub/console-only веток.
Узкий SocketDispatchContext. update() не трогать. Docs+CHANGELOG. Не коммить.
Smoke: login, see remotes/mobs, take damage death overlay, quest progress, sector change UI.
```

---

## WS3 — QuestButton SRP — DONE

`src/lib/questAvailability.ts` + `src/lib/questActions.ts`; UI в `QuestButton.tsx`.

---

## WS4 — gameStore slices behind facade (осторожно)

### Goal
**S:** разрезать монолит **без** смены публичного API.

### Method
- Один слайс за сессию: **WS4A auth ✓** → **WS4B player** → **WS4C quests/ui**.
- `gameStore.ts` / `useGameStore` = facade.
- `previousLevel` до merge; mutation = `POST /api/mutation`; skills = `POST|PUT /api/skills`; trigger = `consume-energy` path как сейчас.

### Forbidden
Повторять провальный rewrite с `/mutation/purchase` и потерей celebration.  
**Не стартовать WS4B**, пока WS1f + WS5b не прошли smoke.

### WS4A — DONE
`store/slices/authSlice.ts`, cache key `kovax_user_cache`.

### Prompt blob — WS4B (позже)
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS1f + WS5b smoke green. User must confirm before this task.

WORKSTREAM: WS4B — player slice ONLY
Extract loadPlayer / applyPlayerUpdate / mutation+skill REST helpers into store/slices/playerSlice.ts.
Facade gameStore+useGameStore unchanged. previousLevel BEFORE merge mandatory.
FORBIDDEN: new API paths, celebration loss, touching authSlice, inventing /mutation/purchase.
Docs+CHANGELOG. Do not commit.
Smoke: login, load player, level-up celebration, buy/upgrade mutation, skill bar.
Say next: WS4C.
```

### Prompt blob — WS4C (позже)
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS4B done.

WORKSTREAM: WS4C — quests/ui slice ONLY
Extract activeQuests / sector quest info / exit countdown / kill flash / related setters
into store/slices/uiSlice.ts (or questsSlice.ts). Facade unchanged.
Do NOT touch auth or player REST. Docs+CHANGELOG. Do not commit.
Smoke: quest !, sector change quest info, exit countdown, kill flash toast.
Say next: WS6 (optional) or stop.
```

---

## WS5 — Phaser `update()` systems — **MAIN FRONTEND TRACK**

### Goal
**S:** разрезать ~820-строчный `update()` на системы под `PhaserArena/`.

### Prerequisite
WS2 done ✓. Желательно WS1f зелёный перед долгим фронтовым циклом.

### Порядок (строго одна буква / сессия)

| ID | Module | Scope |
|----|--------|--------|
| **WS5a** | `inputMovement.ts` (уже есть) | Дочистить дубли: safe-zone store/alpha и death notify — **один** источник правды (либо сцена, либо модуль, не оба). |
| **WS5b** | `localCombatFire.ts` | Стрельба, continuous laser, block fire in safe zone |
| **WS5c** | `skillEffectsTick.ts` | Buff texts, fury flame, skill key JustDown, expire `activeSkillEffect` |
| **WS5d** | `hudWorldTick.ts` | Exit countdown, BH/safe-zone labels, low-health vignette |
| **WS5e** | `remoteInterpolate.ts` | Remote interpolate + enemy depth/bars хвост из `update()` |

### AC (каждый под-WS)
- [ ] Поведение как раньше; числа/тайминги не менять.
- [ ] Chat focus / pause / exit countdown не ломаются.
- [ ] Docs `frontend.md` + CHANGELOG; сказать только следующий ID.

### Prompt blob — WS5a
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS2 done. inputMovement.ts already exists.

WORKSTREAM: WS5a — dedupe inputMovement vs scene update
Remove duplicated safe-zone / death handling so there is ONE source of truth
(prefer keep authoritative logic in inputMovement OR scene — not both overwriting store).
Fix any remaining Date.now vs Phaser time.now mistakes in that path.
Do NOT extract shooting yet. Docs+CHANGELOG. Do not commit.
Smoke: move, safe zone translucency + skills disabled in zone, die once (no player_dead spam), respawn.
Say next: WS5b.
```

### Prompt blob — WS5b
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS5a done.

WORKSTREAM: WS5b — localCombatFire only
Mechanically extract shooting / continuous beam / fire-in-safe-zone block from PhaserArena.update()
into PhaserArena/localCombatFire.ts. Scene delegates. Numbers/timings unchanged.
Do NOT extract skills HUD or movement. Docs+CHANGELOG. Do not commit.
Smoke: shoot mob, continuous laser, cannot shoot in safe zone, chat focus stops fire.
Say next: WS5c.
```

### Prompt blob — WS5c
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS5b done.

WORKSTREAM: WS5c — skillEffectsTick only
Extract skill effect ticks from update(): buff text timers, fury flame emitter, skill hotkey JustDown → triggerSkillSlot, clear expired activeSkillEffect.
Into PhaserArena/skillEffectsTick.ts. Do not change mutation formulas. Docs+CHANGELOG. Do not commit.
Smoke: activate speed/heal/fury/teleport UI timers; skill keys; fury visual.
Say next: WS5d.
```

### Prompt blob — WS5d
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS5c done.

WORKSTREAM: WS5d — hudWorldTick only
Extract exit countdown tick, black-hole countdown labels, safe-zone countdown label, low-health vignette/effects from update() into PhaserArena/hudWorldTick.ts.
Docs+CHANGELOG. Do not commit.
Smoke: exit button countdown, BH label, safe zone timer, low HP vignette.
Say next: WS5e.
```

### Prompt blob — WS5e
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS5d done.

WORKSTREAM: WS5e — remoteInterpolate leftover
Extract remaining remote interpolation / enemy depth+bars loop leftovers from update() into PhaserArena/remoteInterpolate.ts (or extend existing remotePlayers module).
Goal: update() becomes a short orchestrator of system calls. Docs+CHANGELOG. Do not commit.
Smoke: other players smooth move, enemy HP bars, local move+shoot still OK.
Say next: WS4B (only after user confirms).
```

---

## WS6 — DbService / QuestService ISP (позже)

### Goal
**I + S:** не один kitchen-sink на всё.

### Options (одна за сессию)
- A: узкие ports `Pick<HandlerServices, …>` для skills/travel/social (без смены runtime wiring в container — только типы).
- B: `combat.handler` → `combat-pve` + `combat-pvp` (механический split).
- C: QuestService split: Availability vs Progress vs Reset.
- D: `PlayerRepository` + `QuestRepository` + тонкий `DbService` facade.

### AC
- [ ] Те же SQL/колонки; без смены schema.
- [ ] Quests + auth + player load OK.

### Prompt blob — WS6A (пример)
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS5e done (or user explicitly prioritizes ISP).

WORKSTREAM: WS6A — narrow handler ports (types only)
For SkillsHandler / TravelHandler / SocialHandler define narrow port types
(Pick or dedicated interfaces) in handlers/types.ts; wire constructors to those types.
Do NOT change method bodies or SQL. Docs+CHANGELOG. Do not commit.
Smoke: skill, BH travel, chat.
Say next: WS6B or stop.
```

---

## Do-not-touch (без явной задачи пользователя)

- Spawn immunity / first-action  
- Vengeance / hunted / `respawn_vengeance` semantics  
- Death penalty % by grade (числа и ветки)  
- Migrations runner (no history table)  
- `bootstrap.ts` Vite+WS upgrade order  
- Balance constants «cleanup»  
- Keeper select UI  
- NativeX live path  
- Rename WS protocol strings  
- Skills safe-zone «упрощения»  

---

## Как давать агенту

1. Вставь **SYSTEM**.  
2. Вставь **один** WORKSTREAM prompt blob (сейчас: **WS1f** или **WS5a**).  
3. Напиши: `do only this workstream; stop when AC met`.  
4. После ревью человеком — следующий WS.

Для слабой модели → [`refactor-devstral-small.md`](./refactor-devstral-small.md) (`DS-*`).  
Для сильной — WS1f целиком, затем по одному WS5*.
