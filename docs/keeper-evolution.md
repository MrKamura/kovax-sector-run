# Keeper evolution (visual identity)

Everyone starts as the same **life-form embryo** in Arena3D: an oval head, one eye, and a segmented tail. Look and size evolve from **level**, **mutation skill levels**, and **playstyle**. A stable **`dnaSeed`** (hash of `userId`) biases proportions so two players at the same stage still look different. Cosmetics only — no hidden combat power from appearance.

## Phases

| Phase | Scope | Status |
|-------|--------|--------|
| **1** | Shared `KeeperAppearance` contract; compute from level + skillLevels; put on presence; Phaser tint / scale / aura for local + remotes | done |
| **2** | Lock everyone to base `keeper19`; no ship-select; combat mods equalized | done |
| **3** | Archetype from playstyle metrics (mob/PvP kills + skill uses) | done |
| **4** | Sprite add-ons from accents (shield / spikes / warp / heal / beam / gravity / haste) | done |
| **5** | Arena3D procedural life-form (embryo → apex) + `dnaSeed` | **done** |
| **6** | Constructor panel (`KeeperEvolutionPanel`) + lobby with 3D preview | **done** |
| **7** | Auto-evolution on level up + evolution celebration in LevelUpOverlay | **done** |
| **8** | Developer mode (admin-only evolution constructor) | **done** |

## Level-up evolution (Phase 7)

When a player levels up, `applyPlayerUpdate` recomputes `keeperAppearance` from the new level. If the level crosses a tier threshold (15, 35, 55, 80), `LevelUpOverlay` shows an evolution celebration with:
- 🧬 icon and "Эволюция!" header
- 3D preview of the new form (`KeeperPreview3D`)
- Tier name (Эмбрион / Молодой / Взрослый / Продвинутый / Апекс)
- Hint about size increase

The appearance is automatically synced to the server via `refreshPresenceAppearance` (called in combat handlers on level up).

## Arena3D life-form (`createKeeperMesh.ts`)

| sizeTier | Form |
|----------|------|
| 1 | Embryo: oval head, single eye, long segmented tail that wags harder while moving |
| 2–3 | Thicker body, side fins, stronger glow |
| 4 | Larger body, several tentacles, archetype-colored membrane |
| 5 | Apex silhouette: more tentacles and/or glow; still cosmetic |

`dnaSeed` changes head aspect, tail length/segment count, eye hue, tentacle bias. Accents attach as rings, spikes, haze, fins (same accent enum as Phase 4). Collision still uses capped `collisionScale`. Local combat FX are **Venom-style whip ribbons** (not eye lasers): tap lashes stretch/retract; `continuous_laser` holds multi-tentacles. Body mesh leans via frame `attackLean`.

```ts
computeKeeperAppearance(level, skillLevels, playstyle?, userId?) → {
  sizeTier, scale, collisionScale, tint, glow, archetype, accents[], dnaSeed
}
```

## Phase 4 add-ons (Phaser, when Arena3D is off)

Assets in `public/assets/keepers/addons/` (ADD blend — black background drops out):

| Accent | Texture key | File |
|--------|-------------|------|
| `shield` | `addon_shield_ring` | shield ring |
| `fury` | `addon_rage_spikes` | rage spikes |
| `warp` | `addon_warp_haze` | warp haze |
| `heal` | `addon_heal_aura` | heal aura |
| `beam` | `addon_beam_fins` | beam fins |
| `gravity` | `addon_gravity_rings` | gravity rings |
| `haste` | `addon_haste_trails` | haste trails |

Rendered in `keeperAppearanceVisuals.ts` from `appearance.accents` (max 4). Soft circle aura remains underneath.

## Phase 2–3 (summary)

- Base keeper `keeper19` only (shell swap removed); mods ×1.0.
- Playstyle: tournament kills + `players.playstyle` skill counters → archetype.
- Migration `025_add_player_playstyle.sql`.

## Developer mode (Phase 8)

Admin-only feature for testing and debugging evolution system:

- **Admin flag**: `users.isAdmin` column (boolean, default FALSE)
- **Lobby**: checkbox "Режим разработчика" visible only to admins
- **Evolution constructor**: accessible only when `isAdmin && devMode`
- **Bots management panel**: admin-only lobby/game control for the dev AI bots process
- **In-game buttons 🧬 / 🤖**: visible only when `isAdmin && devMode`
- **State**: `devMode` stored in `uiSlice` (synced between lobby and game)

To make a user admin:
```sql
UPDATE users SET "isAdmin" = TRUE WHERE email = 'admin@example.com';
```

## Non-goals

- Paywalled unique skins
- Hitbox changes from add-ons or DNA
- Full skeletal GLB animation packs
