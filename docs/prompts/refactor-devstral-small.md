# Kovax prompts — Devstral Small 2 (local)

Промпты под **Devstral Small 2**: короткие задачи, 1 тема / сессия, только механический перенос.

- Не давай модели весь SOLID WS1/WS5 целиком — используй **DS-*** ниже.
- Крупная карта + status board: [`refactor-solid.md`](./refactor-solid.md).
- Ещё мельче / уже частично сделано: [`refactor-qwen.md`](./refactor-qwen.md).

**Как запускать:** скопируй `SYSTEM` + **один** `DS-xx`. В конце: `do only this task; stop`.

---

## Status board (аудит)

| ID | Статус | Notes |
|----|--------|-------|
| DS-0a…0c | **done** | globalSocket, HandlerServices types, Combat singleton |
| DS-1a…1g | **done** | MH pure router + world-interact |
| DS-2a…2d | **done** | checklist + socketDispatch; scene one-liner |
| DS-3a…3b | **done** | questAvailability + questActions |
| DS-4a…4b | **done** | gamestore-api.md + authSlice |
| DS-4c | **done** | player slice extracted (`slices/playerSlice.ts`) |
| DS-5a…5e | **done** | update systems extracted (follow-up fixes applied)

**Старт сейчас:** все DS-задачи завершены. Остаточный долг — `PhaserArena.update()` (~360 строк инлайн-блоков); см. `refactor-solid.md` WS5.

---

## SYSTEM (каждый раз)

```text
You are a careful refactoring agent for Kovax_Game (TypeScript).

READ FIRST (in order): AGENTS.md → docs/conventions.md → docs/prompts/refactor-devstral-small.md Status board → only the files listed in the task.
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
- Do NOT invert or “simplify” skill safe-zone checks (already regressed once).
- If unclear or risky: STOP and ask. Do not guess.

OUTPUT FORMAT (required):
1) What you did (2–4 short sentences)
2) Files modified/added/deleted
3) Manual smoke checks (1–3 bullets)
4) Say only: "Next: DS-xx" (the next id from the prompt file) — no big redesign pitch.
If task already done in repo: write "already done" + proof (grep/paths) and stop.
```

---

## Очередь для Devstral (строго по порядку)

```
DS-0a ✓ → DS-0b ✓ → DS-0c ✓ → DS-1a ✓ → DS-1b ✓ → DS-1c ✓ → DS-1d ✓ → DS-1e ✓
  → DS-1f ✓ → DS-1g ✓
  → DS-2a ✓ → DS-2b ✓ → DS-2c ✓ → DS-2d ✓
  → DS-3a ✓ → DS-3b ✓ → DS-4a ✓ → DS-4b ✓ → DS-4c ✓
  → DS-5a ✓ → DS-5b ✓ → DS-5c ✓ → DS-5d ✓ → DS-5e ✓
  → все DS-задачи завершены; следующий код-тред = WS5-остаток (PhaserArena.update)
```

Не перескакивай. Если задача уже сделана — «already done» + proof и стоп.

---

## DS-0a — Socket imports → globalSocket only — DONE

```text
SYSTEM: (paste SYSTEM above)

TASK DS-0a:
Goal: every live HUD/tutorial WS import uses src/lib/globalSocket.ts only.
… (historical — if already true, report already done)
```

---

## DS-0b — Move HandlerServices type — DONE

---

## DS-0c — CombatHandler singleton — DONE

---

## DS-1a — Extract skill handlers — DONE

---

## DS-1b — Extract travel handlers — DONE

---

## DS-1c — Extract quest WS handlers — DONE

---

## DS-1d — Extract social handlers — DONE

---

## DS-1e — Extract lifecycle (move only) — DONE

```text
SYSTEM: (paste SYSTEM)

TASK DS-1e:
Goal: update / player_dead / respawn / respawn_vengeance routing → handlers/lifecycle.handler.ts by MECHANICAL MOVE only.
FORBIDDEN: changing death %, vengeance timers, spawn immunity numbers.
If dead/respawn already moved but update remains: write "partially done" and say Next: DS-1f. Do not start DS-1f unless this task asked only for remaining update — prefer stop.
```

---

## DS-1f — Move `update` + `tutorial_complete` into lifecycle — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: lifecycle.handler.ts exists with dead/respawn.

TASK DS-1f:
Goal: mechanically move handleUpdate + handleTutorialComplete from message-handler.service.ts into lifecycle.handler.ts.
MH only routes message.type "update" and "tutorial_complete" to lifecycle.
FORBIDDEN: changing spawn immunity numbers/branches; death/vengeance; skills; Phaser; store.
Docs server.md + CHANGELOG.
Done when: no private handleUpdate/Tutorial in MH; move + tutorial buff still work.
Smoke: walk (presence update), finish tutorial shield if available.
Next: DS-1g
```

---

## DS-1g — Extract pickup + asteroid into world.handler — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-1f done.

TASK DS-1g:
Goal: move handlePickupCollect + handleAsteroidDestroy into server/game/game/handlers/world.handler.ts (new).
Wire MH router. Mechanical move only.
FORBIDDEN: loot table / XP changes; combat; travel.
Docs server.md + CHANGELOG.
Done when: MH has no pickup/asteroid private methods; MH is route-only for those types.
Smoke: collect pickup, break asteroid.
Next: DS-5a
```

