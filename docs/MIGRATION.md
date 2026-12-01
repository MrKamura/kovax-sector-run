# Миграция React → Native JS: ЗАМОРОЖЕНА

> **Статус: canonical UI = React.** `index.html` → `src/main.tsx` → `src/App.tsx`.
> Native-ветка (nativeX) — **экспериментальный замороженный черновик**, не подключена к приложению.
> Никакой «постепенной миграции» сейчас не происходит.
> 
> **Не развивать без отдельного продуктивного решения.**

## Фактическое состояние

- Live UI целиком на React: `src/App.tsx`, `src/components/*.tsx`, Zustand-store `src/store/gameStore.ts`.
- `src/components/nativeX/`, `src/native/`, `src/store/nativeStore.ts`, `src/hooks/native*.ts` —
  параллельный черновик. Не импортируется из live-пути, не собирается в `index.html`.
- Черновик **не является** готовым портом React-UI: часть файлов `nativeX` побита по кодировке,
  `PlayerPanel.ts` — не порт React-`PlayerPanel`, а самостоятельная заготовка.
- Экран выбора кипера в native-черновике (`ShipSelectScreen.ts`) устарел: `shipChoice` залочен на `keeper19`.

## Quarantine (не развивать без отдельного решения)

| Файл | Что это | Почему мёртвый |
|------|---------|----------------|
| `src/main.ts` | entry native-черновика → `NativeApp` | `index.html` грузит `src/main.tsx`, не его |
| `src/main-native.ts` | второй entry-дубль | никто не импортирует (только закомментированная строка в истории) |
| `src/native/main.ts` | пример-заготовка | никто не импортирует |
| `src/migration.ts` | «миграционная фабрика» | никто не импортирован; миграция остановлена |
| `src/config.ts` | переключатель `useReactUI` | `main.tsx` больше его не читает; всегда React |

Все они помечены баннером `⚠️ QUARANTINE` в шапке файла.

## Если к native когда-нибудь вернутся

Прежний план «миграции» (чеклисты «компоненты готовы», инструкции по активации
`useReactUI = false`) вводил в заблуждение и удалён. Перед любым возобновлением:

1. Решить отдельно, нужна ли вообще ветка native (продуктовое решение, не рефакторинг).
2. Починить кодировку файлов `src/components/nativeX/` (см. `docs/native.md`).
3. Сверять с React-реализацией, а не с чужими «готовыми» чеклистами.

## См. также

- `docs/frontend.md` — живой frontend (React + Phaser)
- `docs/native.md` — описание замороженного nativeX-черновика
- `docs/NATIVEX_QUARANTINE.md` — подробный отчет о кворантине nativeX
