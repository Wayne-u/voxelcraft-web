// Coordinate-Range 3D Region Compiler & Wavefront OBJ Exporter
// Supports 1m Full-Detail Voxel Mode (exact chunk mesher) and 2m/4m Fast Architectural Column Mode
// for instant interactive 3D inspection of arbitrarily large areas (up to full 1.1km x 1.1km BJTU campus).
import {
  CHUNK_SIZE, WATER_LEVEL, ATLAS_GRID, BLOCK, BLOCK_DEFS, BIOMES, getBlockFaceTile
} from '../core/constants.js';
import { World } from '../world/World.js';
import { buildChunkRawBuffers } from '../world/ChunkMesherCore.js';
import { buffersToGeometry } from '../world/ChunkMesher.js';

export const REGION_PRESETS = [
  { id: 'siyuan_minghu', name: '思源楼 · 明湖 · 图书馆（推荐 1m 精细）', bounds: { minX: -110, maxX: 240, minZ: -110, maxZ: 110 }, defaultMode: '1m' },
  { id: 'siyuan_axis', name: '南门 · 天佑会堂 · 思源中轴', bounds: { minX: -110, maxX: 160, minZ: -110, maxZ: 250 }, defaultMode: 'auto' },
  { id: 'west_sports', name: '西操场 · 综合体育馆 · 西门', bounds: { minX: -348, maxX: -110, minZ: -270, maxZ: -85 }, defaultMode: '1m' },
  { id: 'east_academic', name: '逸夫楼 · 芳华园 · 机械/土木区', bounds: { minX: 145, maxX: 400, minZ: -100, maxZ: 165 }, defaultMode: '1m' },
  { id: 'east_campus', name: '北京交通大学东校区全区', bounds: { minX: 155, maxX: 445, minZ: 235, maxZ: 515 }, defaultMode: '1m' },
  { id: 'main_campus', name: '主校区全景（西门至东门）', bounds: { minX: -360, maxX: 450, minZ: -260, maxZ: 280 }, defaultMode: '2m' },
  { id: 'full_campus', name: '全校区 + 东校区 + 周边街道完整测绘', bounds: { minX: -460, maxX: 620, minZ: -480, maxZ: 540 }, defaultMode: '4m' },
];

export function resolveResolutionStep(bounds, resolutionMode = 'auto') {
  if (resolutionMode === '1m') return 1;
  if (resolutionMode === '2m') return 2;
  if (resolutionMode === '4m') return 4;
  const spanX = Math.max(16, bounds.maxX - bounds.minX);
  const spanZ = Math.max(16, bounds.maxZ - bounds.minZ);
  const area = spanX * spanZ;
  if (area <= 260 * 260) return 1;
  if (area <= 560 * 560) return 2;
  return 4;
}

function yieldFrame() {
  if (typeof requestAnimationFrame === 'function') {
    return new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return Promise.resolve();
}

function mergeRawBuckets(list) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b) continue;
    totalVerts += b.positions.length / 3;
    totalIdx += b.indices.length;
  }
  if (totalVerts === 0 || totalIdx === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const tileBounds = new Float32Array(totalVerts * 4);
  const colors = new Float32Array(totalVerts * 3);
  const aoLight = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b) continue;
    const vCount = b.positions.length / 3;
    positions.set(b.positions, vOff * 3);
    normals.set(b.normals, vOff * 3);
    tangents.set(b.tangents, vOff * 3);
    uvs.set(b.uvs, vOff * 2);
    tileBounds.set(b.tileBounds, vOff * 4);
    colors.set(b.colors, vOff * 3);
    aoLight.set(b.aoLight, vOff * 4);
    for (let j = 0; j < b.indices.length; j++) {
      indices[iOff + j] = b.indices[j] + vOff;
    }
    vOff += vCount;
    iOff += b.indices.length;
  }

  return { positions, normals, tangents, uvs, tileBounds, colors, aoLight, indices };
}

function createArrayBucket() {
  return {
    positions: [], normals: [], tangents: [], uvs: [],
    tileBounds: [], colors: [], aoLight: [], indices: [],
  };
}

