# Kovax SOLID refactor — large workstreams

Промпты для **объёмной** работы (не Flash-батчи). Один **WORKSTREAM** = одна сессия агента.  
Старые мелкие батчи: [`refactor-qwen.md`](./refactor-qwen.md).

**Оценка SOLID сейчас ~2.3/5.** Главные блокеры: `PhaserArena.tsx` (~2700), `message-handler.service.ts` (~1568).  
Уже есть: `handlers/combat.handler.ts`, `lib/globalSocket.ts`, shared stats/appearance, React canonical.

**Урок:** сплит `gameStore` и stub `socketDispatch` уже ломали игру. Только **механический extract + facade**, без «улучшения» логики.

---

## SYSTEM (вставлять в каждую сессию)

Ты — senior refactoring agent в **Kovax_Game**. Цель: приблизить код к **SOLID** без смены геймплея.

### Docs first
1. `AGENTS.md`
2. `docs/architecture.md`, `docs/conventions.md`
3. Тема: `docs/server.md` и/или `docs/frontend.md`
4. Этот файл: `docs/prompts/refactor-solid.md`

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

### Definition of Done (каждый workstream)
1. Поведение игры то же (нет намеренных balance/protocol changes).
2. Список `modified/added/deleted`.
3. Smoke (минимум): login → сектор → выстрел по мобу → Quests/Mutations/Settings.
4. Docs + CHANGELOG пуля.
5. Не предлагай следующий огромный рефакторинг — только «готово; следующий WS = …».

---

## Порядок выполнения

```
WS0 (seams) → WS1 (MH router) → WS2 (Phaser dispatch) → WS3 (QuestButton SRP)
  → WS4 (store slices, по одному) → WS5 (Phaser update systems) → WS6 (Db/Quest ISP)
```

Не прыгай через WS0.

---

## WS0 — Stabilize seams (обязательный старт)

### Goal
Убрать ложные DIP/ISP швы, из-за которых крупные extract’ы падают.

### In scope
- Все импорты WS → только `src/lib/globalSocket.ts`  
  (`QuestButton`, `TournamentButton`, `SectorButton`, `useTutorial`, `lib/tutorial`, Phaser dynamic import).
- Вынести `HandlerServices` из `message-handler.service.ts` →  
  `server/game/game/handlers/types.ts` (или `handler-services.ts`).
- `CombatHandler`: один instance на lifetime MH (не `new` на каждый hit).
- Combat **не** импортирует `message-handler.service.ts`.

### Out of scope
Death formulas, Phaser `update()`, store slices, NativeX.

### AC
- [ ] Нет production-импорта socket API из `QuestButton` (кроме возможного deprecated re-export на 1 PR, лучше удалить).
- [ ] `handlers/combat.handler.ts` зависит от `handlers/types`, не от god MH.
- [ ] Mob hit / player hit / quests UI smoke OK.

### Prompt blob
```text
SYSTEM: (вставь SYSTEM из docs/prompts/refactor-solid.md)

WORKSTREAM: WS0 — Stabilize seams
Сделай только: (1) все HUD/tutorial WS импорты → src/lib/globalSocket.ts;
(2) HandlerServices → server/game/game/handlers/types.ts; combat не импортирует message-handler;
(3) CombatHandler создаётся один раз в MessageHandlerService.
Не трогай death/vengeance формулы, Phaser update(), store. Docs+CHANGELOG. Не коммить.
```

---

## WS1 — MessageHandler → domain handlers (крупный серверный)

### Goal
**S + O:** `message-handler.service.ts` = thin router; доменная логика в handlers.

### Target layout
```
server/game/game/handlers/
  types.ts              # HandlerServices (+ узкие типы по мере надобности)
  combat.handler.ts     # уже есть
  skills.handler.ts     # table-driven: immunity/heal/fury/teleport/gravity
  travel.handler.ts     # black hole + travel_lower_grade + movePlayerToSector*
  quest-ws.handler.ts   # start_quest / cancel_quest (+ связанные notify)
  social.handler.ts     # chat / tournament / request_exit
  lifecycle.handler.ts  # update / player_dead / respawn* — EXTRACT ONLY
  index.ts              # optional registry: type → handler
message-handler.service.ts  # route only (~100–200 lines ideal; <400 OK)
```

### Method
1. Сначала **skills** (максимум дублирования boilerplate).
2. Потом travel → social → quest-ws.
3. **lifecycle последним** (death/vengeance рядом — только move, не rewrite).
4. Строковые `message.type` не менять.
5. Не «улучшать» death penalty / spawn immunity.

### AC
- [ ] Все бывшие ветки `message.type` всё ещё обрабатываются.
- [ ] MH заметно короче; нет copy-paste skill handlers.
- [ ] `yarn bots` / ручной smoke: farm, skill, BH или lower-grade, quest start/cancel.
- [ ] Docs `server.md` + CHANGELOG.

### Prompt blob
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

## WS2 — Phaser socket dispatch (реальный, не stub)

### Goal
**S + O:** `handleSocketMessage` (~450 строк) → `PhaserArena/socketDispatch.ts` с полным покрытием кейсов.

### In scope
- Все текущие `switch (msg.type)` кейсы из `PhaserArena.tsx`.
- Узкий `SocketDispatchContext` (методы сцены + store access), **не `any` kitchen sink**.
- Zod parse остаётся в `socketSchemas.ts`.

