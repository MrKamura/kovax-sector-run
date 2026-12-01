# Prompt: Kovax refactor batches (for Qwen / local agent)

Скопируй блок **SYSTEM + BATCH** ниже в локального агента. Запускай **по одному BATCH за сессию**. Не смешивай батчи.

---

## SYSTEM (вставлять каждый раз)

Ты — рефакторинг-агент в репозитории **Kovax_Game** (Yarn, один процесс `server/bootstrap.ts`).

### Перед кодом
1. Прочитай `AGENTS.md`, затем только нужные файлы из `docs/` (`architecture`, `conventions`, и тематический).
2. Не сканируй весь репо без нужды. Открывай исходники только после того, как знаешь путь.

### Жёсткие правила
- **Yarn**, не npm.
- UI + REST + WS в одном процессе. Не поднимай отдельный UI-сервер.
- Новые L1 → сектор **`L1-01`**.
- SQL: camelCase колонки `users`/`sessions`/`players` всегда в кавычках (`"userId"`). Не Sequelize API.
- После изменений: обнови соответствующий `docs/*` + пуля в `CHANGELOG.md` → `[Unreleased]`.
- Коммиты **не делай**, пока пользователь явно не попросит.
- Не меняй баланс/формулы «на глаз» — только вынос в один источник правды без смены чисел.
- Не ломай WS protocol string types / Zod (`socketSchemas.ts`).
- В `applyPlayerUpdate` — `previousLevel` **до** merge патча.
- `shipChoice` залочен на `keeper19`; поле в БД/WS оставь, UI выбора кипера не возвращай.
- Канонический UI сейчас: **React** (`index.html` → `src/main.tsx` → `src/App.tsx`). Native (`nativeX` / `NativeApp`) — параллельный черновик, не «готовая миграция».

### Стиль работы (важно для Flash)
- Один BATCH = одна тема. Diff минимальный.
- Сначала механический перенос (extract function/file), без переписывания логики.
- В конце: список изменённых файлов + что проверить руками (1–3 пункта).
- Если задача неясна или рискованна — остановись и перечисли вопросы, не угадывай.

### Аудит (контекст, не трогай всё сразу)

| Приоритет | Проблема | Пути |
|-----------|----------|------|
| P0 | Dual UI / ложные docs о «полной миграции» | `src/config.ts`, `migration.ts`, `main-native.ts`, `docs/MIGRATION.md` |
| P0 | nativeX битая кодировка + `PlayerPanel.ts` = клон Auth | `src/components/nativeX/*` |
| P0 | Дубль формул статов REST vs game | `server/rest/playerRepo.ts` vs `server/game/game/utils.ts` |
| P1 | God file WS | `server/game/game/message-handler.service.ts` (~2.2k) |
| P1 | God file Phaser | `src/components/PhaserArena.tsx` (~2.7k); частично вынесено в `PhaserArena/` |
| P1 | Толстый store | `src/store/gameStore.ts` (~800) |
| P1 | Dual `getGlobalSocket` | `QuestButton.tsx` vs `src/lib/globalSocket.ts` |
| P1 | Мёртвый ship-select | `ShipSelectScreen*`, `ShipChoiceCard*` |
| P2 | Дубль CHANGELOG Unreleased; Sequelize leftovers | `CHANGELOG.md`, `server/check-constraints.js`, stale `server/dist/…` |

**Не трогать без явной задачи:** spawn immunity / vengeance / death penalty связки; идемпотентные миграции; `bootstrap.ts` split.

---

## BATCH 1 — Заморозить Native / выровнять docs (низкий риск)

Цель: честно зафиксировать, что live UI = React; убрать вводящие в заблуждение «миграция завершена».

Сделай:
1. В `docs/MIGRATION.md`, `docs/frontend.md`, `AGENTS.md` (если нужно) явно: **canonical = React**; nativeX = experimental / frozen.
2. Пометь или удали мёртвые entry stubs только если они нигде не импортятся live-путём: `src/main-native.ts`, `src/native/main.ts`, `src/migration.ts` — предпочитай **quarantine** (коммент + docs), не массовое удаление без grep.
3. Слей дублирующий `## [Unreleased]` в `CHANGELOG.md` (оставить одну секцию; убрать устаревшие «PlayerPanel disabled / nativeX started» если противоречат факту).
4. Не портируй UI на native в этом батче.

