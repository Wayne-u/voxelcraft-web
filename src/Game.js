import * as THREE from 'three';
import { CHUNK_SIZE, WATER_LEVEL, BLOCK, ITEM, WORLD_MAPS } from './core/constants.js';
import { World } from './world/World.js';
import { ChunkWorkerPool } from './world/ChunkWorkerPool.js';
import { TextureAtlas } from './graphics/TextureAtlas.js';
import { createTerrainMaterial, createWaterMaterial, createShadowDepthMaterial } from './graphics/Shaders.js';
import { SkyAndWeather } from './graphics/SkyAndWeather.js';
import { RenderPipeline } from './graphics/RenderPipeline.js';
import { PointLightShadowManager } from './graphics/PointLightShadowManager.js';
import { Player } from './entities/Player.js';
import { MobManager } from './entities/MobManager.js';
import { ParticleAndDropManager } from './entities/ParticleAndDropManager.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { WorldStorage } from './storage/WorldStorage.js';
import { UIManager } from './ui/UIManager.js';
import { Static3DViewer } from './tools/Static3DViewer.js';
import { REGION_PRESETS } from './tools/Region3DExporter.js';
import {
  GRAPHICS_PRESETS, createDefaultSettings, createSharedUniforms, syncShaderSettingsUniforms,
} from './game/GraphicsConfig.js';
import { ChunkStreamManager } from './game/ChunkStreamManager.js';
import { BlockInteraction } from './game/BlockInteraction.js';
import { executeChatCommand } from './game/ChatCommands.js';

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1300);
    this.camera.userData.baseFov = 72;

    // Default Graphics Settings: Ultra (极致光影)
    this.settings = createDefaultSettings();
    this.sharedUniforms = createSharedUniforms(this.settings);

    // Multi-pass scenes
    this.opaqueScene = new THREE.Scene();
    this.waterScene = new THREE.Scene();
    this.overlayScene = new THREE.Scene();
    this.shadowScene = new THREE.Scene();

    // Core subsystems
    this.atlas = new TextureAtlas(this.renderer.capabilities.getMaxAnisotropy());
    this.sound = new SoundEngine();
    this.storage = new WorldStorage();
    this.sky = new SkyAndWeather(this.sharedUniforms);
    this.sharedUniforms.uWeatherMap.value = this.sky.cloudTextures.weatherMap;
    this.sharedUniforms.uCloudShape3D.value = this.sky.cloudTextures.shape3D;
    this.sharedUniforms.uCloudDetail3D.value = this.sky.cloudTextures.detail3D;
    this.pointLights = new PointLightShadowManager(this.sharedUniforms);
    this.pipeline = new RenderPipeline(this.renderer, this.sharedUniforms);

    const workerCount = Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 1));
    this.workerPool = new ChunkWorkerPool(workerCount);
    window.addEventListener('beforeunload', () => this.workerPool?.terminate());

    // Water interaction ripple ring buffer (zero per-frame GC)
    this.rippleIdx = 0;
    this.waterHooks = {
      onRipple: (x, z, intensity) => {
        this.sharedUniforms.uRipples.value[this.rippleIdx].set(x, z, this.elapsed, intensity);
        this.rippleIdx = (this.rippleIdx + 1) & 15;
      },
      onSplash: (x, y, z, strength) => {
        this.waterHooks.onRipple(x, z, Math.min(1.6, strength * 1.15));
        this.particles?.spawnWaterSplash(x, y, z, strength);
      },
      onBubble: (x, y, z) => {
        this.particles?.spawnUnderwaterBubbles(x, y, z, 3);
      },
    };

    // Shared materials
    this.solidMat = createTerrainMaterial(this.atlas, this.sharedUniforms, { alphaTest: 0.0, transparent: false });
    this.cutoutMat = createTerrainMaterial(this.atlas, this.sharedUniforms, { alphaTest: 0.45, transparent: false, doubleSided: true });
    this.glassMat = createTerrainMaterial(this.atlas, this.sharedUniforms, { alphaTest: 0.0, transparent: true, doubleSided: false });
    this.waterMat = createWaterMaterial(this.sharedUniforms);
    this.shadowSolidMat = createShadowDepthMaterial(this.atlas, this.sharedUniforms, false);
    this.shadowCutoutMat = createShadowDepthMaterial(this.atlas, this.sharedUniforms, true);

    this.opaqueScene.add(this.sky.skyMesh);
    this.overlayScene.add(this.sky.rainLines);

    // Modular gameplay subsystems
    this.chunkStream = new ChunkStreamManager(this);
    this.interaction = new BlockInteraction(this);

    this.started = false;
    this.pointerLocked = false;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.autoSaveTimer = 0;
    this.leafAmbientTimer = 0;
    this.savedCacheByMap = new Map();
    this.staticViewerActive = false;
    this.staticViewer = new Static3DViewer(this);

    this.initWorldInstance(WORLD_MAPS.bjtu_campus.defaultSeed, null, 'bjtu_campus', true);
    this.ui = new UIManager(this);
    this.checkSavedWorld('bjtu_campus');
    this.bindInputEvents();

    this.lastFrameTime = performance.now();
    this.elapsed = 0;
    this.fpsSmooth = 60;
    this.frameMsSmooth = 16.6;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  setMobSpawnOptions({ spawnPassiveMobs, spawnHostileMobs } = {}, clearExisting = true) {
    if (typeof spawnPassiveMobs === 'boolean') this.settings.spawnPassiveMobs = spawnPassiveMobs;
    if (typeof spawnHostileMobs === 'boolean') this.settings.spawnHostileMobs = spawnHostileMobs;
    this.mobs?.setSpawnConfig(
      { passive: this.settings.spawnPassiveMobs, hostile: this.settings.spawnHostileMobs },
      clearExisting
    );
  }

  initWorldInstance(seed, savedData = null, mapId = 'procedural', isPreview = false) {
    const resolvedMapId = savedData?.mapId || mapId || 'procedural';
    this.chunkStream.clearAll();
    this.particles?.dispose();
    if (this.mobs) {
      for (const m of [...this.mobs.mobs]) this.mobs.removeMob(m);
    }
    if (this.player?.shadowGroup) this.shadowScene.remove(this.player.shadowGroup);
    if (this.player?.characterGroup) this.opaqueScene.remove(this.player.characterGroup);
    this.player?.dispose();
    this.pointLights?.reset();

    this.world = new World(seed, { mapId: resolvedMapId });
    if (savedData?.modifiedBlocks) {
      for (const [k, v] of savedData.modifiedBlocks) this.world.modifiedBlocks.set(k, v);
    }

    this.workerPool.initWorld(seed, Array.from(this.world.modifiedBlocks.entries()), resolvedMapId);

    this.particles = new ParticleAndDropManager(this.world, this.overlayScene, this.opaqueScene, this.atlas, this.sound);
    this.mobs = new MobManager(this.world, this.opaqueScene, this.shadowScene, this.sharedUniforms, this.particles, this.sound);
    this.player = new Player(this.world, this.atlas, this.sharedUniforms);
    this.opaqueScene.add(this.player.characterGroup);
    this.shadowScene.add(this.player.shadowGroup);
    this.interaction.furnaces.clear();

    const defaultMobEnabled = resolvedMapId !== 'bjtu_campus';
    const mobCfg = savedData?.mobSettings || {
      spawnPassiveMobs: defaultMobEnabled,
      spawnHostileMobs: defaultMobEnabled,
    };
    this.setMobSpawnOptions(mobCfg, false);

    const previewOrbit = isPreview ? this.world.getPreviewOrbitCenter() : null;
    const spawnHint = this.world.getDefaultSpawnHint();
    const anchorX = savedData?.player ? savedData.player.x : (previewOrbit ? previewOrbit.x : spawnHint.x);
    const anchorZ = savedData?.player ? savedData.player.z : (previewOrbit ? previewOrbit.z : spawnHint.z);
    this.chunkStream.ensureImmediateAround(anchorX, anchorZ);

    if (savedData?.player) {
      const sp = savedData.player;
      this.player.position.set(sp.x, sp.y, sp.z);
      this.player.yaw = sp.yaw ?? this.player.yaw;
      this.player.pitch = sp.pitch ?? this.player.pitch;
      this.player.gamemode = sp.gamemode || 'survival';
      this.player.health = sp.health ?? 20;
      this.player.hunger = sp.hunger ?? 20;
      this.player.xp = sp.xp ?? 0;
      this.player.level = sp.level ?? 1;
      if (Array.isArray(sp.inventory)) {
        this.player.inventory = sp.inventory;
        this.player.rebuildHeldMesh();
      }
      if (savedData.timeOfDay !== undefined) this.sky.timeOfDay = savedData.timeOfDay;
      if (savedData.timeSpeed !== undefined) this.sky.setTimeSpeed(savedData.timeSpeed);
      if (savedData.weather) this.sky.setWeather(savedData.weather);
    } else if (previewOrbit) {
      this.player.position.set(previewOrbit.x, previewOrbit.y, previewOrbit.z);
      this.player.fallStartY = previewOrbit.y;
    } else {
      const sp = this.world.findSafeSpawn();
      this.player.position.set(sp.x, sp.y, sp.z);
      this.player.fallStartY = sp.y;
      if (typeof sp.yaw === 'number') {
        this.player.yaw = sp.yaw;
        this.player.pitch = sp.pitch ?? -0.06;
      } else {
        this.player.yaw = Math.atan2(-(20 - sp.x), -(16 - sp.z));
        this.player.pitch = -0.14;
      }
    }

    if (this.settings.spawnPassiveMobs && !isPreview) {
      const nearOffsets = [[7, 3], [10, -4], [-6, 8]];
      const types = ['sheep', 'pig', 'cow'];
      for (let i = 0; i < nearOffsets.length; i++) {
        const mx = Math.floor(this.player.position.x + nearOffsets[i][0]);
        const mz = Math.floor(this.player.position.z + nearOffsets[i][1]);
        const my = this.world.getSurfaceY(mx, mz);
        if (this.world.getBlock(mx, my, mz) === BLOCK.GRASS) {
          this.mobs.spawnMob(types[i], mx + 0.5, my + 1.05, mz + 0.5);
        }
      }
    }

    this.updateFogRange();
  }

  async previewMap(mapId, seedInput = null) {
    if (this.started) return;
    const mapCfg = WORLD_MAPS[mapId] || WORLD_MAPS.procedural;
    this.initWorldInstance(seedInput || mapCfg.defaultSeed, null, mapCfg.id, true);
    await this.checkSavedWorld(mapCfg.id);
  }

  async checkSavedWorld(mapId = 'bjtu_campus') {
    const saved = await this.storage.load(this.storage.getSlotKey(mapId));
    if (saved && saved.seedString) {
      this.savedCacheByMap.set(mapId, saved);
      this.ui.showContinueButton(saved.mapName || WORLD_MAPS[mapId]?.name || saved.seedString);
    } else {
      this.savedCacheByMap.delete(mapId);
      this.ui.hideContinueButton();
    }
  }

  applyGraphicsPreset(preset) {
    const cfg = GRAPHICS_PRESETS[preset] || GRAPHICS_PRESETS.fast;
    Object.assign(this.settings, cfg);
    syncShaderSettingsUniforms(this.sharedUniforms, this.settings);
    this.updateFogRange();
  }

  setRenderDistance(dist) {
    this.settings.renderDistance = Math.max(6, Math.min(32, dist));
    this.chunkStream.invalidatePlayerChunk();
    this.updateFogRange();
  }

  updateFogRange() {
    const maxDist = this.settings.renderDistance * CHUNK_SIZE;
    this.sharedUniforms.uFogNear.value = maxDist * 0.68;
    this.sharedUniforms.uFogFar.value = maxDist * 0.98;
  }

  startNewWorld(seed, gamemode, preset, customDist = null, mapId = 'procedural') {
    this.applyGraphicsPreset(preset);
    if (customDist !== null && !Number.isNaN(customDist)) this.setRenderDistance(customDist);
    this.initWorldInstance(seed, null, mapId, false);
    this.player.gamemode = gamemode;
    this.started = true;
    this.ui.hideStartScreen();
    this.ui.refreshCampusUI();
    const mapCfg = WORLD_MAPS[mapId];
    this.ui.pushMessage(
      mapId === 'bjtu_campus'
        ? `🏛 欢迎来到${mapCfg.name}！出生点：南门广场（按 O 键可地标传送或开关刷怪，/tp 明湖 可直达）`
        : `🌍 世界 "${seed}" 已创建！视距 ${this.settings.renderDistance} 区块（[ / ] 实时调节，O 调光影，V/F5 切第三人称）`
    );
    this.requestPointerLock();
  }

  async continueSavedWorld(preset, mapId = 'bjtu_campus', customDist = null) {
    this.applyGraphicsPreset(preset);
    if (customDist !== null && !Number.isNaN(customDist)) this.setRenderDistance(customDist);
    const saved = this.savedCacheByMap.get(mapId) || await this.storage.load(this.storage.getSlotKey(mapId));
    if (saved) {
      this.initWorldInstance(saved.seedString || 'VoxelCraft2026', saved, saved.mapId || mapId, false);
      this.started = true;
      this.ui.hideStartScreen();
      this.ui.refreshCampusUI();
      this.ui.pushMessage(`💾 已载入存档 "${saved.mapName || saved.seedString}"`);
      this.requestPointerLock();
    } else {
      const cfg = WORLD_MAPS[mapId] || WORLD_MAPS.procedural;
      this.startNewWorld(cfg.defaultSeed, cfg.defaultGamemode, preset, customDist, cfg.id);
    }
  }

  buildSavePayload() {
    const mapCfg = WORLD_MAPS[this.world.mapId] || WORLD_MAPS.procedural;
    return {
      version: 2,
      mapId: this.world.mapId || 'procedural',
      mapName: mapCfg.name,
      seedString: this.world.seedString,
      savedAt: Date.now(),
      timeOfDay: this.sky.timeOfDay,
      timeSpeed: this.sky.timeSpeedMultiplier,
      weather: this.sky.weather,
      mobSettings: {
        spawnPassiveMobs: this.settings.spawnPassiveMobs,
        spawnHostileMobs: this.settings.spawnHostileMobs,
      },
      modifiedBlocks: Array.from(this.world.modifiedBlocks.entries()),
      player: {
        x: this.player.position.x, y: this.player.position.y, z: this.player.position.z,
        yaw: this.player.yaw, pitch: this.player.pitch,
        gamemode: this.player.gamemode,
        health: this.player.health, hunger: this.player.hunger,
        xp: this.player.xp, level: this.player.level,
        inventory: this.player.inventory,
      },
    };
  }

  async saveWorld() {
    const data = this.buildSavePayload();
    const ok = await this.storage.save(data, this.storage.getSlotKey(data.mapId));
    if (ok) this.savedCacheByMap.set(data.mapId, data);
    return ok;
  }

  exportCurrentSave() {
    return this.storage.exportSaveJSON(this.buildSavePayload());
  }

  async importSaveFromJSON(rawText) {
    const data = this.storage.importSaveJSON(rawText);
    await this.storage.save(data, this.storage.getSlotKey(data.mapId));
    this.savedCacheByMap.set(data.mapId, data);
    this.initWorldInstance(data.seedString, data, data.mapId, false);
    this.started = true;
    this.ui.hideStartScreen();
    this.ui.refreshCampusUI();
    this.ui.pushMessage(`📥 已导入并载入存档 "${data.mapName || data.seedString}"`);
    return true;
  }

  teleportToLandmark(query) {
    const landmarks = this.world.getLandmarks();
    if (!landmarks || landmarks.length === 0) return false;
    const q = String(query || '').trim().toLowerCase();
    const match = landmarks.find((lm) =>
      lm.id.toLowerCase() === q ||
      lm.name.toLowerCase().includes(q) ||
      lm.aliases?.some((a) => a.toLowerCase() === q || a.toLowerCase().includes(q))
    );
    if (!match) return false;

    this.chunkStream.ensureImmediateAround(match.x, match.z);
    this.player.position.set(match.x, match.y, match.z);
    this.player.velocity.set(0, 0, 0);
    this.player.fallStartY = match.y;
    if (typeof match.yaw === 'number') this.player.yaw = match.yaw;
    if (typeof match.pitch === 'number') this.player.pitch = match.pitch;
    if (match.y > 70 && this.player.gamemode === 'creative') this.player.isFlying = true;
    this.chunkStream.invalidatePlayerChunk();
    this.ui.pushMessage(`📍 已传送至：${match.name}`);
    return true;
  }

  async returnToMainMenu(saveFirst = true) {
    const currentMapId = this.world?.mapId || 'bjtu_campus';
    const currentSeed = this.world?.seedString || WORLD_MAPS[currentMapId]?.defaultSeed || 'BJTU-Beijing-1896';
    if (saveFirst && this.started) await this.saveWorld();
    if (document.pointerLockElement) document.exitPointerLock();

    this.pointerLocked = false;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.isDraggingLook = false;
    this.interaction.resetMining();
    this.interaction.hideOverlays();
    if (this.player) {
      this.player.keys = {};
      this.player.isSprinting = false;
      this.player.isSneaking = false;
    }

    this.started = false;
    this.camera.fov = this.camera.userData.baseFov || 72;
    this.camera.updateProjectionMatrix();
    this.sharedUniforms.uCameraUnderwater.value = 0.0;
    this.sharedUniforms.uHeldLightColor.value.set(0, 0, 0);
    this.sharedUniforms.uPointLightCount.value = 0;

    this.ui.showStartScreen();
    await this.previewMap(currentMapId, currentSeed);
  }

  toggleGamemode() {
    this.player.gamemode = this.player.gamemode === 'survival' ? 'creative' : 'survival';
    if (this.player.gamemode === 'survival') this.player.isFlying = false;
    this.ui.renderVitals(true);
    this.ui.pushMessage(`🎮 已切换至 ${this.player.gamemode === 'creative' ? '创造模式（双击空格可飞行）' : '生存模式'}`);
  }

  setWorldBlockSynced(x, y, z, id) {
    const ok = this.world.setBlock(x, y, z, id);
    if (ok) {
      this.workerPool.syncBlockEdit(Math.floor(x), Math.floor(y), Math.floor(z), id);
      this.pointLights?.markDirty();
      if (this.pipeline) this.pipeline.farShadowDirty = true;
    }
    return ok;
  }

  getOrCreateFurnace(key) {
    return this.interaction.getOrCreateFurnace(key);
  }

  handleChatOrCommand(text) {
    executeChatCommand(this, text);
  }

  requestPointerLock() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const res = this.canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch (_) {}
  }

  bindInputEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth, h = window.innerHeight;
      if (w < 1 || h < 1) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.player?.viewmodelCamera) {
        this.player.viewmodelCamera.aspect = w / h;
        this.player.viewmodelCamera.updateProjectionMatrix();
      }
      this.pipeline.resize(w, h);
      this.renderer.setPixelRatio(this.pipeline.dpr);
      this.renderer.setSize(w, h);
    });

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) {
        this.mouseDownLeft = false;
        this.mouseDownRight = false;
        this.interaction.resetMining();
        if (this.player) this.player.keys = {};
        if (wasLocked && this.started && !this.ui.activeModal && !this.staticViewerActive) {
          this.ui.openPauseMenu();
        }
      }
    });

    this.isDraggingLook = false;
    this.lastDragX = 0;
    this.lastDragY = 0;

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.started || this.ui.activeModal) return;
      this.sound.ensureContext();
      if (!this.pointerLocked) {
        this.requestPointerLock();
        if (e.button === 0) {
          this.isDraggingLook = true;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
        }
        return;
      }
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.interaction.handleLeftClick();
      } else if (e.button === 2) {
        this.mouseDownRight = true;
        this.interaction.handleRightClick();
      } else if (e.button === 1) {
        const hit = this.world.raycast(this.player.getEyePosition(), this.player.getLookDirection(), 6.0);
        if (hit) {
          this.player.inventory[this.player.selectedHotbar] = { id: hit.block, count: 64 };
          this.player.rebuildHeldMesh();
          this.ui.renderHotbar();
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.isDraggingLook = false;
        this.mouseDownLeft = false;
        this.interaction.resetMining();
      } else if (e.button === 2) {
        this.mouseDownRight = false;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (!this.started || this.ui.activeModal) return;
      const sens = 0.0021 * this.settings.sensitivity;
      if (this.pointerLocked) {
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.player.pitch - e.movementY * sens));
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastDragX, dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.player.yaw -= dx * sens * 1.3;
        this.player.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.player.pitch - dy * sens * 1.3));
      }
    });

    window.addEventListener('wheel', (e) => {
      if (!this.started || this.ui.activeModal) return;
      this.player.selectedHotbar = (this.player.selectedHotbar + Math.sign(e.deltaY) + 9) % 9;
      this.player.rebuildHeldMesh();
      this.ui.renderHotbar();
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (!this.started || this.ui.activeModal === 'chat') return;

      if (e.code === 'KeyE') {
        e.preventDefault();
        if (this.ui.activeModal === 'inventory') this.ui.closeModal(true);
        else if (!this.ui.activeModal) this.ui.openInventory(2);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.ui.activeModal === 'settings' && this.ui.settingsOpenedFromPause) this.ui.openPauseMenu();
        else if (this.ui.activeModal) this.ui.closeModal(true);
        else this.ui.openPauseMenu();
        return;
      }
      if (e.code === 'KeyO') {
        e.preventDefault();
        if (this.ui.activeModal === 'settings') this.ui.closeModal(true);
        else this.ui.openSettings('graphics', false);
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        this.ui.debugVisible = !this.ui.debugVisible;
        this.ui.el.debugPanel.classList.toggle('hidden', !this.ui.debugVisible);
        return;
      }
      if ((e.code === 'F5' || e.code === 'KeyV') && !this.ui.activeModal) {
        e.preventDefault();
        this.player.cycleCameraMode();
        this.ui.pushMessage(`🎥 视角已切换为：${this.player.getCameraModeName()}`);
        return;
      }
      if (e.code === 'KeyG' && !this.ui.activeModal) { this.toggleGamemode(); return; }
      if ((e.code === 'BracketLeft' || e.code === 'BracketRight') && !this.ui.activeModal) {
        this.setRenderDistance(this.settings.renderDistance + (e.code === 'BracketRight' ? 2 : -2));
        this.ui.pushMessage(`🔭 视距已调整为 ${this.settings.renderDistance} 区块 (${this.settings.renderDistance * 16} 米)`);
        return;
      }
      if ((e.code === 'KeyT' || e.key === '/') && !this.ui.activeModal) {
        e.preventDefault();
        this.ui.openChat(e.key === '/' ? '/' : '');
        return;
      }
      if (e.code.startsWith('Digit') && !this.ui.activeModal) {
        const idx = parseInt(e.code.slice(5), 10) - 1;
        if (idx >= 0 && idx <= 8) {
          this.player.selectedHotbar = idx;
          this.player.rebuildHeldMesh();
          this.ui.renderHotbar();
        }
      }
      if (!this.ui.activeModal) this.player.onKeyDown(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.player?.onKeyUp(e.code);
    });
  }

  async openStaticViewer(options = {}) {
    const fromInGame = !!options.fromInGame;
    const cfg = !options.bounds && !fromInGame ? await this.storage.loadStaticViewerConfig() : null;
    const mapId = options.mapId || cfg?.mapId || this.world?.mapId || 'bjtu_campus';
    const seed = options.seed || cfg?.seed || this.world?.seedString || WORLD_MAPS[mapId]?.defaultSeed || 'BJTU-Beijing-1896';
    const bounds = options.bounds || cfg?.bounds || REGION_PRESETS[0].bounds;
    const resolutionMode = options.resolutionMode || cfg?.resolutionMode || 'auto';

    this.staticViewerActive = true;
    this.ui.showStaticViewerUI({
      bounds, resolutionMode,
      timeOfDay: cfg?.timeOfDay ?? this.sky.timeOfDay,
      weather: cfg?.weather ?? this.sky.weather,
      telephotoMode: !!cfg?.telephotoMode,
      showGrid: cfg?.showGrid ?? true,
      enableShadows: true,
      fromInGame,
    });
    await this.staticViewer.open({
      mapId, seed, bounds, resolutionMode,
      timeOfDay: cfg?.timeOfDay ?? 0.35,
      weather: cfg?.weather ?? 'clear',
      telephotoMode: !!cfg?.telephotoMode,
      cameraState: options.bounds ? null : cfg?.cameraState,
      fromInGame,
    });
  }

  closeStaticViewer() {
    if (!this.staticViewerActive) return;
    const fromInGame = this.staticViewer.fromInGame;
    this.staticViewer.close();
    this.staticViewerActive = false;
    this.ui.hideStaticViewerUI(fromInGame);
  }

  updateHeldLightUniforms() {
    const heldId = this.player.getSelectedSlot()?.id || 0;
    const heldCol = this.sharedUniforms.uHeldLightColor.value;
    if (this.settings.heldLight && (
      heldId === BLOCK.TORCH || heldId === BLOCK.GLOWSTONE || heldId === BLOCK.JACK_O_LANTERN ||
      heldId === BLOCK.LAMP_POST || heldId === BLOCK.LAVA || heldId === ITEM.LAVA_BUCKET
    )) {
      const eye = this.player.getEyePosition();
      const look = this.player.getLookDirection();
      this.sharedUniforms.uHeldLightPos.value.set(eye.x + look.x * 0.65, eye.y - 0.15 + look.y * 0.45, eye.z + look.z * 0.65);
      if (heldId === BLOCK.GLOWSTONE) heldCol.set(1.75, 1.38, 0.72);
      else if (heldId === BLOCK.LAMP_POST) heldCol.set(2.05, 1.78, 1.25);
      else if (heldId === BLOCK.LAVA || heldId === ITEM.LAVA_BUCKET) heldCol.set(1.95, 0.78, 0.24);
      else heldCol.set(1.85, 1.05, 0.44);
    } else {
      heldCol.set(0, 0, 0);
    }
  }

  updateAmbientParticles(dt, skyInfo) {
    this.leafAmbientTimer += dt;
    if (this.leafAmbientTimer < 0.34) return;
    this.leafAmbientTimer = 0;

    const { x: px, y: py, z: pz } = this.player.position;
    const lx = Math.floor(px + (Math.random() - 0.5) * 20);
    const lz = Math.floor(pz + (Math.random() - 0.5) * 20);
    const sy = this.world.getSurfaceY(lx, lz);
    const topB = this.world.getBlock(lx, sy, lz);
    if (topB === BLOCK.OAK_LEAVES || topB === BLOCK.BIRCH_LEAVES || topB === BLOCK.SPRUCE_LEAVES) {
      this.particles.spawnFallingLeaf(lx + 0.5, sy - 0.1, lz + 0.5);
    }

    if (this.sky.rainIntensity < 0.35) {
      if (skyInfo.dayFactor > 0.38) {
        this.particles.spawnSunMote(px + (Math.random() - 0.5) * 18, py + 0.5 + Math.random() * 5.5, pz + (Math.random() - 0.5) * 18);
      } else {
        const fx = Math.floor(px + (Math.random() - 0.5) * 22);
        const fz = Math.floor(pz + (Math.random() - 0.5) * 22);
        const fsy = this.world.getSurfaceY(fx, fz);
        this.particles.spawnFirefly(fx + 0.5, Math.max(WATER_LEVEL + 1.2, fsy + 1.2 + Math.random() * 2.2), fz + 0.5);
      }
    }
  }

  animate(now) {
    requestAnimationFrame(this.animate);
    const rawMs = Math.max(0.1, now - this.lastFrameTime);
    const dt = Math.min(0.05, rawMs / 1000);
    this.lastFrameTime = now;
    this.elapsed += dt;
    this.sharedUniforms.uTime.value = this.elapsed;

    this.fpsSmooth = this.fpsSmooth * 0.90 + (1000 / rawMs) * 0.10;
    this.frameMsSmooth = this.frameMsSmooth * 0.90 + rawMs * 0.10;

    if (this.staticViewerActive) {
      this.staticViewer.renderFrame(dt);
      return;
    }

    const isPaused = this.started && (this.ui.activeModal === 'pause' || this.ui.activeModal === 'settings');
    const skyInfo = this.sky.update(dt, this.elapsed, this.started ? this.player.position : this.camera.position, isPaused);
    this.chunkStream.updateAroundPlayer();

    if (!this.started) {
      const preview = this.world.getPreviewOrbitCenter();
      const angle = this.elapsed * (preview ? 0.08 : 0.10);
      const lookX = preview ? preview.x : 20, lookY = preview ? preview.y : 44, lookZ = preview ? preview.z : 16;
      const orbitR = preview ? preview.radius : 22;
      const camY = preview ? (preview.height + Math.sin(angle * 1.2) * 3.0) : (55 + Math.sin(angle * 1.4) * 2.5);
      const cx = lookX + Math.cos(angle) * orbitR, cz = lookZ + Math.sin(angle) * orbitR;
      this.camera.position.set(cx, camY, cz);
      this.camera.rotation.order = 'YXZ';
      const dx = lookX - cx, dy = lookY - camY, dz = lookZ - cz;
      this.camera.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0, 'YXZ');
      this.sky.skyMesh.position.copy(this.camera.position);

      this.pipeline.render(
        {
          opaqueScene: this.opaqueScene, waterScene: this.waterScene,
          overlayScene: this.overlayScene, shadowScene: this.shadowScene,
          skyMesh: this.sky.skyMesh, viewmodelScene: null, viewmodelCamera: null,
        },
        this.camera, this.camera.position, skyInfo, this.settings, 0, { isCameraUnderwater: false }
      );
      return;
    }

    if (!isPaused) {
      this.player.update(dt, !this.ui.activeModal, this.sound, this.camera, skyInfo, this.waterHooks);
      this.sharedUniforms.uPlayerPos.value.copy(this.player.position);
    }

    this.sky.skyMesh.position.copy(this.camera.position);
    this.pointLights.update(isPaused ? 0 : dt, this.world, this.player, this.settings);
    this.updateHeldLightUniforms();

    if (!isPaused) {
      this.updateAmbientParticles(dt, skyInfo);
      if (this.particles.cameraShake > 0.01) {
        const s = this.particles.cameraShake * 0.16;
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
      }

      this.interaction.update(dt, this.mouseDownLeft, this.pointerLocked);
      this.mobs.update(dt, this.player, skyInfo, this.waterHooks);
      this.particles.update(dt, this.player, this.mobs, () => this.ui.renderHotbar(), (carved) => {
        for (let i = 0; i < carved.length; i++) {
          this.workerPool.syncBlockEdit(carved[i].x, carved[i].y, carved[i].z, BLOCK.AIR);
        }
        this.pointLights?.markDirty();
      });
      this.ui.renderVitals();

      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 35) {
        this.autoSaveTimer = 0;
        this.saveWorld();
      }
    } else {
      this.interaction.highlightMesh.visible = false;
    }

    const camBx = Math.floor(this.camera.position.x);
    const camBy = Math.floor(this.camera.position.y);
    const camBz = Math.floor(this.camera.position.z);
    const camBlock = this.world.getBlock(camBx, camBy, camBz);
    const aboveCamBlock = this.world.getBlock(camBx, camBy + 1, camBz);
    this.chunkStream.reflectionHooks.isCameraUnderwater =
      camBlock === BLOCK.WATER && (aboveCamBlock === BLOCK.WATER || this.camera.position.y < camBy + 0.88);

    const showVM = this.player.cameraMode === 0;
    this.pipeline.render(
      {
        opaqueScene: this.opaqueScene, waterScene: this.waterScene,
        overlayScene: this.overlayScene, shadowScene: this.shadowScene,
        skyMesh: this.sky.skyMesh,
        viewmodelScene: showVM ? this.player.viewmodelScene : null,
        viewmodelCamera: showVM ? this.player.viewmodelCamera : null,
      },
      this.camera, this.player.position, skyInfo, this.settings,
      this.player.hurtFlash, this.chunkStream.reflectionHooks
    );

    this.ui.updateHUD(dt, this.fpsSmooth, {
      chunks: this.chunkStream.fullChunkCount + this.chunkStream.lodChunkCount,
      fullChunks: this.chunkStream.fullChunkCount,
      lodChunks: this.chunkStream.lodChunkCount,
      lodRegions: this.chunkStream.lodRegionMap.size,
      tris: this.pipeline.lastSceneTriangles || 0,
      frameMs: this.frameMsSmooth,
    });
  }
}
