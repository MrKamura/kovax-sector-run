import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import type { BaseModuleState } from "@/store/slices/baseSlice";
import styles from "@/page.module.css";

type Props = {
  onClose: () => void;
};

const CATEGORY_LABELS: Record<string, string> = {
  production: "🏭 Производство",
  research: "🔬 Исследования",
  defense: "🛡️ Оборона",
  social: "🏛️ Социальное",
  utility: "🔧 Утилиты",
};

export function BasePanel({ onClose }: Props) {
  const baseInfo = useGameStore((s) => s.baseInfo);
  const baseLoading = useGameStore((s) => s.baseLoading);
  const upgradeBase = useGameStore((s) => s.upgradeBase);
  const upgradeModule = useGameStore((s) => s.upgradeModule);
  const [filter, setFilter] = useState<string>("all");
  const [upgrading, setUpgrading] = useState<string | null>(null);

  if (!baseInfo) {
    return (
      <div className={styles.baseOverlay} onClick={onClose}>
        <div className={styles.basePanel} onClick={(e) => e.stopPropagation()}>
          <div className={styles.baseHeader}>
            <h2>База</h2>
            <button onClick={onClose}>✕</button>
          </div>
          <div className={styles.baseLoading}>Загрузка...</div>
        </div>
      </div>
    );
  }

  const categories = [...new Set(baseInfo.modules.map((m) => m.category))];
  const filteredModules =
    filter === "all"
      ? baseInfo.modules
      : baseInfo.modules.filter((m) => m.category === filter);

  const baseUpgradeCost = Math.round(100 * Math.pow(1.5, baseInfo.level));

  const handleUpgradeBase = async () => {
    setUpgrading("base");
    await upgradeBase();
    setUpgrading(null);
  };

  const handleUpgradeModule = async (moduleKey: string) => {
    setUpgrading(moduleKey);
    await upgradeModule(moduleKey);
    setUpgrading(null);
  };

  return (
    <div className={styles.baseOverlay} onClick={onClose}>
      <div className={styles.basePanel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.baseHeader}>
          <h2>🏗️ База — Уровень {baseInfo.level}</h2>
          <button onClick={onClose}>✕</button>
        </div>

        {/* Base upgrade button */}
        <div className={styles.baseUpgradeSection}>
          <div className={styles.baseUpgradeInfo}>
            <span>Улучшить базу</span>
            <span className={styles.baseUpgradeCost}>
              {baseUpgradeCost} ⚙️ скрапа
            </span>
          </div>
          <button
            className={styles.baseUpgradeBtn}
            onClick={handleUpgradeBase}
            disabled={upgrading === "base" || baseLoading}
          >
            {upgrading === "base" ? "Улучшение..." : "Улучшить"}
          </button>
        </div>

        {/* Category filter tabs */}
        <div className={styles.baseTabs}>
          <button
            className={filter === "all" ? styles.baseTabActive : styles.baseTab}
            onClick={() => setFilter("all")}
          >
            Все
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              className={filter === cat ? styles.baseTabActive : styles.baseTab}
              onClick={() => setFilter(cat)}
            >
              {CATEGORY_LABELS[cat] ?? cat}
            </button>
          ))}
        </div>

        {/* Module list */}
        <div className={styles.baseModuleList}>
          {filteredModules.map((module) => (
            <BaseModuleCard
              key={module.key}
              module={module}
              onUpgrade={handleUpgradeModule}
              upgrading={upgrading === module.key}
              disabled={baseLoading}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function BaseModuleCard({
  module,
  onUpgrade,
  upgrading,
  disabled,
}: {
  module: BaseModuleState;
  onUpgrade: (key: string) => void;
  upgrading: boolean;
  disabled: boolean;
}) {
  const isUpgrading = module.upgradeEndsAt && new Date(module.upgradeEndsAt) > new Date();
  const canUpgrade = module.unlocked && module.level < module.maxLevel && !isUpgrading;

  return (
    <div
      className={`${styles.baseModuleCard} ${
        !module.unlocked ? styles.baseModuleLocked : ""
      } ${module.level > 0 ? styles.baseModuleActive : ""}`}
    >
      <div className={styles.baseModuleIcon}>{module.icon}</div>
      <div className={styles.baseModuleInfo}>
        <div className={styles.baseModuleName}>
          {module.name}
          {module.level > 0 && (
            <span className={styles.baseModuleLevel}>Ур. {module.level}</span>
          )}
        </div>
        <div className={styles.baseModuleDesc}>{module.description}</div>
        {!module.unlocked && (
          <div className={styles.baseModuleLock}>
            🔒 Требуется уровень базы {module.unlockLevel}
          </div>
        )}
        {isUpgrading && (
          <div className={styles.baseModuleUpgrading}>
            ⏳ Улучшается до {new Date(module.upgradeEndsAt!).toLocaleTimeString()}
          </div>
        )}
      </div>
      <div className={styles.baseModuleAction}>
        {canUpgrade && (
          <button
            className={styles.baseModuleUpgradeBtn}
            onClick={() => onUpgrade(module.key)}
            disabled={upgrading || disabled}
          >
            {upgrading
              ? "..."
              : `${module.upgradeCost} ${module.upgradeResource === "scrap" ? "⚙️" : "🪙"}`}
          </button>
        )}
        {module.level >= module.maxLevel && (
          <span className={styles.baseModuleMax}>МАКС</span>
        )}
      </div>
    </div>
  );
}