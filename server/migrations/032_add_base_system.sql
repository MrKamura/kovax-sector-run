-- 032_add_base_system.sql
-- Base system: expand shelter into a multi-module base with upgradeable facilities.

-- Base modules catalog (static definitions)
CREATE TABLE IF NOT EXISTS base_modules (
  id SERIAL PRIMARY KEY,
  key VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  description VARCHAR(300) NOT NULL,
  icon VARCHAR(40),
  category VARCHAR(40) NOT NULL CHECK (category IN ('production', 'research', 'defense', 'social', 'utility')),
  unlock_level INTEGER NOT NULL DEFAULT 1,
  max_level INTEGER NOT NULL DEFAULT 10,
  base_upgrade_cost INTEGER NOT NULL DEFAULT 100,
  base_upgrade_resource VARCHAR(20) NOT NULL DEFAULT 'scrap' CHECK (base_upgrade_resource IN ('scrap', 'tokens')),
  effect_type VARCHAR(40) NOT NULL,
  effect_per_level JSONB NOT NULL DEFAULT '{}',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- User base state
CREATE TABLE IF NOT EXISTS user_bases (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  level INTEGER NOT NULL DEFAULT 1,
  experience INTEGER NOT NULL DEFAULT 0,
  last_collect_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- User module levels
CREATE TABLE IF NOT EXISTS user_base_modules (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_id INTEGER NOT NULL REFERENCES base_modules(id) ON DELETE CASCADE,
  level INTEGER NOT NULL DEFAULT 0,
  upgrade_started_at TIMESTAMP,
  upgrade_ends_at TIMESTAMP,
  UNIQUE(user_id, module_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_bases_user_id ON user_bases(user_id);
CREATE INDEX IF NOT EXISTS idx_user_base_modules_user_id ON user_base_modules(user_id);
CREATE INDEX IF NOT EXISTS idx_user_base_modules_module_id ON user_base_modules(module_id);

-- Seed base modules
INSERT INTO base_modules (key, name, description, icon, category, unlock_level, max_level, base_upgrade_cost, base_upgrade_resource, effect_type, effect_per_level, sort_order) VALUES
-- Production modules
('hangar', 'Ангар', 'Хранение киперов. Увеличивает количество сохраняемых форм.', '🏗️', 'production', 5, 10, 150, 'scrap', 'keeper_slots', '{"slots_per_level": 1}', 10),
('laboratory', 'Лаборатория', 'Ускоряет прокачку мутаций.', '🔬', 'research', 10, 10, 300, 'scrap', 'mutation_speed', '{"speed_bonus_per_level": 0.1}', 20),
('workshop', 'Мастерская', 'Открывает новые рецепты крафта.', '🔧', 'production', 15, 10, 500, 'scrap', 'craft_recipes', '{"recipes_per_level": 1}', 30),

-- Defense modules
('turret', 'Турель', 'Автоматическая защита базы от врагов.', '🗼', 'defense', 20, 10, 800, 'scrap', 'defense_power', '{"power_per_level": 50}', 40),
('shield_generator', 'Генератор щита', 'Создаёт защитный барьер вокруг базы.', '🛡️', 'defense', 25, 10, 1200, 'tokens', 'shield_power', '{"power_per_level": 100}', 50),

-- Utility modules
('radar', 'Радар', 'Обнаруживает боссов и чёрные дыры в соседних секторах.', '📡', 'utility', 30, 10, 2000, 'tokens', 'detection_range', '{"range_per_level": 1}', 60),
('storage', 'Хранилище', 'Увеличивает лимит ресурсов.', '📦', 'utility', 35, 10, 3000, 'scrap', 'resource_cap', '{"cap_per_level": 1000}', 70),

-- Social modules
('club', 'Клуб', 'Открывает клан-хранилище и клан-ивенты.', '🏛️', 'social', 40, 5, 5000, 'tokens', 'clan_features', '{"features_per_level": 1}', 80)
ON CONFLICT (key) DO NOTHING;

-- Initialize user_bases for all existing users (default level 1)
INSERT INTO user_bases (user_id, level)
SELECT id, 1 FROM users
ON CONFLICT (user_id) DO NOTHING;

COMMENT ON TABLE base_modules IS 'Catalog of base modules with upgrade costs and effects.';
COMMENT ON TABLE user_bases IS 'Per-user base state (level, experience).';
COMMENT ON TABLE user_base_modules IS 'Per-user module levels and upgrade timers.';