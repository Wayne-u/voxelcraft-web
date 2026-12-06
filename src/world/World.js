import {
  CHUNK_SIZE, CHUNK_HEIGHT, WATER_LEVEL, BLOCK, BLOCK_DEFS, BIOMES,
  isBlockTransparent, getBlockLight
} from '../core/constants.js';
import { Noise, hash2D, hashString } from '../core/noise.js';
import { BjtuCampusGenerator } from './bjtu/BjtuCampusGenerator.js';

const EMISSIVE_LUT = new Uint8Array(256);
const TRANSPARENT_LUT = new Uint8Array(256);
const LEAF_OR_WATER_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  EMISSIVE_LUT[i] = getBlockLight(i);
  TRANSPARENT_LUT[i] = isBlockTransparent(i) ? 1 : 0;
  LEAF_OR_WATER_LUT[i] = (
    i === BLOCK.OAK_LEAVES ||
    i === BLOCK.BIRCH_LEAVES || i === BLOCK.SPRUCE_LEAVES
  ) ? 1 : 0;
}

const LIGHT_DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

export function blockIndex(lx, y, lz) {
  return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
}

export class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.key = chunkKey(cx, cz);
    this.blocks = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    // Upper 4 bits = skyLight (0..15), Lower 4 bits = blockLight (0..15)
    this.light = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    this.biomes = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    this.heightMap = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    this.generated = false;
    this.lit = false;
    this.dirty = true;
    this.solidMesh = null;
    this.cutoutMesh = null;
    this.waterMesh = null;
    this.glassMesh = null;
  }

  getBlock(lx, y, lz) {
    if (y < 0 || y >= CHUNK_HEIGHT) return BLOCK.AIR;
    return this.blocks[blockIndex(lx, y, lz)];
  }

  setBlock(lx, y, lz, id) {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    this.blocks[blockIndex(lx, y, lz)] = id;
    this.dirty = true;
  }

  getSkyLight(lx, y, lz) {
    if (y < 0) return 0;
    if (y >= CHUNK_HEIGHT) return 15;
    return (this.light[blockIndex(lx, y, lz)] >> 4) & 0x0f;
  }

  setSkyLight(lx, y, lz, val) {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const idx = blockIndex(lx, y, lz);
    this.light[idx] = (this.light[idx] & 0x0f) | ((val & 0x0f) << 4);
  }

  getBlockLight(lx, y, lz) {
    if (y < 0 || y >= CHUNK_HEIGHT) return 0;
    return this.light[blockIndex(lx, y, lz)] & 0x0f;
  }

  setBlockLight(lx, y, lz, val) {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const idx = blockIndex(lx, y, lz);
    this.light[idx] = (this.light[idx] & 0xf0) | (val & 0x0f);
  }

  getBiome(lx, lz) {
    return this.biomes[lz * CHUNK_SIZE + lx];
  }
}

const BIOME_LIST = [
  BIOMES.PLAINS,
  BIOMES.FOREST,
  BIOMES.BIRCH_FOREST,
  BIOMES.DESERT,
  BIOMES.SNOW_TAIGA,
  BIOMES.MOUNTAINS,
  BIOMES.OCEAN,
];

export class World {
  constructor(seedInput = 'VoxelCraft2026', options = {}) {
    this.seedString = String(seedInput);
    this.seed = typeof seedInput === 'number' ? seedInput : hashString(this.seedString);
    this.mapId = options.mapId || 'procedural';
    this.campusGen = this.mapId === 'bjtu_campus' ? new BjtuCampusGenerator(this.seed) : null;
    this.noiseElev = new Noise(this.seed ^ 0x1a2b3c4d);
    this.noiseDetail = new Noise(this.seed ^ 0x5e6f7a8b);
    this.noiseTemp = new Noise(this.seed ^ 0x9c0d1e2f);
    this.noiseMoist = new Noise(this.seed ^ 0x3b4c5d6e);
    this.noiseCave = new Noise(this.seed ^ 0x7f8e9d0c);
    this.noiseRiver = new Noise(this.seed ^ 0x2468ace0);

    this.chunks = new Map();
    // Modified blocks persisted across sessions: "x,y,z" -> blockId
    this.modifiedBlocks = new Map();
    this.dirtyChunks = new Set();
  }

  getChunk(cx, cz) {
    return this.chunks.get(chunkKey(cx, cz)) || null;
  }

