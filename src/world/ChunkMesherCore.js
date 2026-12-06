// Pure JS Greedy Chunk Mesher (zero Three.js import so Web Workers start instantly)
import {
  CHUNK_SIZE, CHUNK_HEIGHT, ATLAS_GRID, BLOCK, BLOCK_DEFS, TILE,
  getBlockFaceTile, isBlockTransparent
} from '../core/constants.js';
import { blockIndex } from './World.js';

const FACES = [
  {
    name: 'top', axis: 1, sign: 1, dir: [0, 1, 0], tangent: [1, 0, 0],
    uAxis: 0, vAxis: 2, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    aoAxes: [[1, 0, 0], [0, 0, 1]],
  },
  {
    name: 'bottom', axis: 1, sign: -1, dir: [0, -1, 0], tangent: [1, 0, 0],
    uAxis: 0, vAxis: 2, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    aoAxes: [[1, 0, 0], [0, 0, 1]],
  },
  {
    name: 'front', axis: 2, sign: 1, dir: [0, 0, 1], tangent: [1, 0, 0],
    uAxis: 0, vAxis: 1, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    aoAxes: [[1, 0, 0], [0, 1, 0]],
  },
  {
    name: 'back', axis: 2, sign: -1, dir: [0, 0, -1], tangent: [-1, 0, 0],
    uAxis: 0, vAxis: 1, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    aoAxes: [[1, 0, 0], [0, 1, 0]],
  },
  {
    name: 'right', axis: 0, sign: 1, dir: [1, 0, 0], tangent: [0, 0, -1],
    uAxis: 2, vAxis: 1, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    aoAxes: [[0, 0, 1], [0, 1, 0]],
  },
  {
    name: 'left', axis: 0, sign: -1, dir: [-1, 0, 0], tangent: [0, 0, 1],
    uAxis: 2, vAxis: 1, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    aoAxes: [[0, 0, 1], [0, 1, 0]],
  },
];

class FastNeighborReader {
  constructor(world, cx, cz) {
    this.gridBlocks = new Array(9).fill(null);
    this.gridLight = new Array(9).fill(null);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = world.getChunk(cx + dx, cz + dz);
        const idx = (dz + 1) * 3 + (dx + 1);
        if (ch) {
          this.gridBlocks[idx] = ch.blocks;
          this.gridLight[idx] = ch.light;
        }
      }
    }
  }

  hasNeighborBlock(lx, lz) {
    let ox = 1, oz = 1;
    if (lx < 0) ox = 0;
    else if (lx >= CHUNK_SIZE) ox = 2;
    if (lz < 0) oz = 0;
    else if (lz >= CHUNK_SIZE) oz = 2;
    return this.gridBlocks[oz * 3 + ox] !== null;
  }

  getBlock(lx, y, lz) {
    if (y < 0 || y >= CHUNK_HEIGHT) return BLOCK.AIR;
    let ox = 1, oz = 1;
    if (lx < 0) { ox = 0; lx += CHUNK_SIZE; }
    else if (lx >= CHUNK_SIZE) { ox = 2; lx -= CHUNK_SIZE; }
    if (lz < 0) { oz = 0; lz += CHUNK_SIZE; }
    else if (lz >= CHUNK_SIZE) { oz = 2; lz -= CHUNK_SIZE; }
    const arr = this.gridBlocks[oz * 3 + ox];
    return arr ? arr[blockIndex(lx, y, lz)] : BLOCK.AIR;
  }

  getLightByte(lx, y, lz) {
    if (y < 0) return 0;
    if (y >= CHUNK_HEIGHT) return 0xf0;
    let ox = 1, oz = 1;
    if (lx < 0) { ox = 0; lx += CHUNK_SIZE; }
    else if (lx >= CHUNK_SIZE) { ox = 2; lx -= CHUNK_SIZE; }
    if (lz < 0) { oz = 0; lz += CHUNK_SIZE; }
    else if (lz >= CHUNK_SIZE) { oz = 2; lz -= CHUNK_SIZE; }
    const arr = this.gridLight[oz * 3 + ox];
    return arr ? arr[blockIndex(lx, y, lz)] : 0xf0;
  }
}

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