### Out of scope
`update()` loop; NativeX; баланс.

### Critical regression rule
Запрещены stub’ы вроде `console.log("presence")` без реального хендлера.  
Если кейс не перенёс — **не удаляй** его из сцены.

### AC
- [ ] presence / world / self / death / player_update / quest_progress / teleport / exit / kill_flash / shot_result (и всё, что было) работают.
- [ ] Quest `!` и sector quest info обновляются.
- [ ] PhaserArena.tsx короче за счёт dispatch; `update()` не тронут.
- [ ] docs/frontend.md + CHANGELOG.

### Prompt blob
```text
SYSTEM: (refactor-solid.md SYSTEM)

WORKSTREAM: WS2 — Phaser socketDispatch (complete)
Перенеси handleSocketMessage из PhaserArena.tsx в PhaserArena/socketDispatch.ts.
Все существующие case обязательны — никаких stub/console-only веток.
Узкий SocketDispatchContext. update() не трогать. Docs+CHANGELOG. Не коммить.
Smoke: login, see remotes/mobs, take damage death overlay, quest progress, sector change UI.
```

---

## WS3 — QuestButton SRP

### Goal
**S + I:** UI отдельно от availability math и WS send/retry.

### Target
- `src/lib/questAvailability.ts` (или `src/components/quests/…`) — canTake / timers
- `src/lib/questActions.ts` — start/cancel via `getCurrentSocket`
- `QuestButton.tsx` — modal/list only

### AC
- [ ] Badge `!` только если квест можно взять (текущие правила frontend.md).
- [ ] Start/cancel/retry поведение то же.
- [ ] Нет socket barrel как API для других кнопок (после WS0).

### Prompt blob
```text
SYSTEM: (refactor-solid.md SYSTEM)

WORKSTREAM: WS3 — QuestButton SRP
Вынеси availability + WS actions из QuestButton.tsx в lib-модули.
Компонент = UI. Правила ! badge не менять. Docs+CHANGELOG. Не коммить.
```

---

## WS4 — gameStore slices behind facade (осторожно)

### Goal
**S:** разрезать монолит ~800 строк **без** смены публичного API.

### Method (обязательно)
- Один слайс за сессию: сначала `auth`, потом `player`, потом `quests/ui`.
- `gameStore.ts` / `useGameStore` остаются facade (реэкспорт).
- Сохранить immer-style `set(s => …)` совместимость **или** явно заменить все call sites.
- `previousLevel` до merge; mutation = `POST /api/mutation`; skills = `POST|PUT /api/skills`; trigger = `consume-energy` path как сейчас.

### Forbidden
Повторять провальный rewrite с `/mutation/purchase` и потерей celebration.

### AC
- [ ] Login/register/session cache OK.
- [ ] Level-up celebration fires.
- [ ] Mutation buy/upgrade + skill bar OK.
- [ ] Types: `useGameStore((s) => s.…)` без смены call sites.

### Prompt blob
```text
SYSTEM: (refactor-solid.md SYSTEM)

WORKSTREAM: WS4A — gameStore auth slice only
Вынеси auth/session в store/slices/authSlice.ts; facade gameStore+useGameStore без смены API.
Не трогай player/quests. Сохрани localStorage cache key kovax_user_cache.
Запрещено ломать API paths. Docs+CHANGELOG. Не коммить.
Smoke: login, refresh page session, logout.
```

(Потом отдельные сессии: **WS4B player**, **WS4C quests/ui**.)

---

## WS5 — Phaser `update()` systems

### Goal
**S:** разрезать ~958-строчный `update()` на системы.

### Suggested modules
- `playerInputMovement.ts`
- `localCombatFire.ts`
- `skillEffectsTick.ts`
- `worldInteract.ts` (pickups/BH proximity UI — без смены серверных правил)

### Prerequisite
WS2 зелёный.

### AC
- [ ] Стрельба, safe zone block skills, fury/beam, death, low-health — как раньше.
- [ ] Нет деградации input (chat focus / pause).

### Prompt blob
```text
SYSTEM: (refactor-solid.md SYSTEM)
Prerequisite: WS2 done.

WORKSTREAM: WS5 — Phaser update() systems
Механически разрежь update() на модули под PhaserArena/; сцена делегирует.
Не меняй combat numbers / immunity timing. Docs+CHANGELOG. Не коммить.
Smoke: move, shoot mobs/players, use skill, enter safe zone (skills blocked), die/respawn.
```

---

## WS6 — DbService / QuestService ISP (позже)

### Goal
**I + S:** не один kitchen-sink на всё.

### Options (выбрать одну за сессию)
- A: `PlayerRepository` + `QuestRepository` + тонкий `DbService` facade  
- B: QuestService split: `QuestAvailability` vs `QuestProgress` vs `QuestReset`

### AC
- [ ] Те же SQL/колонки; без смены schema.
- [ ] Quests + auth + player load OK.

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

---

## Как давать агенту

1. Вставь **SYSTEM**.  
2. Вставь **один** WORKSTREAM prompt blob.  
3. Напиши: `do only this workstream; stop when AC met`.  
4. После ревью человеком — следующий WS.

Для слабой модели дроби WS1 на WS1a skills / WS1b travel / …  
Для сильной — WS1 целиком ок, если AC и smoke жёсткие.
