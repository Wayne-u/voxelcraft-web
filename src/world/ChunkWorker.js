import { World } from './World.js';
import { buildChunkRawBuffers } from './ChunkMesherCore.js';
import { buildFarLodRegionBuffers } from './FarLodBuilder.js';

let workerWorld = null;

self.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'init') {
    workerWorld = new World(msg.seed, { mapId: msg.mapId || 'procedural' });
    if (msg.modifiedBlocks) {
      for (const [k, v] of msg.modifiedBlocks) {
        workerWorld.modifiedBlocks.set(k, v);
      }
    }
    return;
  }

  if (msg.type === 'setBlock' && workerWorld) {
    workerWorld.modifiedBlocks.set(`${msg.x},${msg.y},${msg.z}`, msg.id);
    workerWorld.setBlock(msg.x, msg.y, msg.z, msg.id, false);
    workerWorld.dirtyChunks.clear();
    return;
  }

  // Ultra-fast 4x4 Super-Region Far-LOD batch (each region = 16 chunks in 1 single draw call!)
  if (msg.type === 'generateLodRegions' && workerWorld) {
    const { items, genId } = msg;
    const results = [];
    const transfer = [];
    for (let i = 0; i < items.length; i++) {
      const [rx, rz, step = 4] = items[i];
      const raw = buildFarLodRegionBuffers(workerWorld, rx, rz, step);
      for (const key of ['solid', 'water']) {
        const b = raw[key];
        if (b) {
          transfer.push(
            b.positions.buffer, b.normals.buffer, b.tangents.buffer,
            b.uvs.buffer, b.tileBounds.buffer, b.colors.buffer,
            b.aoLight.buffer, b.indices.buffer
          );
        }
      }
      results.push({ rx, rz, step, raw });
    }
    self.postMessage({ type: 'lodRegionsReady', genId, results }, transfer);
    return;
  }

  if (msg.type === 'generateAndMesh' && workerWorld) {
    const { cx, cz, genId } = msg;
    const chunk = workerWorld.getOrCreateChunk(cx, cz);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx !== 0 || dz !== 0) workerWorld.getOrCreateChunk(cx + dx, cz + dz);
      }
    }
    // Seamless 3x3 cross-chunk BlockLight & SkyLight propagation before meshing!
    workerWorld.relightNeighborhood(cx, cz, 1, false);

    const raw = buildChunkRawBuffers(workerWorld, chunk, (id) => workerWorld.getBiomeById(id));

    const blocksCopy = new Uint8Array(chunk.blocks);
    const lightCopy = new Uint8Array(chunk.light);
    const biomesCopy = new Uint8Array(chunk.biomes);
    const heightCopy = new Uint8Array(chunk.heightMap);

    const transfer = [blocksCopy.buffer, lightCopy.buffer, biomesCopy.buffer, heightCopy.buffer];
    for (const key of ['solid', 'cutout', 'glass', 'water']) {
      const b = raw[key];
      if (b) {
        transfer.push(
          b.positions.buffer, b.normals.buffer, b.tangents.buffer,
          b.uvs.buffer, b.tileBounds.buffer, b.colors.buffer,
          b.aoLight.buffer, b.indices.buffer
        );
      }
    }

    if (workerWorld.chunks.size > 140) {
      for (const [k, c] of workerWorld.chunks) {
        if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > 8) {
          workerWorld.chunks.delete(k);
        }
      }
    }

    self.postMessage({
      type: 'chunkReady',
      genId,
      cx,
      cz,
      blocks: blocksCopy,
      light: lightCopy,
      biomes: biomesCopy,
      heightMap: heightCopy,
      raw,
    }, transfer);
  }
};
