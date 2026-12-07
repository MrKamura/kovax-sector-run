# Keeper Evolution — Visual Graphics Enhancement

Документ описывает улучшенную графику для стадий эволюции хранителей (Keeper Evolution). Все модели процедурные, генерируются в runtime через Three.js.

## Обзор улучшений

### До (старая версия)
- Простые примитивы (OctahedronGeometry, BoxGeometry)
- Плоские материалы без глубины
- Минимум деталей (5–10 мешей на стадию)
- Однотонные цвета

### После (новая версия)
- **Многослойная структура** (5–6 слоёв на стадию)
- **PBR материалы** (MeshStandardMaterial, MeshPhysicalMaterial)
- **Процедурные деформации** (vertex displacement, wave effects)
- **Анимированные элементы** (щупальца, вены, орбы)
- **Биолюминесценция** (emissive materials, glow rings)

---

## Стадия 1: Циста (уровни 1–16)

### Концепция
Запечатанный органический кокон с кристаллическим ядром внутри. Полупрозрачная оболочка, вены энергии, кристаллические наросты.

### Слои детализации

| Слой | Описание | Материалы |
|------|----------|-----------|
| **1. Outer membrane shell** | Деформированная сфера с органическими буграми | `MeshPhysicalMaterial` (transmission: 0.6, opacity: 0.35) |
| **2. Inner crystalline core** | Гранёный икосаэдр с ярким свечением | `MeshStandardMaterial` (emissiveIntensity: 0.8, flatShading) |
| **3. Vein network** | 8 процедурных трубок, обвивающих ядро | `MeshBasicMaterial` (color: 0x7ee0ff, opacity: 0.6) |
| **4. Crystal growths** | 5 кристаллов, растущих из поверхности | `MeshStandardMaterial` (flatShading, emissive) |
| **5. Energy filaments** | 6 анимированных щупалец | `MeshBasicMaterial` (opacity: 0.5) |
| **6. Central eye** | Глаз в центре | `addEye()` helper |

### Ключевые особенности
- **Vertex displacement**: шумовая деформация сферы для органичности
- **CatmullRom curves**: плавные изогнутые вены
- **DNA seed variation**: каждый игрок имеет уникальные пропорции
- **Ambient glow ring**: светящееся кольцо вокруг цисты

---

## Стадия 2: Росток (уровни 17–32)

### Концепция
Циста раскалывается — выпрямляется кристаллический " prow", появляются мембранные крылья и щупальца.

### Слои детализации

| Слой | Описание | Материалы |
|------|----------|-----------|
| **1. Cracked shell fragments** | 6 осколков старой цисты, разлетающихся в стороны | `MeshStandardMaterial` (flatShading, darker) |
| **2. Emerging crystal prow** | elongated конус + 2 боковых кристалла | `MeshStandardMaterial` (emissiveIntensity: 0.9) |
| **3. Membrane wings** | 4 сегмента на каждое крыло с волновой деформацией | `MeshPhysicalMaterial` (transmission: 0.5, opacity: 0.4) |
| **4. Energy tendrils** | 4 щупальца, тянущиеся вперёд | `MeshBasicMaterial` (color: 0x7ee0ff) |
| **5. Exposed inner core** | Яркое пульсирующее ядро | `MeshStandardMaterial` (emissiveIntensity: 1.5) |
| **6. Central eye** | Глаз на переднем крае | `addEye()` helper |

### Ключевые особенности
- **Fragmented shell**: тетраэдры с случайными поворотами
- **Wave deformation**: синусоидальные волны на мембранах
- **Forward momentum**: все элементы направлены в +Z
- **Bright core**: ядро светится ярче чем у цисты

---

## Стадия 3: Венец (уровни 33–48)

### Концепция
Радиальный цветок — корона из лепестков вокруг большого кристаллического ядра. Биолюминесцентные вены, парящие споры.

### Слои детализации

