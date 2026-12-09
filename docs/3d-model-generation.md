# Инструкции по генерации 3D моделей

## Cosmic Cell (базовая форма, tier 1)

### Генерация модели

1. Откройте Blender (версия 4.x или новее)
2. Перейдите в **Scripting** (вкладка сверху)
3. Откройте файл: `scripts/blender_generate_cosmic_cell.py`
4. Нажмите **Run Script** (Alt+P) или кнопку **▶ Run Script**

Скрипт сгенерирует модель и сохранит её в:
```
public/assets/keepers/cosmic_cell.glb
```

### Что содержит модель

- **Shell** — основная оболочка с органической деформацией
- **Jaw** — челюсть с 5 зубами (анимируется в рантайме)
- **Eyes** — 5 глаз с зрачками и бликами (анимируются в рантайме)
- **Tail** — сегментированный хвост из 4 сегментов с кристальным кончиком (анимируется в рантайме)
- **Buds** — 6.equatorial buds для будущих эволюций

### Анимации в рантайме

Модель содержит статическую геометрию. Анимации добавляются в TypeScript коде (`createKeeperMesh.ts`):

- **Jaw** — открывается при атаке (`attackLean`)
- **Eyes** — моргание каждые ~6 секунд + subtle look-around
- **Tail** — виляние при движении

### Параметры модели

Все параметры настраиваются в начале Python скрипта:

```python
CELL_RADIUS = 0.32          # Радиус оболочки
JAW_WIDTH = 0.15            # Ширина челюсти
TEETH_COUNT = 5             # Количество зубов
EYE_RADIUS_MAIN = 0.045     # Радиус главного глаза
TAIL_SEGMENTS = 4           # Сегментов хвоста
BUD_COUNT = 6               # Количество buds
```

### Обновление модели

После изменения параметров в скрипте:

1. Запустите скрипт в Blender
2. Модель автоматически экспортируется в `public/assets/keepers/cosmic_cell.glb`
3. Перезагрузите страницу в браузере (или очистите кэш)

---

## Lightning Effect

### Генерация модели

```bash
blender --background --python scripts/blender_generate_lightning.py
```

Или через GUI Blender:
1. Откройте `scripts/blender_generate_lightning.py`
2. Run Script (Alt+P)

Результат: `public/assets/keepers/lightning.glb`

---

## Speed Effect

### Генерация модели

```bash
blender --background --python scripts/blender_generate_speed_effect.py
```

Или через GUI Blender:
1. Откройте `scripts/blender_generate_speed_effect.py`
2. Run Script (Alt+P)

Результат: `public/assets/keepers/speed_effect.glb`

---

## Troubleshooting

### Ошибка "PermissionError" при экспорте

Убедитесь, что папка `public/assets/keepers/` существует и у вас есть права на запись.

Скрипт использует абсолютный путь:
```python
OUTPUT_DIR = r"C:\Users\Nakamura\Desktop\Projects\Kovax_Game\public\assets\keepers"
```

Измените путь, если проект находится в другой директории.

### Модель не отображается в игре

1. Проверьте, что файл `cosmic_cell.glb` существует в `public/assets/keepers/`
2. Очистите кэш браузера (Ctrl+Shift+R)
3. Проверьте консоль браузера на ошибки загрузки

### Анимации не работают

Анимации добавляются в TypeScript коде, а не в GLB модели. Убедитесь, что:

1. `createKeeperMesh.ts` содержит функции `addJaw`, `addEyes`, `addTail`
2. `tickKeeperMesh.ts` содержит анимации для jaw, eyes, tail
3. Модель загружается через `loadCosmicCellTemplate()`

---

## Структура GLB модели

После экспорта модель содержит следующие объекты с `userData.cystPart`:

- `Shell` — `cystPart: "shell"`
- `Jaw` — `cystPart: "jaw"`
- `Eyes` — `cystPart: "eyes"`
- `Tail` — `cystPart: "tail"`
- `Buds` — `cystPart: "buds"`

TypeScript код использует эти метки для применения правильных материалов и анимаций.