function packArrayBucket(b) {
  if (b.positions.length === 0) return null;
  return {
    positions: new Float32Array(b.positions),
    normals: new Float32Array(b.normals),
    tangents: new Float32Array(b.tangents),
    uvs: new Float32Array(b.uvs),
    tileBounds: new Float32Array(b.tileBounds),
    colors: new Float32Array(b.colors),
    aoLight: new Float32Array(b.aoLight),
    indices: new Uint32Array(b.indices),
  };
}

// Fast 2m / 4m architectural column mesher (renders full 1.1km x 1.1km campus in < 1.5s!)
async function buildColumnModeRegion(world, bounds, step, onProgress, signal) {
  const minX = Math.floor(bounds.minX / step) * step;
  const minZ = Math.floor(bounds.minZ / step) * step;
  const colsX = Math.max(1, Math.ceil((bounds.maxX - minX) / step));
  const colsZ = Math.max(1, Math.ceil((bounds.maxZ - minZ) / step));

  const heights = new Int16Array((colsX + 2) * (colsZ + 2));
  const topIds = new Uint8Array(colsX * colsZ);
  const sideIds = new Uint8Array(colsX * colsZ);
  const waterMask = new Uint8Array(colsX * colsZ);
  const biomes = new Array(colsX * colsZ);
  const isCustomMap = typeof world.sampleFarLodCell === 'function' && world.mapId && world.mapId !== 'procedural';

  for (let gz = -1; gz <= colsZ; gz++) {
    if (signal?.aborted) return null;
    for (let gx = -1; gx <= colsX; gx++) {
      const wx = minX + gx * step + (step >> 1);
      const wz = minZ + gz * step + (step >> 1);
      const biome = world.getBiomeAt(wx, wz);
      const cell = isCustomMap ? world.sampleFarLodCell(wx, wz) : null;
      const h = cell ? cell.h : world.computeTerrainHeight(wx, wz, biome);
      heights[(gz + 1) * (colsX + 2) + (gx + 1)] = h;

      if (gx >= 0 && gx < colsX && gz >= 0 && gz < colsZ) {
        const idx = gz * colsX + gx;
        biomes[idx] = biome;
        if (cell) {
          topIds[idx] = cell.topBlock;
          sideIds[idx] = cell.sideBlock || cell.topBlock;
          waterMask[idx] = cell.isWater ? 1 : 0;
        } else {
          const isBeach = h <= WATER_LEVEL + 2 && h >= WATER_LEVEL - 2;
          let bId = BLOCK.GRASS;
          if (h < WATER_LEVEL) { bId = BLOCK.SAND; waterMask[idx] = 1; }
          else if (biome === BIOMES.DESERT || isBeach) bId = BLOCK.SAND;
          else if (biome === BIOMES.SNOW_TAIGA) bId = BLOCK.SNOW_GRASS;
          else if (biome === BIOMES.MOUNTAINS && h > 72) bId = h > 80 ? BLOCK.SNOW_BLOCK : BLOCK.STONE;
          topIds[idx] = bId;
          sideIds[idx] = bId === BLOCK.GRASS ? BLOCK.DIRT : bId;
        }
      }
    }
    if (gz % 48 === 0) {
      onProgress?.(0.05 + 0.45 * ((gz + 1) / (colsZ + 2)), `正在采样 ${step}m 测绘高度与建筑材质...`);
      await yieldFrame();
    }
  }

  const solid = createArrayBucket();
  const water = createArrayBucket();
  const tileStep = 1.0 / ATLAS_GRID;
  const eps = 0.0007;
  const getH = (gx, gz) => heights[(gz + 1) * (colsX + 2) + (gx + 1)];

  const emitQuad = (bucket, pts, norm, tang, w, h, tile, tint, flags = 0.0, aoBot = 0.92, aoTop = 1.0, blkLight = 0.0) => {
    const tx = tile % ATLAS_GRID;
    const ty = Math.floor(tile / ATLAS_GRID);
    const u0 = tx * tileStep + eps;
    const du = tileStep - eps * 2;
    const vBot = 1.0 - (ty + 1) * tileStep + eps;
    const dv = tileStep - eps * 2;
    const vStart = bucket.positions.length / 3;
    const uvs = [[0, 0], [w, 0], [w, h], [0, h]];
    const aos = [aoBot, aoBot, aoTop, aoTop];
    for (let i = 0; i < 4; i++) {
      bucket.positions.push(pts[i][0], pts[i][1], pts[i][2]);
      bucket.normals.push(norm[0], norm[1], norm[2]);
      bucket.tangents.push(tang[0], tang[1], tang[2]);
      bucket.uvs.push(uvs[i][0], uvs[i][1]);
      bucket.tileBounds.push(u0, vBot, du, dv);
      bucket.colors.push(tint[0], tint[1], tint[2]);
      bucket.aoLight.push(aos[i], 1.0, blkLight, flags);
    }
    bucket.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
  };

  for (let gz = 0; gz < colsZ; gz++) {
    if (signal?.aborted) return null;
    for (let gx = 0; gx < colsX; gx++) {
      const idx = gz * colsX + gx;
      const h = getH(gx, gz);
      const bId = topIds[idx];
      const sId = sideIds[idx];
      const biome = biomes[idx];
      const def = BLOCK_DEFS[bId] || BLOCK_DEFS[BLOCK.STONE];
      const wx = minX + gx * step;
      const wz = minZ + gz * step;
      const topY = h + 1;
      const topTile = getBlockFaceTile(bId, 'top');
      const topTint = def.tintTop ? biome.grassTint : [1, 1, 1];
      const sideTile = getBlockFaceTile(sId, 'side');
      // Subtle warm glow on glass-curtain buildings at night in 2m/4m overview!
      const sideBlk = (sId === BLOCK.GLASS_CURTAIN || sId === BLOCK.BEIGE_BRICK || sId === BLOCK.CONCRETE_LIGHT) ? 0.34 : 0.0;

      emitQuad(
        solid,
        [[wx, topY, wz + step], [wx + step, topY, wz + step], [wx + step, topY, wz], [wx, topY, wz]],
        [0, 1, 0], [1, 0, 0], step, step, topTile, topTint, 0.0, 0.96, 0.96, 0.0
      );

      const hN = getH(gx, gz - 1);
      if (h > hN) {
        emitQuad(
          solid,
          [[wx + step, hN + 1, wz], [wx, hN + 1, wz], [wx, topY, wz], [wx + step, topY, wz]],
          [0, 0, -1], [-1, 0, 0], step, h - hN, sideTile, [1, 1, 1], 0.0, 0.80, 0.98, sideBlk
        );
      }
      const hS = getH(gx, gz + 1);
      if (h > hS) {
        emitQuad(
          solid,
          [[wx, hS + 1, wz + step], [wx + step, hS + 1, wz + step], [wx + step, topY, wz + step], [wx, topY, wz + step]],
          [0, 0, 1], [1, 0, 0], step, h - hS, sideTile, [1, 1, 1], 0.0, 0.80, 0.98, sideBlk
        );
      }
      const hW = getH(gx - 1, gz);
      if (h > hW) {
        emitQuad(
          solid,
          [[wx, hW + 1, wz], [wx, hW + 1, wz + step], [wx, topY, wz + step], [wx, topY, wz]],
          [-1, 0, 0], [0, 0, 1], step, h - hW, sideTile, [1, 1, 1], 0.0, 0.80, 0.98, sideBlk
        );
      }
      const hE = getH(gx + 1, gz);
      if (h > hE) {
        emitQuad(
          solid,
          [[wx + step, hE + 1, wz + step], [wx + step, hE + 1, wz], [wx + step, topY, wz], [wx + step, topY, wz + step]],
          [1, 0, 0], [0, 0, -1], step, h - hE, sideTile, [1, 1, 1], 0.0, 0.80, 0.98, sideBlk
        );
      }

      if (waterMask[idx]) {
        const wy = WATER_LEVEL + 1 - 0.12;
        emitQuad(
          water,
          [[wx, wy, wz + step], [wx + step, wy, wz + step], [wx + step, wy, wz], [wx, wy, wz]],
          [0, 1, 0], [1, 0, 0], step, step, 8, [1, 1, 1], 1.0, 1.0, 1.0, 0.0
        );
      }
    }
    if (gz % 48 === 0) {
      onProgress?.(0.50 + 0.45 * (gz / colsZ), `正在构建 ${step}m 三维网格...`);
      await yieldFrame();
    }
  }

  const rawSolid = packArrayBucket(solid);
  const rawWater = packArrayBucket(water);
  const geoms = {
    solid: buffersToGeometry(rawSolid),
    cutout: null,
    glass: null,
    water: buffersToGeometry(rawWater),
  };
  const triCount =
    ((rawSolid?.indices.length || 0) + (rawWater?.indices.length || 0)) / 3;

  onProgress?.(1.0, '三维场景构建完成');
  return {
    geoms,
    stats: {
      step,
      chunkCount: Math.ceil(colsX * step / 16) * Math.ceil(colsZ * step / 16),
      triCount: Math.round(triCount),
      bounds: { ...bounds },
    },
  };
}

