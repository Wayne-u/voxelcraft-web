import * as THREE from 'three';
import { CHUNK_SIZE } from '../core/constants.js';
import { chunkKey } from '../world/World.js';
import { buildChunkMeshes, buffersToGeometry } from '../world/ChunkMesher.js';
import { LOD_REGION_CHUNKS } from '../world/FarLodBuilder.js';

function buildSortedGridOffsets(maxR) {
  const arr = [];
  for (let dx = -maxR; dx <= maxR; dx++) {
    for (let dz = -maxR; dz <= maxR; dz++) {
      arr.push({ dx, dz, d2: dx * dx + dz * dz });
    }
  }
  arr.sort((a, b) => a.d2 - b.d2);
  return arr;
}

// Manages 2-tier disjoint chunk streaming: inner full-detail chunks + outer 3x3 Super-Region Far-LODs
export class ChunkStreamManager {
  constructor(game) {
    this.game = game;
    this.chunkMeshMap = new Map();
    this.lodRegionMap = new Map();
    this.pendingRegionChunks = new Map();
    this.spiralOffsets = buildSortedGridOffsets(10);
    this.regionOffsets = buildSortedGridOffsets(14);
    this.lastPlayerChunkX = null;
    this.lastPlayerChunkZ = null;
    this.fullChunkCount = 0;
    this.lodChunkCount = 0;

    this.reflectionHidden = [];
    this.reflectionHooks = {
      isCameraUnderwater: false,
      onBeforeReflection: () => {
        if (!game.player) return;
        const pcx = Math.floor(game.player.position.x / CHUNK_SIZE);
        const pcz = Math.floor(game.player.position.z / CHUNK_SIZE);
        this.reflectionHidden.length = 0;
        for (const entry of this.chunkMeshMap.values()) {
          if (entry.cutout && entry.cutout.visible) {
            const dx = entry.cx - pcx;
            const dz = entry.cz - pcz;
            if (dx * dx + dz * dz > 56) {
              entry.cutout.visible = false;
              this.reflectionHidden.push(entry.cutout);
            }
          }
        }
      },
      onAfterReflection: () => {
        for (let i = 0; i < this.reflectionHidden.length; i++) {
          this.reflectionHidden[i].visible = true;
        }
        this.reflectionHidden.length = 0;
      },
    };
  }

  getInnerRegionRadius(rd = this.game.settings.renderDistance) {
    return rd >= 14 ? 2 : 1;
  }

  invalidatePlayerChunk() {
    this.lastPlayerChunkX = null;
    this.lastPlayerChunkZ = null;
  }

  disposeChunkEntry(entry) {
    if (!entry) return;
    const g = this.game;
    const drop = (scene, mesh) => {
      if (!mesh) return;
      scene.remove(mesh);
      mesh.geometry?.dispose();
    };
    drop(g.opaqueScene, entry.solid);
    drop(g.opaqueScene, entry.cutout);
    drop(g.overlayScene, entry.glass);
    drop(g.waterScene, entry.water);
    if (entry.shSolid) g.shadowScene.remove(entry.shSolid);
    if (entry.shCutout) g.shadowScene.remove(entry.shCutout);
  }

  disposeLodRegion(key) {
    const reg = this.lodRegionMap.get(key);
    if (!reg) return;
    const g = this.game;
    if (reg.solid) { g.opaqueScene.remove(reg.solid); reg.solid.geometry?.dispose(); }
    if (reg.water) { g.waterScene.remove(reg.water); reg.water.geometry?.dispose(); }
    if (reg.shSolid) g.shadowScene.remove(reg.shSolid);
    this.lodRegionMap.delete(key);
    this.lodChunkCount = this.lodRegionMap.size * (LOD_REGION_CHUNKS * LOD_REGION_CHUNKS);
  }

