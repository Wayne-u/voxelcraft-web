// Multi-threaded Web Worker Pool supporting Full-Detail Near Chunks & 4x4 Super-Region Far LOD!

export class ChunkWorkerPool {
  constructor(count = 3) {
    this.workers = [];
    this.nextWorker = 0;
    this.genId = 0;
    this.pendingFullKeys = new Set();
    this.pendingRegionKeys = new Set();
    this.readyFullQueue = [];
    this.readyRegionQueue = [];
    this.inFlightFull = 0;
    this.inFlightRegion = 0;
    this.maxInFlightFull = count * 3;
    this.maxInFlightRegion = count * 2;

    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./ChunkWorker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => {
        const data = e.data;
        if (data.type === 'chunkReady') {
          this.inFlightFull = Math.max(0, this.inFlightFull - 1);
          this.pendingFullKeys.delete(`${data.cx},${data.cz}`);
          if (data.genId === this.genId) {
            this.readyFullQueue.push(data);
          }
        } else if (data.type === 'lodRegionsReady') {
          this.inFlightRegion = Math.max(0, this.inFlightRegion - 1);
          for (const item of data.results) {
            this.pendingRegionKeys.delete(`${item.rx},${item.rz}`);
            if (data.genId === this.genId) {
              this.readyRegionQueue.push(item);
            }
          }
        }
      };
      this.workers.push(w);
    }
  }

  initWorld(seed, modifiedEntries = [], mapId = 'procedural') {
    this.genId++;
    this.pendingFullKeys.clear();
    this.pendingRegionKeys.clear();
    this.readyFullQueue.length = 0;
    this.readyRegionQueue.length = 0;
    this.inFlightFull = 0;
    this.inFlightRegion = 0;
    for (const w of this.workers) {
      w.postMessage({ type: 'init', seed, mapId, modifiedBlocks: modifiedEntries });
    }
  }

  syncBlockEdit(x, y, z, id) {
    for (const w of this.workers) {
      w.postMessage({ type: 'setBlock', x, y, z, id });
    }
  }

  canEnqueueFull() {
    return this.inFlightFull < this.maxInFlightFull;
  }

  canEnqueueRegion() {
    return this.inFlightRegion < this.maxInFlightRegion;
  }

  requestFullChunk(cx, cz) {
    const key = `${cx},${cz}`;
    if (this.pendingFullKeys.has(key) || !this.canEnqueueFull()) return false;
    this.pendingFullKeys.add(key);
    this.inFlightFull++;
    const w = this.workers[this.nextWorker];
    this.nextWorker = (this.nextWorker + 1) % this.workers.length;
    w.postMessage({ type: 'generateAndMesh', cx, cz, genId: this.genId });
    return true;
  }

  requestRegionBatch(coords) {
    if (coords.length === 0 || !this.canEnqueueRegion()) return false;
    const filtered = [];
    for (let i = 0; i < coords.length; i++) {
      const item = coords[i];
      const rx = item[0];
      const rz = item[1];
      const step = item[2] ?? 4;
      const key = `${rx},${rz}`;
      if (!this.pendingRegionKeys.has(key)) {
        this.pendingRegionKeys.add(key);
        filtered.push([rx, rz, step]);
      }
    }
    if (filtered.length === 0) return false;
    this.inFlightRegion++;
    const w = this.workers[this.nextWorker];
    this.nextWorker = (this.nextWorker + 1) % this.workers.length;
    w.postMessage({ type: 'generateLodRegions', items: filtered, genId: this.genId });
    return true;
  }

  popReadyFull(maxCount = 2) {
    if (this.readyFullQueue.length === 0) return [];
    return this.readyFullQueue.splice(0, maxCount);
  }

  popReadyRegions(maxCount = 4) {
    if (this.readyRegionQueue.length === 0) return [];
    return this.readyRegionQueue.splice(0, maxCount);
  }

  terminate() {
    for (const w of this.workers) w.terminate();
    this.workers.length = 0;
    this.readyFullQueue.length = 0;
    this.readyRegionQueue.length = 0;
  }
}
