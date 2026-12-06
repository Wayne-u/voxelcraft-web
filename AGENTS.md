# AGENTS.md

Guidance for AI coding agents working in `voxelcraft-web`.

## Project Overview

- **Stack**: Vanilla ES Modules + Three.js (`^0.174.0`) + Vite (`^6.2.0`), no framework/TypeScript.
- **Entry**: `index.html` → `src/main.js` → `src/Game.js`.
- **Default Quality**: `ultra` (`极致光影`, 24-chunk render distance, 38-step half-res temporal volumetric clouds, Dual-Cascade CSM shadows, SSAO, planar water reflections, volumetric light shafts, bloom).
- **Commands**:
  - `npm run dev` — start Vite dev server (`127.0.0.1:5173`)
  - `npm run build` — production bundle to `dist/`
  - `npm run preview` — preview production build (`127.0.0.1:4173`)

## Architecture Map

- `src/core/`
  - `constants.js` — chunk dimensions (`CHUNK_SIZE = 16`, `CHUNK_HEIGHT = 128`, `WATER_LEVEL = 42`), block/item IDs, crafting/smelting recipes, and world map presets (`bjtu_campus`, `procedural`).
  - `noise.js` — deterministic seeded PRNG (`mulberry32`) and noise utilities.
- `src/Game.js` & `src/game/`
  - `Game.js` — core runtime coordinator (renderer, scenes, world lifecycle, input bindings, save/load, main loop).
  - `game/GraphicsConfig.js` — `GRAPHICS_PRESETS` (`ultra` default, `high`, `balanced`, `fast`), `createDefaultSettings()`, `createSharedUniforms()`, and `syncShaderSettingsUniforms()`.
  - `game/ChunkStreamManager.js` — 2-tier disjoint chunk streaming (inner full-detail chunks + outer 3×3 Super-Region Far-LODs), Web Worker geometry mounting, teleport LOD handoff, and planar reflection culling hooks.
  - `game/BlockInteraction.js` — selection highlight, survival mining & crack overlay, block break/place, TNT/crafting/furnace interaction, and smelting updates.
  - `game/ChatCommands.js` — slash command dispatcher (`/time`, `/weather`, `/gamemode`, `/tp`, `/landmarks`, `/mobs`, `/give`, `/setblock`, `/seed`).
- `src/world/` — chunk data & procedural terrain (`World.js`), Web Worker meshing (`ChunkMesher.js`, `ChunkMesherCore.js`, `ChunkWorker.js`, `ChunkWorkerPool.js`), far LOD (`FarLodBuilder.js`), and BJTU campus generator (`src/world/bjtu/BjtuCampusGenerator.js`, `bjtuData.js`).
- `src/graphics/`
  - `RenderPipeline.js` — multi-pass HDR pipeline (Dual-Cascade CSM shadows, frustum-culled planar water reflections, opaque scene, half-res Early-Z temporal volumetric clouds, SSAO/contact shadows, 3D volumetric light shafts, bloom, and ACES Fitted composite).
  - `post/PostMaterials.js` — fullscreen post-processing `ShaderMaterial` factories (cloud temporal resolve, depth copy + cloud composite, SSAO, bilateral blur, volumetric light, bloom extract/blur, ACES Fitted final composite).
  - `Shaders.js` — barrel re-export for `shaders/`:
    - `shaders/common.js` — shared GLSL3 helpers, atmospheric sky model, Dual-CSM shadows, cloud shadows, and 3D voxel DDA point-light shadows.
    - `shaders/terrainShader.js` — HD Texture2DArray PBR terrain/cutout/glass, entity, and shadow-depth materials.
    - `shaders/waterShader.js` — analytical 6-octave wind-gust lake waves, turbid freshwater optics, planar reflection, GGX glints, and 16 interactive ripples.
    - `shaders/cloudShader.js` — RDR2 2-volume volumetric cloud raymarcher (half-res main pass + lightweight reflection pass) and analytical sky/sun/moon/Milky Way dome.
  - `CloudTextures.js` — precomputed tileable `64³` `shape3D` + `32³` `detail3D` `Data3DTexture`s and `256²` integer-periodic weather/cirrus map.
  - `SkyAndWeather.js` — zero-GC day/night lighting, celestial vectors, sky dome, and rain particles.
  - `PointLightShadowManager.js` — `64×48×64` 3D voxel occupancy `Data3DTexture` and nearest 8 shadowed dynamic point lights.
  - `TextureAtlas.js` & `atlas/` — HD `64×64` PBR `DataArrayTexture` generator (`atlasNoise.js`, `registerNatureTiles.js`, `registerCraftAndDecoTiles.js`, `registerCampusTiles.js`, `itemIcons.js`).
- `src/entities/` — player controller, physics & viewmodel (`Player.js`), mobs (`MobManager.js`), particles & drops (`ParticleAndDropManager.js`).
- `src/ui/UIManager.js` & `src/style.css` — HUD, start menu, settings, inventory/crafting/furnace UI, and Static 3D Viewer controls.
- `src/storage/WorldStorage.js` — IndexedDB persistence for per-map saves and static viewer configs.
- `src/audio/SoundEngine.js` — Web Audio procedural sound effects.
- `src/tools/` — static 3D region viewer & PNG/OBJ exporter (`Static3DViewer.js`, `Region3DExporter.js`).

## Working Conventions

- Keep shader uniform names synchronized across `src/game/GraphicsConfig.js`, `src/graphics/RenderPipeline.js`, `src/graphics/post/PostMaterials.js`, and `src/graphics/shaders/*`.
- Keep worker-safe code in `ChunkMesherCore.js` / `ChunkWorker.js` free of DOM or `window` references.
- Preserve greedy-meshed water surface planarity in `waterShader.js` vertex shader (drive wave motion per-pixel) to avoid T-junction cracks along chunk boundaries.
- Dispose GPU geometries/materials and call `pointLights.reset()` / `chunkStream.clearAll()` whenever switching or reinitializing worlds.
- Always run `npm run build` after changes to verify module bundling succeeds without errors.
