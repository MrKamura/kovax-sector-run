# Kovax prompts — Devstral Small 2 (local)

Промпты под **Devstral Small 2**: короткие задачи, 1 тема / сессия, только механический перенос.

- Не давай модели весь SOLID WS1 целиком — используй **DS-*** ниже.
- Крупная карта: [`refactor-solid.md`](./refactor-solid.md).
- Ещё мельче / уже частично сделано: [`refactor-qwen.md`](./refactor-qwen.md).

**Как запускать:** скопируй `SYSTEM` + **один** `DS-xx`. В конце: `do only this task; stop`.

---

## SYSTEM (каждый раз)

```text
You are a careful refactoring agent for Kovax_Game (TypeScript).

READ FIRST (in order): AGENTS.md → docs/conventions.md → only the files listed in the task.
Do NOT scan the whole repo.

RULES:
- Yarn only. One process: server/bootstrap.ts (UI+REST+WS together).
- Canonical UI = React. NativeX is frozen — do not port UI.
- Do not change game balance numbers.
- Do not rename WebSocket message.type strings.
- applyPlayerUpdate: previousLevel BEFORE merging patch.
- shipChoice stays locked to keeper19; do not bring back ship-select UI.
- SQL camelCase columns must be quoted ("userId"). No Sequelize.
- After code: update matching docs/* + CHANGELOG.md [Unreleased].
- Do NOT git commit unless the user explicitly asks.
- Mechanical move only. No “improvements”, no new features, no mass prettier.
- If unclear or risky: STOP and ask. Do not guess.

OUTPUT FORMAT (required):
1) What you did (2–4 short sentences)
2) Files modified/added/deleted
3) Manual smoke checks (1–3 bullets)
4) Say only: "Next: DS-xx" (the next id from the prompt file) — no big redesign pitch.
```

---

## Очередь для Devstral (строго по порядку)

```
DS-0a → DS-0b → DS-0c → DS-1a → DS-1b → DS-1c → DS-1d → DS-1e
  → DS-2a → DS-2b → DS-3a → DS-4a → …
```

Не перескакивай. Если задача уже сделана в репо — напиши «already done» + proof (grep/paths) и остановись.

---

## DS-0a — Socket imports → globalSocket only

```text
SYSTEM: (paste SYSTEM above)

TASK DS-0a:
Goal: every live HUD/tutorial WS import uses src/lib/globalSocket.ts only.

Do:
1) Grep getCurrentSocket|getGlobalSocket|setGlobalSocket under src/
2) Change TournamentButton, SectorButton, useTutorial, lib/tutorial, and any Phaser dynamic import to import from @/lib/globalSocket (or relative to that file).
3) Remove QuestButton as the socket API barrel for others (QuestButton may still re-export temporarily OR delete re-exports if unused — prefer delete if grep is clean).
4) Docs/frontend.md one line + CHANGELOG [Unreleased].

Do NOT touch server/, PhaserArena handleSocketMessage body, store, NativeX.

Done when: no other feature file imports socket helpers from QuestButton; behavior unchanged.
```

---

## DS-0b — Move HandlerServices type out of message-handler

```text
SYSTEM: (paste SYSTEM)

TASK DS-0b:
Goal: HandlerServices lives in server/game/game/handlers/types.ts; combat does not import message-handler.service.ts.

Do:
1) Create server/game/game/handlers/types.ts with the HandlerServices interface (cut from message-handler.service.ts).
2) Update message-handler.service.ts and handlers/combat.handler.ts imports.
3) Ensure no circular import (types file must not import message-handler).
4) Docs/server.md short note + CHANGELOG.

Do NOT move handler methods yet. Do NOT change combat logic.

Done when: tsc-friendly imports; combat.handler imports ./types (or handlers/types), not message-handler.service.
```

---

## DS-0c — CombatHandler singleton