  clearAll() {
    for (const entry of this.chunkMeshMap.values()) this.disposeChunkEntry(entry);
    this.chunkMeshMap.clear();
    for (const key of Array.from(this.lodRegionMap.keys())) this.disposeLodRegion(key);
    for (const list of this.pendingRegionChunks.values()) {
      for (const item of list) {
        item.geoms.solid?.dispose();
        item.geoms.cutout?.dispose();
        item.geoms.glass?.dispose();
        item.geoms.water?.dispose();
      }
    }
    this.pendingRegionChunks.clear();
    this.fullChunkCount = 0;
    this.lodChunkCount = 0;
    this.invalidatePlayerChunk();
  }

  mountChunkGeometries(cx, cz, geoms, pcx, pcz) {
    const g = this.game;
    const key = chunkKey(cx, cz);
    const old = this.chunkMeshMap.get(key);
    if (old) this.disposeChunkEntry(old);

    const entry = { cx, cz, solid: null, cutout: null, glass: null, water: null, shSolid: null, shCutout: null };
    const inShadowRange = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) <= 8;

    if (geoms.solid) {
      entry.solid = new THREE.Mesh(geoms.solid, g.solidMat);
      g.opaqueScene.add(entry.solid);
      entry.shSolid = new THREE.Mesh(geoms.solid, g.shadowSolidMat);
      entry.shSolid.visible = inShadowRange;
      g.shadowScene.add(entry.shSolid);
    }
    if (geoms.cutout) {
      entry.cutout = new THREE.Mesh(geoms.cutout, g.cutoutMat);
      g.opaqueScene.add(entry.cutout);
      entry.shCutout = new THREE.Mesh(geoms.cutout, g.shadowCutoutMat);
      entry.shCutout.visible = inShadowRange;
      g.shadowScene.add(entry.shCutout);
    }
    if (geoms.glass) {
      entry.glass = new THREE.Mesh(geoms.glass, g.glassMat);
      g.overlayScene.add(entry.glass);
    }
    if (geoms.water) {
      entry.water = new THREE.Mesh(geoms.water, g.waterMat);
      g.waterScene.add(entry.water);
    }

