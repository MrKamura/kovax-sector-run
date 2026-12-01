# Keeper evolution (visual identity)

Everyone starts as the same base keeper. Look and size evolve from **level**, **mutation skill levels**, and **playstyle** — cosmetics only (no hidden combat power from appearance).

## Phases

| Phase | Scope | Status |
|-------|--------|--------|
| **1** | Shared `KeeperAppearance` contract; compute from level + skillLevels; put on presence; Phaser tint / scale / aura for local + remotes | done |
| **2** | Lock everyone to base `keeper19`; no ship-select; combat mods equalized | done |
| **3** | Archetype from playstyle metrics (mob/PvP kills + skill uses) | done |
| **4** | Sprite add-ons from accents (shield / spikes / warp / heal / beam / gravity / haste) | **done** |

## Phase 4 add-ons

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

Rendered in `keeperAppearanceVisuals.ts` from `appearance.accents` (max 4). Soft circle aura remains underneath. Collision still uses `collisionScale` only (add-ons are cosmetic).

## Phase 2–3 (summary)

- Base keeper `keeper19` only (shell swap removed); mods ×1.0.
- Playstyle: tournament kills + `players.playstyle` skill counters → archetype.
- Migration `025_add_player_playstyle.sql`.

## Contract

```ts
computeKeeperAppearance(level, skillLevels, playstyle?) → {
  sizeTier, scale, collisionScale, tint, glow, archetype, accents[]
}
```

## Non-goals

- Paywalled unique skins
- Hitbox changes from add-ons
- Full animated atlas per archetype (future polish)