```text
SYSTEM: (paste SYSTEM)

TASK DS-0c:
Goal: MessageHandlerService constructs one CombatHandler and reuses it (no new CombatHandler(services) per hit).

Do:
1) Open message-handler.service.ts; find all `new CombatHandler`.
2) Store instance on the service (ctor or field init); call that instance in enemy_hit/player_hit branches.
3) CHANGELOG one line.

Do NOT edit combat.handler.ts logic.

Done when: only one construction site; hit routing unchanged.
```

---

## DS-1a — Extract skill handlers only (table-driven)

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-0a–0c done (or already true in repo).

TASK DS-1a:
Goal: move the five nearly identical skill_* handlers from message-handler into server/game/game/handlers/skills.handler.ts without behavior change.

Do:
1) Identify skill_immunity, skill_healing, skill_fury, skill_teleport, skill_gravity_pit handlers.
2) Extract to skills.handler.ts; prefer a small table/map for shared safe-zone + spawn-immunity + playstyle bookkeeping; keep per-skill differences.
3) message-handler only delegates those message.type branches.
4) Do NOT touch travel/quests/death/combat.
5) Docs/server.md + CHANGELOG.

Done when: those 5 types still work; MH shorter; no protocol renames.
Smoke note: use one skill in-game if possible.
```

---

## DS-1b — Extract travel handlers only

```text
SYSTEM: (paste SYSTEM)

TASK DS-1b:
Goal: move use_black_hole + travel_lower_grade (+ helper movePlayerToSector* used only by them) into handlers/travel.handler.ts.

Do:
1) Cut those methods/branches only.
2) Wire MH router to travel handler.
3) Do NOT edit death penalty or quest completion.
4) Docs + CHANGELOG.

Done when: black hole and lower-grade travel still work; types unchanged.
```

---

## DS-1c — Extract quest WS handlers only

```text
SYSTEM: (paste SYSTEM)

TASK DS-1c:
Goal: start_quest + cancel_quest (+ immediate related notifies already in those methods) → handlers/quest-ws.handler.ts.

Do NOT move combat-side quest completion. Docs + CHANGELOG.
Done when: start/cancel quest UI still works; badge rules untouched.
```

---

## DS-1d — Extract social handlers only

```text
SYSTEM: (paste SYSTEM)

TASK DS-1d:
Goal: chat + tournament + request_exit branches → handlers/social.handler.ts.
Docs + CHANGELOG. No protocol renames.
Done when: chat send, tournament panel, exit countdown still work.
```

---

## DS-1e — Extract lifecycle (move only)

```text
SYSTEM: (paste SYSTEM)

TASK DS-1e:
Goal: update / player_dead / respawn / respawn_vengeance routing → handlers/lifecycle.handler.ts by MECHANICAL MOVE only.

FORBIDDEN: changing death %, vengeance timers, spawn immunity numbers, or “simplifying” branches.
Docs + CHANGELOG.
Done when: die/respawn/vengeance respawn behave identically; MH is mostly a router.
```

---

## DS-2a — List Phaser socket cases (no big move yet)

```text
SYSTEM: (paste SYSTEM)

TASK DS-2a (analysis + thin prep only):
1) In PhaserArena.tsx handleSocketMessage, list every msg.type case in a short markdown comment or docs note under docs/prompts/ (or a checklist in CHANGELOG is NOT enough — put checklist in docs/prompts/phaser-socket-cases.md).
2) Do NOT create stub socketDispatch that drops cases.
3) Optionally create PhaserArena/socketDispatch.ts with ONLY the parse + switch skeleton that calls back into existing private methods via ctx — but EVERY case must still call real logic (even if still on the scene). Prefer: only write the checklist file if moving is too big.

Prefer for Small 2: **checklist file only** this session.
Done when: complete case list exists; no behavior change.
```

---

## DS-2b — Move ONE Phaser case family

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-2a checklist exists.

TASK DS-2b:
Move ONLY these inbound types into PhaserArena/socketDispatch.ts with full real handlers (via ctx):
- presence
- world
- self

All other cases stay in PhaserArena.tsx for now (keep calling them).
FORBIDDEN: console.log-only stubs.
Docs + CHANGELOG.
Smoke: see other players/mobs, self buffs/position from server.
Next would be DS-2c for death/player_update/quest_progress (tell user; do not do it now).
```