// 1m Full-Detail Voxel Mode (exact ChunkMesherCore parity + cross-chunk lighting)
async function buildFullVoxelRegion(world, bounds, onProgress, signal) {
  const minCx = Math.floor(bounds.minX / CHUNK_SIZE);
  const maxCx = Math.floor((bounds.maxX - 1) / CHUNK_SIZE);
  const minCz = Math.floor(bounds.minZ / CHUNK_SIZE);
  const maxCz = Math.floor((bounds.maxZ - 1) / CHUNK_SIZE);

  // Generate interior + 1-chunk margin for clean border face culling & lighting
  const genCoords = [];
  for (let cz = minCz - 1; cz <= maxCz + 1; cz++) {
    for (let cx = minCx - 1; cx <= maxCx + 1; cx++) {
      genCoords.push([cx, cz]);
    }
  }

  for (let i = 0; i < genCoords.length; i++) {
    if (signal?.aborted) return null;
    const [cx, cz] = genCoords[i];
    world.getOrCreateChunk(cx, cz);
    if (i % 6 === 5) {
      onProgress?.(0.05 + 0.45 * (i / genCoords.length), `正在生成 1m 区块 (${i + 1}/${genCoords.length})...`);
      await yieldFrame();
    }
  }

  const solidList = [];
  const cutoutList = [];
  const glassList = [];
  const waterList = [];

  const meshCoords = [];
  for (let cz = minCz; cz <= maxCz; cz++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      meshCoords.push([cx, cz]);
    }
  }

  for (let i = 0; i < meshCoords.length; i++) {
    if (signal?.aborted) return null;
    const [cx, cz] = meshCoords[i];
    const ch = world.getChunk(cx, cz);
    if (!ch) continue;
    const raw = buildChunkRawBuffers(world, ch, (id) => world.getBiomeById(id));
    if (raw.solid) solidList.push(raw.solid);
    if (raw.cutout) cutoutList.push(raw.cutout);
    if (raw.glass) glassList.push(raw.glass);
    if (raw.water) waterList.push(raw.water);
    if (i % 6 === 5) {
      onProgress?.(0.50 + 0.40 * (i / meshCoords.length), `正在合并网格 (${i + 1}/${meshCoords.length})...`);
      await yieldFrame();
    }
  }

  onProgress?.(0.94, '正在上传 GPU 几何缓冲...');
  await yieldFrame();

  const mergedSolid = mergeRawBuckets(solidList);
  const mergedCutout = mergeRawBuckets(cutoutList);
  const mergedGlass = mergeRawBuckets(glassList);
  const mergedWater = mergeRawBuckets(waterList);

  const geoms = {
    solid: buffersToGeometry(mergedSolid),
    cutout: buffersToGeometry(mergedCutout),
    glass: buffersToGeometry(mergedGlass),
    water: buffersToGeometry(mergedWater),
  };

  const triCount =
    ((mergedSolid?.indices.length || 0) +
      (mergedCutout?.indices.length || 0) +
      (mergedGlass?.indices.length || 0) +
      (mergedWater?.indices.length || 0)) / 3;

  onProgress?.(1.0, '1m 全精度三维场景构建完成');
  return {
    geoms,
    stats: {
      step: 1,
      chunkCount: meshCoords.length,
      triCount: Math.round(triCount),
      bounds: { ...bounds },
    },
  };
}

