import * as THREE from 'three';
import { CHUNK_SIZE, CHUNK_HEIGHT, BLOCK, ITEM, BLOCK_DEFS, getBlockLight } from '../core/constants.js';
import { blockIndex } from '../world/World.js';

export const VOXEL_GRID_X = 64;
export const VOXEL_GRID_Y = 48;
export const VOXEL_GRID_Z = 64;
export const MAX_POINT_LIGHTS = 8;

// Precomputed 0..255 light-occlusion table for ultra-fast 3D occupancy texture upload
// 0 = fully transparent (air, water, torch, grass, glass)
// 116 = dappled foliage attenuation (oak/birch/spruce leaves cast soft filtered shadows!)
// 255 = opaque solid block (walls, pillars, trees, terrain cast crisp 100% shadows!)
const OCCLUDE_LUT = new Uint8Array(256);
const EMISSIVE_BLOCK_LUT = new Uint8Array(256);
for (let id = 0; id < 256; id++) {
  const def = BLOCK_DEFS[id];
  if (!def) continue;
  EMISSIVE_BLOCK_LUT[id] = getBlockLight(id);
  if (EMISSIVE_BLOCK_LUT[id] >= 12) {
    OCCLUDE_LUT[id] = 0; // Emissive light sources never self-occlude their own 3D shadow rays!
  } else if (id === BLOCK.OAK_LEAVES || id === BLOCK.BIRCH_LEAVES || id === BLOCK.SPRUCE_LEAVES) {
    OCCLUDE_LUT[id] = 116;
  } else if (def.solid && !def.transparent) {
    OCCLUDE_LUT[id] = 255;
  } else {
    OCCLUDE_LUT[id] = 0;
  }
}

export class PointLightShadowManager {
  constructor(sharedUniforms) {
    this.sharedUniforms = sharedUniforms;
    this.data = new Uint8Array(VOXEL_GRID_X * VOXEL_GRID_Y * VOXEL_GRID_Z);

    // WebGL2 Red-channel 3D Voxel Occupancy Volume (196 KB total!) for exact 3D DDA point-light raytracing
    this.voxelTex = new THREE.Data3DTexture(this.data, VOXEL_GRID_X, VOXEL_GRID_Y, VOXEL_GRID_Z);
    this.voxelTex.format = THREE.RedFormat;
    this.voxelTex.type = THREE.UnsignedByteType;
    this.voxelTex.minFilter = THREE.NearestFilter;
    this.voxelTex.magFilter = THREE.NearestFilter;
    this.voxelTex.wrapS = THREE.ClampToEdgeWrapping;
    this.voxelTex.wrapT = THREE.ClampToEdgeWrapping;
    this.voxelTex.wrapR = THREE.ClampToEdgeWrapping;
    this.voxelTex.unpackAlignment = 1;
    this.voxelTex.needsUpdate = true;

    this.originX = -99999;
    this.originY = -99999;
    this.originZ = -99999;
    this.gridDirty = true;
    this.lightsDirty = true;
    this.emissiveCacheVersion = 1;
    this.lastScanPos = new THREE.Vector3(99999, 99999, 99999);
    this.cachedPlacedLights = [];
    this.activeFadeMap = new Map(); // key -> { light, weight, target }

    // Bind into shared uniforms
    sharedUniforms.uVoxelGrid3D.value = this.voxelTex;
    sharedUniforms.uVoxelGridOrigin.value.set(0, 0, 0);
  }

  markDirty() {
    this.gridDirty = true;
    this.lightsDirty = true;
    this.emissiveCacheVersion++;
  }

  reset() {
    this.activeFadeMap.clear();
    this.cachedPlacedLights.length = 0;
    this.originX = -99999;
    this.originY = -99999;
    this.originZ = -99999;
    this.lastScanPos.set(99999, 99999, 99999);
    this.data.fill(0);
    this.voxelTex.needsUpdate = true;
    this.sharedUniforms.uPointLightCount.value = 0;
    this.sharedUniforms.uPointLightsWeight.value.fill(0);
    this.markDirty();
  }