function calcVertexAO(s1, s2, c) {
  if (s1 && s2) return 0.34;
  return 1.0 - ((s1 ? 1 : 0) + (s2 ? 1 : 0) + (c ? 1 : 0)) * 0.22;
}

function isOpaqueAO(reader, lx, y, lz) {
  const b = reader.getBlock(lx, y, lz);
  if (b === BLOCK.AIR) return false;
  const def = BLOCK_DEFS[b];
  return !!(def && def.solid && !def.transparent);
}

export function buildChunkRawBuffers(world, chunk, biomeLookup) {
  const reader = new FastNeighborReader(world, chunk.cx, chunk.cz);
  const solid = createBucket();
  const cutout = createBucket();
  const glass = createBucket();
  const water = createBucket();

  const baseX = chunk.cx * CHUNK_SIZE;
  const baseZ = chunk.cz * CHUNK_SIZE;
  const tileStep = 1.0 / ATLAS_GRID;
  const eps = 0.0007;

  let maxY = 0;
  for (let i = chunk.blocks.length - 1; i >= 0; i--) {
    if (chunk.blocks[i] !== BLOCK.AIR) {
      maxY = Math.min(CHUNK_HEIGHT - 1, Math.floor(i / (CHUNK_SIZE * CHUNK_SIZE)) + 1);
      break;
    }
  }

  const mask = new Array(CHUNK_SIZE * CHUNK_HEIGHT);
  const maskData = new Array(CHUNK_SIZE * CHUNK_HEIGHT);

  const pushQuad = (bucket, face, bx, by, bz, w, h, tile, tint, aos, skys, blks, flags, isWaterTop = false) => {
    const tx = tile % ATLAS_GRID;
    const ty = Math.floor(tile / ATLAS_GRID);
    const u0 = tx * tileStep + eps;
    const du = tileStep - eps * 2;
    const vBot = 1.0 - (ty + 1) * tileStep + eps;
    const dv = tileStep - eps * 2;

    const vStart = bucket.positions.length / 3;
    const topDrop = isWaterTop ? -0.12 : 0.0;

    let c0, c1, c2, c3, uv0, uv1, uv2, uv3;
    if (face.name === 'top') {
      c0 = [bx, by + 1 + topDrop, bz + h]; c1 = [bx + w, by + 1 + topDrop, bz + h];
      c2 = [bx + w, by + 1 + topDrop, bz]; c3 = [bx, by + 1 + topDrop, bz];
      uv0 = [0, 0]; uv1 = [w, 0]; uv2 = [w, h]; uv3 = [0, h];
    } else if (face.name === 'bottom') {
      c0 = [bx, by, bz]; c1 = [bx + w, by, bz];
      c2 = [bx + w, by, bz + h]; c3 = [bx, by, bz + h];
      uv0 = [0, h]; uv1 = [w, h]; uv2 = [w, 0]; uv3 = [0, 0];
    } else if (face.name === 'front') {
      c0 = [bx, by, bz + 1]; c1 = [bx + w, by, bz + 1];
      c2 = [bx + w, by + h, bz + 1]; c3 = [bx, by + h, bz + 1];
      uv0 = [0, 0]; uv1 = [w, 0]; uv2 = [w, h]; uv3 = [0, h];
    } else if (face.name === 'back') {
      c0 = [bx + w, by, bz]; c1 = [bx, by, bz];
      c2 = [bx, by + h, bz]; c3 = [bx + w, by + h, bz];
      uv0 = [0, 0]; uv1 = [w, 0]; uv2 = [w, h]; uv3 = [0, h];
    } else if (face.name === 'right') {
      c0 = [bx + 1, by, bz + w]; c1 = [bx + 1, by, bz];
      c2 = [bx + 1, by + h, bz]; c3 = [bx + 1, by + h, bz + w];
      uv0 = [0, 0]; uv1 = [w, 0]; uv2 = [w, h]; uv3 = [0, h];
    } else {
      c0 = [bx, by, bz]; c1 = [bx, by, bz + w];
      c2 = [bx, by + h, bz + w]; c3 = [bx, by + h, bz];
      uv0 = [0, 0]; uv1 = [w, 0]; uv2 = [w, h]; uv3 = [0, h];
    }

    const pts = [c0, c1, c2, c3];
    const uvs = [uv0, uv1, uv2, uv3];
    for (let i = 0; i < 4; i++) {
      bucket.positions.push(pts[i][0], pts[i][1], pts[i][2]);
      bucket.normals.push(face.dir[0], face.dir[1], face.dir[2]);
      bucket.tangents.push(face.tangent[0], face.tangent[1], face.tangent[2]);
      bucket.uvs.push(uvs[i][0], uvs[i][1]);
      bucket.tileBounds.push(u0, vBot, du, dv);
      bucket.colors.push(tint[0], tint[1], tint[2]);
      bucket.aoLight.push(aos[i], skys[i], blks[i], flags);
    }

    if (aos[0] + aos[2] > aos[1] + aos[3]) {
      bucket.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
    } else {
      bucket.indices.push(vStart + 1, vStart + 2, vStart + 3, vStart + 1, vStart + 3, vStart);
    }
  };

  const computeFaceLighting = (face, lx, y, lz, def) => {
    const nx = lx + face.dir[0];
    const ny = y + face.dir[1];
    const nz = lz + face.dir[2];
    const nbByte = reader.getLightByte(nx, ny, nz);
    const baseSky = ((nbByte >> 4) & 15) / 15;
    const baseBlk = Math.max(nbByte & 15, def.light || 0) / 15;

    if (def.renderType !== 'solid') {
      return {
        aos: [1, 1, 1, 1],
        skys: [baseSky, baseSky, baseSky, baseSky],
        blks: [baseBlk, baseBlk, baseBlk, baseBlk],
        key: `${(nbByte >> 4) & 15}_${Math.max(nbByte & 15, def.light || 0)}_F`,
      };
    }

    const aos = [1, 1, 1, 1];
    const skys = [baseSky, baseSky, baseSky, baseSky];
    const blks = [baseBlk, baseBlk, baseBlk, baseBlk];
    const ax1 = face.aoAxes[0];
    const ax2 = face.aoAxes[1];

    let aoPack = 0, skyPack = 0, blkPack = 0;
    for (let c = 0; c < 4; c++) {
      const corner = face.corners[c];
      const s1 = ((corner[0] - 0.5) * ax1[0] + (corner[1] - 0.5) * ax1[1] + (corner[2] - 0.5) * ax1[2]) > 0 ? 1 : -1;
      const s2 = ((corner[0] - 0.5) * ax2[0] + (corner[1] - 0.5) * ax2[1] + (corner[2] - 0.5) * ax2[2]) > 0 ? 1 : -1;

      const p1x = nx + ax1[0] * s1, p1y = ny + ax1[1] * s1, p1z = nz + ax1[2] * s1;
      const p2x = nx + ax2[0] * s2, p2y = ny + ax2[1] * s2, p2z = nz + ax2[2] * s2;
      const pcx = nx + ax1[0] * s1 + ax2[0] * s2;
      const pcy = ny + ax1[1] * s1 + ax2[1] * s2;
      const pcz = nz + ax1[2] * s1 + ax2[2] * s2;

      const occ1 = isOpaqueAO(reader, p1x, p1y, p1z);
      const occ2 = isOpaqueAO(reader, p2x, p2y, p2z);
      const occC = isOpaqueAO(reader, pcx, pcy, pcz);
      const ao = calcVertexAO(occ1, occ2, occC);

      let skySum = baseSky, blkSum = baseBlk, cnt = 1;
      if (!occ1) { const b = reader.getLightByte(p1x, p1y, p1z); skySum += ((b >> 4) & 15) / 15; blkSum += (b & 15) / 15; cnt++; }
      if (!occ2) { const b = reader.getLightByte(p2x, p2y, p2z); skySum += ((b >> 4) & 15) / 15; blkSum += (b & 15) / 15; cnt++; }
      if (!(occ1 && occ2) && !occC) { const b = reader.getLightByte(pcx, pcy, pcz); skySum += ((b >> 4) & 15) / 15; blkSum += (b & 15) / 15; cnt++; }

      aos[c] = ao;
      skys[c] = skySum / cnt;
      blks[c] = def.light ? Math.max(def.light / 15, blkSum / cnt) : (blkSum / cnt);

      aoPack = (aoPack << 2) | (Math.round((1 - ao) * 4.5) & 3);
      skyPack = (skyPack << 4) | (Math.round(skys[c] * 15) & 15);
      blkPack = (blkPack << 4) | (Math.round(blks[c] * 15) & 15);
    }

    const uniformAO = aos[0] === aos[1] && aos[1] === aos[2] && aos[2] === aos[3];
    const uniformSky = Math.abs(skys[0] - skys[1]) < 0.03 && Math.abs(skys[1] - skys[2]) < 0.03 && Math.abs(skys[2] - skys[3]) < 0.03;
    const uniformBlk = Math.abs(blks[0] - blks[1]) < 0.03 && Math.abs(blks[1] - blks[2]) < 0.03 && Math.abs(blks[2] - blks[3]) < 0.03;

    return {
      aos, skys, blks,
      key: (uniformAO && uniformSky && uniformBlk) ? `U_${aoPack}_${skyPack}_${blkPack}` : null,
    };
  };

  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const sliceCount = face.axis === 1 ? (maxY + 1) : CHUNK_SIZE;
    const uMax = CHUNK_SIZE;
    const vMax = face.vAxis === 1 ? (maxY + 1) : CHUNK_SIZE;

    for (let d = 0; d < sliceCount; d++) {
      for (let v = 0; v < vMax; v++) {
        for (let u = 0; u < uMax; u++) {
          let lx, y, lz;
          if (face.axis === 1) { lx = u; y = d; lz = v; }
          else if (face.axis === 2) { lx = u; y = v; lz = d; }
          else { lx = d; y = v; lz = u; }

          const mIdx = v * uMax + u;
          mask[mIdx] = null;

          const blockId = chunk.blocks[blockIndex(lx, y, lz)];
          if (blockId === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[blockId];
          if (!def || def.renderType === 'none' || def.renderType === 'cross' || def.renderType === 'torch') continue;

          const nx = lx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = lz + face.dir[2];
          const nb = reader.getBlock(nx, ny, nz);

          if (def.renderType === 'water') {
            if (nb === BLOCK.WATER) continue;
            // NEVER emit vertical water walls into unloaded neighbor chunks (eliminates teal chunk-seam bars!)
            if (f !== 0 && !reader.hasNeighborBlock(nx, nz)) continue;
            if (f !== 0 && !isBlockTransparent(nb)) continue;
            const lByte = reader.getLightByte(nx, ny, nz);
            const baseSky = ((lByte >> 4) & 15) / 15;
            const baseBlk = (lByte & 15) / 15;
            const isTop = f === 0 && nb !== BLOCK.WATER;

            if (isTop) {
              // Smooth 4-corner bilinear lighting on water surface (eliminates square grid light steps!)
              const skys = [baseSky, baseSky, baseSky, baseSky];
              const blks = [baseBlk, baseBlk, baseBlk, baseBlk];
              for (let c = 0; c < 4; c++) {
                const corner = face.corners[c];
                const sx = corner[0] > 0.5 ? 1 : -1;
                const sz = corner[2] > 0.5 ? 1 : -1;
                const o1 = isOpaqueAO(reader, nx + sx, ny, nz);
                const o2 = isOpaqueAO(reader, nx, ny, nz + sz);
                const oC = isOpaqueAO(reader, nx + sx, ny, nz + sz);
                let sSum = baseSky, bSum = baseBlk, cnt = 1;
                if (!o1) { const b = reader.getLightByte(nx + sx, ny, nz); sSum += ((b >> 4) & 15) / 15; bSum += (b & 15) / 15; cnt++; }
                if (!o2) { const b = reader.getLightByte(nx, ny, nz + sz); sSum += ((b >> 4) & 15) / 15; bSum += (b & 15) / 15; cnt++; }
                if (!(o1 && o2) && !oC) { const b = reader.getLightByte(nx + sx, ny, nz + sz); sSum += ((b >> 4) & 15) / 15; bSum += (b & 15) / 15; cnt++; }
                skys[c] = sSum / cnt;
                blks[c] = bSum / cnt;
              }
              const uSky = Math.abs(skys[0] - skys[1]) < 0.02 && Math.abs(skys[1] - skys[2]) < 0.02 && Math.abs(skys[2] - skys[3]) < 0.02;
              const uBlk = Math.abs(blks[0] - blks[1]) < 0.02 && Math.abs(blks[1] - blks[2]) < 0.02 && Math.abs(blks[2] - blks[3]) < 0.02;
              if (!uSky || !uBlk) {
                pushQuad(water, face, baseX + lx, y, baseZ + lz, 1, 1, 8, [1, 1, 1], [1, 1, 1, 1], skys, blks, 1.0, true);
                continue;
              }
              mask[mIdx] = `W_1_${Math.round(skys[0] * 15)}_${Math.round(blks[0] * 15)}`;
              maskData[mIdx] = {
                bucket: water, tile: 8, tint: [1, 1, 1],
                aos: [1, 1, 1, 1], skys, blks,
                flags: 1.0, isWaterTop: true, maxSpan: 16,
              };
            } else {
              mask[mIdx] = `W_0_${(lByte >> 4) & 15}_${lByte & 15}`;
              maskData[mIdx] = {
                bucket: water, tile: 8, tint: [1, 1, 1],
                aos: [1, 1, 1, 1], skys: [baseSky, baseSky, baseSky, baseSky], blks: [baseBlk, baseBlk, baseBlk, baseBlk],
                flags: 0.0, isWaterTop: false, maxSpan: 16,
              };
            }
            continue;
          }

          const nbDef = BLOCK_DEFS[nb];
          if (def.renderType === 'solid') {
            if (nb !== BLOCK.AIR && nbDef && !nbDef.transparent) continue;
          } else if (def.renderType === 'glass') {
            if (nb === blockId) continue;
            if (nb !== BLOCK.AIR && nbDef && !nbDef.transparent) continue;
          } else if (def.renderType === 'cutout') {
            // Skip hidden interior cube walls between touching identical leaf blocks -> 65% less RAM & airier canopies!
            if (nb === blockId) continue;
            if (nb !== BLOCK.AIR && nbDef && !nbDef.transparent) continue;
          }

          const targetBucket = def.renderType === 'cutout' ? cutout : def.renderType === 'glass' ? glass : solid;
          const tile = getBlockFaceTile(blockId, face.name);
          const biomeId = chunk.biomes[lz * CHUNK_SIZE + lx];
          const biome = biomeLookup(biomeId);
          let tint = [1, 1, 1];
          if (def.tintTop && face.name === 'top') tint = biome.grassTint;
          else if (def.tintAll) tint = biome.leafTint;

          const fl = computeFaceLighting(face, lx, y, lz, def);
          const flags = (def.wind ? 1.0 : 0.0) + (def.emissive ? 2.0 : 0.0);

          if (!fl.key || def.wind) {
            pushQuad(targetBucket, face, baseX + lx, y, baseZ + lz, 1, 1, tile, tint, fl.aos, fl.skys, fl.blks, flags, false);
          } else {
            mask[mIdx] = `${def.renderType}_${tile}_${biomeId}_${fl.key}_${flags}`;
            maskData[mIdx] = {
              bucket: targetBucket, tile, tint,
              aos: fl.aos, skys: fl.skys, blks: fl.blks,
              flags, isWaterTop: false, maxSpan: 16,
            };
          }
        }
      }

      for (let v = 0; v < vMax; v++) {
        for (let u = 0; u < uMax;) {
          const mIdx = v * uMax + u;
          const key = mask[mIdx];
          if (!key) { u++; continue; }

          const md = maskData[mIdx];
          const maxSpan = md.maxSpan;
          let w = 1;
          while (u + w < uMax && w < maxSpan && mask[v * uMax + (u + w)] === key) w++;

          let h = 1;
          let done = false;
          while (v + h < vMax && h < maxSpan && !done) {
            for (let k = 0; k < w; k++) {
              if (mask[(v + h) * uMax + (u + k)] !== key) { done = true; break; }
            }
            if (!done) h++;
          }

          for (let dv = 0; dv < h; dv++) {
            for (let du = 0; du < w; du++) mask[(v + dv) * uMax + (u + du)] = null;
          }

          let lx, y, lz;
          if (face.axis === 1) { lx = u; y = d; lz = v; }
          else if (face.axis === 2) { lx = u; y = v; lz = d; }
          else { lx = d; y = v; lz = u; }

          pushQuad(md.bucket, face, baseX + lx, y, baseZ + lz, w, h, md.tile, md.tint, md.aos, md.skys, md.blks, md.flags, md.isWaterTop);
          u += w;
        }
      }
    }
  }

  for (let y = 0; y <= maxY; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const blockId = chunk.blocks[blockIndex(lx, y, lz)];
        if (blockId === BLOCK.AIR) continue;
        const def = BLOCK_DEFS[blockId];
        if (!def) continue;
        if (def.renderType === 'cross') {
          const tile = getBlockFaceTile(blockId, 'side');
          const lByte = reader.getLightByte(lx, y, lz);
          const biome = biomeLookup(chunk.biomes[lz * CHUNK_SIZE + lx]);
          const tint = def.tintAll ? biome.grassTint : [1, 1, 1];
          addCrossQuad(
            cutout, baseX + lx, y, wz, tile, tileStep, eps, tint,
            ((lByte >> 4) & 15) / 15, (lByte & 15) / 15,
            blockId === BLOCK.TALL_GRASS
          );
        } else if (def.renderType === 'torch') {
          addTorchGeometry(cutout, baseX + lx, y, wz, getBlockFaceTile(blockId, 'side'), tileStep, eps);
        } else if (blockId === BLOCK.OAK_LEAVES || blockId === BLOCK.BIRCH_LEAVES || blockId === BLOCK.SPRUCE_LEAVES) {
          // Better-Foliage 3D Bushy Leaf Fronds on outer exposed canopy blocks -> dissolves rigid square corners!
          const exposed =
            reader.getBlock(lx, y + 1, lz) === BLOCK.AIR ||
            reader.getBlock(lx, y - 1, lz) === BLOCK.AIR ||
            reader.getBlock(lx + 1, y, lz) === BLOCK.AIR ||
            reader.getBlock(lx - 1, y, lz) === BLOCK.AIR ||
            reader.getBlock(lx, y, lz + 1) === BLOCK.AIR ||
            reader.getBlock(lx, y, lz - 1) === BLOCK.AIR;
          if (exposed) {
            const frondTile =
              blockId === BLOCK.BIRCH_LEAVES ? TILE.BIRCH_FROND :
              blockId === BLOCK.SPRUCE_LEAVES ? TILE.SPRUCE_FROND : TILE.OAK_FROND;
            const biome = biomeLookup(chunk.biomes[lz * CHUNK_SIZE + lx]);
            const tint = def.tintAll ? biome.leafTint : [1, 1, 1];
            const lTop = reader.getLightByte(lx, y + 1, lz);
            const lCur = reader.getLightByte(lx, y, lz);
            const sky = Math.max((lTop >> 4) & 15, (lCur >> 4) & 15) / 15;
            const blk = Math.max(lTop & 15, lCur & 15) / 15;
            addBushyLeafFronds(cutout, baseX + lx, y, wz, frondTile, tileStep, eps, tint, sky, blk);
          }
        }
      }
    }
  }

  return {
    solid: packBucket(solid),
    cutout: packBucket(cutout),
    glass: packBucket(glass),
    water: packBucket(water),
  };
}