Done when: docs не утверждают, что native — основной путь; один Unreleased; CHANGELOG пуля.

---

## BATCH 2 — Dedupе stats (средний риск, узкий diff)

Цель: один источник `expToNextLevel` / `playerStatsForLevel` (или эквивалент).

Сделай:
1. Сравни `server/rest/playerRepo.ts` и `server/game/game/utils.ts`.
2. REST должен импортировать shared/utils, **числа не менять**.
3. Прогони мысленно: level 1 и level 10 → maxHealth/damage/expToNext совпадают.
4. Docs/CHANGELOG.

Done when: нет второй копии формул; поведение идентично.

---

## BATCH 3 — Один `globalSocket` (низкий риск)

Цель: единый модуль `src/lib/globalSocket.ts`.

Сделай:
1. Переведи импорты с `QuestButton.tsx` helper на `lib/globalSocket.ts` (сохрани поведение window/log если нужно — перенеси в lib).
2. Удали дубликат из QuestButton.
3. Docs/CHANGELOG коротко.

Done when: один export `getGlobalSocket`/`setGlobalSocket`.

---

## BATCH 4 — Удалить мёртвый ship-select UI (низкий риск)

Цель: убрать неиспользуемый выбор кипера из React/native surfaces (логика lock уже есть).

Сделай:
1. Grep: `ShipSelectScreen`, `ShipChoiceCard`, `onSelectKeeper`.
2. Удали неиспользуемые компоненты/экспорты **только если** live `App.tsx` / gateway их не требуют.
3. Не удаляй поле `shipChoice` из API/БД/presence.
4. Docs (`keeper-evolution`, `frontend`) + CHANGELOG Removed.

Done when: нет UI смены кипера; сборка/типы без битых импортов.

---

## BATCH 5 — Extract message-handler: combat only (высокий рычаг)

Цель: вынести **без смены поведения** из `message-handler.service.ts`:
- `handlePlayerHit`
- `handleEnemyHit`

в что-то вроде `server/game/game/handlers/combat.handler.ts` (или рядом), вызываемое из текущего сервиса.

Правила:
- Сигнатуры/типы `message.type` не менять.
- Не рефакторить travel/quests/skills в том же PR/батче.
- Сохранить вызовы appearance/playstyle/quest side-effects как были.
- Docs/CHANGELOG Changed.

Done when: handler файл меньше; combat в отдельном модуле; поведение то же.

---

## BATCH 6 — PhaserArena: socket dispatch table (высокий рычаг)

Цель: вынести разбор `handleSocketMessage` (~400+ строк) из `PhaserArena.tsx` в `PhaserArena/socketDispatch.ts` (или расширить `socketHandlers.ts`).

Правила:
- Не трогай `update()` в этом батче.
- Zod schemas остаются в `socketSchemas.ts`.
- Scene methods передавай через узкий ctx-интерфейс, не через `any`.
- Docs/CHANGELOG.

Done when: `handleSocketMessage` стал тонким switch/map → функции.

---

## BATCH 7 — nativeX encoding quarantine (только если нужен native)

Цель: либо починить UTF-8 в битых файлах nativeX, либо явно пометить tree как broken в docs и не экспортировать битые экраны из «готовых».

Приоритет: `PlayerPanel.ts` сейчас не HUD — не выдавать за готовый порт React PlayerPanel.
Не начинай полную миграцию на native.

---

## BATCH 8 — gameStore split (только после 2–3 и стабильности)

Цель: разрезать `gameStore.ts` на слайсы (auth / player / skills / meta-UI) **без** смены публичного API для компонентов (реэкспорт того же `useGameStore` или facade).

Не делай это первым батчем. Один слайс за раз (например auth+session).

---

## Порядок для пользователя

1 → 2 → 3 → 4 → 5 → 6 → (7 по необходимости) → 8

После каждого батча: `yarn dev`, логин, зайти в сектор, выстрел по мобу, открыть Settings/Quests — smoke.