| Слой | Описание | Материалы |
|------|----------|-----------|
| **1. Central crystal core** | Большой гранёный икосаэдр | `MeshStandardMaterial` (emissiveIntensity: 1.0) |
| **2. Inner petal ring** | 6 маленьких конусов близко к ядру | `MeshStandardMaterial` (emissiveIntensity: 0.6) |
| **3. Outer petal ring** | 8 больших лепестков с волновой деформацией | `MeshPhysicalMaterial` (transmission: 0.3, opacity: 0.7) |
| **4. Bioluminescent veins** | 12 светящихся линий, расходящихся от центра | `MeshBasicMaterial` (color: 0x7ee0ff, opacity: 0.5) |
| **5. Floating spore orbs** | 5 парящих светящихся сфер | `MeshStandardMaterial` (emissiveIntensity: 0.8) |
| **6. Eyes** | 3 глаза на передних лепестках | `addEye()` helper |

### Ключевые особенности
- **Radial symmetry**: 6 внутренних + 8 внешних лепестков
- **Layered transparency**: внешние лепестки полупрозрачные
- **Floating animation**: орбы анимируются через `tickKeeperMesh`
- **Glow ring**: широкое кольцо вокруг всей короны

---

## Технические детали

### Материалы

#### MeshPhysicalMaterial (для мембран и оболочек)
```typescript
{
  transmission: 0.3–0.6,  // Стеклянная прозрачность
  thickness: 0.2–0.5,     // Толщина для преломления
  roughness: 0.2–0.3,     // Матовость
  side: THREE.DoubleSide,
  depthWrite: false,
}
```

#### MeshStandardMaterial (для кристаллов)
```typescript
{
  emissive: color.clone().multiplyScalar(0.4–1.2),
  emissiveIntensity: 0.5–1.5,
  roughness: 0.05–0.2,
  metalness: 0.2–0.4,
  flatShading: true,  // Гранёный вид
}
```

#### MeshBasicMaterial (для вен и щупалец)
```typescript
{
  color: 0x7ee0ff or 0xb7fff2,
  transparent: true,
  opacity: 0.4–0.6,
  side: THREE.DoubleSide,
  depthWrite: false,
}
```

### Процедурные деформации

#### Vertex displacement (циста)
```typescript
const noise = Math.sin(x * 8 + seed) * Math.cos(y * 6 + seed * 2) * Math.sin(z * 7);
const displacement = 1 + noise * 0.12;
positions.setXYZ(i, x * displacement, y * displacement * 0.85, z * displacement);
```

#### Wave deformation (мембраны)
```typescript
const wave = Math.sin(x * 10 + seed) * Math.cos(y * 8) * 0.02;
pos.setZ(j, wave);
```

### Анимация

Все анимируемые элементы добавляются в `ctx.anim.tentacles` или `ctx.anim.tail`:
- **Тентаклы**: покачиваются при движении (`tickKeeperMesh`)
- **Хвост**: вращается с amplitude зависит от speed
- **Орбы**: плавают вокруг короны

---

## Производительность

### Оптимизации
- **Geometry pooling**: `EntityMesh3D` кэширует меши по `keeperAppearanceKey`
- **Material reuse**: материалы переиспользуются в рамках одного меша
- **View culling**: невидимые сущности не рендерятся
- **LOD-ready**: можно добавить упрощённые версии для дальних объектов

### Бюджет треугольников
| Стадия | Приблизительное кол-во треугольников |
|--------|-------------------------------------|
| Циста | ~2,500 |
| Росток | ~3,200 |
| Венец | ~4,000 |

Это в 2–3 раза больше старых версий, но всё ещё в пределах бюджета для mobile devices.

---

## Дальнейшие улучшения

### Возможные расширения
1. **Веретено (tier 4)**: вытянутый корпус с рёбрами, аналогично улучшенный
2. **Реликт (tier 5)**: треснутая версия веретена с крюками
3. **Разлом (tier 6)**: финальная форма с пустотным отверстием

### Альтернативные подходы
- **GLB models**: заменить процедурные меши на внешние модели (требует художника)
- **SDF rendering**: использовать Signed Distance Fields для ещё более плавных форм
- **Shader-based effects**: добавить fresnel, subsurface scattering через кастомные шейдеры

---

## Ссылки

- [Three.js Materials](https://threejs.org/docs/#api/en/materials/MeshPhysicalMaterial)
- [Procedural Generation](https://www.redblobgames.com/articles/procedural-generation/)
- [Keeper Evolution System](./keeper-evolution.md)
- [Arena3D Architecture](./graphics-3d.md)