  hasLineOfSight(world, ex, ey, ez, lx, ly, lz) {
    const dx = lx - ex;
    const dy = ly - ey;
    const dz = lz - ez;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1.2) return true;
    const steps = Math.min(24, Math.ceil(dist * 1.15));
    const inv = 1.0 / steps;
    const targetBx = Math.floor(lx);
    const targetBy = Math.floor(ly);
    const targetBz = Math.floor(lz);
    for (let i = 1; i < steps; i++) {
      const t = i * inv;
      const bx = Math.floor(ex + dx * t);
      const by = Math.floor(ey + dy * t);
      const bz = Math.floor(ez + dz * t);
      if (bx === targetBx && by === targetBy && bz === targetBz) return true;
      const id = world.getBlock(bx, by, bz);
      if (OCCLUDE_LUT[id] === 255) return false;
    }
    return true;
  }

  getChunkEmissiveBlocks(ch) {
    if (ch._emissiveBlocks && ch._emissiveVer === this.emissiveCacheVersion && ch._emissiveBuf === ch.blocks) {
      return ch._emissiveBlocks;
    }
    const list = [];
    const blocks = ch.blocks;
    const bxBase = ch.cx * CHUNK_SIZE;
    const bzBase = ch.cz * CHUNK_SIZE;
    for (let i = 0; i < blocks.length; i++) {
      const id = blocks[i];
      if (EMISSIVE_BLOCK_LUT[id] < 12) continue;
      const lx = i & 15;
      const lz = (i >> 4) & 15;
      const y = i >> 8;

      let ly = y + 0.5, r = 1.50, g = 0.92, b = 0.42, rad = 13.5, flick = 0.05;
      if (id === BLOCK.TORCH) {
        ly = y + 0.68; r = 1.50; g = 0.92; b = 0.42; rad = 13.5; flick = 0.06;
      } else if (id === BLOCK.GLOWSTONE) {
        ly = y + 0.5; r = 1.55; g = 1.20; b = 0.68; rad = 14.5; flick = 0.012;
      } else if (id === BLOCK.LAMP_POST) {
        ly = y + 0.5; r = 1.55; g = 1.32; b = 0.90; rad = 15.0; flick = 0.008;
      } else if (id === BLOCK.JACK_O_LANTERN) {
        ly = y + 0.5; r = 1.52; g = 0.96; b = 0.44; rad = 14.0; flick = 0.035;
      } else if (id === BLOCK.FURNACE_LIT) {
        ly = y + 0.5; r = 1.42; g = 0.78; b = 0.34; rad = 12.5; flick = 0.07;
      } else if (id === BLOCK.LAVA) {
        ly = y + 0.72; r = 1.55; g = 0.66; b = 0.24; rad = 13.0; flick = 0.045;
      } else {
        continue;
      }
      const wx = bxBase + lx;
      const wz = bzBase + lz;
      list.push({
        key: `${wx},${y},${wz}`,
        x: wx + 0.5, y: ly, z: wz + 0.5,
        r, g, b, radius: rad, flicker: flick,
      });
    }
    ch._emissiveBlocks = list;
    ch._emissiveVer = this.emissiveCacheVersion;
    ch._emissiveBuf = ch.blocks;
    return list;
  }

  update(dt, world, player, settings) {
    if (!world || !player) return;

    const px = player.position.x;
    const py = player.position.y;
    const pz = player.position.z;

    // 1. Update local 64x48x64 3D voxel occupancy volume ONLY when player moves >= 4m or world edited!
    const newOX = Math.floor(px / 4) * 4 - (VOXEL_GRID_X >> 1);
    const newOY = Math.max(0, Math.min(CHUNK_HEIGHT - VOXEL_GRID_Y, Math.floor(py / 4) * 4 - 20));
    const newOZ = Math.floor(pz / 4) * 4 - (VOXEL_GRID_Z >> 1);

    if (this.gridDirty || newOX !== this.originX || newOY !== this.originY || newOZ !== this.originZ) {
      this.originX = newOX;
      this.originY = newOY;
      this.originZ = newOZ;
      this.rebuildOccupancyGrid(world, newOX, newOY, newOZ);
      this.sharedUniforms.uVoxelGridOrigin.value.set(newOX, newOY, newOZ);
      this.gridDirty = false;
      this.lightsDirty = true;
    }

    // 2. Refresh nearby placed lights ONLY when world changed or player moved >= 1.5m (uses per-chunk emissive cache!)
    const dxScan = px - this.lastScanPos.x;
    const dyScan = py - this.lastScanPos.y;
    const dzScan = pz - this.lastScanPos.z;
    if (this.lightsDirty || (dxScan * dxScan + dyScan * dyScan + dzScan * dzScan) >= 2.25) {
      this.lightsDirty = false;
      this.lastScanPos.set(px, py, pz);
      const eye = player.getEyePosition();
      this.scanNearbyPlacedLights(world, px, py, pz, eye.x, eye.y, eye.z);
    }

    // 3. Smooth temporal fade (ramp up/down over ~0.3s) + spatial distance fade (17m..26m, safely inside ±32m voxel grid!)
    const heldSlot = player.getSelectedSlot();
    const heldId = heldSlot ? heldSlot.id : 0;
    const isHeldEmissive =
      settings.heldLight &&
      (heldId === BLOCK.TORCH || heldId === BLOCK.GLOWSTONE || heldId === BLOCK.JACK_O_LANTERN ||
       heldId === BLOCK.LAMP_POST || heldId === BLOCK.LAVA || heldId === ITEM.LAVA_BUCKET);

    const maxPlacedSlots = isHeldEmissive ? (MAX_POINT_LIGHTS - 1) : MAX_POINT_LIGHTS;
    const selectedKeys = new Set();
    for (let i = 0; i < this.cachedPlacedLights.length && i < maxPlacedSlots; i++) {
      const l = this.cachedPlacedLights[i];
      selectedKeys.add(l.key);
      let st = this.activeFadeMap.get(l.key);
      if (!st) {
        st = { light: l, weight: 0.0, target: 1.0 };
        this.activeFadeMap.set(l.key, st);
      } else {
        st.light = l;
        st.target = 1.0;
      }
    }
    for (const [k, st] of this.activeFadeMap) {
      if (!selectedKeys.has(k)) st.target = 0.0;
    }

    const fadeStep = dt > 0 ? Math.min(1.0, dt * 3.5) : 0.0;
    const activeEntries = [];
    for (const [k, st] of this.activeFadeMap) {
      if (fadeStep > 0) {
        if (st.weight < st.target) st.weight = Math.min(st.target, st.weight + fadeStep);
        else if (st.weight > st.target) st.weight = Math.max(st.target, st.weight - fadeStep);
      } else if (st.target > 0.5 && st.weight === 0.0) {
        st.weight = 1.0;
      }
      if (st.weight <= 0.004 && st.target <= 0.0) {
        this.activeFadeMap.delete(k);
        continue;
      }
      const l = st.light;
      const dist = Math.hypot(l.x - px, l.y - py, l.z - pz);
      const spatialFade = THREE.MathUtils.clamp((26.0 - dist) / 9.0, 0.0, 1.0);
      const effWeight = st.weight * spatialFade;
      if (effWeight > 0.004) {
        activeEntries.push({ light: l, effWeight, dist });
      }
    }
    activeEntries.sort((a, b) => (b.effWeight - a.effWeight) || (a.dist - b.dist));

    // 4. Pack up to 8 active shadowed point lights into uniforms
    const posArr = this.sharedUniforms.uPointLightsPos.value;
    const colArr = this.sharedUniforms.uPointLightsCol.value;
    const weightArr = this.sharedUniforms.uPointLightsWeight.value;
    let slotIdx = 0;

    if (isHeldEmissive) {
      const eye = player.getEyePosition();
      const look = player.getLookDirection();
      const hx = eye.x + look.x * 0.55;
      const hy = eye.y - 0.14 + look.y * 0.35;
      const hz = eye.z + look.z * 0.55;
      posArr[0].set(hx, hy, hz, 13.5);
      if (heldId === BLOCK.GLOWSTONE) colArr[0].set(1.65, 1.32, 0.72, 0.015);
      else if (heldId === BLOCK.LAMP_POST) colArr[0].set(1.70, 1.48, 1.04, 0.008);
      else if (heldId === BLOCK.LAVA || heldId === ITEM.LAVA_BUCKET) colArr[0].set(1.70, 0.72, 0.24, 0.05);
      else colArr[0].set(1.65, 1.00, 0.44, 0.055);
      weightArr[0] = 1.0;
      slotIdx = 1;
    }

    for (let i = 0; i < activeEntries.length && slotIdx < MAX_POINT_LIGHTS; i++) {
      const { light: l, effWeight } = activeEntries[i];
      posArr[slotIdx].set(l.x, l.y, l.z, l.radius);
      colArr[slotIdx].set(l.r, l.g, l.b, l.flicker);
      weightArr[slotIdx] = effWeight;
      slotIdx++;
    }

    this.sharedUniforms.uPointLightCount.value = slotIdx;
    for (let i = slotIdx; i < MAX_POINT_LIGHTS; i++) {
      posArr[i].set(0, 0, 0, 0);
      colArr[i].set(0, 0, 0, 0);
      weightArr[i] = 0.0;
    }
  }

  rebuildOccupancyGrid(world, ox, oy, oz) {
    const data = this.data;
    data.fill(0);

    const minCx = Math.floor(ox / CHUNK_SIZE);
    const maxCx = Math.floor((ox + VOXEL_GRID_X - 1) / CHUNK_SIZE);
    const minCz = Math.floor(oz / CHUNK_SIZE);
    const maxCz = Math.floor((oz + VOXEL_GRID_Z - 1) / CHUNK_SIZE);
    const maxY = Math.min(CHUNK_HEIGHT, oy + VOXEL_GRID_Y);

    for (let cz = minCz; cz <= maxCz; cz++) {
      const chBaseZ = cz * CHUNK_SIZE;
      const zStart = Math.max(0, oz - chBaseZ);
      const zEnd = Math.min(CHUNK_SIZE, oz + VOXEL_GRID_Z - chBaseZ);
      for (let cx = minCx; cx <= maxCx; cx++) {
        const ch = world.getChunk(cx, cz);
        if (!ch) continue;
        const blocks = ch.blocks;
        const chBaseX = cx * CHUNK_SIZE;
        const xStart = Math.max(0, ox - chBaseX);
        const xEnd = Math.min(CHUNK_SIZE, ox + VOXEL_GRID_X - chBaseX);

        for (let y = oy; y < maxY; y++) {
          const gy = y - oy;
          for (let lz = zStart; lz < zEnd; lz++) {
            const gz = chBaseZ + lz - oz;
            const dstRow = (gz * VOXEL_GRID_Y + gy) * VOXEL_GRID_X - ox + chBaseX;
            const srcRow = (y * CHUNK_SIZE + lz) * CHUNK_SIZE;
            for (let lx = xStart; lx < xEnd; lx++) {
              const occ = OCCLUDE_LUT[blocks[srcRow + lx]];
              if (occ !== 0) data[dstRow + lx] = occ;
            }
          }
        }
      }
    }
    this.voxelTex.needsUpdate = true;
  }

  scanNearbyPlacedLights(world, px, py, pz, ex, ey, ez) {
    const found = [];
    const radiusXZ = 26;
    const maxD2 = radiusXZ * radiusXZ;
    const minCx = Math.floor((px - radiusXZ) / CHUNK_SIZE);
    const maxCx = Math.floor((px + radiusXZ) / CHUNK_SIZE);
    const minCz = Math.floor((pz - radiusXZ) / CHUNK_SIZE);
    const maxCz = Math.floor((pz + radiusXZ) / CHUNK_SIZE);
    const minY = Math.max(1, Math.floor(py - 16));
    const maxY = Math.min(CHUNK_HEIGHT - 1, Math.floor(py + 18));

    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const ch = world.getChunk(cx, cz);
        if (!ch) continue;
        const emissives = this.getChunkEmissiveBlocks(ch);
        for (let i = 0; i < emissives.length; i++) {
          const l = emissives[i];
          if (l.y < minY || l.y > maxY) continue;
          const dx = l.x - px;
          const dy = l.y - py;
          const dz = l.z - pz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > maxD2) continue;

          const dist = Math.sqrt(d2);
          const visible = this.hasLineOfSight(world, ex, ey, ez, l.x, l.y, l.z);
          const wasActive = this.activeFadeMap.has(l.key) && this.activeFadeMap.get(l.key).target > 0.5;
          // Visible outdoor lamps & same-room lights always beat occluded indoor glowstone behind walls!
          const score = dist + (visible ? 0.0 : 16.0) - (wasActive ? 2.5 : 0.0);
          found.push({ ...l, score });
        }
      }
    }

    found.sort((a, b) => a.score - b.score);
    this.cachedPlacedLights = found.slice(0, MAX_POINT_LIGHTS);
  }
}
