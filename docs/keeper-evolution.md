# Keeper evolution (visual identity)

Everyone starts as the same sealed **cosmic cell**. Later stages unfold that one organism — ribbons, a crystal crown, a spindle, a cracked relic, then a rift. They are not Earth animals. Lobby preview uses the same mesh + arena camera tilt. Look and size evolve from **level**, **mutation skill levels**, and **playstyle**. A stable **`dnaSeed`** (hash of `userId`) biases proportions so two players at the same stage still look different. Cosmetics only — no hidden combat power from appearance.

## Phases

| Phase | Scope | Status |
|-------|--------|--------|
| **1** | Shared `KeeperAppearance` contract; compute from level + skillLevels; put on presence; Phaser tint / scale / aura for local + remotes | done |
| **2** | Lock everyone to base `keeper19`; no ship-select; combat mods equalized | done |
| **3** | Archetype from playstyle metrics (mob/PvP kills + skill uses) | done |
| **4** | Sprite add-ons from accents (shield / spikes / warp / heal / beam / gravity / haste) | done |
| **5** | Arena3D procedural life-form (embryo → apex) + `dnaSeed` | **done** |
| **6** | Constructor panel (`KeeperEvolutionPanel`) + lobby with 3D preview (same `createKeeperMesh` + DB/API appearance as Arena3D; preview camera is top-down tilt) | **done** |
| **7** | Auto-evolution on level up + evolution celebration in LevelUpOverlay | **done** |
| **8** | Developer mode (admin-only evolution constructor) | **done** |

## Level-up evolution (Phase 7)

When a player levels up, `applyPlayerUpdate` recomputes `keeperAppearance` from the new level. If the level crosses a tier threshold (3, 9, 20, 40, **100**), `LevelUpOverlay` shows an evolution celebration with:
- 🧬 icon and "Эволюция!" (or ✺ **"Разлом!"** at level 100)
- 3D preview of the new form (`KeeperPreview3D`)
- Form name (Циста / Росток / Венец / Веретено / Реликт / **Разлом**)
- Hint about size increase / the ruptured core

The appearance is automatically synced to the server via `refreshPresenceAppearance` (called in combat handlers on level up).

## Arena3D life-form (`createKeeperMesh.ts`)

| sizeTier | Level | Form |
|----------|-------|------|
| 1 | 1–2 | **Cosmic cell** — sealed membrane, glowing core, six buds, one eye (`public/assets/keepers/cosmic_cell.glb` from `scripts/blender_generate_cosmic_cell.py`; `prepareCystGltf` keeps shell Physical/transmission — not Lambert; procedural fallback in `createKeeperMesh`) |
| 2 | 3–8 | **Sprout** — the cell cracks: forward crystal, two membrane ribbons |
| 3 | 9–19 | **Crown** — buds open into a radial crystal crown |
| 4 | 20–39 | **Spindle** — the crown stretches into a ribbed hull with a prow |
| 5 | 40–99 | **Relic** — the same spindle, cracked, with a second crystal and hooks |
| **6** | **100** | **Rift** — the relic splits: two crystals, a void aperture, orbiting shards |

The same nucleus is visible at every stage. Archetype still adds fangs, sail, plates, orbs, or spikes. Color comes from the archetype tint, not a photo wrap.

At max level (`KEEPER_MONSTER_LEVEL` = 100) the keeper **ruptures** into the rift (`createMonsterKeeperMesh`): larger visual scale, stronger glow. Hitbox stays capped (`collisionScale ≤ 1.25`). Stale DB appearances are recomputed on WS connect / `/api/player` when `sizeTier` lags the level.

`dnaSeed` changes head aspect, tail length/segment count, eye hue, tentacle bias. Skill accents are crystals and short ribbons (shield gems, gravity shards, fury embers, warp rings, heal gems, a beam lance, haste trails). Collision still uses capped `collisionScale`. Local combat FX are **Venom-style whip ribbons** plus a cast aura while a skill is active (shield shell, haste streaks, heal motes, fury embers, warp rings, beam core). Gravity pits are a vortex. Body mesh leans via frame `attackLean`.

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