function hashVoxel3(x, y, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// 3D Bushy Volumetric Leaf Fronds protruding organically beyond flat leaf cube faces!
function addBushyLeafFronds(bucket, wx, wy, wz, tile, tileStep, eps, tint, sky, blk) {
  const tx = tile % ATLAS_GRID;
  const ty = Math.floor(tile / ATLAS_GRID);
  const u0 = tx * tileStep + eps;
  const du = tileStep - eps * 2;
  const vBot = 1.0 - (ty + 1) * tileStep + eps;
  const dv = tileStep - eps * 2;

  const h1 = hashVoxel3(wx, wy, wz);
  const h2 = hashVoxel3(wx + 19, wy - 7, wz + 31);
  const h3 = hashVoxel3(wx - 11, wy + 13, wz - 23);

  const cx = wx + 0.5 + (h1 - 0.5) * 0.16;
  const cy = wy + 0.5 + (h2 - 0.5) * 0.14;
  const cz = wz + 0.5 + (h3 - 0.5) * 0.16;

  const baseYaw = h1 * Math.PI;
  const halfW = 0.78 + h2 * 0.14;
  const halfH = 0.74 + h3 * 0.14;
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];

  // 2 intersecting angled organic leaf frond planes per outer leaf block
  for (let p = 0; p < 2; p++) {
    const yaw = baseYaw + p * (Math.PI * 0.5) + (p === 1 ? (h3 - 0.5) * 0.25 : 0);
    const tilt = (p === 0 ? 1 : -1) * (0.16 + h2 * 0.16);
    const rx = Math.cos(yaw) * halfW;
    const rz = Math.sin(yaw) * halfW;
    const txOff = -Math.sin(yaw) * Math.sin(tilt) * halfH;
    const tzOff = Math.cos(yaw) * Math.sin(tilt) * halfH;
    const tyOff = Math.cos(tilt) * halfH;

    const pts = [
      [cx - rx - txOff, cy - tyOff, cz - rz - tzOff],
      [cx + rx - txOff, cy - tyOff, cz + rz - tzOff],
      [cx + rx + txOff, cy + tyOff, cz + rz + tzOff],
      [cx - rx + txOff, cy + tyOff, cz - rz + tzOff],
    ];
    // Soft upward-rounded foliage normal so sunlight wraps organically around the tree crown
    const nx = -Math.sin(yaw) * 0.35;
    const nz = Math.cos(yaw) * 0.35;
    const vStart = bucket.positions.length / 3;
    for (let i = 0; i < 4; i++) {
      bucket.positions.push(pts[i][0], pts[i][1], pts[i][2]);
      bucket.normals.push(nx, 0.90, nz);
      bucket.tangents.push(Math.cos(yaw), 0, Math.sin(yaw));
      bucket.uvs.push(uvs[i][0], uvs[i][1]);
      bucket.tileBounds.push(u0, vBot, du, dv);
      bucket.colors.push(tint[0], tint[1], tint[2]);
      const ao = i >= 2 ? 1.0 : 0.74;
      bucket.aoLight.push(ao, sky, blk, 1.0);
    }
    bucket.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
  }
}

