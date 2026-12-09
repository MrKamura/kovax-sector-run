import { useState, useEffect } from "react";
import type {
  KeeperAppearance,
  KeeperSizeTier,
} from "../../server/game/shared/keeperAppearance";
import {
  computeKeeperAppearance,
  KEEPER_SIZE_TIER_LABELS,
} from "../../server/game/shared/keeperAppearance";
import { KeeperPreview3D } from "./KeeperPreview3D";
import styles from "@/page.module.css";
import { useGameStore } from "@/store/gameStore";

type KeeperEvolutionPanelProps = {
  currentAppearance: KeeperAppearance | null;
  onClose: () => void;
  onSave: (appearance: KeeperAppearance) => void;
};

const ARCHETYPES = ["base", "predator", "hunter", "warden", "anomaly", "berserk"] as const;
const ACCENTS = ["beam", "shield", "haste", "heal", "fury", "warp", "gravity"] as const;

const ARCHETYPE_LABELS: Record<string, string> = {
  base: "Базовый",
  predator: "Хищник",
  hunter: "Охотник",
  warden: "Страж",
  anomaly: "Аномалия",
  berserk: "Берсерк",
};

const ACCENT_LABELS: Record<string, string> = {
  beam: "Луч",
  shield: "Щит",
  haste: "Скорость",
  heal: "Лечение",
  fury: "Ярость",
  warp: "Телепорт",
  gravity: "Гравитация",
};

const SIZE_TIER_LABELS = KEEPER_SIZE_TIER_LABELS;

