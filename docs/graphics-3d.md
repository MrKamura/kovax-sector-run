# Arena 3D (Three.js hybrid)

Top-down tilted Three.js view with **volumetric meshes**. **Keepers = one unfolding organism** (`createKeeperMesh.ts` + `KeeperAppearance.dnaSeed`: cyst → sprout → crown → spindle → relic → rift); **local attacks = Venom-style multi-tentacle whips** (`FrameWhip`, brighter membrane tubes; tap = stretch→hit→retract, `continuous_laser` = held tentacles); **skill casts** (`skillAuraMesh.ts`: shield shell, haste streaks, heal motes, fury embers, warp rings, beam core; gravity pits are a vortex); **enemies = procedural space hostiles** (`createEnemyMesh.ts`: bell, spore ring, hex pod, saucer, swept fighter, hoop drone, crystal star, delta skimmer — readable from above, no biped limbs, no shared haze); **asteroids = tevy GLB + procedural rocks**; **black holes / pickups = procedural**; **safe zone = simple sphere bubble**. Phaser remains the transitional **simulation** backend. React HUD is unchanged.

## Enable

Always on. `isArena3DEnabled()` returns true. There is no 2D Phaser view and no sprite/PNG arena assets. Phaser still runs invisible for physics and input.

## Architecture

```
SpaceArena.tsx
  ├── Arena3DView          ← live visuals (when flag on)
  └── Phaser.Game          ← sim + input; canvas opacity 0, camera hidden
        └── publishArenaFrame(ArenaFrameState) each update
```

| Module | Role |
|--------|------|
| `Arena3D/coords.ts` | Phaser `(x,y)` → Three `(x, 0, z=y)` |
| `Arena3D/ArenaFrameState.ts` | Engine-agnostic frame snapshot (`beams`, `whips`, billboards, …) |
| `Arena3D/buildArenaFrame.ts` | Phaser maps/groups → frame (view-streamed); merges local `whips` from combat |
| `Arena3D/viewBounds.ts` | Camera AABB for streaming / cull |
| `Arena3D/Arena3DView.ts` | Scene, tilt camera, pools, rAF; curved whip tubes; HTML overlay for names/HP/HUD labels; `getRenderStats()` for FPS · Δ triangles |
| `PhaserArena/localCombatFire.ts` | Tap whip lash + continuous tentacle hit scans; publishes `FrameWhip` control points |
| `PhaserArena/monsterDefs.ts` | Enemy display names / idle anim keys (shared by Phaser + Arena3D HUD) |
| `Arena3D/EntityMesh3D.ts` | Kind-specific 3D meshes + 2D texture maps |
| `Arena3D/createAsteroidGeometry.ts` | Procedural cratered rock fallback |
| `Arena3D/createBlackHoleMesh.ts` | Procedural warp/same black holes + spin tick |
| `Arena3D/createPickupMesh.ts` | Procedural energy (scrap) bolts + gold token stars |
| `Arena3D/createSafeZoneMesh.ts` | Simple spherical safe-zone bubble (volume + soft shell) |
| `Arena3D/createKeeperMesh.ts` | Procedural keeper life-form (embryo tail → apex tentacles; DNA seed) |
| `Arena3D/createEnemyMesh.ts` | Procedural space enemies (floaters, suits, craft) |
| `public/assets/mobs/glb/` | Legacy Quaternius GLBs (unused by live enemies) |
| `server/game/shared/enemyRoster.ts` | Texture keys, space RU names, per-grade spawn pools |
| `Arena3D/modelCache.ts` | Asteroid GLTF cache + procedural enemy templates |
| `Arena3D/BillboardSprite.ts` | Legacy flat planes (unused by view) |
| `Arena3D/physics2d.ts` | Circle integrate / resolve (post-Arcade) |
| `Arena3D/simWorld.ts` | Phaser-free sim scaffold (`ArenaSimWorld`) |

## Coordinate convention

- Play plane = Three **XZ**, Y up.
- `phaserX → three.x`, `phaserY → three.z`.
- Horizontal planes use `rotation.x = +π/2` (not −π/2) so local Y maps to **+Z** and matches Phaser Y.
- Camera: high mild-tilt follow; focus clamped to **live sector** `mapWidth`×`mapHeight` (from frame; sectors are 2× base = 4400×3200).
- Play-bounds outline scales with sector size (was stuck at base 2200×1600 and looked “off-map”).
- Floor is a **streaming pad** (~3200×2800) re-centered under the camera each frame (+ underlay), not the full sector.

## Migration phases

| Phase | Status |
|-------|--------|
| 0 Foundation (view, starfield, flag) | done |
| 1 Local player billboard + follow-cam | done (via frame state) |
| 2 World entities + beams/rings | done |
| 3 `ArenaFrameState` bridge; Phaser display muted | done |
| 4 Retire Phaser from **visual** live path | **done** (milestone) — Three-only visuals; Phaser Canvas sim/input; `physics2d` + `ArenaSimWorld` ready for Arcade cutover (follow-up: drive movement/collisions from sim only, then drop `phaser` dep) |

## Performance knobs (Arena3D)

| Knob | Value | Why |
|------|--------|-----|
| `setPixelRatio` | **1** | Retina fill-rate was still the top GPU cost |
| MSAA / fog | **off** | Soft look from emissives; fog = full-screen blend |
| Lights | hemi + ambient + **1** key | Fewer lights × Lambert on GLB clones |
| Enemy mesh | procedural only (8 space shapes) | Fantasy biped GLBs retired |
| Monster preload | grade-1 procedural templates | Instant; no GLB shader compile |
| View streaming | `viewBounds.ts` AABB around focus (~1000×820 + margin) | Off-screen entities never enter `buildArenaFrame` / Three |
| Floor / stars | dark pad follows cam; **world-locked** stars, constellations, faint nebulae rebuild per cell | Sky changes as you fly; no repeating backdrop texture |
| Entity pool | **by billboard id**; hide when off-view | Avoid remount thrash at stream edges |
| Anim ticks | nested FX every **2** frames; root bob every frame | Nested-only skip — alt-frame root spin caused asteroid jitter |
| Asteroids | Lambert + slow tumble; hitbox **0.05×** blank pad (circle applied **after** `refreshBody`) | `refreshBody` was wiping `setCircle` → full-pad wall; count ~64/sector |
| HTML HUD | every **2** frames + dirty checks + view cull | DOM layout thrash |
| Phaser (when 3D on) | invisible sprites, no enemy anim/HP/name draw | Sim bodies only; Three owns visuals |

## Non-goals (for now)

- External glTF keeper skins (procedural life-form via `KeeperAppearance` + `dnaSeed`)
- React Three Fiber
- nativeX / `SpaceArenaHost`
- Heavy postprocessing / skeletal animation (idle bob + accent spin only)
