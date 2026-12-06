// IndexedDB World Persistence (Multi-map save slots + legacy migration + JSON export/import)

const DB_NAME = 'VoxelCraftWebDB';
const STORE_NAME = 'worlds';
const DEFAULT_KEY = 'primary_world';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class WorldStorage {
  getSlotKey(mapId = 'procedural') {
    return `world:${mapId || 'procedural'}`;
  }

  async save(data, slotKey = null) {
    const key = slotKey || (data?.mapId ? this.getSlotKey(data.mapId) : DEFAULT_KEY);
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('World save failed:', err);
      return false;
    }
  }

  async load(slotKey = null) {
    const key = slotKey || DEFAULT_KEY;
    try {
      const db = await openDB();
      const getByKey = (k) => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(k);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });

      const found = await getByKey(key);
      if (found) return found;

      // Backwards-compatible fallback: if loading procedural slot and none exists yet, check legacy primary_world
      if (key === this.getSlotKey('procedural')) {
        const legacy = await getByKey(DEFAULT_KEY);
        if (legacy && (!legacy.mapId || legacy.mapId === 'procedural')) {
          return legacy;
        }
      }
      return null;
    } catch (err) {
      console.warn('World load failed:', err);
      return null;
    }
  }

  async listSaves() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const results = [];
        const req = store.openCursor();
        req.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            const val = cursor.value;
            if (val && typeof val === 'object') {
              results.push({
                key: cursor.key,
                mapId: val.mapId || 'procedural',
                mapName: val.mapName || val.seedString || '未命名世界',
                seedString: val.seedString || '',
                savedAt: val.savedAt || 0,
                modifiedCount: Array.isArray(val.modifiedBlocks) ? val.modifiedBlocks.length : 0,
              });
            }
            cursor.continue();
          } else {
            resolve(results);
          }
        };
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      console.warn('List saves failed:', err);
      return [];
    }
  }

  async clear(slotKey = null) {
    const key = slotKey || DEFAULT_KEY;
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(key);
        if (key === this.getSlotKey('procedural')) {
          store.delete(DEFAULT_KEY);
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      return false;
    }
  }

  exportSaveJSON(data) {
    return JSON.stringify({
      format: 'voxelcraft-save',
      version: 2,
      exportedAt: Date.now(),
      ...data,
    }, null, 2);
  }

  importSaveJSON(rawText) {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('无效的存档 JSON 格式');
    }
    if (!parsed.player || typeof parsed.player.x !== 'number' || typeof parsed.player.z !== 'number') {
      throw new Error('存档缺少有效的玩家坐标信息');
    }
    return {
      version: 2,
      mapId: parsed.mapId || 'procedural',
      mapName: parsed.mapName || parsed.seedString || '导入世界',
      seedString: String(parsed.seedString || 'VoxelCraft2026'),
      savedAt: parsed.savedAt || Date.now(),
      timeOfDay: typeof parsed.timeOfDay === 'number' ? parsed.timeOfDay : 0.34,
      weather: parsed.weather === 'rain' ? 'rain' : 'clear',
      mobSettings: parsed.mobSettings && typeof parsed.mobSettings === 'object'
        ? {
            spawnPassiveMobs: !!parsed.mobSettings.spawnPassiveMobs,
            spawnHostileMobs: !!parsed.mobSettings.spawnHostileMobs,
          }
        : undefined,
      modifiedBlocks: Array.isArray(parsed.modifiedBlocks) ? parsed.modifiedBlocks : [],
      player: parsed.player,
    };
  }

  async saveStaticViewerConfig(cfg) {
    return this.save(cfg, 'static_viewer_config');
  }

  async loadStaticViewerConfig() {
    return this.load('static_viewer_config');
  }
}