    this.chunkMeshMap.set(key, entry);
    this.fullChunkCount = this.chunkMeshMap.size;
  }

  rebuildChunkMesh(chunk, pcx = 0, pcz = 0) {
    const geoms = buildChunkMeshes(this.game.world, chunk);
    this.mountChunkGeometries(chunk.cx, chunk.cz, geoms, pcx, pcz);
    chunk.dirty = false;
  }

  ensureImmediateAround(worldX, worldZ) {
    const tcx = Math.floor(worldX / CHUNK_SIZE);
    const tcz = Math.floor(worldZ / CHUNK_SIZE);
    const clearedRegions = new Set();
    for (let cx = tcx - 1; cx <= tcx + 1; cx++) {
      for (let cz = tcz - 1; cz <= tcz + 1; cz++) {
        this.game.world.getOrCreateChunk(cx, cz);
        const rk = `${Math.floor(cx / LOD_REGION_CHUNKS)},${Math.floor(cz / LOD_REGION_CHUNKS)}`;
        if (!clearedRegions.has(rk)) {
          clearedRegions.add(rk);
          // Dispose any overlapping Far-LOD region so immediate full-detail chunks never Z-fight after teleport!
          if (this.pendingRegionChunks.has(rk)) {
            this.flushPendingRegionChunks(rk, tcx, tcz);
          } else if (this.lodRegionMap.has(rk)) {
            this.disposeLodRegion(rk);
          }
        }
      }
    }
    for (let cx = tcx - 1; cx <= tcx + 1; cx++) {
      for (let cz = tcz - 1; cz <= tcz + 1; cz++) {
        const ch = this.game.world.getChunk(cx, cz);
        if (ch && (!this.chunkMeshMap.has(chunkKey(cx, cz)) || ch.dirty)) {
          this.rebuildChunkMesh(ch, tcx, tcz);
        }
      }
    }
    if (this.game.pipeline) this.game.pipeline.farShadowDirty = true;
  }

  flushPendingRegionChunks(regKey, pcx, pcz) {
    const pending = this.pendingRegionChunks.get(regKey);
    if (!pending) return;
    this.disposeLodRegion(regKey);
    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      this.mountChunkGeometries(item.cx, item.cz, item.geoms, pcx, pcz);
    }
    this.pendingRegionChunks.delete(regKey);
    if (this.game.pipeline) this.game.pipeline.farShadowDirty = true;
  }

  installWorkerChunkResult(res, pcx, pcz) {
    const g = this.game;
    const { cx, cz, blocks, light, biomes, heightMap, raw } = res;
    const prx = Math.floor(pcx / LOD_REGION_CHUNKS);
    const prz = Math.floor(pcz / LOD_REGION_CHUNKS);
    const innerRegR = this.getInnerRegionRadius();
    const rx = Math.floor(cx / LOD_REGION_CHUNKS);
    const rz = Math.floor(cz / LOD_REGION_CHUNKS);
    if (Math.max(Math.abs(rx - prx), Math.abs(rz - prz)) > innerRegR) return;

    const chunk = g.world.installWorkerChunk(cx, cz, blocks, light, biomes, heightMap);
    const geoms = {
      solid: buffersToGeometry(raw.solid),
      cutout: buffersToGeometry(raw.cutout),
      glass: buffersToGeometry(raw.glass),
      water: buffersToGeometry(raw.water),
    };
    chunk.dirty = false;

    const regKey = `${rx},${rz}`;
    if (this.lodRegionMap.has(regKey)) {
      let list = this.pendingRegionChunks.get(regKey);
      if (!list) {
        list = [];
        this.pendingRegionChunks.set(regKey, list);
      }
      const existingIdx = list.findIndex((it) => it.cx === cx && it.cz === cz);
      if (existingIdx >= 0) {
        const old = list[existingIdx];
        old.geoms.solid?.dispose();
        old.geoms.cutout?.dispose();
        old.geoms.glass?.dispose();
        old.geoms.water?.dispose();
        list[existingIdx] = { cx, cz, geoms };
      } else {
        list.push({ cx, cz, geoms });
      }

      const nearPlayer = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) <= 1;
      if (list.length >= LOD_REGION_CHUNKS * LOD_REGION_CHUNKS || nearPlayer) {
        this.flushPendingRegionChunks(regKey, pcx, pcz);
      }
    } else {
      this.mountChunkGeometries(cx, cz, geoms, pcx, pcz);
      if (g.pipeline) g.pipeline.farShadowDirty = true;
    }

    if (Math.abs(cx - pcx) <= 2 && Math.abs(cz - pcz) <= 2) {
      g.pointLights?.markDirty();
    }
  }

  installWorkerLodRegion(res, pcx, pcz) {
    const g = this.game;
    const { rx, rz, step = 4, raw } = res;
    const prx = Math.floor(pcx / LOD_REGION_CHUNKS);
    const prz = Math.floor(pcz / LOD_REGION_CHUNKS);
    const innerRegR = this.getInnerRegionRadius();
    if (Math.max(Math.abs(rx - prx), Math.abs(rz - prz)) <= innerRegR) return;

    const key = `${rx},${rz}`;
    this.disposeLodRegion(key);

    const cBaseX = rx * LOD_REGION_CHUNKS;
    const cBaseZ = rz * LOD_REGION_CHUNKS;
    for (let dz = 0; dz < LOD_REGION_CHUNKS; dz++) {
      for (let dx = 0; dx < LOD_REGION_CHUNKS; dx++) {
        const ck = chunkKey(cBaseX + dx, cBaseZ + dz);
        const oldChunk = this.chunkMeshMap.get(ck);
        if (oldChunk) {
          this.disposeChunkEntry(oldChunk);
          this.chunkMeshMap.delete(ck);
        }
      }
    }
    this.fullChunkCount = this.chunkMeshMap.size;

    const entry = { rx, rz, step, solid: null, water: null, shSolid: null };
    const solidGeo = buffersToGeometry(raw.solid);
    const waterGeo = buffersToGeometry(raw.water);
    const regCheb = Math.max(Math.abs(rx - prx), Math.abs(rz - prz));
    if (solidGeo) {
      entry.solid = new THREE.Mesh(solidGeo, g.solidMat);
      g.opaqueScene.add(entry.solid);
      entry.shSolid = new THREE.Mesh(solidGeo, g.shadowSolidMat);
      entry.shSolid.visible = regCheb <= innerRegR + 2;
      g.shadowScene.add(entry.shSolid);
    }
    if (waterGeo) {
      entry.water = new THREE.Mesh(waterGeo, g.waterMat);
      g.waterScene.add(entry.water);
    }
    this.lodRegionMap.set(key, entry);
    this.lodChunkCount = this.lodRegionMap.size * (LOD_REGION_CHUNKS * LOD_REGION_CHUNKS);
    if (g.pipeline) g.pipeline.farShadowDirty = true;
  }

  updateAroundPlayer() {
    const g = this.game;
    const tStart = performance.now();
    const pcx = Math.floor(g.player.position.x / CHUNK_SIZE);
    const pcz = Math.floor(g.player.position.z / CHUNK_SIZE);
    const prx = Math.floor(pcx / LOD_REGION_CHUNKS);
    const prz = Math.floor(pcz / LOD_REGION_CHUNKS);
    const rd = g.settings.renderDistance;
    const innerRegR = this.getInnerRegionRadius(rd);
    const maxRegionDist = Math.ceil((rd + 6) / LOD_REGION_CHUNKS) + 1;

    if (pcx !== this.lastPlayerChunkX || pcz !== this.lastPlayerChunkZ) {
      this.lastPlayerChunkX = pcx;
      this.lastPlayerChunkZ = pcz;

      for (const [key, entry] of this.chunkMeshMap) {
        const erx = Math.floor(entry.cx / LOD_REGION_CHUNKS);
        const erz = Math.floor(entry.cz / LOD_REGION_CHUNKS);
        const regCheb = Math.max(Math.abs(erx - prx), Math.abs(erz - prz));
        const outsideInner = regCheb > innerRegR;
        const outsideSmallRd = rd < 10 && Math.hypot(entry.cx - pcx, entry.cz - pcz) > rd + 1.5;
        const holdForLod = outsideInner && rd >= 10 && regCheb === innerRegR + 1 && !this.lodRegionMap.has(`${erx},${erz}`);
        if ((outsideInner && !holdForLod) || outsideSmallRd) {
          this.disposeChunkEntry(entry);
          this.chunkMeshMap.delete(key);
        } else {
          const inShadow = Math.max(Math.abs(entry.cx - pcx), Math.abs(entry.cz - pcz)) <= 8;
          if (entry.shSolid) entry.shSolid.visible = inShadow;
          if (entry.shCutout) entry.shCutout.visible = inShadow;
        }
      }
      this.fullChunkCount = this.chunkMeshMap.size;

      const regCenterOff = (LOD_REGION_CHUNKS - 1) * 0.5;
      for (const [key, reg] of this.lodRegionMap) {
        const regCheb = Math.max(Math.abs(reg.rx - prx), Math.abs(reg.rz - prz));
        const rcx = reg.rx * LOD_REGION_CHUNKS + regCenterOff;
        const rcz = reg.rz * LOD_REGION_CHUNKS + regCenterOff;
        if (Math.hypot(rcx - pcx, rcz - pcz) > rd + 7.5 || rd < 10) {
          this.disposeLodRegion(key);
        } else if (regCheb <= innerRegR && Math.abs(rcx - pcx) <= 2.5 && Math.abs(rcz - pcz) <= 2.5) {
          if (this.pendingRegionChunks.has(key)) this.flushPendingRegionChunks(key, pcx, pcz);
          else this.disposeLodRegion(key);
        } else if (reg.shSolid) {
          reg.shSolid.visible = regCheb <= innerRegR + 2;
        }
      }

      for (const [regKey, list] of this.pendingRegionChunks) {
        const [rx, rz] = regKey.split(',').map(Number);
        if (Math.max(Math.abs(rx - prx), Math.abs(rz - prz)) > innerRegR) {
          for (let i = 0; i < list.length; i++) {
            list[i].geoms.solid?.dispose();
            list[i].geoms.cutout?.dispose();
            list[i].geoms.glass?.dispose();
            list[i].geoms.water?.dispose();
          }
          this.pendingRegionChunks.delete(regKey);
        }
      }

      if (g.world.chunks.size > 440) {
        for (const [key, ch] of g.world.chunks) {
          const crx = Math.floor(ch.cx / LOD_REGION_CHUNKS);
          const crz = Math.floor(ch.cz / LOD_REGION_CHUNKS);
          if (Math.max(Math.abs(crx - prx), Math.abs(crz - prz)) > innerRegR + 1) {
            g.world.chunks.delete(key);
          }
        }
      }
    }

    for (const key of Array.from(g.world.dirtyChunks)) {
      const [cx, cz] = key.split(',').map(Number);
      const chunk = g.world.getChunk(cx, cz);
      if (chunk) this.rebuildChunkMesh(chunk, pcx, pcz);
      g.world.dirtyChunks.delete(key);
      if (performance.now() - tStart > 2.5) return;
    }

    while (performance.now() - tStart < 2.2) {
      const nextFull = g.workerPool.popReadyFull(1);
      if (nextFull.length > 0) {
        this.installWorkerChunkResult(nextFull[0], pcx, pcz);
        continue;
      }
      const nextReg = g.workerPool.popReadyRegions(1);
      if (nextReg.length > 0) {
        this.installWorkerLodRegion(nextReg[0], pcx, pcz);
        continue;
      }
      break;
    }

    if (g.workerPool.canEnqueueFull()) {
      for (let i = 0; i < this.spiralOffsets.length; i++) {
        const off = this.spiralOffsets[i];
        const cx = pcx + off.dx;
        const cz = pcz + off.dz;
        const rx = Math.floor(cx / LOD_REGION_CHUNKS);
        const rz = Math.floor(cz / LOD_REGION_CHUNKS);
        if (Math.max(Math.abs(rx - prx), Math.abs(rz - prz)) > innerRegR) continue;
        if (rd < 10 && off.d2 > (rd + 0.5) * (rd + 0.5)) continue;
        const ck = chunkKey(cx, cz);
        if (this.chunkMeshMap.has(ck)) continue;
        const pendingList = this.pendingRegionChunks.get(`${rx},${rz}`);
        if (pendingList && pendingList.some((it) => it.cx === cx && it.cz === cz)) continue;
        g.workerPool.requestFullChunk(cx, cz);
        if (!g.workerPool.canEnqueueFull()) break;
      }
    }

    if (rd >= 10 && g.workerPool.canEnqueueRegion()) {
      const regCenterOff = (LOD_REGION_CHUNKS - 1) * 0.5;
      const batch = [];
      for (let i = 0; i < this.regionOffsets.length; i++) {
        const off = this.regionOffsets[i];
        const regCheb = Math.max(Math.abs(off.dx), Math.abs(off.dz));
        if (regCheb <= innerRegR || regCheb > maxRegionDist) continue;
        const rx = prx + off.dx;
        const rz = prz + off.dz;
        const rcx = rx * LOD_REGION_CHUNKS + regCenterOff;
        const rcz = rz * LOD_REGION_CHUNKS + regCenterOff;
        if (Math.hypot(rcx - pcx, rcz - pcz) > rd + 5.5) continue;
        const key = `${rx},${rz}`;
        const desiredStep = regCheb <= innerRegR + 1 ? 2 : 4;
        const existing = this.lodRegionMap.get(key);
        if ((!existing || existing.step !== desiredStep) && !g.workerPool.pendingRegionKeys.has(key)) {
          batch.push([rx, rz, desiredStep]);
          if (batch.length >= 4) break;
        }
      }
      if (batch.length > 0) g.workerPool.requestRegionBatch(batch);
    }
  }
}
