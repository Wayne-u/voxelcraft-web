// Ultra-Fast 3x3 Chunk Super-Region Far-LOD Builder (48x48 blocks = 1 single draw call)
// Zero overlapping Z-fighting + realistic windowed architectural facades & distant park trees!
import {
  CHUNK_SIZE, WATER_LEVEL, ATLAS_GRID, BLOCK, BLOCK_DEFS, BIOMES, getBlockFaceTile
} from '../core/constants.js';
import { hash2D } from '../core/noise.js';

export const LOD_REGION_CHUNKS = 3;

function createBucket() {
  return {
    positions: [], normals: [], tangents: [], uvs: [],
    tileBounds: [], colors: [], aoLight: [], indices: [],
  };
}

function packBucket(b) {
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

export function buildFarLodRegionBuffers(world, rx, rz, stepArg = 4) {
  const solid = createBucket();
  const water = createBucket();

  const regionBlocks = LOD_REGION_CHUNKS * CHUNK_SIZE; // 64
  const step = stepArg === 2 ? 2 : 4; // 32x32 (2m) or 16x16 (4m) columns per 64x64 Super-Region
  const gridN = regionBlocks / step;
  const halfStep = step >> 1;
  const baseX = rx * regionBlocks;
  const baseZ = rz * regionBlocks;
  const tileStep = 1.0 / ATLAS_GRID;
  const eps = 0.0007;

  const heights = new Int16Array((gridN + 2) * (gridN + 2));
  const blockIds = new Uint8Array(gridN * gridN);
  const sideBlockIds = new Uint8Array(gridN * gridN);
  const hasWindowsArr = new Uint8Array(gridN * gridN);
  const floorHArr = new Uint8Array(gridN * gridN);
  const windowBlockIds = new Uint8Array(gridN * gridN);
  const trimBlockIds = new Uint8Array(gridN * gridN);
  const biomes = new Array(gridN * gridN);
  const isCustomMap = typeof world.sampleFarLodCell === 'function' && world.mapId && world.mapId !== 'procedural';

  for (let gz = -1; gz <= gridN; gz++) {
    for (let gx = -1; gx <= gridN; gx++) {
      const wx = baseX + gx * step + halfStep;
      const wz = baseZ + gz * step + halfStep;
      const biome = world.getBiomeAt(wx, wz);
      const customCell = isCustomMap ? world.sampleFarLodCell(wx, wz) : null;
      const h = customCell ? customCell.h : world.computeTerrainHeight(wx, wz, biome);
      heights[(gz + 1) * (gridN + 2) + (gx + 1)] = h;
      if (gx >= 0 && gx < gridN && gz >= 0 && gz < gridN) {
        const idx = gz * gridN + gx;
        biomes[idx] = biome;
        if (customCell) {
          blockIds[idx] = customCell.topBlock;
          sideBlockIds[idx] = customCell.sideBlock || customCell.topBlock;
          hasWindowsArr[idx] = customCell.isBuilding && customCell.hasWindows ? 1 : 0;
          floorHArr[idx] = customCell.floorH || 4;
          windowBlockIds[idx] = customCell.windowBlock || BLOCK.GLASS_CURTAIN;
          trimBlockIds[idx] = customCell.trimBlock || BLOCK.CONCRETE_DARK;
        } else {
          const isBeach = h <= WATER_LEVEL + 2 && h >= WATER_LEVEL - 2;
          if (h < WATER_LEVEL) blockIds[idx] = BLOCK.SAND;
          else if (biome === BIOMES.DESERT || isBeach) blockIds[idx] = BLOCK.SAND;
          else if (biome === BIOMES.SNOW_TAIGA) blockIds[idx] = BLOCK.SNOW_GRASS;
          else if (biome === BIOMES.MOUNTAINS && h > 72) blockIds[idx] = h > 80 ? BLOCK.SNOW_BLOCK : BLOCK.STONE;
          else blockIds[idx] = BLOCK.GRASS;
          sideBlockIds[idx] = blockIds[idx];
        }
      }
    }
  }

  const getH = (gx, gz) => heights[(gz + 1) * (gridN + 2) + (gx + 1)];

  const emitQuad = (bucket, pts, norm, tang, w, h, tile, tint, flags = 0.0, aoBot = 0.96, aoTop = 0.96, blkLight = 0.0) => {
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

  // Architectural windowed facade emitter for Far-LOD buildings (plinth + floor spandrels + glass ribbon/bay windows + cornice!)
  const emitFacadeWall = (p0, p1, norm, tang, w, yBot, yTop, wallTile, winTile, trimTile, floorH, showWindows, bayParity) => {
    const drop = yTop - yBot;
    if (!showWindows || drop < 5) {
      emitQuad(solid, [[p0[0], yBot, p0[1]], [p1[0], yBot, p1[1]], [p1[0], yTop, p1[1]], [p0[0], yTop, p0[1]]], norm, tang, w, drop, wallTile, [1, 1, 1], 0.0, 0.86, 0.98, 0.0);
      return;
    }

    const emitStrip = (ya, yb, tile, aoB, aoT, blk = 0.0) => {
      if (yb <= ya + 0.01) return;
      emitQuad(solid, [[p0[0], ya, p0[1]], [p1[0], ya, p1[1]], [p1[0], yb, p1[1]], [p0[0], yb, p0[1]]], norm, tang, w, yb - ya, tile, [1, 1, 1], 0.0, aoB, aoT, blk);
    };

    // 1. Dark granite ground plinth (bottom 2m)
    const plinthTop = Math.min(yTop, yBot + 2);
    emitStrip(yBot, plinthTop, trimTile, 0.78, 0.90, 0.0);

    // 2. Dark roof cornice / parapet band (top 1m)
    const corniceBot = Math.max(plinthTop, yTop - 1);
    emitStrip(corniceBot, yTop, trimTile, 0.94, 1.0, 0.0);

    // 3. Repeating floor spandrels + window bays (with subtle warm night interior glow!)
    const fH = Math.max(3, floorH || 4);
    const spandrelH = 1.5;
    // At 2m resolution, alternate window bay vs mullion pillar every column; at 4m, continuous ribbon windows
    const isWindowBay = step === 4 || bayParity === 0;
    let curY = plinthTop;
    while (curY < corniceBot) {
      const floorEnd = Math.min(corniceBot, curY + fH);
      const winStart = curY + 0.5;
      const winEnd = Math.min(floorEnd, curY + fH - spandrelH + 0.5);
      if (isWindowBay && winEnd > winStart + 0.4) {
        emitStrip(curY, winStart, wallTile, 0.90, 0.94, 0.0);
        emitStrip(winStart, winEnd, winTile, 0.92, 0.98, 0.24);
        emitStrip(winEnd, floorEnd, wallTile, 0.92, 0.96, 0.0);
      } else {
        emitStrip(curY, floorEnd, wallTile, 0.90, 0.96, 0.0);
      }
      curY = floorEnd;
    }
  };

  // Lightweight 3D box emitter for seamless Far-LOD forests (batched into same single Super-Region draw call!)
  const emitLodBox = (x0, y0, z0, x1, y1, z1, sideTile, topTile, tint, aoBot, aoTop, includeBottom = false) => {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    // Top
    emitQuad(solid, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [1, 0, 0], w, d, topTile, tint, 0.0, aoTop, aoTop);
    // Front (+Z)
    emitQuad(solid, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [1, 0, 0], w, h, sideTile, tint, 0.0, aoBot, aoTop);
    // Back (-Z)
    emitQuad(solid, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [-1, 0, 0], w, h, sideTile, tint, 0.0, aoBot, aoTop);
    // Right (+X)
    emitQuad(solid, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [0, 0, -1], d, h, sideTile, tint, 0.0, aoBot, aoTop);
    // Left (-X)
    emitQuad(solid, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [0, 0, 1], d, h, sideTile, tint, 0.0, aoBot, aoTop);
    if (includeBottom) {
      emitQuad(solid, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [1, 0, 0], w, d, sideTile, tint, 0.0, aoBot * 0.85, aoBot * 0.85);
    }
  };

  // Pick realistic non-repeating cliff wall texture (or custom building facade in campus maps!)
  const getCliffSideTile = (bId, drop, customSideId) => {
    if (isCustomMap && customSideId) {
      return getBlockFaceTile(customSideId, 'side');
    }
    if (bId === BLOCK.GRASS || bId === BLOCK.SNOW_GRASS) {
      return getBlockFaceTile(drop > 3 ? BLOCK.STONE : BLOCK.DIRT, 'side');
    }
    if (bId === BLOCK.SNOW_BLOCK && drop > 2) {
      return getBlockFaceTile(BLOCK.STONE, 'side');
    }
    return getBlockFaceTile(bId, 'side');
  };

  // Stratified natural terrain cliff emitter (grass/snow overhang + subsoil + stone/sandstone strata for ALL natural worlds!)
  const emitNaturalOrFacadeWall = (p0, p1, norm, tang, w, yBot, yTop, bId, customSide, winTile, trimTile, floorH, showWindows, bayOdd) => {
    const drop = yTop - yBot;
    if (showWindows) {
      emitFacadeWall(p0, p1, norm, tang, w, yBot, yTop, getCliffSideTile(bId, drop, customSide), winTile, trimTile, floorH, true, bayOdd);
      return;
    }
    if (!isCustomMap && drop >= 2) {
      const emitBand = (ya, yb, tile, aoB, aoT) => {
        if (yb <= ya + 0.05) return;
        emitQuad(
          solid,
          [[p0[0], ya, p0[1]], [p1[0], ya, p1[1]], [p1[0], yb, p1[1]], [p0[0], yb, p0[1]]],
          norm, tang, w, yb - ya, tile, [1, 1, 1], 0.0, aoB, aoT, 0.0
        );
      };
      if (bId === BLOCK.GRASS || bId === BLOCK.SNOW_GRASS) {
        const turfBot = yTop - 1;
        emitBand(turfBot, yTop, getBlockFaceTile(bId, 'side'), 0.92, 0.98);
        const dirtBot = Math.max(yBot, turfBot - 2);
        emitBand(dirtBot, turfBot, getBlockFaceTile(BLOCK.DIRT, 'side'), 0.84, 0.92);
        if (dirtBot > yBot) {
          emitBand(yBot, dirtBot, getBlockFaceTile(BLOCK.STONE, 'side'), 0.76, 0.86);
        }
        return;
      }
      if (bId === BLOCK.SAND && drop >= 3) {
        const sandBot = Math.max(yBot, yTop - 2);
        emitBand(sandBot, yTop, getBlockFaceTile(BLOCK.SAND, 'side'), 0.90, 0.98);
        if (sandBot > yBot) {
          emitBand(yBot, sandBot, getBlockFaceTile(BLOCK.SANDSTONE, 'side'), 0.80, 0.90);
        }
        return;
      }
      if (bId === BLOCK.SNOW_BLOCK && drop >= 3) {
        const snowBot = Math.max(yBot, yTop - 2);
        emitBand(snowBot, yTop, getBlockFaceTile(BLOCK.SNOW_BLOCK, 'side'), 0.92, 0.98);
        if (snowBot > yBot) {
          emitBand(yBot, snowBot, getBlockFaceTile(BLOCK.STONE, 'side'), 0.78, 0.88);
        }
        return;
      }
    }
    emitFacadeWall(p0, p1, norm, tang, w, yBot, yTop, getCliffSideTile(bId, drop, customSide), winTile, trimTile, floorH, false, bayOdd);
  };

  let hasAnyWater = false;
  let allWater = true;

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      const idx = gz * gridN + gx;
      const h = getH(gx, gz);
      const bId = blockIds[idx];
      const biome = biomes[idx];
      const def = BLOCK_DEFS[bId];
      const wx = baseX + gx * step;
      const wz = baseZ + gz * step;

      if (h < WATER_LEVEL) hasAnyWater = true;
      else allWater = false;

      const topTile = getBlockFaceTile(bId, 'top');
      const topTint = def.tintTop ? biome.grassTint : [1, 1, 1];
      const topY = h + 1;

      emitQuad(
        solid,
        [[wx, topY, wz + step], [wx + step, topY, wz + step], [wx + step, topY, wz], [wx, topY, wz]],
        [0, 1, 0], [1, 0, 0], step, step, topTile, topTint
      );

      const customSide = sideBlockIds[idx];
      const showWin = isCustomMap && hasWindowsArr[idx] === 1;
      const winTile = showWin ? getBlockFaceTile(windowBlockIds[idx], 'side') : 0;
      const trimTile = showWin ? getBlockFaceTile(trimBlockIds[idx], 'side') : 0;
      const fH = floorHArr[idx];

      const hN = getH(gx, gz - 1);
      if (h > hN) {
        emitNaturalOrFacadeWall([wx + step, wz], [wx, wz], [0, 0, -1], [-1, 0, 0], step, hN + 1, topY, bId, customSide, winTile, trimTile, fH, showWin, gx & 1);
      }
      const hS = getH(gx, gz + 1);
      if (h > hS) {
        emitNaturalOrFacadeWall([wx, wz + step], [wx + step, wz + step], [0, 0, 1], [1, 0, 0], step, hS + 1, topY, bId, customSide, winTile, trimTile, fH, showWin, gx & 1);
      }
      const hW = getH(gx - 1, gz);
      if (h > hW) {
        emitNaturalOrFacadeWall([wx, wz], [wx, wz + step], [-1, 0, 0], [0, 0, 1], step, hW + 1, topY, bId, customSide, winTile, trimTile, fH, showWin, gz & 1);
      }
      const hE = getH(gx + 1, gz);
      if (h > hE) {
        emitNaturalOrFacadeWall([wx + step, wz + step], [wx + step, wz], [1, 0, 0], [0, 0, -1], step, hE + 1, topY, bId, customSide, winTile, trimTile, fH, showWin, gz & 1);
      }

      // Sparse distant campus park & avenue trees on custom maps so distant green spaces stay lush!
      if (isCustomMap && bId === BLOCK.GRASS && h > WATER_LEVEL && h <= WATER_LEVEL + 4) {
        const rTree = hash2D(wx + 3, wz + 7, world.seed + 913);
        const chance = step === 2 ? 0.055 : 0.16;
        if (rTree < chance) {
          const ox = wx + halfStep;
          const oz = wz + halfStep;
          const th = 3.8 + hash2D(wx, wz, world.seed + 31) * 1.8;
          const cr = 1.7 + hash2D(wx, wz, world.seed + 47) * 0.5;
          const leafTint = biome.leafTint || [0.46, 0.78, 0.32];
          emitLodBox(ox - 0.45, topY, oz - 0.45, ox + 0.45, topY + th, oz + 0.45, getBlockFaceTile(BLOCK.OAK_LOG, 'side'), getBlockFaceTile(BLOCK.OAK_LOG, 'top'), [1, 1, 1], 0.65, 0.84, false);
          emitLodBox(ox - cr, topY + th - 1.2, oz - cr, ox + cr, topY + th + 0.9, oz + cr, getBlockFaceTile(BLOCK.OAK_LEAVES, 'top'), getBlockFaceTile(BLOCK.OAK_LEAVES, 'top'), leafTint, 0.70, 0.94, true);
          emitLodBox(ox - cr * 0.6, topY + th + 0.9, oz - cr * 0.6, ox + cr * 0.6, topY + th + 2.2, oz + cr * 0.6, getBlockFaceTile(BLOCK.OAK_LEAVES, 'top'), getBlockFaceTile(BLOCK.OAK_LEAVES, 'top'), leafTint, 0.84, 1.0, false);
        }
      }

      // Seamless Far-LOD Biome Forests & Desert Cacti (procedural worlds, density scaled accurately for both 2m & 4m steps!)
      if (!isCustomMap && h > WATER_LEVEL + 1) {
        const areaScale = (step * step) / 16.0;
        const r = hash2D(wx + 1, wz + 1, world.seed + 777);
        if (biome === BIOMES.DESERT && bId === BLOCK.SAND) {
          if (r < 0.065 * areaScale) {
            const ox = wx + step * (0.2 + 0.6 * hash2D(wx, wz, world.seed + 19));
            const oz = wz + step * (0.2 + 0.6 * hash2D(wx, wz, world.seed + 23));
            const ch = 2.4 + hash2D(wx, wz, world.seed + 91) * 2.2;
            emitLodBox(
              ox - 0.45, topY, oz - 0.45, ox + 0.45, topY + ch, oz + 0.45,
              getBlockFaceTile(BLOCK.CACTUS, 'side'), getBlockFaceTile(BLOCK.CACTUS, 'top'),
              [1, 1, 1], 0.80, 0.96, false
            );
          }
        } else if (bId === BLOCK.GRASS || bId === BLOCK.SNOW_GRASS) {
          let cellTreeChance = 0.045; // PLAINS
          if (biome === BIOMES.FOREST) cellTreeChance = 0.25;
          else if (biome === BIOMES.BIRCH_FOREST) cellTreeChance = 0.23;
          else if (biome === BIOMES.SNOW_TAIGA) cellTreeChance = 0.21;
          else if (biome === BIOMES.MOUNTAINS) cellTreeChance = 0.095;

          if (r < cellTreeChance * areaScale) {
            const ox = wx + step * (0.2 + 0.6 * hash2D(wx, wz, world.seed + 41));
            const oz = wz + step * (0.2 + 0.6 * hash2D(wx, wz, world.seed + 53));
            const type =
              biome === BIOMES.BIRCH_FOREST ? 'birch' :
              biome === BIOMES.SNOW_TAIGA ? 'spruce' :
              (biome === BIOMES.FOREST && hash2D(wx, wz, world.seed + 33) < 0.26 ? 'birch' : 'oak');

            const logBlock = type === 'birch' ? BLOCK.BIRCH_LOG : type === 'spruce' ? BLOCK.SPRUCE_LOG : BLOCK.OAK_LOG;
            const leafBlock = type === 'birch' ? BLOCK.BIRCH_LEAVES : type === 'spruce' ? BLOCK.SPRUCE_LEAVES : BLOCK.OAK_LEAVES;
            const leafDef = BLOCK_DEFS[leafBlock];
            const leafTint = leafDef.tintAll ? biome.leafTint : [1, 1, 1];
            const logSide = getBlockFaceTile(logBlock, 'side');
            const logTop = getBlockFaceTile(logBlock, 'top');
            const leafTile = getBlockFaceTile(leafBlock, 'top');

            if (type === 'spruce') {
              const th = 6 + Math.floor(hash2D(wx, wz, world.seed + 11) * 3);
              emitLodBox(ox - 0.5, topY, oz - 0.5, ox + 0.5, topY + th - 1.5, oz + 0.5, logSide, logTop, [1, 1, 1], 0.62, 0.80, false);
              // 3-tier conical spruce pine silhouette
              emitLodBox(ox - 2.1, topY + 2.0, oz - 2.1, ox + 2.1, topY + 4.3, oz + 2.1, leafTile, leafTile, leafTint, 0.66, 0.90, true);
              emitLodBox(ox - 1.4, topY + 4.3, oz - 1.4, ox + 1.4, topY + th + 0.2, oz + 1.4, leafTile, leafTile, leafTint, 0.74, 0.95, false);
              emitLodBox(ox - 0.65, topY + th + 0.2, oz - 0.65, ox + 0.65, topY + th + 2.0, oz + 0.65, leafTile, leafTile, leafTint, 0.84, 1.0, false);
            } else {
              const th = 4.2 + hash2D(wx, wz, world.seed + 12) * 2.6;
              const cr = 1.9 + hash2D(wx, wz, world.seed + 71) * 0.5;
              emitLodBox(ox - 0.5, topY, oz - 0.5, ox + 0.5, topY + th, oz + 0.5, logSide, logTop, [1, 1, 1], 0.65, 0.84, false);
              // 2-tier rounded broadleaf canopy
              emitLodBox(ox - cr, topY + th - 1.4, oz - cr, ox + cr, topY + th + 0.9, oz + cr, leafTile, leafTile, leafTint, 0.68, 0.94, true);
              emitLodBox(ox - cr * 0.6, topY + th + 0.9, oz - cr * 0.6, ox + cr * 0.6, topY + th + 2.3, oz + cr * 0.6, leafTile, leafTile, leafTint, 0.82, 1.0, false);
            }
          }
        }
      }
    }
  }

  if (hasAnyWater) {
    const wy = WATER_LEVEL + 1 - 0.12;
    const iceTile = getBlockFaceTile(BLOCK.ICE, 'top');
    const hasSnowIce = !isCustomMap && biomes.some((b) => b === BIOMES.SNOW_TAIGA);
    if (allWater && !hasSnowIce) {
      emitQuad(
        water,
        [[baseX, wy, baseZ + regionBlocks], [baseX + regionBlocks, wy, baseZ + regionBlocks], [baseX + regionBlocks, wy, baseZ], [baseX, wy, baseZ]],
        [0, 1, 0], [1, 0, 0], regionBlocks, regionBlocks, 8, [1, 1, 1], 1.0
      );
    } else {
      for (let gz = 0; gz < gridN; gz++) {
        for (let gx = 0; gx < gridN;) {
          if (getH(gx, gz) >= WATER_LEVEL) { gx++; continue; }
          const isIce = !isCustomMap && biomes[gz * gridN + gx] === BIOMES.SNOW_TAIGA;
          let span = 1;
          while (
            gx + span < gridN &&
            getH(gx + span, gz) < WATER_LEVEL &&
            ((!isCustomMap && biomes[gz * gridN + gx + span] === BIOMES.SNOW_TAIGA) === isIce)
          ) span++;
          const wx = baseX + gx * step;
          const wz = baseZ + gz * step;
          const ww = span * step;
          if (isIce) {
            emitQuad(
              solid,
              [[wx, WATER_LEVEL + 1, wz + step], [wx + ww, WATER_LEVEL + 1, wz + step], [wx + ww, WATER_LEVEL + 1, wz], [wx, WATER_LEVEL + 1, wz]],
              [0, 1, 0], [1, 0, 0], ww, step, iceTile, [1, 1, 1], 0.0, 0.96, 0.96, 0.0
            );
          } else {
            emitQuad(
              water,
              [[wx, wy, wz + step], [wx + ww, wy, wz + step], [wx + ww, wy, wz], [wx, wy, wz]],
              [0, 1, 0], [1, 0, 0], ww, step, 8, [1, 1, 1], 1.0
            );
          }
          gx += span;
        }
      }
    }
  }

  return {
    solid: packBucket(solid),
    water: packBucket(water),
  };
}