export async function buildRegion3D({
  mapId = 'bjtu_campus',
  seed = 'BJTU-Beijing-1896',
  modifiedBlocks = null,
  bounds,
  resolutionMode = 'auto',
  onProgress = null,
  signal = null,
}) {
  const normBounds = {
    minX: Math.min(bounds.minX, bounds.maxX),
    maxX: Math.max(bounds.minX, bounds.maxX),
    minZ: Math.min(bounds.minZ, bounds.maxZ),
    maxZ: Math.max(bounds.minZ, bounds.maxZ),
  };
  if (normBounds.maxX - normBounds.minX < 16) normBounds.maxX = normBounds.minX + 16;
  if (normBounds.maxZ - normBounds.minZ < 16) normBounds.maxZ = normBounds.minZ + 16;

  const step = resolveResolutionStep(normBounds, resolutionMode);
  const world = new World(seed, { mapId });
  if (modifiedBlocks) {
    for (const [k, v] of modifiedBlocks) {
      world.modifiedBlocks.set(k, v);
    }
  }

  if (step === 1) {
    return buildFullVoxelRegion(world, normBounds, onProgress, signal);
  }
  return buildColumnModeRegion(world, normBounds, step, onProgress, signal);
}

// Export compiled 3D BufferGeometries to standard Wavefront OBJ text
export function exportRegionToOBJ(geoms, meta = {}) {
  const lines = [
    '# VoxelCraft Web - Exported 3D Region Mesh',
    `# Map: ${meta.mapId || 'bjtu_campus'} | Bounds: X[${meta.bounds?.minX ?? 0}..${meta.bounds?.maxX ?? 0}] Z[${meta.bounds?.minZ ?? 0}..${meta.bounds?.maxZ ?? 0}] | Step: ${meta.step || 1}m`,
  ];

  const cx = meta.bounds ? (meta.bounds.minX + meta.bounds.maxX) * 0.5 : 0;
  const cz = meta.bounds ? (meta.bounds.minZ + meta.bounds.maxZ) * 0.5 : 0;
  const cy = 44;

  let vOffset = 1;
  for (const groupName of ['solid', 'cutout', 'glass', 'water']) {
    const geo = geoms?.[groupName];
    if (!geo) continue;
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const idx = geo.getIndex();
    if (!pos || !idx) continue;

    lines.push(`g ${groupName}`);
    const pArr = pos.array;
    const nArr = norm ? norm.array : null;
    const vCount = pos.count;

    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3;
      lines.push(`v ${(pArr[i3] - cx).toFixed(2)} ${(pArr[i3 + 1] - cy).toFixed(2)} ${(pArr[i3 + 2] - cz).toFixed(2)}`);
    }
    if (nArr) {
      for (let i = 0; i < vCount; i++) {
        const i3 = i * 3;
        lines.push(`vn ${nArr[i3].toFixed(2)} ${nArr[i3 + 1].toFixed(2)} ${nArr[i3 + 2].toFixed(2)}`);
      }
    }
    const iArr = idx.array;
    for (let i = 0; i < iArr.length; i += 3) {
      const a = iArr[i] + vOffset;
      const b = iArr[i + 1] + vOffset;
      const c = iArr[i + 2] + vOffset;
      if (nArr) lines.push(`f ${a}//${a} ${b}//${b} ${c}//${c}`);
      else lines.push(`f ${a} ${b} ${c}`);
    }
    vOffset += vCount;
  }

  return lines.join('\n');
}