export function KeeperEvolutionPanel({
  currentAppearance,
  onClose,
  onSave,
}: KeeperEvolutionPanelProps) {
  const [appearance, setAppearance] = useState<KeeperAppearance | null>(currentAppearance);
  const [isDirty, setIsDirty] = useState(false);
  const [previewLevel, setPreviewLevel] = useState<number>(1);
  const [hasteGrade, setHasteGrade] = useState<number>(1);

  const player = useGameStore((s) => s.player);
  const user = useGameStore((s) => s.user);

  // Если appearance ещё не загружен, вычислить дефолтный на основе уровня и скиллов
  useEffect(() => {
    if (!appearance && player && user) {
      const level = player.level ?? 1;
      setPreviewLevel(level);
      const skillLevels = player.mutations?.skillLevels ?? {};
      const defaultAppearance = computeKeeperAppearance(level, skillLevels, {}, user.id);
      setAppearance(defaultAppearance);
    }
  }, [appearance, player, user]);

  if (!appearance) {
    return (
      <div className={styles.menuOverlay} onClick={onClose} role="presentation">
        <div className={styles.menuCard} onClick={(e) => e.stopPropagation()}>
          <div className={styles.menuHeader}>
            <h2 className={styles.menuTitle}>Конструктор эволюции</h2>
            <button type="button" className={styles.menuClose} onClick={onClose}>
              ✕
            </button>
          </div>
          <div className={styles.menuBody}>
            <p>Загрузка данных персонажа...</p>
          </div>
        </div>
      </div>
    );
  }

  const updateAppearance = (updates: Partial<KeeperAppearance>) => {
    setAppearance((prev) => (prev ? { ...prev, ...updates } : prev));
    setIsDirty(true);
  };

  const toggleAccent = (accent: string) => {
    if (!appearance) return;
    const accents = appearance.accents.includes(accent as any)
      ? appearance.accents.filter((a) => a !== accent)
      : [...appearance.accents, accent as any].slice(0, 4);
    updateAppearance({ accents });
  };

  const handleSave = () => {
    if (appearance) {
      onSave(appearance);
      setIsDirty(false);
    }
  };

  const handleReset = () => {
    setAppearance(currentAppearance);
    setIsDirty(false);
  };

  return (
    <div className={styles.menuOverlay} onClick={onClose} role="presentation">
      <div className={styles.menuCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.menuHeader}>
          <div className={styles.menuTitleBlock}>
            <h2 className={styles.menuTitle}>Конструктор эволюции</h2>
            <div className={styles.menuMeta}>
              {isDirty ? "Изменения не сохранены" : "Все изменения сохранены"}
            </div>
          </div>
          <button type="button" className={styles.menuClose} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className={styles.menuBody}>
          {/* Level Slider (affects sizeTier) */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              Уровень (предпросмотр): {previewLevel}
            </span>
            <input
              className={styles.menuSlider}
              type="range"
              min={1}
              max={100}
              value={previewLevel}
              onChange={(e) => {
                const newLevel = Number(e.target.value);
                setPreviewLevel(newLevel);
                // Recompute appearance with new level (preview only, doesn't change real level)
                if (player && user) {
                  const skillLevels = player.mutations?.skillLevels ?? {};
                  const newAppearance = computeKeeperAppearance(newLevel, skillLevels, {}, user.id);
                  setAppearance(newAppearance);
                  setIsDirty(true);
                }
              }}
            />
          </div>

          <p className={styles.keeperFormName}>
            {SIZE_TIER_LABELS[appearance.sizeTier]}
          </p>

          {/* 3D Preview */}
          <KeeperPreview3D appearance={appearance} hasteGrade={hasteGrade} />

          {/* Size Tier */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              Форма: {SIZE_TIER_LABELS[appearance.sizeTier]}
            </span>
            <input
              className={styles.menuSlider}
              type="range"
              min={1}
              max={6}
              value={appearance.sizeTier}
              onChange={(e) =>
                updateAppearance({
                  sizeTier: Number(e.target.value) as KeeperSizeTier,
                })
              }
            />
          </div>

          {/* Scale */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              Масштаб: {appearance.scale.toFixed(2)}x
            </span>
            <input
              className={styles.menuSlider}
              type="range"
              min={1}
              max={1.5}
              step={0.01}
              value={appearance.scale}
              onChange={(e) => updateAppearance({ scale: Number(e.target.value) })}
            />
          </div>

          {/* Glow */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              Свечение: {Math.round(appearance.glow * 100)}%
            </span>
            <input
              className={styles.menuSlider}
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={appearance.glow}
              onChange={(e) => updateAppearance({ glow: Number(e.target.value) })}
            />
          </div>

          {/* Archetype */}
          <div className={styles.menuSection}>
            <span className={styles.menuLabel}>Архетип:</span>
            <div className={styles.buttonGroup}>
              {ARCHETYPES.map((archetype) => (
                <button
                  key={archetype}
                  type="button"
                  className={`${styles.secondaryButton} ${
                    appearance.archetype === archetype ? styles.activeButton : ""
                  }`}
                  onClick={() => updateAppearance({ archetype: archetype as any })}
                >
                  {ARCHETYPE_LABELS[archetype]}
                </button>
              ))}
            </div>
          </div>

          {/* Tint Color */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              Цвет: #{appearance.tint.toString(16).padStart(6, "0")}
            </span>
            <input
              type="color"
              value={`#${appearance.tint.toString(16).padStart(6, "0")}`}
              onChange={(e) => {
                const hex = e.target.value.replace("#", "");
                const tint = parseInt(hex, 16);
                updateAppearance({ tint });
              }}
              className={styles.colorPicker}
            />
          </div>

          {/* Accents */}
          <div className={styles.menuSection}>
            <span className={styles.menuLabel}>
              Акценты (макс. 4): {appearance.accents.length}/4
            </span>
            <div className={styles.buttonGroup}>
              {ACCENTS.map((accent) => (
                <button
                  key={accent}
                  type="button"
                  className={`${styles.secondaryButton} ${
                    appearance.accents.includes(accent as any) ? styles.activeButton : ""
                  }`}
                  onClick={() => toggleAccent(accent)}
                  disabled={
                    !appearance.accents.includes(accent as any) && appearance.accents.length >= 4
                  }
                >
                  {ACCENT_LABELS[accent]}
                </button>
              ))}
            </div>
          </div>

          {/* Haste Grade (for preview) */}
          {appearance.accents.includes("haste") && (
            <div className={styles.menuRow}>
              <span className={styles.menuLabel}>
                Грейд скорости: {hasteGrade}
              </span>
              <input
                className={styles.menuSlider}
                type="range"
                min={1}
                max={5}
                value={hasteGrade}
                onChange={(e) => setHasteGrade(Number(e.target.value))}
              />
            </div>
          )}

          {/* DNA Seed */}
          <div className={styles.menuRow}>
            <span className={styles.menuLabel}>
              DNA Seed: {appearance.dnaSeed}
            </span>
            <input
              className={styles.menuSlider}
              type="range"
              min={0}
              max={4294967295}
              value={appearance.dnaSeed}
              onChange={(e) => updateAppearance({ dnaSeed: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className={styles.menuActions}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={handleSave}
            disabled={!isDirty}
          >
            Сохранить
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={handleReset}
            disabled={!isDirty}
          >
            Сбросить
          </button>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}