---

## DS-2c — Phaser dispatch: death + player_update + quest_progress

```text
SYSTEM: (paste SYSTEM)

TASK DS-2c:
Move death, player_update, quest_progress (and sector quest info updates that live in those cases) into socketDispatch with FULL logic.
Keep level-up celebration / previousLevel behavior.
No stubs. Docs + CHANGELOG.
Smoke: take damage, level up if possible, quest ! / progress UI.
```

---

## DS-2d — Phaser dispatch: remaining cases

```text
SYSTEM: (paste SYSTEM)

TASK DS-2d:
Move ALL remaining handleSocketMessage cases into socketDispatch per DS-2a checklist.
PhaserArena.handleSocketMessage becomes a one-liner delegate.
Verify checklist is empty. Docs + CHANGELOG.
```

---

## DS-3a — QuestButton: extract availability only

```text
SYSTEM: (paste SYSTEM)

TASK DS-3a:
Extract quest canTake / list building / reset time helpers from QuestButton.tsx into src/lib/questAvailability.ts.
QuestButton imports helpers; UI stays. Badge ! rules unchanged (only if can start).
Docs + CHANGELOG.
Do NOT move WS send yet.
```

---

## DS-3b — QuestButton: extract WS actions

```text
SYSTEM: (paste SYSTEM)

TASK DS-3b:
Extract start/cancel/retry socket sends into src/lib/questActions.ts using getCurrentSocket from lib/globalSocket.
QuestButton UI calls those functions. Docs + CHANGELOG.
```

---

## DS-4a — gameStore: document public API only (no split)

```text
SYSTEM: (paste SYSTEM)

TASK DS-4a:
Write docs/prompts/gamestore-api.md listing public GameStore fields/methods grouped by auth / player / skills / ui / audio.
Do NOT split files this session.
Done when: doc exists; no code behavior change (docs+CHANGELOG only OK).
```

---

## DS-4b — gameStore auth slice behind facade (high caution)

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-4a doc exists. User must confirm before this task.

TASK DS-4b:
Extract ONLY auth/session methods into src/store/slices/authSlice.ts.
gameStore.ts remains facade; useGameStore API unchanged.
Keep localStorage key kovax_user_cache.
Keep /api/auth/* paths exactly.
FORBIDDEN: inventing /api/auth/restore if unused; breaking login.
Docs + CHANGELOG.
Smoke: login, refresh, logout.
```

---

## DS-5 — Phaser update() — do NOT start until DS-2d done

When ready, split into micro-tasks yourself as:
- DS-5a input/movement only
- DS-5b local shooting only
- DS-5c skill effect ticks only  

Each session = one letter. Same SYSTEM. Mechanical extract only.

---

## Что НЕ давать Devstral Small 2 одной сессией

- Весь WS1 / весь Phaser dispatch / весь store rewrite
- Death penalty «упростить»
- NativeX починка кодировки «заодно»
- Docker/CI «почини деплой» без лога ошибки (отдельный prompt ниже)

---

## DEPLOY / CI (отдельный короткий prompt)

Если упал деплой после push — **не** мешай с рефакторингом.

```text
SYSTEM: You fix CI/deploy for Kovax_Game only.

1) Read .github/workflows/build-docker.yml and .github/DEPLOY.md
2) If GH_TOKEN/gh auth unavailable, ask user to paste the failed job log (build step error).
3) Reproduce locally if possible: yarn build (vite + tsc -p server/tsconfig.json).
4) Fix the compile/build error with minimal diff.
5) Docs/CHANGELOG if needed. Do not refactor unrelated files. Do not commit unless asked.

OUTPUT: root cause (1–2 sentences), fix, files changed, how to re-run CI.
```

---

## Шпаргалка пользователю

| Модель | Файл |
|--------|------|
| Devstral Small 2 | **этот файл** — `DS-*` |
| Сильная модель | `refactor-solid.md` — `WS*` |
| Очень слабая Flash | `refactor-qwen.md` — `BATCH*` |

Старт сейчас: **`DS-0a`**.
