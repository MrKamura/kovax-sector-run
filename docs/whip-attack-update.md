# Whip Attack Update — Hold-to-Attack Mechanic

## Обзор изменений

Механика атаки щупальцами (whip attack) изменена с **tap** (нажатие) на **hold** (удержание) пробела. Это упрощает управление и делает бой более плавным.

---

## Что изменилось

### До (старая механика)
- **Нажатие пробела** → короткий удар щупальцами (tap whip strike)
- **Удержание пробела** → только если активен скилл `continuous_laser`
- Анимация: extend → hit → retract (быстрый удар)

### После (новая механика)
- **Удержание пробела** → непрерывные щупальца бьют каждые 150мс
- **Нажатие пробела** → отключено (tap strike больше не используется)
- Анимация: плавное покачивание + пульсация
- Урон: 60% от базового урона за тик (каждые 150мс)

---

## Технические детали

### Файлы изменены

#### 1. `src/components/PhaserArena/localCombatFire.ts`

**Изменения:**
```typescript
// НОВАЯ МЕХАНИКА: удержание пробела
const isHoldingFire = mobileState.enabled
  ? mobileState.fireHeld
  : spaceKey && spaceKey.isDown;

if (isHoldingFire && !isContinuousLaser) {
  // Непрерывная атака щупальцами
  // - 3 щупальца (TAP_WHIP_COUNT)
  // - Ширина: 4.5 (было 3.2)
  // - Прозрачность: 0.95 (было 0.92)
  // - Hit scan каждые 150мс
  // - Урон: 60% от baseDamage
}
```

**Старый код tap strike закомментирован** (строки 569–710) для справки.

#### 2. `src/components/Arena3D/Arena3DView.ts`

**Улучшения графики:**

| Параметр | До | После |
|----------|----|----|
| **Высота (lift)** | 16 | 22 (+37%) |
| **Толщина (radius)** | ~2.4–3.2 | ~3.2–4.5 (+40%) |
| **Сегменты трубы** | 28 | 36 (+29%) |
| **Радиальные сегменты** | 6 | 8 (+33%) |
| **Emissive intensity** | 0.7 | 0.9 ± 0.25 (пульсация) |
| **Opacity** | 0.72–0.98 | 0.85–0.98 |

**Новые эффекты:**
- **Multi-frequency swaying**: две синусоиды с разными частотами
- **Pulsing radius**: толщина пульсирует синусоидально
- **Undulating lift**: волнообразное движение вверх-вниз
- **Cyan tint**: добавлен оттенок голубого в свечение

---

## Баланс

### Урон
- **Base damage**: `player.damage` (обычно 18)
- **Held attack multiplier**: 0.6 (60%)
- **Damage per tick**: `floor(18 * 0.6) = 10`
- **Tick interval**: 150мс
- **DPS**: ~66.7 урона/сек (при непрерывном удержании)

### Сравнение со старой механикой
- **Tap strike**: разовый удар, higher burst damage
- **Hold attack**: ниже DPS, но проще контролировать и удерживать фокус на цели

---

## Визуальные улучшения

### Графика щупалец (Lightning-style - THIN & VISIBLE)

#### 1. Тонкие щупальца
```typescript
// VERY THIN radius - like real lightning threads
const baseRadius = Math.max(0.8, (whip.width ?? 3.5) * 0.25);
const radiusFlicker = baseRadius * (0.5 + Math.random() * 1.0);

// Very jagged curve (tension 0.08)
const curve = new THREE.CatmullRomCurve3(ctrl, false, "catmullrom", 0.08);
```

#### 2. Движение (enhanced jitter)
```typescript
// Stronger random jitter
const jitter1 = (Math.random() - 0.5) * 10.0;
const jitter2 = (Math.random() - 0.5) * 8.0;
const arcSway = Math.sin(animT * 30 + index * 5 + i * 2.5) * 8.0;

// Faster vertical displacement
const strikeOffset = Math.sin(animT * 45 + index * 7 + i * 3.8) * 6.5;
```

#### 3. Спрайтовые искры (процедурная текстура)
```typescript
// Procedural spark sprite with rays + halo
const tex = getSparkTexture();

const sparkCount = 10 + Math.floor(Math.random() * 12); // 10–21 sparks
const size = 3.0 + Math.random() * 4.0;
const mat = new THREE.SpriteMaterial({
  map: tex,
  color: Math.random() > 0.4 ? 0xffffff : 0x66ddff,
  transparent: true,
  opacity: 0.95,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const spark = new THREE.Sprite(mat);
spark.scale.set(size, size, 1);
```

#### 4. Ветвление (branching discharge)
```typescript
// 2–4 side branches from main path
const branchCount = 2 + Math.floor(Math.random() * 3);

// Thin branch tubes
const branchRadius = 0.5 + Math.random() * 0.8;
const branchMat = new THREE.MeshLambertMaterial({
  color: 0xffffff,
  emissive: 0x00d4ff,
  emissiveIntensity: 3.0 + Math.random() * 2.0,
  opacity: 0.95,
});
```

#### 5. Усиленное свечение
```typescript
// Brighter strobing (60Hz)
const strobePhase = Math.sin(animT * 60 + index * 13);
const baseIntensity = 3.5;
const strobeIntensity = strobePhase > 0.7 ? 4.5 : 2.0;
const microFlicker = Math.random() * 1.2;
slot.material.emissiveIntensity = 3.5 + strobeIntensity + microFlicker;
// Range: 3.5–6.7 (very bright!)
```

---

## Звук

- **Lightning crack sound**: Добавлен звук electric zap при атаке
- **High-frequency buzz**: 2000Hz → 100Hz (электрический треск)
- **Low rumble**: 80Hz → 30Hz (гром)
- **Duration**: ~200мс
- **Volume**: 15% (высокие) + 10% (низкие) от sfxVolume

---

## Совместимость

### Continuous Laser Skill
Скилл `continuous_laser` **работает как раньше**:
- Активируется отдельно
- Имеет свои параметры (`beamCount`, `damageMultiplier`)
- Не конфликтует с новой механикой hold attack

### Mobile Controls
Мобильное управление также использует `fireHeld`:
```typescript
const isHoldingFire = mobileState.enabled
  ? mobileState.fireHeld
  : spaceKey && spaceKey.isDown;
```

---

## Отладка

### Логи
Добавлены отладочные логи в `game.gateway.ts` для проверки appearance:
```
[KeeperAppearance] Force recalculating for user X at level Y
[KeeperAppearance] Fresh appearance: { sizeTier: Z, ... }
```

### Проверка механики
1. Зайди в игру
2. Зажми пробел — должны появиться 3 щупальца
3. Они должны пульсировать и покачиваться
4. При попадании по врагу — урон каждые 150мс
5. Отпусти пробел — щупальца исчезают

---

## Будущие улучшения

### Возможные доработки
1. **Зарядка атаки**: чем дольше держишь, тем сильнее урон
2. **Направленные щупальца**: можно целиться мышью
3. **AoE эффект**: щупальца бьют по площади
4. **VFX частицы**: искры вдоль щупалец
5. **Screen shake**: при сильных попаданиях

### Балансировка
- Monitor DPS vs enemies
- Adjust `damageMultiplier` if too strong/weak
- Consider cooldown or energy cost for held attack

---

## Ссылки

- [Local Combat Fire](../src/components/PhaserArena/localCombatFire.ts)
- [Arena3D View](../src/components/Arena3D/Arena3DView.ts)
- [Keeper Evolution Graphics](./keeper-evolution-graphics.md)
- [Arena3D Architecture](./graphics-3d.md)