  getOrCreateChunk(cx, cz) {
    const key = chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = new Chunk(cx, cz);
      this.chunks.set(key, chunk);
      this.generateChunk(chunk);
    }
    return chunk;
  }

  installWorkerChunk(cx, cz, blocks, light, biomes, heightMap) {
    const key = chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = new Chunk(cx, cz);
      this.chunks.set(key, chunk);
    }
    chunk.blocks = blocks;
    chunk.light = light;
    chunk.biomes = biomes;
    chunk.heightMap = heightMap;
    chunk.generated = true;
    chunk.lit = true;
    chunk.dirty = false;
    return chunk;
  }

  // O(1) fast surface lookup for minimap (avoids vertical 128-block scans!)
  getFastTopInfo(wx, wz) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return null;
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const sy = chunk.heightMap[lz * CHUNK_SIZE + lx];
    if (sy < WATER_LEVEL) {
      return { y: WATER_LEVEL, block: chunk.getBlock(lx, WATER_LEVEL, lz) || BLOCK.WATER };
    }
    return { y: sy, block: chunk.getBlock(lx, sy, lz) };
  }

  getDefaultSpawnHint() {
    if (this.campusGen) return this.campusGen.getDefaultSpawn();
    return { x: 0.5, y: WATER_LEVEL + 10, z: 0.5, yaw: null, pitch: -0.14 };
  }

  getPreviewOrbitCenter() {
    if (this.campusGen) return this.campusGen.getPreviewOrbitCenter();
    return null;
  }

  getZoneLabelAt(wx, wz) {
    if (this.campusGen) return this.campusGen.getZoneLabelAt(wx, wz);
    return null;
  }

  getLandmarks() {
    if (this.campusGen) return this.campusGen.getLandmarks();
    return [];
  }

  sampleFarLodCell(wx, wz) {
    if (this.campusGen) return this.campusGen.sampleFarLodCell(wx, wz);
    return null;
  }

  getBiomeAt(wx, wz) {
    if (this.campusGen) return this.campusGen.getBiomeAt(wx, wz);
    // Keep spawn area scenic (lush lake valley with mountains nearby)
    const distFromSpawn = Math.hypot(wx, wz);
    const temp = this.noiseTemp.fbm2D(wx * 0.0022, wz * 0.0022, 3);
    const moist = this.noiseMoist.fbm2D(wx * 0.0022 + 100, wz * 0.0022 - 50, 3);
    const continental = this.noiseElev.fbm2D(wx * 0.0032 - 31, wz * 0.0032 + 17, 3);

    if (distFromSpawn < 55) {
      return moist > 0.05 ? BIOMES.FOREST : BIOMES.PLAINS;
    }

    if (continental < -0.26) return BIOMES.OCEAN;
    if (continental > 0.30) return BIOMES.MOUNTAINS;
    if (temp > 0.25 && moist < -0.05) return BIOMES.DESERT;
    if (temp < -0.24) return BIOMES.SNOW_TAIGA;
    if (moist > 0.20) return BIOMES.FOREST;
    if (moist > 0.02) return BIOMES.BIRCH_FOREST;
    return BIOMES.PLAINS;
  }

  getBiomeById(id) {
    return BIOME_LIST[id] || BIOMES.PLAINS;
  }

  computeTerrainHeight(wx, wz, biome) {
    if (this.campusGen) return this.campusGen.computeTerrainHeight(wx, wz);
    const cont = this.noiseElev.fbm2D(wx * 0.0038, wz * 0.0038, 4);
    const detail = this.noiseDetail.fbm2D(wx * 0.018, wz * 0.018, 3);
    const ridge = this.noiseElev.ridged2D(wx * 0.009 + 40, wz * 0.009 - 40, 3);

    // Winding scenic rivers & lakes
    const riverVal = Math.abs(this.noiseRiver.fbm2D(wx * 0.0055, wz * 0.0055, 3));
    let riverCarve = 0;
    if (riverVal < 0.095) {
      const t = 1.0 - riverVal / 0.095;
      riverCarve = t * t * 14.0;
    }

    // Scenic spawn lake right in front of spawn (+Z/+X) so reflections & caustics shine immediately
    const lakeDist = Math.hypot(wx - 22, wz - 18);
    let spawnLakeCarve = 0;
    if (lakeDist < 26) {
      const t = Math.max(0, 1 - lakeDist / 26);
      spawnLakeCarve = t * t * 11.5;
    }

    let baseH = 48 + cont * 18 + detail * 5;
    if (biome === BIOMES.OCEAN) {
      baseH = 33 + cont * 12 + detail * 3;
    } else if (biome === BIOMES.MOUNTAINS) {
      baseH = 54 + ridge * 38 + detail * 6;
    } else if (biome === BIOMES.DESERT) {
      baseH = 46 + cont * 9 + detail * 4;
    } else if (biome === BIOMES.SNOW_TAIGA) {
      baseH = 50 + cont * 16 + ridge * 10 + detail * 4;
    } else if (biome === BIOMES.PLAINS) {
      baseH = 46 + cont * 9 + detail * 3.2;
    } else {
      baseH = 48 + cont * 13 + detail * 4.5;
    }

    // Gently flatten immediate spawn hill at (0, 0) so player spawns overlooking the lake
    const spawnHill = Math.hypot(wx, wz);
    if (spawnHill < 14) {
      const t = 1 - spawnHill / 14;
      baseH = baseH * (1 - t * 0.6) + 49 * (t * 0.6);
    }

    const h = Math.floor(baseH - riverCarve - spawnLakeCarve);
    return Math.max(6, Math.min(CHUNK_HEIGHT - 16, h));
  }

  generateChunk(chunk) {
    if (this.campusGen) {
      this.campusGen.generateChunk(chunk, this.modifiedBlocks);
      chunk.generated = true;
      this.computeChunkLighting(chunk);
      return;
    }
    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;

    // 1. Base terrain, water, caves, ores
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const biome = this.getBiomeAt(wx, wz);
        chunk.biomes[lz * CHUNK_SIZE + lx] = biome.id;

        const surfH = this.computeTerrainHeight(wx, wz, biome);
        chunk.heightMap[lz * CHUNK_SIZE + lx] = surfH;

        const isBeach = surfH <= WATER_LEVEL + 2 && surfH >= WATER_LEVEL - 2;
        const isUnderwater = surfH < WATER_LEVEL;

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let id = BLOCK.AIR;

          if (y === 0) {
            id = BLOCK.BEDROCK;
          } else if (y === 1 && hash2D(wx * 3 + y, wz * 7, this.seed) > 0.5) {
            id = BLOCK.BEDROCK;
          } else if (y <= surfH) {
            if (y === surfH) {
              if (biome === BIOMES.DESERT || isBeach) {
                id = BLOCK.SAND;
              } else if (isUnderwater) {
                id = (surfH < WATER_LEVEL - 4 && hash2D(wx, wz, this.seed + 19) > 0.55) ? BLOCK.GRAVEL : BLOCK.SAND;
              } else if (biome === BIOMES.SNOW_TAIGA) {
                id = BLOCK.SNOW_GRASS;
              } else if (biome === BIOMES.MOUNTAINS && surfH > 72) {
                id = surfH > 80 ? BLOCK.SNOW_BLOCK : BLOCK.STONE;
              } else {
                id = BLOCK.GRASS;
              }
            } else if (y >= surfH - 3) {
              if (biome === BIOMES.DESERT) {
                id = y === surfH - 3 ? BLOCK.SANDSTONE : BLOCK.SAND;
              } else if (isBeach || isUnderwater) {
                id = y === surfH - 3 ? BLOCK.CLAY : BLOCK.SAND;
              } else if (biome === BIOMES.MOUNTAINS && surfH > 72) {
                id = BLOCK.STONE;
              } else {
                id = BLOCK.DIRT;
              }
            } else {
              id = BLOCK.STONE;
              // Ore veins by depth
              const oreN = this.noiseCave.noise3D(wx * 0.14 + 50, y * 0.14, wz * 0.14 - 50);
              if (oreN > 0.54) {
                if (y < 16 && oreN > 0.67) id = BLOCK.DIAMOND_ORE;
                else if (y < 22 && oreN > 0.64) id = BLOCK.REDSTONE_ORE;
                else if (y < 28 && biome === BIOMES.MOUNTAINS && oreN > 0.66) id = BLOCK.EMERALD_ORE;
                else if (y < 30 && oreN > 0.62) id = BLOCK.GOLD_ORE;
                else if (y < 52 && oreN > 0.58) id = BLOCK.IRON_ORE;
                else if (y < 70) id = BLOCK.COAL_ORE;
              }
            }

            // 3D Caves carving (avoid breaking water bottom directly so lakes stay clean)
            if (y > 2 && y < surfH - 2 && !(isUnderwater && y > surfH - 5)) {
              const c1 = this.noiseCave.noise3D(wx * 0.048, y * 0.065, wz * 0.048);
              const c2 = this.noiseDetail.noise3D(wx * 0.048 + 120, y * 0.065, wz * 0.048 - 80);
              if (Math.abs(c1) < 0.09 && Math.abs(c2) < 0.13) {
                id = y <= 7 ? BLOCK.LAVA : BLOCK.AIR;
              }
            }
          } else if (y <= WATER_LEVEL) {
            if (biome === BIOMES.SNOW_TAIGA && y === WATER_LEVEL) {
              id = BLOCK.ICE;
            } else {
              id = BLOCK.WATER;
            }
          }

          chunk.blocks[blockIndex(lx, y, lz)] = id;
        }
      }
    }

    // 2. Surface flora & trees (confined safely within chunk margins lx,lz in [2..13])
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      const wz = baseZ + lz;
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = baseX + lx;
        const surfH = chunk.heightMap[lz * CHUNK_SIZE + lx];
        if (surfH <= WATER_LEVEL + 1 || surfH >= CHUNK_HEIGHT - 12) continue;

        const topBlock = chunk.getBlock(lx, surfH, lz);
        const biomeId = chunk.getBiome(lx, lz);
        const r = hash2D(wx, wz, this.seed + 777);

        // Keep exact spawn point clear
        if (Math.abs(wx) < 3 && Math.abs(wz) < 3) continue;

        if (biomeId === BIOMES.DESERT.id && topBlock === BLOCK.SAND) {
          if (r < 0.008) {
            const h = 2 + Math.floor(hash2D(wx, wz, this.seed + 91) * 3);
            for (let i = 1; i <= h; i++) chunk.setBlock(lx, surfH + i, lz, BLOCK.CACTUS);
          }
          continue;
        }

        if (topBlock !== BLOCK.GRASS && topBlock !== BLOCK.SNOW_GRASS) continue;

        // Trees
        let treeChance = 0.004;
        if (biomeId === BIOMES.FOREST.id) treeChance = 0.022;
        else if (biomeId === BIOMES.BIRCH_FOREST.id) treeChance = 0.020;
        else if (biomeId === BIOMES.SNOW_TAIGA.id) treeChance = 0.018;
        else if (biomeId === BIOMES.MOUNTAINS.id) treeChance = 0.009;

        if (r < treeChance) {
          const type =
            biomeId === BIOMES.BIRCH_FOREST.id ? 'birch' :
            biomeId === BIOMES.SNOW_TAIGA.id ? 'spruce' :
            (biomeId === BIOMES.FOREST.id && hash2D(wx, wz, this.seed + 33) < 0.25 ? 'birch' : 'oak');
          this.placeTreeInChunk(chunk, lx, surfH + 1, lz, type, wx, wz);
        } else if (topBlock === BLOCK.GRASS) {
          // Flowers, tall grass, occasional pumpkins
          if (r > 0.996) {
            chunk.setBlock(lx, surfH + 1, lz, BLOCK.PUMPKIN);
          } else if (r > 0.978) {
            const fr = hash2D(wx + 5, wz - 3, this.seed + 404);
            const flower = fr < 0.4 ? BLOCK.FLOWER_RED : fr < 0.8 ? BLOCK.FLOWER_YELLOW : BLOCK.FLOWER_BLUE;
            chunk.setBlock(lx, surfH + 1, lz, flower);
          } else if (r > 0.87) {
            chunk.setBlock(lx, surfH + 1, lz, BLOCK.TALL_GRASS);
          }
        }
      }
    }

    // 3. Scenic spawn lantern pavilion / starter landmark near (6, surfH, 6)
    if (chunk.cx === 0 && chunk.cz === 0) {
      const sx = 6, sz = 6;
      const sh = chunk.heightMap[sz * CHUNK_SIZE + sx];
      if (sh > WATER_LEVEL) {
        // Small stone brick campfire/lantern pier marker with glowstone & torch
        chunk.setBlock(sx, sh + 1, sz, BLOCK.STONE_BRICKS);
        chunk.setBlock(sx, sh + 2, sz, BLOCK.OAK_LOG);
        chunk.setBlock(sx, sh + 3, sz, BLOCK.GLOWSTONE);
        chunk.setBlock(sx + 1, sh + 1, sz, BLOCK.CRAFTING_TABLE);
        chunk.setBlock(sx - 1, sh + 1, sz, BLOCK.FURNACE);
      }
    }

    // 4. Apply any player-saved modified blocks belonging to this chunk
    for (const [k, bid] of this.modifiedBlocks) {
      const [mx, my, mz] = k.split(',').map(Number);
      if (Math.floor(mx / CHUNK_SIZE) === chunk.cx && Math.floor(mz / CHUNK_SIZE) === chunk.cz) {
        const lx = ((mx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const lz = ((mz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        chunk.blocks[blockIndex(lx, my, lz)] = bid;
      }
    }

    chunk.generated = true;
    this.computeChunkLighting(chunk);
  }

  placeTreeInChunk(chunk, lx, baseY, lz, type, wx, wz) {
    const h = type === 'spruce'
      ? 6 + Math.floor(hash2D(wx, wz, this.seed + 11) * 4)
      : 4 + Math.floor(hash2D(wx, wz, this.seed + 12) * 3);

    const logBlock = type === 'birch' ? BLOCK.BIRCH_LOG : type === 'spruce' ? BLOCK.SPRUCE_LOG : BLOCK.OAK_LOG;
    const leafBlock = type === 'birch' ? BLOCK.BIRCH_LEAVES : type === 'spruce' ? BLOCK.SPRUCE_LEAVES : BLOCK.OAK_LEAVES;

    for (let y = 0; y < h; y++) {
      chunk.setBlock(lx, baseY + y, lz, logBlock);
    }

    const tryLeaf = (dx, dy, dz) => {
      const tx = lx + dx, tz = lz + dz, ty = baseY + dy;
      if (tx >= 0 && tx < CHUNK_SIZE && tz >= 0 && tz < CHUNK_SIZE && ty < CHUNK_HEIGHT) {
        if (chunk.getBlock(tx, ty, tz) === BLOCK.AIR) {
          chunk.setBlock(tx, ty, tz, leafBlock);
        }
      }
    };

    if (type === 'spruce') {
      // Natural tiered alpine pine silhouette (alternating star skirts + pointed spire)
      for (let dy = 2; dy <= h + 2; dy++) {
        let rad = 0;
        if (dy === h + 2) rad = 0;
        else if (dy === h + 1) rad = 1;
        else if (dy === h) rad = 0;
        else if (dy >= h - 2) rad = 1;
        else if (dy === 3 || dy === 2) rad = 2;
        else rad = (dy % 2 === 0) ? 2 : 1;

        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            if (rad > 0 && Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
            if (dy === h + 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
            tryLeaf(dx, dy, dz);
          }
        }
      }
    } else {
      // Rounded organic broadleaf crown (irregular drooping lower tufts + soft domed cap)
      for (let dy = h - 2; dy <= h + 1; dy++) {
        const rad = dy >= h ? 1 : 2;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            const manh = Math.abs(dx) + Math.abs(dz);
            // Round off top cap into a natural dome (plus-shape + random corner)
            if (dy === h + 1 && manh > 1) continue;
            // Round off lower canopy corners so trees never look like rectangular slabs
            if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
            if (rad === 2 && manh === 3 && hash2D(wx + dx, wz + dz, dy + 17) > 0.62) continue;
            if (dy === h && Math.abs(dx) === 1 && Math.abs(dz) === 1 && hash2D(wx + dx, wz + dz, dy + 9) > 0.55) continue;
            tryLeaf(dx, dy, dz);
          }
        }
      }
      // Occasional asymmetric lower hanging foliage sprigs to break up flat canopy bottoms
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
        if (hash2D(wx + dx * 3, wz + dz * 5, this.seed + 511) < 0.34) {
          tryLeaf(dx, h - 3, dz);
        }
      }
    }
  }

  // Fast dual-channel lighting per chunk (SkyLight vertical drop + lateral BFS, BlockLight BFS)
  computeChunkLighting(chunk) {
    chunk.light.fill(0);
    const skyQueue = [];
    const blockQueue = [];

    // 1. Direct sunlight column propagation + seed emissive block lights
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        let sky = 15;
        for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
          const id = chunk.blocks[blockIndex(lx, y, lz)];
          const emit = getBlockLight(id);
          if (emit > 0) {
            chunk.setBlockLight(lx, y, lz, emit);
            blockQueue.push(lx, y, lz, emit);
          }

          if (id === BLOCK.AIR || BLOCK_DEFS[id]?.renderType === 'cross' || id === BLOCK.TORCH || id === BLOCK.GLASS) {
            chunk.setSkyLight(lx, y, lz, sky);
            if (sky > 1) skyQueue.push(lx, y, lz, sky);
          } else if (id === BLOCK.WATER) {
            // Natural aquatic sky attenuation (1 level/block): sunlit shallow-mid lakebeds stay bright, deep water darkens naturally!
            sky = Math.max(0, sky - 1);
            chunk.setSkyLight(lx, y, lz, sky);
            if (sky > 1) skyQueue.push(lx, y, lz, sky);
          } else if (id === BLOCK.ICE || BLOCK_DEFS[id]?.renderType === 'cutout') {
            sky = Math.max(0, sky - 2);
            chunk.setSkyLight(lx, y, lz, sky);
            if (sky > 1) skyQueue.push(lx, y, lz, sky);
          } else {
            sky = 0;
          }
        }
      }
    }

    // 2. Fast lateral SkyLight BFS within chunk
    let head = 0;
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    while (head < skyQueue.length) {
      const x = skyQueue[head++];
      const y = skyQueue[head++];
      const z = skyQueue[head++];
      const level = skyQueue[head++];
      if (level <= 1) continue;
      const next = level - 1;
      for (let d = 0; d < 6; d++) {
        const nx = x + dirs[d][0];
        const ny = y + dirs[d][1];
        const nz = z + dirs[d][2];
        if (nx < 0 || nx >= CHUNK_SIZE || nz < 0 || nz >= CHUNK_SIZE || ny < 0 || ny >= CHUNK_HEIGHT) continue;
        const nid = chunk.blocks[blockIndex(nx, ny, nz)];
        if (!isBlockTransparent(nid)) continue;
        const decay = (nid === BLOCK.OAK_LEAVES || nid === BLOCK.BIRCH_LEAVES || nid === BLOCK.SPRUCE_LEAVES) ? 2 : 1;
        const nl = level - decay;
        if (nl > chunk.getSkyLight(nx, ny, nz)) {
          chunk.setSkyLight(nx, ny, nz, nl);
          if (nl > 1) skyQueue.push(nx, ny, nz, nl);
        }
      }
    }

    // 3. BlockLight BFS (torches, glowstone, lava, jack-o-lantern, lit furnace)
    head = 0;
    while (head < blockQueue.length) {
      const x = blockQueue[head++];
      const y = blockQueue[head++];
      const z = blockQueue[head++];
      const level = blockQueue[head++];
      if (level <= 1) continue;
      const next = level - 1;
      for (let d = 0; d < 6; d++) {
        const nx = x + LIGHT_DIRS[d][0];
        const ny = y + LIGHT_DIRS[d][1];
        const nz = z + LIGHT_DIRS[d][2];
        if (nx < 0 || nx >= CHUNK_SIZE || nz < 0 || nz >= CHUNK_SIZE || ny < 0 || ny >= CHUNK_HEIGHT) continue;
        const nid = chunk.blocks[blockIndex(nx, ny, nz)];
        if (!TRANSPARENT_LUT[nid]) continue;
        if (next > chunk.getBlockLight(nx, ny, nz)) {
          chunk.setBlockLight(nx, ny, nz, next);
          if (next > 1) blockQueue.push(nx, ny, nz, next);
        }
      }
    }

    chunk.lit = true;
    chunk.dirty = true;
  }

  // Seamless Cross-Chunk BlockLight & SkyLight Propagation across (2*radius+1)^2 neighborhood!
  // Completely eliminates chunk-border torchlight & shadow seams!
  relightNeighborhood(centerCx, centerCz, radius = 1, markChangedDirty = true) {
    const span = radius * 2 + 1;
    const grid = new Array(span * span).fill(null);
    const prevLights = markChangedDirty ? new Array(span * span).fill(null) : null;

    const minCx = centerCx - radius;
    const minCz = centerCz - radius;
    const maxCx = centerCx + radius;
    const maxCz = centerCz + radius;
    const minWx = minCx * CHUNK_SIZE;
    const maxWx = (maxCx + 1) * CHUNK_SIZE - 1;
    const minWz = minCz * CHUNK_SIZE;
    const maxWz = (maxCz + 1) * CHUNK_SIZE - 1;

    const blockQueue = [];
    const skyQueue = [];

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const gIdx = (dz + radius) * span + (dx + radius);
        const ch = this.getChunk(centerCx + dx, centerCz + dz);
        if (!ch) continue;
        grid[gIdx] = ch;
        if (markChangedDirty) prevLights[gIdx] = new Uint8Array(ch.light);

        // Clear blockLight nibble & collect all emissive light sources in this chunk
        const blocks = ch.blocks;
        const light = ch.light;
        const bWx = ch.cx * CHUNK_SIZE;
        const bWz = ch.cz * CHUNK_SIZE;
        for (let i = 0; i < blocks.length; i++) {
          light[i] &= 0xf0;
          const emit = EMISSIVE_LUT[blocks[i]];
          if (emit > 0) {
            light[i] |= emit;
            const lx = i & 15;
            const lz = (i >> 4) & 15;
            const y = i >> 8;
            blockQueue.push(bWx + lx, y, bWz + lz, emit);
          }
        }
      }
    }

    const getLocalChunk = (wx, wz) => {
      if (wx < minWx || wx > maxWx || wz < minWz || wz > maxWz) return null;
      const gcx = (wx >> 4) - minCx;
      const gcz = (wz >> 4) - minCz;
      return grid[gcz * span + gcx];
    };

    // Seed BlockLight bleeding IN from the outer perimeter ring (chunks at distance radius + 1)
    const seedOuterRing = (outerCx, outerCz, fixedAxis, outerLocal, innerWxBase, innerWzBase) => {
      const outer = this.getChunk(outerCx, outerCz);
      if (!outer) return;
      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        for (let t = 0; t < CHUNK_SIZE; t++) {
          const olx = fixedAxis === 'x' ? outerLocal : t;
          const olz = fixedAxis === 'z' ? outerLocal : t;
          const bVal = outer.light[blockIndex(olx, y, olz)] & 0x0f;
          if (bVal <= 1) continue;
          const iwx = fixedAxis === 'x' ? innerWxBase : (outerCx * CHUNK_SIZE + t);
          const iwz = fixedAxis === 'z' ? innerWzBase : (outerCz * CHUNK_SIZE + t);
          const ich = getLocalChunk(iwx, iwz);
          if (!ich) continue;
          const ilx = iwx & 15;
          const ilz = iwz & 15;
          const idx = blockIndex(ilx, y, ilz);
          if (!TRANSPARENT_LUT[ich.blocks[idx]]) continue;
          const nl = bVal - 1;
          if (nl > (ich.light[idx] & 0x0f)) {
            ich.light[idx] = (ich.light[idx] & 0xf0) | nl;
            if (nl > 1) blockQueue.push(iwx, y, iwz, nl);
          }
        }
      }
    };

    for (let d = -radius; d <= radius; d++) {
      seedOuterRing(minCx - 1, centerCz + d, 'x', CHUNK_SIZE - 1, minWx, 0);
      seedOuterRing(maxCx + 1, centerCz + d, 'x', 0, maxWx, 0);
      seedOuterRing(centerCx + d, minCz - 1, 'z', CHUNK_SIZE - 1, 0, minWz);
      seedOuterRing(centerCx + d, maxCz + 1, 'z', 0, 0, maxWz);
    }

    // Unified world-coordinate Cross-Chunk BlockLight BFS
    let head = 0;
    while (head < blockQueue.length) {
      const wx = blockQueue[head++];
      const y = blockQueue[head++];
      const wz = blockQueue[head++];
      const level = blockQueue[head++];
      if (level <= 1) continue;
      const next = level - 1;
      for (let d = 0; d < 6; d++) {
        const nx = wx + LIGHT_DIRS[d][0];
        const ny = y + LIGHT_DIRS[d][1];
        const nz = wz + LIGHT_DIRS[d][2];
        if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
        const nch = getLocalChunk(nx, nz);
        if (!nch) continue;
        const nIdx = blockIndex(nx & 15, ny, nz & 15);
        if (!TRANSPARENT_LUT[nch.blocks[nIdx]]) continue;
        if (next > (nch.light[nIdx] & 0x0f)) {
          nch.light[nIdx] = (nch.light[nIdx] & 0xf0) | next;
          if (next > 1) blockQueue.push(nx, ny, nz, next);
        }
      }
    }

    // Cross-Chunk SkyLight Border Stitch (smooths tree/cave sky shadows across chunk seams!)
    const stitchSkyEdge = (chA, chB, axis) => {
      if (!chA || !chB) return;
      const axBase = chA.cx * CHUNK_SIZE;
      const azBase = chA.cz * CHUNK_SIZE;
      const bxBase = chB.cx * CHUNK_SIZE;
      const bzBase = chB.cz * CHUNK_SIZE;
      for (let y = 0; y < CHUNK_HEIGHT; y++) {
        for (let t = 0; t < CHUNK_SIZE; t++) {
          const alx = axis === 'x' ? CHUNK_SIZE - 1 : t;
          const alz = axis === 'z' ? CHUNK_SIZE - 1 : t;
          const blx = axis === 'x' ? 0 : t;
          const blz = axis === 'z' ? 0 : t;
          const aIdx = blockIndex(alx, y, alz);
          const bIdx = blockIndex(blx, y, blz);
          const aSky = (chA.light[aIdx] >> 4) & 0x0f;
          const bSky = (chB.light[bIdx] >> 4) & 0x0f;
          if (aSky > bSky + 1 && TRANSPARENT_LUT[chB.blocks[bIdx]]) {
            const decay = LEAF_OR_WATER_LUT[chB.blocks[bIdx]] ? 2 : 1;
            const nl = aSky - decay;
            if (nl > bSky) {
              chB.light[bIdx] = (chB.light[bIdx] & 0x0f) | (nl << 4);
              if (nl > 1) skyQueue.push(bxBase + blx, y, bzBase + blz, nl);
            }
          } else if (bSky > aSky + 1 && TRANSPARENT_LUT[chA.blocks[aIdx]]) {
            const decay = LEAF_OR_WATER_LUT[chA.blocks[aIdx]] ? 2 : 1;
            const nl = bSky - decay;
            if (nl > aSky) {
              chA.light[aIdx] = (chA.light[aIdx] & 0x0f) | (nl << 4);
              if (nl > 1) skyQueue.push(axBase + alx, y, azBase + alz, nl);
            }
          }
        }
      }
    };

    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const ch = grid[(dz + radius) * span + (dx + radius)];
        if (!ch) continue;
        if (dx < radius) stitchSkyEdge(ch, grid[(dz + radius) * span + (dx + radius + 1)], 'x');
        if (dz < radius) stitchSkyEdge(ch, grid[(dz + radius + 1) * span + (dx + radius)], 'z');
      }
    }

    head = 0;
    while (head < skyQueue.length) {
      const wx = skyQueue[head++];
      const y = skyQueue[head++];
      const wz = skyQueue[head++];
      const level = skyQueue[head++];
      if (level <= 1) continue;
      for (let d = 0; d < 6; d++) {
        const nx = wx + LIGHT_DIRS[d][0];
        const ny = y + LIGHT_DIRS[d][1];
        const nz = wz + LIGHT_DIRS[d][2];
        if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
        const nch = getLocalChunk(nx, nz);
        if (!nch) continue;
        const nIdx = blockIndex(nx & 15, ny, nz & 15);
        const nid = nch.blocks[nIdx];
        if (!TRANSPARENT_LUT[nid]) continue;
        const nl = level - (LEAF_OR_WATER_LUT[nid] ? 2 : 1);
        if (nl > ((nch.light[nIdx] >> 4) & 0x0f)) {
          nch.light[nIdx] = (nch.light[nIdx] & 0x0f) | (nl << 4);
          if (nl > 1) skyQueue.push(nx, ny, nz, nl);
        }
      }
    }

    // Mark every chunk whose light actually changed as dirty so GPU meshes update seamlessly!
    if (markChangedDirty) {
      for (let i = 0; i < grid.length; i++) {
        const ch = grid[i];
        const prev = prevLights[i];
        if (!ch || !prev) continue;
        const cur = ch.light;
        for (let j = 0; j < cur.length; j++) {
          if (cur[j] !== prev[j]) {
            ch.dirty = true;
            this.dirtyChunks.add(ch.key);
            break;
          }
        }
      }
    }
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BLOCK.AIR;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return BLOCK.AIR;
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.getBlock(lx, wy, lz);
  }

  getLight(wx, wy, wz) {
    if (wy < 0) return { sky: 0, block: 0 };
    if (wy >= CHUNK_HEIGHT) return { sky: 15, block: 0 };
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return { sky: 15, block: 0 };
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return {
      sky: chunk.getSkyLight(lx, wy, lz),
      block: chunk.getBlockLight(lx, wy, lz),
    };
  }

  setBlock(wx, wy, wz, id, recordModification = true) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return false;
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const iz = Math.floor(wz);
    const cx = Math.floor(ix / CHUNK_SIZE);
    const cz = Math.floor(iz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return false;
    const lx = ((ix % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((iz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;

    const oldId = chunk.getBlock(lx, iy, lz);
    if (oldId === id) return false;

    chunk.setBlock(lx, iy, lz, id);
    if (recordModification) {
      this.modifiedBlocks.set(`${ix},${iy},${iz}`, id);
    }

    // Recompute local SkyLight for edited chunk + seamless 3x3 cross-chunk BlockLight & SkyLight stitch!
    this.computeChunkLighting(chunk);
    this.dirtyChunks.add(chunk.key);

    // If editing near chunk edge, also refresh adjacent chunk sky columns so removing/adding roofs updates across borders
    if (lx <= 1) { const n = this.getChunk(cx - 1, cz); if (n) this.computeChunkLighting(n); }
    if (lx >= CHUNK_SIZE - 2) { const n = this.getChunk(cx + 1, cz); if (n) this.computeChunkLighting(n); }
    if (lz <= 1) { const n = this.getChunk(cx, cz - 1); if (n) this.computeChunkLighting(n); }
    if (lz >= CHUNK_SIZE - 2) { const n = this.getChunk(cx, cz + 1); if (n) this.computeChunkLighting(n); }

    // Propagate torches / glowstone / lava & sky light smoothly across all 9 surrounding chunks!
    this.relightNeighborhood(cx, cz, 1, true);

    // Always mark immediate geometric border neighbors dirty for face-culling & vertex AO updates
    const markBorder = (ncx, ncz) => {
      const nc = this.getChunk(ncx, ncz);
      if (nc) {
        nc.dirty = true;
        this.dirtyChunks.add(nc.key);
      }
    };
    if (lx === 0) markBorder(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) markBorder(cx + 1, cz);
    if (lz === 0) markBorder(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) markBorder(cx, cz + 1);
    if (lx === 0 && lz === 0) markBorder(cx - 1, cz - 1);
    if (lx === CHUNK_SIZE - 1 && lz === 0) markBorder(cx + 1, cz - 1);
    if (lx === 0 && lz === CHUNK_SIZE - 1) markBorder(cx - 1, cz + 1);
    if (lx === CHUNK_SIZE - 1 && lz === CHUNK_SIZE - 1) markBorder(cx + 1, cz + 1);
    return true;
  }

  getSurfaceY(wx, wz) {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    for (let y = CHUNK_HEIGHT - 2; y >= 1; y--) {
      const b = this.getBlock(ix, y, iz);
      if (b !== BLOCK.AIR && b !== BLOCK.TALL_GRASS && b !== BLOCK.FLOWER_RED && b !== BLOCK.FLOWER_YELLOW && b !== BLOCK.FLOWER_BLUE) {
        return y;
      }
    }
    return WATER_LEVEL + 2;
  }

  // Find a scenic dry land spawn point near (0, 0) above water level
  findSafeSpawn() {
    if (this.campusGen) return this.campusGen.findSafeSpawn(this);
    for (let r = 0; r <= 28; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const sy = this.getSurfaceY(dx, dz);
          const top = this.getBlock(dx, sy, dz);
          if (
            sy >= WATER_LEVEL + 2 &&
            (top === BLOCK.GRASS || top === BLOCK.SAND || top === BLOCK.SNOW_GRASS) &&
            this.getBlock(dx, sy + 1, dz) === BLOCK.AIR &&
            this.getBlock(dx, sy + 2, dz) === BLOCK.AIR
          ) {
            return { x: dx + 0.5, y: sy + 1.1, z: dz + 0.5 };
          }
        }
      }
    }
    return { x: 0.5, y: WATER_LEVEL + 10, z: 0.5 };
  }

  // Exact 3D DDA Voxel Raycast (Amanatides & Woo)
  raycast(origin, dir, maxDist = 6.0) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;

    const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : 1e30;
    const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : 1e30;
    const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : 1e30;

    let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX) : 1e30;
    let tMaxY = dir.y !== 0 ? ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY) : 1e30;
    let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ) : 1e30;

    let nx = 0, ny = 0, nz = 0;
    let t = 0;

    for (let i = 0; i < 64; i++) {
      if (t > maxDist) break;
      const b = this.getBlock(x, y, z);
      if (b !== BLOCK.AIR && b !== BLOCK.WATER && b !== BLOCK.LAVA) {
        return {
          x, y, z,
          nx, ny, nz,
          block: b,
          distance: t,
        };
      }

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          x += stepX;
          t = tMaxX;
          tMaxX += tDeltaX;
          nx = -stepX; ny = 0; nz = 0;
        } else {
          z += stepZ;
          t = tMaxZ;
          tMaxZ += tDeltaZ;
          nx = 0; ny = 0; nz = -stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          y += stepY;
          t = tMaxY;
          tMaxY += tDeltaY;
          nx = 0; ny = -stepY; nz = 0;
        } else {
          z += stepZ;
          t = tMaxZ;
          tMaxZ += tDeltaZ;
          nx = 0; ny = 0; nz = -stepZ;
        }
      }
    }
    return null;
  }

  // TNT explosion carving sphere
  explode(cx, cy, cz, radius = 4.2) {
    const affected = [];
    const r = Math.ceil(radius);
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dz = -r; dz <= r; dz++) {
          const dist = Math.hypot(dx, dy, dz);
          if (dist <= radius + (Math.random() - 0.5) * 0.8) {
            const bx = Math.floor(cx + dx);
            const by = Math.floor(cy + dy);
            const bz = Math.floor(cz + dz);
            const b = this.getBlock(bx, by, bz);
            if (b !== BLOCK.AIR && b !== BLOCK.BEDROCK && b !== BLOCK.WATER && b !== BLOCK.OBSIDIAN) {
              this.setBlock(bx, by, bz, BLOCK.AIR);
              affected.push({ x: bx, y: by, z: bz, block: b });
            }
          }
        }
      }
    }
    return affected;
  }
}