---

## DS-2a — List Phaser socket cases — DONE

See `docs/prompts/phaser-socket-cases.md`.

---

## DS-2b / DS-2c / DS-2d — Phaser dispatch move — DONE

`PhaserArena.handleSocketMessage` → `socketDispatch(payload, this)`; single parse inside dispatch.

---

## DS-3a / DS-3b — QuestButton extract — DONE

`src/lib/questAvailability.ts`, `src/lib/questActions.ts`.

---

## DS-4a / DS-4b — store docs + authSlice — DONE

`docs/prompts/gamestore-api.md`, `src/store/slices/authSlice.ts`.

---

## DS-4c — gameStore player slice — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-5b smoke OK. User must confirm before this task.

TASK DS-4c:
Extract ONLY player load/update/mutation/skill REST into store/slices/playerSlice.ts.
Facade gameStore+useGameStore unchanged. previousLevel BEFORE merge.
Keep API paths exactly (POST /api/mutation, skills consume-energy path).
FORBIDDEN: /mutation/purchase invention; touching authSlice; celebration loss.
Docs + CHANGELOG.
Smoke: login, load player, level-up celebration, mutation buy/upgrade, skill bar.
Next: stop (or ask user for DS-4d quests/ui).
```

---

## DS-5a — Deduplicate inputMovement vs scene — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-1g done (or MH router already complete). inputMovement.ts exists.

TASK DS-5a:
Goal: remove duplicated safe-zone / death handling between PhaserArena.update() and inputMovement.ts.
One source of truth only (do not let both overwrite setPlayerInSafeZone with different clocks).
Ensure wall-clock Date.now() for zone/skill expiry (not Phaser time.now).
Do NOT extract shooting. Docs frontend.md + CHANGELOG.
Smoke: move, safe zone alpha + skills blocked in zone, single player_dead on death, respawn.
Next: DS-5b
```

---

## DS-5b — Extract localCombatFire only — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-5a done.

TASK DS-5b:
Mechanically extract shooting / continuous beam / safe-zone fire block from PhaserArena.update()
into PhaserArena/localCombatFire.ts. Scene delegates. Numbers/timings unchanged.
Do NOT extract skill HUD ticks. Docs + CHANGELOG.
Smoke: shoot mob, continuous laser, no fire in safe zone, chat focus stops fire.
Next: DS-5c
```

---

## DS-5c — Extract skillEffectsTick only — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-5b done.

TASK DS-5c:
Extract from update(): buff text timers, fury flame, skill hotkeys JustDown → triggerSkillSlot, clear expired activeSkillEffect
into PhaserArena/skillEffectsTick.ts. No formula changes. Docs + CHANGELOG.
Smoke: skill keys, fury visual, buff countdown texts.
Next: DS-5d
```

---

## DS-5d — Extract hudWorldTick only — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-5c done.

TASK DS-5d:
Extract exit countdown tick, BH countdown labels, safe-zone countdown label, low-health vignette
into PhaserArena/hudWorldTick.ts. Docs + CHANGELOG.
Smoke: exit countdown, BH label, safe zone timer, low HP vignette.
Next: DS-5e
```

---

## DS-5e — Extract remoteInterpolate leftover — DONE

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-5d done.

TASK DS-5e:
Extract remaining remote interpolation / enemy depth+HP bar loop from update()
into PhaserArena/remoteInterpolate.ts (or extend remotePlayers module).
Goal: update() is a short orchestrator. Docs + CHANGELOG.
Smoke: remotes smooth, enemy bars, local move+shoot OK.
Next: stop (ask user before DS-4c).
```

---

## Исторические полные тексты (reference)

### DS-1a (skills) — original

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-0a–0c done (or already true in repo).

TASK DS-1a:
Goal: move the five nearly identical skill_* handlers from message-handler into server/game/game/handlers/skills.handler.ts without behavior change.
Prefer a small table/map for shared safe-zone + spawn-immunity + playstyle bookkeeping.
MH only delegates. Do NOT touch travel/quests/death/combat.
Docs/server.md + CHANGELOG.
```

### DS-2b (presence/world/self) — original

```text
SYSTEM: (paste SYSTEM)
Prerequisite: DS-2a checklist exists.

TASK DS-2b:
Move ONLY presence, world, self into PhaserArena/socketDispatch.ts with full real handlers.
FORBIDDEN: console.log-only stubs. Other cases stay in scene.
Docs + CHANGELOG.
```

---

## Что НЕ давать Devstral Small 2 одной сессией

- Весь WS1 / весь Phaser dispatch / весь store rewrite / весь WS5
- Death penalty «упростить»
- Skills safe-zone «улучшить»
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

**Статус:** все `DS-*` завершены. Остаточный долг — `PhaserArena.update()` (WS5-остаток).