function addCrossQuad(bucket, wx, wy, wz, tile, tileStep, eps, tint, sky, blk, isTallGrass = false) {
  const tx = tile % ATLAS_GRID;
  const ty = Math.floor(tile / ATLAS_GRID);
  const u0 = tx * tileStep + eps;
  const du = tileStep - eps * 2;
  const vBot = 1.0 - (ty + 1) * tileStep + eps;
  const dv = tileStep - eps * 2;

  const h1 = hashVoxel3(wx, wy, wz);
  const h2 = hashVoxel3(wx + 37, wy, wz - 17);
  const h3 = hashVoxel3(wx - 29, wy + 5, wz + 43);

  // Natural per-tuft position jitter, rotation, and height variation (breaks rigid grid look!)
  const cx = wx + 0.5 + (h1 - 0.5) * 0.34;
  const cz = wz + 0.5 + (h2 - 0.5) * 0.34;
  const baseYaw = h3 * Math.PI;
  const halfW = isTallGrass ? (0.46 + h1 * 0.14) : (0.36 + h1 * 0.08);
  const height = isTallGrass ? (0.76 + h2 * 0.42) : (0.78 + h2 * 0.24);
  const planes = isTallGrass ? 3 : 2;
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];

  for (let p = 0; p < planes; p++) {
    const ang = baseYaw + (p * Math.PI) / planes;
    const dx = Math.cos(ang) * halfW;
    const dz = Math.sin(ang) * halfW;
    const lean = isTallGrass ? 0.08 : 0.04;
    const lx = -Math.sin(ang) * lean * (p % 2 === 0 ? 1 : -1);
    const lz = Math.cos(ang) * lean * (p % 2 === 0 ? 1 : -1);

    const pts = [
      [cx - dx, wy, cz - dz],
      [cx + dx, wy, cz + dz],
      [cx + dx + lx, wy + height, cz + dz + lz],
      [cx - dx + lx, wy + height, cz - dz + lz],
    ];
    const vStart = bucket.positions.length / 3;
    for (let i = 0; i < 4; i++) {
      bucket.positions.push(pts[i][0], pts[i][1], pts[i][2]);
      bucket.normals.push(0, 1, 0);
      bucket.tangents.push(Math.cos(ang), 0, Math.sin(ang));
      bucket.uvs.push(uvs[i][0], uvs[i][1]);
      bucket.tileBounds.push(u0, vBot, du, dv);
      bucket.colors.push(tint[0], tint[1], tint[2]);
      // Bit 0 (1.0) = wind sway on tips; Bit 2 (4.0) = ground cross-plant (skips noisy sub-texel shadow casting!)
      bucket.aoLight.push(i >= 2 ? 1.0 : 0.72, sky, blk, (i >= 2 ? 1.0 : 0.0) + 4.0);
    }
    bucket.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
  }
}

function addTorchGeometry(bucket, wx, wy, wz, tile, tileStep, eps) {
  const tx = tile % ATLAS_GRID;
  const ty = Math.floor(tile / ATLAS_GRID);
  const u0 = tx * tileStep + eps;
  const du = tileStep - eps * 2;
  const vBot = 1.0 - (ty + 1) * tileStep + eps;
  const dv = tileStep - eps * 2;

  const x0 = wx + 0.43, x1 = wx + 0.57;
  const y0 = wy, y1 = wy + 0.66;
  const z0 = wz + 0.43, z1 = wz + 0.57;

  const boxFaces = [
    { v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1] },
    { v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], n: [0, 0, -1] },
    { v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], n: [1, 0, 0] },
    { v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], n: [-1, 0, 0] },
    { v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], n: [0, 1, 0] },
  ];
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];

  for (let f = 0; f < boxFaces.length; f++) {
    const bf = boxFaces[f];
    const vStart = bucket.positions.length / 3;
    const isTop = f === 4;
    for (let i = 0; i < 4; i++) {
      bucket.positions.push(bf.v[i][0], bf.v[i][1], bf.v[i][2]);
      bucket.normals.push(bf.n[0], bf.n[1], bf.n[2]);
      bucket.tangents.push(1, 0, 0);
      const u = 0.42 + uvs[i][0] * 0.16;
      const v = isTop ? (0.85 + uvs[i][1] * 0.14) * 0.75 : (uvs[i][1] * 0.75);
      bucket.uvs.push(u, v);
      bucket.tileBounds.push(u0, vBot, du, dv);
      bucket.colors.push(1, 1, 1);
      bucket.aoLight.push(1.0, 1.0, 1.0, 2.0);
    }
    bucket.indices.push(vStart, vStart + 1, vStart + 2, vStart, vStart + 2, vStart + 3);
  }
}
