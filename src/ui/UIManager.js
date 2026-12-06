import {
  BLOCK, ITEM, BLOCK_DEFS, ITEM_DEFS, CRAFTING_RECIPES, CREATIVE_PALETTE,
  SMELTING_RECIPES, FUEL_VALUES, WATER_LEVEL, WORLD_MAPS, getItemInfo, getItemMaxStack
} from '../core/constants.js';
import { REGION_PRESETS } from '../tools/Region3DExporter.js';

export class UIManager {
  constructor(game) {
    this.game = game;
    this.activeModal = null; // null | 'pause' | 'settings' | 'inventory' | 'furnace' | 'chat'
    this.activeSettingsTab = 'graphics';
    this.activeStartTab = 'play';
    this.settingsOpenedFromPause = false;
    this.craftingSize = 2; // 2 or 3
    this.craftingGrid = new Array(9).fill(null);
    this.cursorItem = null;
    this.activeFurnaceKey = null;
    this.debugVisible = false;
    this.minimapTimer = 0;

    this.el = {
      startScreen: document.getElementById('start-screen'),
      startTabPlay: document.getElementById('start-tab-play'),
      startTabControls: document.getElementById('start-tab-controls'),
      startViewPlay: document.getElementById('start-view-play'),
      startViewControls: document.getElementById('start-view-controls'),
      btnStartToControls: document.getElementById('btn-start-to-controls'),
      startMap: document.getElementById('start-map'),
      seedInput: document.getElementById('seed-input'),
      startGamemode: document.getElementById('start-gamemode'),
      startPreset: document.getElementById('start-preset'),
      startDist: document.getElementById('start-dist'),
      valStartDist: document.getElementById('val-start-dist'),
      btnPlayNew: document.getElementById('btn-play-new'),
      btnPlayContinue: document.getElementById('btn-play-continue'),
      btnOpenStaticViewer: document.getElementById('btn-open-static-viewer'),
      btnSettingsStaticViewer: document.getElementById('btn-settings-static-viewer'),

      staticOverlay: document.getElementById('static-viewer-overlay'),
      svStats: document.getElementById('sv-stats'),
      svProgressWrap: document.getElementById('sv-progress-wrap'),
      svProgressFill: document.getElementById('sv-progress-fill'),
      svProgressText: document.getElementById('sv-progress-text'),
      svPreset: document.getElementById('sv-preset'),
      svMinX: document.getElementById('sv-minx'),
      svMaxX: document.getElementById('sv-maxx'),
      svMinZ: document.getElementById('sv-minz'),
      svMaxZ: document.getElementById('sv-maxz'),
      svResMode: document.getElementById('sv-res-mode'),
      btnSvBuild: document.getElementById('btn-sv-build'),
      btnSvClose: document.getElementById('btn-sv-close'),
      svOptTelephoto: document.getElementById('sv-opt-telephoto'),
      svOptGrid: document.getElementById('sv-opt-grid'),
      svOptShadows: document.getElementById('sv-opt-shadows'),
      svOptRain: document.getElementById('sv-opt-rain'),
      svTimeLabel: document.getElementById('sv-time-label'),
      svTimeSlider: document.getElementById('sv-time-slider'),
      btnSvExportPng: document.getElementById('btn-sv-export-png'),
      btnSvExport4Time: document.getElementById('btn-sv-export-4time'),
      btnSvExportObj: document.getElementById('btn-sv-export-obj'),
      btnSvSavePreset: document.getElementById('btn-sv-save-preset'),

      hud: document.getElementById('hud'),
      mineRing: document.getElementById('mine-ring'),
      mineFg: document.getElementById('mine-fg'),
      debugPanel: document.getElementById('debug-panel'),
      minimapCanvas: document.getElementById('minimap-canvas'),
      pillFps: document.getElementById('pill-fps'),
      pillMode: document.getElementById('pill-mode'),
      pillTime: document.getElementById('pill-time'),
      pillZone: document.getElementById('pill-zone'),
      campusTeleportWrap: document.getElementById('campus-teleport-wrap'),
      optLandmark: document.getElementById('opt-landmark'),
      btnTpLandmark: document.getElementById('btn-tp-landmark'),
      inputImportWorld: document.getElementById('input-import-world'),

      chatLog: document.getElementById('chat-log'),
      chatInputWrap: document.getElementById('chat-input-wrap'),
      chatInput: document.getElementById('chat-input'),

      heldItemName: document.getElementById('held-item-name'),
      vitalsRow: document.getElementById('vitals-row'),
      heartsBar: document.getElementById('hearts-bar'),
      hungerBar: document.getElementById('hunger-bar'),
      oxygenBar: document.getElementById('oxygen-bar'),
      xpBarWrap: document.getElementById('xp-bar-wrap'),
      xpBarFill: document.getElementById('xp-bar-fill'),
      xpLevel: document.getElementById('xp-level'),
      hotbar: document.getElementById('hotbar'),

      invModal: document.getElementById('inventory-modal'),
      invTitle: document.getElementById('inv-title'),
      tabCraft: document.getElementById('tab-craft'),
      tabCreative: document.getElementById('tab-creative'),
      invCraftView: document.getElementById('inv-craft-view'),
      invCreativeView: document.getElementById('inv-creative-view'),
      recipeList: document.getElementById('recipe-list'),
      craftGridLabel: document.getElementById('craft-grid-label'),
      craftGrid: document.getElementById('craft-grid'),
      craftOutput: document.getElementById('craft-output'),
      invBackpack: document.getElementById('inv-backpack'),
      invHotbar: document.getElementById('inv-hotbar'),
      creativeGrid: document.getElementById('creative-grid'),
      btnCloseInv: document.getElementById('btn-close-inv'),

      furnaceModal: document.getElementById('furnace-modal'),
      furnaceInput: document.getElementById('furnace-input'),
      furnaceFuel: document.getElementById('furnace-fuel'),
      furnaceOutput: document.getElementById('furnace-output'),
      furnaceFlameFill: document.getElementById('furnace-flame-fill'),
      furnaceProgressFill: document.getElementById('furnace-progress-fill'),
      furnaceInvGrid: document.getElementById('furnace-inv-grid'),
      btnCloseFurnace: document.getElementById('btn-close-furnace'),

      pauseModal: document.getElementById('pause-modal'),
      pauseWorldName: document.getElementById('pause-world-name'),
      pauseWorldMeta: document.getElementById('pause-world-meta'),
      pauseCampusWrap: document.getElementById('pause-campus-wrap'),
      pauseLandmarkSelect: document.getElementById('pause-landmark-select'),
      btnPauseResume: document.getElementById('btn-pause-resume'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnPauseGamemode: document.getElementById('btn-pause-gamemode'),
      btnPauseCamera: document.getElementById('btn-pause-camera'),
      btnPauseTp: document.getElementById('btn-pause-tp'),
      btnPauseSave: document.getElementById('btn-pause-save'),
      btnPauseStaticViewer: document.getElementById('btn-pause-static-viewer'),
      btnReturnMainMenu: document.getElementById('btn-return-main-menu'),

      settingsModal: document.getElementById('settings-modal'),
      btnCloseSettings: document.getElementById('btn-close-settings'),
      btnSettingsBackPause: document.getElementById('btn-settings-back-pause'),
      btnSettingsReturnTitle: document.getElementById('btn-settings-return-title'),
      settingsSaveMap: document.getElementById('settings-save-map'),
      settingsSaveInfo: document.getElementById('settings-save-info'),
      cursorItem: document.getElementById('cursor-item'),
    };

    this.minimapCtx = this.el.minimapCanvas.getContext('2d');
    this.bindEvents();
  }

  bindEvents() {
    // Start Screen tabs (Play / Controls)
    document.querySelectorAll('[data-start-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        this.switchStartTab(btn.dataset.startTab);
      });
    });
    if (this.el.btnStartToControls) {
      this.el.btnStartToControls.addEventListener('click', () => {
        this.game.sound.playClick();
        this.switchStartTab('controls');
      });
    }

    // Start Screen preset <-> distance sync
    const presetDists = { ultra: 24, high: 16, balanced: 12, fast: 8 };
    this.el.startPreset.addEventListener('change', () => {
      const d = presetDists[this.el.startPreset.value] || 16;
      this.el.startDist.value = String(d);
      this.el.valStartDist.textContent = `${d} 区块 (${d * 16}米)`;
    });
    this.el.startDist.addEventListener('input', () => {
      const d = parseInt(this.el.startDist.value, 10);
      this.el.valStartDist.textContent = `${d} 区块 (${d * 16}米)`;
    });

    // Start Screen map switch -> live preview + per-map save check
    if (this.el.startMap) {
      this.el.startMap.addEventListener('change', () => {
        const mapId = this.el.startMap.value;
        const cfg = WORLD_MAPS[mapId] || WORLD_MAPS.procedural;
        this.el.seedInput.value = cfg.defaultSeed;
        this.el.startGamemode.value = cfg.defaultGamemode;
        this.game.previewMap(mapId, cfg.defaultSeed);
      });
    }

    // Start Screen
    this.el.btnPlayNew.addEventListener('click', () => {
      this.game.sound.playClick();
      const mapId = this.el.startMap?.value || 'bjtu_campus';
      const fallbackSeed = WORLD_MAPS[mapId]?.defaultSeed || 'VoxelCraft2026';
      this.game.startNewWorld(
        this.el.seedInput.value.trim() || fallbackSeed,
        this.el.startGamemode.value,
        this.el.startPreset.value,
        parseInt(this.el.startDist.value, 10),
        mapId
      );
    });

    this.el.btnPlayContinue.addEventListener('click', () => {
      this.game.sound.playClick();
      const mapId = this.el.startMap?.value || 'bjtu_campus';
      this.game.continueSavedWorld(this.el.startPreset.value, mapId, parseInt(this.el.startDist.value, 10));
    });

    // Modal close buttons
    this.el.btnCloseInv.addEventListener('click', () => this.closeModal(true));
    this.el.btnCloseFurnace.addEventListener('click', () => this.closeModal(true));
    this.el.btnCloseSettings.addEventListener('click', () => this.closeModal(true));

    // Inventory tabs
    this.el.tabCraft.addEventListener('click', () => {
      this.el.tabCraft.classList.add('active');
      this.el.tabCreative.classList.remove('active');
      this.el.invCraftView.classList.remove('hidden');
      this.el.invCreativeView.classList.add('hidden');
    });
    this.el.tabCreative.addEventListener('click', () => {
      this.el.tabCreative.classList.add('active');
      this.el.tabCraft.classList.remove('active');
      this.el.invCreativeView.classList.remove('hidden');
      this.el.invCraftView.classList.add('hidden');
      this.renderCreativePalette();
    });

    // Cursor floating item tracking
    window.addEventListener('mousemove', (e) => {
      if (this.cursorItem) {
        this.el.cursorItem.style.left = `${e.clientX}px`;
        this.el.cursorItem.style.top = `${e.clientY}px`;
      }
    });

    // Chat input submission
    this.el.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.el.chatInput.value.trim();
        this.el.chatInput.value = '';
        this.closeModal(true);
        if (text) this.game.handleChatOrCommand(text);
      } else if (e.key === 'Escape') {
        this.el.chatInput.value = '';
        this.closeModal(true);
      }
    });

    // Settings panel bindings
    this.bindPauseMenuControls();
    this.bindSettingsControls();
    this.bindStaticViewerControls();
  }

  switchStartTab(tab = 'play') {
    this.activeStartTab = tab === 'controls' ? 'controls' : 'play';
    const isPlay = this.activeStartTab === 'play';
    this.el.startTabPlay?.classList.toggle('active', isPlay);
    this.el.startTabControls?.classList.toggle('active', !isPlay);
    this.el.startViewPlay?.classList.toggle('hidden', !isPlay);
    this.el.startViewControls?.classList.toggle('hidden', isPlay);
  }

  switchSettingsTab(tab = 'graphics') {
    const valid = ['graphics', 'world', 'controls', 'saves'];
    this.activeSettingsTab = valid.includes(tab) ? tab : 'graphics';
    document.querySelectorAll('.settings-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.settingsTab === this.activeSettingsTab);
    });
    for (const id of valid) {
      const pane = document.getElementById(`settings-pane-${id}`);
      if (pane) pane.classList.toggle('hidden', id !== this.activeSettingsTab);
    }
    const content = this.el.settingsModal?.querySelector('.settings-content');
    if (content) content.scrollTop = 0;
  }

  bindPauseMenuControls() {
    this.el.btnPauseResume?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.closeModal(true);
    });
    this.el.btnPauseSettings?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.openSettings(this.activeSettingsTab, true);
    });
    this.el.btnPauseGamemode?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.game.toggleGamemode();
      this.syncPauseMenuUI();
    });
    this.el.btnPauseCamera?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.game.player.cycleCameraMode();
      this.pushMessage(`🎥 视角已切换为：${this.game.player.getCameraModeName()}`);
      this.syncPauseMenuUI();
    });
    this.el.btnPauseTp?.addEventListener('click', () => {
      this.game.sound.playClick();
      const id = this.el.pauseLandmarkSelect?.value;
      if (id && this.game.teleportToLandmark(id)) {
        this.closeModal(true);
      }
    });
    this.el.btnPauseSave?.addEventListener('click', async () => {
      this.game.sound.playClick();
      const ok = await this.game.saveWorld();
      this.pushMessage(ok ? '✅ 世界存档已保存到浏览器 IndexedDB' : '⚠ 存档保存失败');
    });
    this.el.btnPauseStaticViewer?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.closeModal(false);
      const px = Math.round(this.game.player.position.x);
      const pz = Math.round(this.game.player.position.z);
      this.game.openStaticViewer({
        mapId: this.game.world.mapId,
        seed: this.game.world.seedString,
        bounds: { minX: px - 128, maxX: px + 128, minZ: pz - 128, maxZ: pz + 128 },
        resolutionMode: '1m',
        fromInGame: true,
      });
    });
    this.el.btnReturnMainMenu?.addEventListener('click', async () => {
      this.game.sound.playClick();
      await this.game.returnToMainMenu(true);
    });
  }

  syncPauseMenuUI() {
    const mapCfg = WORLD_MAPS[this.game.world?.mapId] || WORLD_MAPS.procedural;
    if (this.el.pauseWorldName) {
      this.el.pauseWorldName.textContent = mapCfg.name;
    }
    if (this.el.pauseWorldMeta && this.game.player) {
      const p = this.game.player;
      const modeLabel = p.gamemode === 'creative' ? '创造模式' : '生存模式';
      const camLabel = p.getCameraModeName();
      const zone = this.game.world.getZoneLabelAt?.(p.position.x, p.position.z);
      this.el.pauseWorldMeta.textContent = zone
        ? `${modeLabel} · ${camLabel} · ${zone}`
        : `${modeLabel} · ${camLabel} · 种子 ${this.game.world.seedString}`;
    }
    this.refreshCampusUI();
  }

  bindStaticViewerControls() {
    const sv = this.game.staticViewer;
    if (!sv || !this.el.staticOverlay) return;

    // Populate region presets dropdown
    if (this.el.svPreset) {
      this.el.svPreset.innerHTML = '';
      for (const p of REGION_PRESETS) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        this.el.svPreset.appendChild(opt);
      }
      const aroundOpt = document.createElement('option');
      aroundOpt.value = '__player_around__';
      aroundOpt.textContent = '当前玩家周边 ±128m（游戏内）';
      this.el.svPreset.appendChild(aroundOpt);

      this.el.svPreset.addEventListener('change', () => {
        const val = this.el.svPreset.value;
        if (val === '__player_around__' && this.game.player) {
          const px = Math.round(this.game.player.position.x);
          const pz = Math.round(this.game.player.position.z);
          this.el.svMinX.value = String(px - 128);
          this.el.svMaxX.value = String(px + 128);
          this.el.svMinZ.value = String(pz - 128);
          this.el.svMaxZ.value = String(pz + 128);
          this.el.svResMode.value = '1m';
          return;
        }
        const preset = REGION_PRESETS.find((p) => p.id === val);
        if (preset) {
          this.el.svMinX.value = String(preset.bounds.minX);
          this.el.svMaxX.value = String(preset.bounds.maxX);
          this.el.svMinZ.value = String(preset.bounds.minZ);
          this.el.svMaxZ.value = String(preset.bounds.maxZ);
          this.el.svResMode.value = preset.defaultMode || 'auto';
        }
      });
    }

    sv.onProgressCallback = (pct, text) => {
      if (!this.el.svProgressWrap) return;
      if (pct >= 1.0 || !text) {
        this.el.svProgressWrap.classList.add('hidden');
      } else {
        this.el.svProgressWrap.classList.remove('hidden');
        this.el.svProgressFill.style.width = `${Math.round(pct * 100)}%`;
        this.el.svProgressText.textContent = text;
      }
    };

    sv.onStatsCallback = (stats) => {
      if (!this.el.svStats || !stats) return;
      const w = stats.bounds.maxX - stats.bounds.minX;
      const d = stats.bounds.maxZ - stats.bounds.minZ;
      this.el.svStats.textContent = `范围 ${w}m × ${d}m · 精度 ${stats.step}m · ${(stats.triCount / 1000).toFixed(1)}k 三角面`;
    };

    if (this.el.btnOpenStaticViewer) {
      this.el.btnOpenStaticViewer.addEventListener('click', () => {
        this.game.sound.playClick();
        const mapId = this.el.startMap?.value || 'bjtu_campus';
        const seed = this.el.seedInput?.value?.trim() || WORLD_MAPS[mapId]?.defaultSeed || 'BJTU-Beijing-1896';
        this.game.openStaticViewer({ mapId, seed, fromInGame: false });
      });
    }

    if (this.el.btnSettingsStaticViewer) {
      this.el.btnSettingsStaticViewer.addEventListener('click', () => {
        this.game.sound.playClick();
        this.closeModal(false);
        const px = Math.round(this.game.player.position.x);
        const pz = Math.round(this.game.player.position.z);
        this.game.openStaticViewer({
          mapId: this.game.world.mapId,
          seed: this.game.world.seedString,
          bounds: { minX: px - 128, maxX: px + 128, minZ: pz - 128, maxZ: pz + 128 },
          resolutionMode: '1m',
          fromInGame: true,
        });
      });
    }

    if (this.el.btnSvClose) {
      this.el.btnSvClose.addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.closeStaticViewer();
      });
    }

    if (this.el.btnSvBuild) {
      this.el.btnSvBuild.addEventListener('click', async () => {
        this.game.sound.playClick();
        const bounds = {
          minX: parseInt(this.el.svMinX.value, 10) || -110,
          maxX: parseInt(this.el.svMaxX.value, 10) || 240,
          minZ: parseInt(this.el.svMinZ.value, 10) || -110,
          maxZ: parseInt(this.el.svMaxZ.value, 10) || 110,
        };
        const resMode = this.el.svResMode.value || 'auto';
        const ok = await sv.rebuildRegion(bounds, resMode);
        if (ok) sv.recenterOnBounds(false);
      });
    }

    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        sv.setCameraPreset(btn.dataset.cam);
      });
    });

    document.querySelectorAll('[data-sv-time]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        const t = parseFloat(btn.dataset.svTime);
        sv.setTimeOfDay(t);
        this.el.svTimeSlider.value = String(t);
        this.el.svTimeLabel.textContent = this.formatClock(t);
      });
    });

    if (this.el.svTimeSlider) {
      this.el.svTimeSlider.addEventListener('input', () => {
        const t = parseFloat(this.el.svTimeSlider.value);
        sv.setTimeOfDay(t);
        this.el.svTimeLabel.textContent = this.formatClock(t);
      });
    }

    if (this.el.svOptTelephoto) {
      this.el.svOptTelephoto.addEventListener('change', () => {
        sv.setTelephotoMode(this.el.svOptTelephoto.checked);
      });
    }
    if (this.el.svOptGrid) {
      this.el.svOptGrid.addEventListener('change', () => {
        sv.setShowGrid(this.el.svOptGrid.checked);
      });
    }
    if (this.el.svOptShadows) {
      this.el.svOptShadows.addEventListener('change', () => {
        sv.setEnableShadows(this.el.svOptShadows.checked);
      });
    }
    if (this.el.svOptRain) {
      this.el.svOptRain.addEventListener('change', () => {
        sv.setWeather(this.el.svOptRain.checked ? 'rain' : 'clear');
      });
    }

    if (this.el.btnSvExportPng) {
      this.el.btnSvExportPng.addEventListener('click', () => {
        this.game.sound.playClick();
        sv.exportCurrentPNG(1920, 1080);
        this.el.svStats.textContent = '✅ 已导出 1920×1080 高清 3D 渲染图 (.png)';
      });
    }

    if (this.el.btnSvExport4Time) {
      this.el.btnSvExport4Time.addEventListener('click', () => {
        this.game.sound.playClick();
        sv.exportFourTimeSheetPNG(1280, 720);
        this.el.svStats.textContent = '✅ 已导出 2560×1440 四时段对比渲染图 (.png)';
      });
    }

    if (this.el.btnSvExportObj) {
      this.el.btnSvExportObj.addEventListener('click', () => {
        this.game.sound.playClick();
        const bytes = sv.exportOBJ();
        if (bytes) {
          this.el.svStats.textContent = `✅ 已导出 .obj 3D 模型 (${(bytes / 1024).toFixed(0)} KB)`;
        }
      });
    }

    if (this.el.btnSvSavePreset) {
      this.el.btnSvSavePreset.addEventListener('click', async () => {
        this.game.sound.playClick();
        const ok = await this.game.storage.saveStaticViewerConfig(sv.getConfigSnapshot());
        this.el.svStats.textContent = ok ? '💾 已保存为开始界面默认静态 3D 视图' : '⚠ 保存静态视图配置失败';
      });
    }
  }

  showStaticViewerUI(initState) {
    this.el.startScreen.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.el.settingsModal.classList.add('hidden');
    this.el.staticOverlay.classList.remove('hidden');

    if (initState?.bounds) {
      this.el.svMinX.value = String(initState.bounds.minX);
      this.el.svMaxX.value = String(initState.bounds.maxX);
      this.el.svMinZ.value = String(initState.bounds.minZ);
      this.el.svMaxZ.value = String(initState.bounds.maxZ);
    }
    if (initState?.resolutionMode) this.el.svResMode.value = initState.resolutionMode;
    if (typeof initState?.timeOfDay === 'number') {
      this.el.svTimeSlider.value = String(initState.timeOfDay);
      this.el.svTimeLabel.textContent = this.formatClock(initState.timeOfDay);
    }
    if (this.el.svOptRain) this.el.svOptRain.checked = initState?.weather === 'rain';
    if (this.el.svOptTelephoto) this.el.svOptTelephoto.checked = !!initState?.telephotoMode;
    if (this.el.svOptGrid) this.el.svOptGrid.checked = initState?.showGrid ?? true;
    if (this.el.svOptShadows) this.el.svOptShadows.checked = initState?.enableShadows ?? true;
  }

  hideStaticViewerUI(returnToGame) {
    this.el.staticOverlay.classList.add('hidden');
    if (returnToGame) {
      this.el.hud.classList.remove('hidden');
    } else {
      this.el.startScreen.classList.remove('hidden');
    }
  }

  bindSettingsControls() {
    // Category sidebar tabs
    document.querySelectorAll('.settings-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        this.switchSettingsTab(btn.dataset.settingsTab);
      });
    });
    this.el.btnSettingsBackPause?.addEventListener('click', () => {
      this.game.sound.playClick();
      this.openPauseMenu();
    });
    this.el.btnSettingsReturnTitle?.addEventListener('click', async () => {
      this.game.sound.playClick();
      await this.game.returnToMainMenu(true);
    });

    const bindCheck = (id, fn) => {
      const node = document.getElementById(id);
      if (!node) return;
      node.addEventListener('change', () => {
        this.game.sound.playClick();
        fn(node.checked);
      });
    };
    const bindRange = (id, labelId, suffix, fn) => {
      const node = document.getElementById(id);
      const lbl = document.getElementById(labelId);
      if (!node) return;
      node.addEventListener('input', () => {
        const v = parseFloat(node.value);
        if (lbl) lbl.textContent = `${v}${suffix}`;
        fn(v);
      });
    };

    bindCheck('opt-ssao', (v) => { this.game.settings.ssao = v; });
    bindRange('opt-ssao-str', 'val-ssao', '', (v) => { this.game.settings.ssaoStrength = v; });
    bindRange('opt-vao-str', 'val-vao', '', (v) => {
      this.game.settings.voxelAOStrength = v;
      this.game.sharedUniforms.uVoxelAOStrength.value = v;
    });
    bindCheck('opt-shadows', (v) => { this.game.settings.shadows = v; });
    bindCheck('opt-cloud-shadows', (v) => {
      this.game.settings.cloudShadows = v;
      this.game.sharedUniforms.uCloudShadowsEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-vol-light', (v) => {
      this.game.settings.volumetricLight = v;
      this.game.sharedUniforms.uVolumetricLightEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-contact-gi', (v) => {
      this.game.settings.bounceGI = v;
      this.game.settings.contactShadows = v;
      this.game.sharedUniforms.uBounceGIEnabled.value = v ? 1.0 : 0.0;
      this.game.sharedUniforms.uContactShadowsEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-held-light', (v) => {
      this.game.settings.heldLight = v;
      this.game.sharedUniforms.uHeldLightEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-point-shadows', (v) => {
      this.game.settings.pointShadows = v;
      this.game.sharedUniforms.uPointShadowsEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-reflection', (v) => {
      this.game.settings.waterReflection = v;
      this.game.settings.rainPuddles = v;
      this.game.sharedUniforms.uRainPuddlesEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-caustics', (v) => {
      this.game.settings.caustics = v;
      this.game.sharedUniforms.uCausticsEnabled.value = v ? 1.0 : 0.0;
    });
    bindCheck('opt-bloom', (v) => {
      this.game.settings.bloom = v;
      if (v && (this.game.settings.bloomIntensity || 0) <= 0.01) {
        this.game.settings.bloomIntensity = 0.22;
      }
    });
    bindCheck('opt-shafts', (v) => { this.game.settings.sunShafts = v; });
    bindCheck('opt-vol-clouds', (v) => {
      this.game.settings.volumetricClouds = v;
      this.game.sharedUniforms.uVolumetricClouds.value = v ? 1.0 : 0.0;
    });
    bindRange('opt-cloud-cov', 'val-cloud-cov', '', (v) => {
      this.game.settings.cloudCoverage = v;
      this.game.sharedUniforms.uCloudCoverage.value = v;
      document.getElementById('val-cloud-cov').textContent = `${Math.round(v * 100)}%`;
    });
    bindRange('opt-cloud-steps', 'val-cloud-steps', '', (v) => {
      const steps = Math.round(v);
      this.game.settings.cloudSteps = steps;
      this.game.sharedUniforms.uCloudSteps.value = steps;
    });

    bindRange('opt-time', 'val-time', '', (v) => {
      this.game.sky.timeOfDay = v;
      document.getElementById('val-time').textContent = this.formatClock(v);
    });
    bindRange('opt-time-speed', 'val-time-speed', '', (v) => {
      this.game.sky.setTimeSpeed(v);
      document.getElementById('val-time-speed').textContent = this.formatTimeSpeed(this.game.sky.timeSpeedMultiplier);
    });
    document.querySelectorAll('.time-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        const spd = parseFloat(btn.dataset.speed);
        this.game.sky.setTimeSpeed(spd);
        this.syncSettingsUI();
      });
    });
    bindCheck('opt-freeze-time', (v) => { this.game.sky.freezeTime = v; });
    bindCheck('opt-rain', (v) => { this.game.sky.setWeather(v ? 'rain' : 'clear'); });
    bindCheck('opt-spawn-hostile', (v) => {
      this.game.setMobSpawnOptions({ spawnHostileMobs: v }, true);
      this.pushMessage(v ? '🧟 已允许夜晚生成敌对怪物' : '🛡 已关闭敌对怪物生成并清理现有怪物');
    });
    bindCheck('opt-spawn-passive', (v) => {
      this.game.setMobSpawnOptions({ spawnPassiveMobs: v }, true);
      this.pushMessage(v ? '🐾 已允许生成野生生物' : '🚫 已关闭野生生物生成并清理现有野生生物');
    });

    if (this.el.btnTpLandmark && this.el.optLandmark) {
      this.el.btnTpLandmark.addEventListener('click', () => {
        this.game.sound.playClick();
        const id = this.el.optLandmark.value;
        if (id && this.game.teleportToLandmark(id)) {
          this.closeModal(true);
        }
      });
    }

    bindRange('opt-dist', 'val-dist', '', (v) => {
      this.game.setRenderDistance(Math.round(v));
    });
    bindRange('opt-fov', 'val-fov', '°', (v) => {
      this.game.camera.userData.baseFov = v;
      this.game.camera.fov = v;
      this.game.camera.updateProjectionMatrix();
    });
    bindRange('opt-sens', 'val-sens', '', (v) => {
      this.game.settings.sensitivity = v;
    });
    bindCheck('opt-mute', (v) => { this.game.sound.muted = v; });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.applyGraphicsPreset(btn.dataset.preset);
        this.syncSettingsUI();
      });
    });

    document.querySelectorAll('.time-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.sky.setTimePreset(btn.dataset.time);
        this.syncSettingsUI();
      });
    });

    document.getElementById('btn-toggle-camera').addEventListener('click', () => {
      this.game.sound.playClick();
      this.game.player.cycleCameraMode();
      this.pushMessage(`🎥 视角已切换为：${this.game.player.getCameraModeName()}`);
    });

    document.getElementById('btn-toggle-gamemode').addEventListener('click', () => {
      this.game.sound.playClick();
      this.game.toggleGamemode();
    });

    document.getElementById('btn-save-world').addEventListener('click', async () => {
      this.game.sound.playClick();
      const ok = await this.game.saveWorld();
      this.pushMessage(ok ? '✅ 世界存档已保存到浏览器 IndexedDB' : '⚠ 存档保存失败');
    });

    const btnExport = document.getElementById('btn-export-world');
    if (btnExport) {
      btnExport.addEventListener('click', () => {
        this.game.sound.playClick();
        const json = this.game.exportCurrentSave();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `voxelcraft-${this.game.world.mapId || 'world'}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.pushMessage('📤 已导出当前世界存档 (.json)');
      });
    }

    const btnImport = document.getElementById('btn-import-world');
    if (btnImport && this.el.inputImportWorld) {
      btnImport.addEventListener('click', () => {
        this.game.sound.playClick();
        this.el.inputImportWorld.value = '';
        this.el.inputImportWorld.click();
      });
      this.el.inputImportWorld.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          await this.game.importSaveFromJSON(text);
          this.closeModal(true);
        } catch (err) {
          this.pushMessage(`⚠ 导入存档失败：${err.message || err}`);
        }
      });
    }

    document.getElementById('btn-reset-world').addEventListener('click', async () => {
      this.game.sound.playClick();
      const mapCfg = WORLD_MAPS[this.game.world.mapId] || WORLD_MAPS.procedural;
      if (!window.confirm(`确定要清除「${mapCfg.name}」的本地存档吗？此操作无法撤销。`)) return;
      const slotKey = this.game.storage.getSlotKey(this.game.world.mapId || 'procedural');
      await this.game.storage.clear(slotKey);
      this.game.savedCacheByMap.delete(this.game.world.mapId || 'procedural');
      this.pushMessage('🗑 已清除当前地图本地存档，返回主界面后可重新生成');
      this.el.btnPlayContinue.classList.add('hidden');
    });
  }

  syncSettingsUI() {
    const s = this.game.settings;
    document.getElementById('opt-ssao').checked = s.ssao;
    document.getElementById('opt-ssao-str').value = s.ssaoStrength;
    document.getElementById('val-ssao').textContent = s.ssaoStrength.toFixed(2);
    document.getElementById('opt-vao-str').value = s.voxelAOStrength;
    document.getElementById('val-vao').textContent = s.voxelAOStrength.toFixed(2);
    document.getElementById('opt-shadows').checked = s.shadows;
    const csEl = document.getElementById('opt-cloud-shadows'); if (csEl) csEl.checked = s.cloudShadows;
    const vlEl = document.getElementById('opt-vol-light'); if (vlEl) vlEl.checked = s.volumetricLight;
    const giEl = document.getElementById('opt-contact-gi'); if (giEl) giEl.checked = s.bounceGI || s.contactShadows;
    const hlEl = document.getElementById('opt-held-light'); if (hlEl) hlEl.checked = s.heldLight;
    const psEl = document.getElementById('opt-point-shadows'); if (psEl) psEl.checked = s.pointShadows;
    document.getElementById('opt-reflection').checked = s.waterReflection;
    document.getElementById('opt-caustics').checked = s.caustics;
    document.getElementById('opt-bloom').checked = s.bloom;
    document.getElementById('opt-shafts').checked = s.sunShafts;
    document.getElementById('opt-vol-clouds').checked = s.volumetricClouds;
    document.getElementById('opt-cloud-cov').value = s.cloudCoverage;
    document.getElementById('val-cloud-cov').textContent = `${Math.round(s.cloudCoverage * 100)}%`;
    document.getElementById('opt-cloud-steps').value = s.cloudSteps;
    document.getElementById('val-cloud-steps').textContent = String(s.cloudSteps);
    document.getElementById('opt-time').value = this.game.sky.timeOfDay;
    document.getElementById('val-time').textContent = this.formatClock(this.game.sky.timeOfDay);
    const tsEl = document.getElementById('opt-time-speed');
    const tsValEl = document.getElementById('val-time-speed');
    if (tsEl) tsEl.value = String(this.game.sky.timeSpeedMultiplier ?? 1.0);
    if (tsValEl) tsValEl.textContent = this.formatTimeSpeed(this.game.sky.timeSpeedMultiplier ?? 1.0);
    document.getElementById('opt-freeze-time').checked = this.game.sky.freezeTime;
    document.getElementById('opt-rain').checked = this.game.sky.weather === 'rain';
    const shEl = document.getElementById('opt-spawn-hostile');
    if (shEl) shEl.checked = !!s.spawnHostileMobs;
    const spEl = document.getElementById('opt-spawn-passive');
    if (spEl) spEl.checked = !!s.spawnPassiveMobs;
    this.refreshCampusUI();
    document.getElementById('opt-dist').value = s.renderDistance;
    document.getElementById('val-dist').textContent = s.renderDistance;
    document.getElementById('opt-fov').value = this.game.camera.userData.baseFov || 72;
    document.getElementById('val-fov').textContent = `${this.game.camera.userData.baseFov || 72}°`;
    document.getElementById('opt-sens').value = s.sensitivity;
    document.getElementById('val-sens').textContent = s.sensitivity.toFixed(1);
    document.getElementById('opt-mute').checked = this.game.sound.muted;

    // Highlight active graphics preset pill
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === s.presetName);
    });

    // Update save summary card
    const mapCfg = WORLD_MAPS[this.game.world?.mapId] || WORLD_MAPS.procedural;
    if (this.el.settingsSaveMap) {
      this.el.settingsSaveMap.textContent = mapCfg.name;
    }
    if (this.el.settingsSaveInfo && this.game.world) {
      const modCount = this.game.world.modifiedBlocks?.size || 0;
      this.el.settingsSaveInfo.textContent = `种子：${this.game.world.seedString} · 已修改方块：${modCount}`;
    }
  }

  formatTimeSpeed(mult) {
    const m = Math.max(0, Number(mult) || 0);
    if (m <= 0.001) return '0× (暂停)';
    const secsPerDay = 420 / m;
    const durLabel = secsPerDay >= 60 ? `${(secsPerDay / 60).toFixed(1)}分/日` : `${Math.round(secsPerDay)}秒/日`;
    const multStr = Number.isInteger(m) ? `${m}` : m.toFixed(2).replace(/0$/, '');
    return `${multStr}× (${durLabel})`;
  }

  formatClock(t) {
    // 0.0 = 00:00, 0.25 = 06:00, 0.5 = 12:00, 0.75 = 18:00
    const totalMinutes = Math.floor(((t % 1) + 1) % 1 * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  showContinueButton(label) {
    this.el.btnPlayContinue.classList.remove('hidden');
    this.el.btnPlayContinue.textContent = `继续上次存档 (${label})`;
  }

  hideContinueButton() {
    this.el.btnPlayContinue.classList.add('hidden');
  }

  refreshCampusUI() {
    const landmarks = this.game.world?.getLandmarks?.() || [];
    const hasLandmarks = landmarks.length > 0;
    if (this.el.campusTeleportWrap) {
      this.el.campusTeleportWrap.classList.toggle('hidden', !hasLandmarks);
    }
    if (this.el.pauseCampusWrap) {
      this.el.pauseCampusWrap.classList.toggle('hidden', !hasLandmarks);
    }
    if (this.el.pillZone) {
      this.el.pillZone.classList.toggle('hidden', !hasLandmarks);
    }
    if (hasLandmarks) {
      for (const selectEl of [this.el.optLandmark, this.el.pauseLandmarkSelect]) {
        if (!selectEl) continue;
        const prevVal = selectEl.value;
        selectEl.innerHTML = '';
        for (const lm of landmarks) {
          const opt = document.createElement('option');
          opt.value = lm.id;
          opt.textContent = lm.name;
          selectEl.appendChild(opt);
        }
        if (prevVal && landmarks.some((lm) => lm.id === prevVal)) {
          selectEl.value = prevVal;
        }
      }
    }
  }

  hideStartScreen() {
    this.el.startScreen.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.renderHotbar();
    this.renderVitals();
  }

  showStartScreen() {
    this.closeModal(false);
    this.el.hud.classList.add('hidden');
    this.el.staticOverlay?.classList.add('hidden');
    this.el.startScreen.classList.remove('hidden');
    this.switchStartTab('play');
    const s = this.game.settings;
    if (this.el.startMap && this.game.world?.mapId) {
      this.el.startMap.value = this.game.world.mapId;
    }
    if (this.el.seedInput && this.game.world?.seedString) {
      this.el.seedInput.value = this.game.world.seedString;
    }
    if (this.el.startPreset && s.presetName) {
      this.el.startPreset.value = s.presetName;
    }
    if (this.el.startDist && this.el.valStartDist) {
      this.el.startDist.value = String(s.renderDistance);
      this.el.valStartDist.textContent = `${s.renderDistance} 区块 (${s.renderDistance * 16}米)`;
    }
  }

  pushMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.textContent = text;
    this.el.chatLog.appendChild(div);
    while (this.el.chatLog.children.length > 7) {
      this.el.chatLog.removeChild(this.el.chatLog.firstChild);
    }
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.6s';
      setTimeout(() => div.remove(), 650);
    }, 6000);
  }

  openInventory(gridSize = 2) {
    this.closeModal(false);
    this.activeModal = 'inventory';
    this.craftingSize = gridSize;
    this.el.invTitle.textContent = gridSize === 3 ? '工作台 (3×3 合成)' : '背包与合成';
    this.el.craftGridLabel.textContent = `合成栏 (${gridSize}×${gridSize})`;
    this.el.craftGrid.className = `slot-grid grid-${gridSize}`;
    this.el.invModal.classList.remove('hidden');
    this.el.tabCraft.classList.add('active');
    this.el.tabCreative.classList.remove('active');
    this.el.invCraftView.classList.remove('hidden');
    this.el.invCreativeView.classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    this.renderInventoryModal();
  }

  openFurnace(furnaceKey) {
    this.closeModal(false);
    this.activeModal = 'furnace';
    this.activeFurnaceKey = furnaceKey;
    this.el.furnaceModal.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    this.renderFurnaceModal();
  }

  openPauseMenu() {
    this.closeModal(false);
    this.activeModal = 'pause';
    this.syncPauseMenuUI();
    this.el.pauseModal?.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  openSettings(tab = null, fromPause = false) {
    this.closeModal(false);
    this.activeModal = 'settings';
    this.settingsOpenedFromPause = !!fromPause;
    this.switchSettingsTab(tab || this.activeSettingsTab);
    this.syncSettingsUI();
    this.el.settingsModal.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  openChat(prefix = '') {
    this.closeModal(false);
    this.activeModal = 'chat';
    this.el.chatInputWrap.classList.remove('hidden');
    this.el.chatInput.value = prefix;
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => this.el.chatInput.focus(), 10);
  }

  closeModal(requestLock = false) {
    // Return any items left in crafting grid or cursor back to player inventory
    if (this.cursorItem) {
      this.game.player.addItem(this.cursorItem.id, this.cursorItem.count);
      this.cursorItem = null;
      this.updateCursorVisual();
    }
    for (let i = 0; i < this.craftingGrid.length; i++) {
      if (this.craftingGrid[i]) {
        this.game.player.addItem(this.craftingGrid[i].id, this.craftingGrid[i].count);
        this.craftingGrid[i] = null;
      }
    }

    this.activeModal = null;
    this.settingsOpenedFromPause = false;
    this.activeFurnaceKey = null;
    this.el.pauseModal?.classList.add('hidden');
    this.el.invModal.classList.add('hidden');
    this.el.furnaceModal.classList.add('hidden');
    this.el.settingsModal.classList.add('hidden');
    this.el.chatInputWrap.classList.add('hidden');
    this.renderHotbar();

    if (requestLock && this.game.started) {
      this.game.requestPointerLock();
    }
  }

  // ==================== SLOT RENDER HELPER ====================
  populateSlotEl(el, item, extraIndex = null) {
    el.innerHTML = '';
    if (extraIndex !== null) {
      const n = document.createElement('span');
      n.className = 'slot-num';
      n.textContent = String(extraIndex + 1);
      el.appendChild(n);
    }
    if (!item) {
      el.title = '';
      return;
    }
    const info = getItemInfo(item.id);
    el.title = info ? info.name : '';

    const img = document.createElement('img');
    img.src = this.game.atlas.getItemIcon(item.id);
    el.appendChild(img);

    if (item.count > 1) {
      const cnt = document.createElement('span');
      cnt.className = 'slot-count';
      cnt.textContent = String(item.count);
      el.appendChild(cnt);
    }
    if (item.durability !== undefined && info?.durability) {
      const pct = Math.max(0, Math.min(1, item.durability / info.durability));
      if (pct < 0.999) {
        const bar = document.createElement('div');
        bar.className = 'slot-durability';
        const fill = document.createElement('div');
        fill.className = 'slot-durability-fill';
        fill.style.width = `${pct * 100}%`;
        fill.style.background = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
        bar.appendChild(fill);
        el.appendChild(bar);
      }
    }
  }

  updateCursorVisual() {
    if (!this.cursorItem) {
      this.el.cursorItem.classList.add('hidden');
      this.el.cursorItem.innerHTML = '';
      return;
    }
    this.el.cursorItem.classList.remove('hidden');
    this.populateSlotEl(this.el.cursorItem, this.cursorItem);
  }

  handleSlotClick(container, idx, e) {
    e.preventDefault();
    const isRight = e.button === 2;
    const current = container[idx];

    if (!this.cursorItem) {
      if (!current) return;
      if (isRight && current.count > 1) {
        const half = Math.ceil(current.count / 2);
        this.cursorItem = { ...current, count: half };
        current.count -= half;
      } else {
        this.cursorItem = current;
        container[idx] = null;
      }
    } else {
      if (!current) {
        if (isRight) {
          container[idx] = { ...this.cursorItem, count: 1 };
          this.cursorItem.count -= 1;
          if (this.cursorItem.count <= 0) this.cursorItem = null;
        } else {
          container[idx] = this.cursorItem;
          this.cursorItem = null;
        }
      } else if (current.id === this.cursorItem.id && getItemMaxStack(current.id) > 1) {
        const max = getItemMaxStack(current.id);
        const space = max - current.count;
        const move = isRight ? Math.min(1, space) : Math.min(this.cursorItem.count, space);
        current.count += move;
        this.cursorItem.count -= move;
        if (this.cursorItem.count <= 0) this.cursorItem = null;
      } else {
        // Swap
        const tmp = container[idx];
        container[idx] = this.cursorItem;
        this.cursorItem = tmp;
      }
    }

    this.game.sound.playClick();
    this.game.player.rebuildHeldMesh();
    this.updateCursorVisual();
    this.renderInventoryModal();
    this.renderHotbar();
  }

  renderHotbar() {
    const player = this.game.player;
    this.el.hotbar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = `slot ${i === player.selectedHotbar ? 'selected' : ''}`;
      this.populateSlotEl(slot, player.inventory[i], i);
      this.el.hotbar.appendChild(slot);
    }
    const sel = player.getSelectedSlot();
    this.el.heldItemName.textContent = sel ? (getItemInfo(sel.id)?.name || '') : '';
  }

  renderVitals() {
    const p = this.game.player;
    // Dirty-check vital signature so DOM is NEVER rebuilt on frames when stats didn't change!
    const sig = `${p.gamemode}|${p.health}|${p.hunger}|${Math.ceil(p.oxygen)}|${p.headInWater}|${p.xp}|${p.level}`;
    if (sig === this._lastVitalSig) return;
    this._lastVitalSig = sig;

    const isCreative = p.gamemode === 'creative';
    this.el.vitalsRow.classList.toggle('hidden', isCreative);
    this.el.xpBarWrap.classList.toggle('hidden', isCreative);
    if (isCreative) return;

    this.el.heartsBar.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const span = document.createElement('span');
      const full = p.health >= (i + 1) * 2;
      const half = !full && p.health >= i * 2 + 1;
      span.className = `vital-icon ${full || half ? '' : 'empty'}`;
      span.textContent = full ? '❤️' : half ? '💔' : '❤️';
      this.el.heartsBar.appendChild(span);
    }

    this.el.hungerBar.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const span = document.createElement('span');
      const full = p.hunger >= (i + 1) * 2;
      span.className = `vital-icon ${full ? '' : 'empty'}`;
      span.textContent = '🍗';
      this.el.hungerBar.appendChild(span);
    }

    const showO2 = p.oxygen < p.maxOxygen || p.headInWater;
    this.el.oxygenBar.classList.toggle('hidden', !showO2);
    if (showO2) {
      this.el.oxygenBar.innerHTML = '';
      for (let i = 0; i < 10; i++) {
        const span = document.createElement('span');
        const full = p.oxygen >= (i + 1) * 2;
        span.className = `vital-icon ${full ? '' : 'empty'}`;
        span.textContent = '🫧';
        this.el.oxygenBar.appendChild(span);
      }
    }

    this.el.xpBarFill.style.width = `${Math.min(100, p.xp)}%`;
    this.el.xpLevel.textContent = String(p.level);
  }

  renderInventoryModal() {
    if (this.activeModal !== 'inventory') return;
    const p = this.game.player;

    // 1. Recipe book
    this.el.recipeList.innerHTML = '';
    const sorted = [...CRAFTING_RECIPES].sort((a, b) => Number(p.canCraftRecipe(b)) - Number(p.canCraftRecipe(a)));
    for (const recipe of sorted) {
      const can = p.canCraftRecipe(recipe);
      const row = document.createElement('div');
      row.className = `recipe-row ${can ? 'craftable' : ''}`;

      const img = document.createElement('img');
      img.src = this.game.atlas.getItemIcon(recipe.result.id);
      const info = document.createElement('div');
      info.className = 'recipe-info';

      const reqs = [];
      for (const [id, cnt] of p.getRecipeRequirements(recipe)) {
        reqs.push(`${getItemInfo(id)?.name || id}×${cnt}`);
      }
      info.innerHTML = `<div class="recipe-name">${recipe.name} ×${recipe.result.count}</div><div class="recipe-req">${reqs.join(' + ')}</div>`;
      row.append(img, info);

      row.addEventListener('click', () => {
        if (p.craftRecipeDirect(recipe)) {
          this.game.sound.playPickup();
          this.renderInventoryModal();
          this.renderHotbar();
        }
      });
      this.el.recipeList.appendChild(row);
    }

    // 2. Manual Crafting Grid
    this.el.craftGrid.innerHTML = '';
    const cells = this.craftingSize * this.craftingSize;
    for (let i = 0; i < cells; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      this.populateSlotEl(slot, this.craftingGrid[i]);
      slot.addEventListener('mousedown', (e) => this.handleSlotClick(this.craftingGrid, i, e));
      slot.addEventListener('contextmenu', (e) => e.preventDefault());
      this.el.craftGrid.appendChild(slot);
    }

    // 3. Crafting Output Preview
    const matched = p.matchCraftingGrid(this.craftingGrid.slice(0, cells), this.craftingSize);
    this.populateSlotEl(this.el.craftOutput, matched ? matched.result : null);
    this.el.craftOutput.onclick = () => {
      if (!matched) return;
      for (let i = 0; i < cells; i++) {
        if (this.craftingGrid[i]) {
          this.craftingGrid[i].count -= 1;
          if (this.craftingGrid[i].count <= 0) this.craftingGrid[i] = null;
        }
      }
      p.addItem(matched.result.id, matched.result.count);
      this.game.sound.playPickup();
      this.renderInventoryModal();
      this.renderHotbar();
    };

    // 4. Backpack (9..35)
    this.el.invBackpack.innerHTML = '';
    for (let i = 9; i < 36; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      this.populateSlotEl(slot, p.inventory[i]);
      slot.addEventListener('mousedown', (e) => this.handleSlotClick(p.inventory, i, e));
      slot.addEventListener('contextmenu', (e) => e.preventDefault());
      this.el.invBackpack.appendChild(slot);
    }

    // 5. Hotbar (0..8)
    this.el.invHotbar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = `slot ${i === p.selectedHotbar ? 'selected' : ''}`;
      this.populateSlotEl(slot, p.inventory[i], i);
      slot.addEventListener('mousedown', (e) => this.handleSlotClick(p.inventory, i, e));
      slot.addEventListener('contextmenu', (e) => e.preventDefault());
      this.el.invHotbar.appendChild(slot);
    }
  }

  renderCreativePalette() {
    this.el.creativeGrid.innerHTML = '';
    for (const id of CREATIVE_PALETTE) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const max = getItemMaxStack(id);
      this.populateSlotEl(slot, { id, count: 1 });
      slot.addEventListener('click', () => {
        this.game.player.addItem(id, max);
        this.game.sound.playPickup();
        this.renderHotbar();
        this.pushMessage(`✨ 已获取 ${getItemInfo(id)?.name || id} ×${max}`);
      });
      this.el.creativeGrid.appendChild(slot);
    }
  }

  renderFurnaceModal() {
    if (this.activeModal !== 'furnace' || !this.activeFurnaceKey) return;
    const f = this.game.getOrCreateFurnace(this.activeFurnaceKey);
    const p = this.game.player;

    this.populateSlotEl(this.el.furnaceInput, f.input);
    this.populateSlotEl(this.el.furnaceFuel, f.fuel);
    this.populateSlotEl(this.el.furnaceOutput, f.output);

    this.el.furnaceFlameFill.parentElement.classList.toggle('burning', f.burnTime > 0);
    this.el.furnaceProgressFill.style.width = `${Math.min(100, (f.cookProgress / 4.0) * 100)}%`;

    this.el.furnaceInput.onclick = () => {
      if (f.input) {
        p.addItem(f.input.id, f.input.count);
        f.input = null;
        this.renderFurnaceModal();
        this.renderHotbar();
      }
    };
    this.el.furnaceFuel.onclick = () => {
      if (f.fuel) {
        p.addItem(f.fuel.id, f.fuel.count);
        f.fuel = null;
        this.renderFurnaceModal();
        this.renderHotbar();
      }
    };
    this.el.furnaceOutput.onclick = () => {
      if (f.output) {
        p.addItem(f.output.id, f.output.count);
        f.output = null;
        this.game.sound.playPickup();
        this.renderFurnaceModal();
        this.renderHotbar();
      }
    };

    // Quick-insert from player inventory
    this.el.furnaceInvGrid.innerHTML = '';
    for (let i = 0; i < 36; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const item = p.inventory[i];
      this.populateSlotEl(slot, item);
      slot.onclick = () => {
        if (!item) return;
        if (SMELTING_RECIPES[item.id]) {
          if (!f.input) { f.input = { id: item.id, count: item.count }; p.inventory[i] = null; }
          else if (f.input.id === item.id) { f.input.count += item.count; p.inventory[i] = null; }
        } else if (FUEL_VALUES[item.id]) {
          if (!f.fuel) { f.fuel = { id: item.id, count: item.count }; p.inventory[i] = null; }
          else if (f.fuel.id === item.id) { f.fuel.count += item.count; p.inventory[i] = null; }
        }
        p.rebuildHeldMesh();
        this.game.sound.playClick();
        this.renderFurnaceModal();
        this.renderHotbar();
      };
      this.el.furnaceInvGrid.appendChild(slot);
    }
  }

  updateMiningProgress(progress) {
    if (progress <= 0) {
      this.el.mineRing.classList.add('hidden');
      return;
    }
    this.el.mineRing.classList.remove('hidden');
    const circumference = 94.25;
    this.el.mineFg.style.strokeDashoffset = String(circumference * (1 - Math.min(1, progress)));
  }

  updateHUD(dt, fps, stats) {
    const p = this.game.player;
    this.el.pillFps.textContent = `${Math.round(fps)} FPS`;
    this.el.pillMode.textContent = p.gamemode === 'creative' ? (p.isFlying ? '创造·飞行' : '创造') : '生存';
    this.el.pillTime.textContent = this.formatClock(this.game.sky.timeOfDay);

    const zoneLabel = this.game.world.getZoneLabelAt?.(p.position.x, p.position.z);
    if (this.el.pillZone) {
      if (zoneLabel) {
        this.el.pillZone.classList.remove('hidden');
        this.el.pillZone.textContent = `📍 ${zoneLabel}`;
      } else {
        this.el.pillZone.classList.add('hidden');
      }
    }

    if (this.activeModal === 'furnace') {
      const f = this.game.getOrCreateFurnace(this.activeFurnaceKey);
      this.el.furnaceFlameFill.parentElement.classList.toggle('burning', f.burnTime > 0);
      this.el.furnaceProgressFill.style.width = `${Math.min(100, (f.cookProgress / 4.0) * 100)}%`;
      if (f.outputDirty) {
        f.outputDirty = false;
        this.renderFurnaceModal();
      }
    }

    if (this.debugVisible) {
      const bx = Math.floor(p.position.x);
      const by = Math.floor(p.position.y);
      const bz = Math.floor(p.position.z);
      const biome = this.game.world.getBiomeAt(bx, bz);
      const light = this.game.world.getLight(bx, by + 1, bz);
      const s = this.game.settings;
      this.el.debugPanel.textContent =
        `VoxelCraft WebGL2 Engine (HD 64x + RDR2 3D Clouds + 3x3 LOD)\n` +
        `FPS: ${Math.round(fps)} (${(stats.frameMs || 16.6).toFixed(1)} ms) | Chunks: ${stats.chunks} (Full ${stats.fullChunks || 0} + ${stats.lodRegions || 0}×9 LOD, RD ${s.renderDistance}) | Tris: ${(stats.tris / 1000).toFixed(1)}k\n` +
        `XYZ: ${p.position.x.toFixed(1)}, ${p.position.y.toFixed(1)}, ${p.position.z.toFixed(1)} | 视角: ${p.getCameraModeName()}\n` +
        `Chunk: (${Math.floor(bx / 16)}, ${Math.floor(bz / 16)}) | Biome: ${biome.name}\n` +
        `Light: Sky ${light.sky} / Block ${light.block} | Mobs: ${this.game.mobs.mobs.length}\n` +
        `Shaders: Clouds[${s.volumetricClouds ? 'RDR2-LUT3D' : 'OFF'}] SSAO[${s.ssao ? 'ON' : 'OFF'}] Shadow[${s.shadows ? 'ON' : 'OFF'}] Refl[${s.waterReflection ? 'ON' : 'OFF'}] Bloom[${s.bloom ? 'ON' : 'OFF'}]`;
    }

    // Update minimap at ~4 Hz using O(1) chunk heightMap lookups (zero stutter!)
    this.minimapTimer += dt;
    if (this.minimapTimer >= 0.25) {
      this.minimapTimer = 0;
      this.drawMinimap();
    }
  }

  drawMinimap() {
    const ctx = this.minimapCtx;
    const p = this.game.player;
    const w = 128, h = 128;
    const half = 32;
    const cx = Math.floor(p.position.x);
    const cz = Math.floor(p.position.z);

    if (!this._minimapImg) this._minimapImg = ctx.createImageData(w, h);
    const data = this._minimapImg.data;

    for (let dz = -half; dz < half; dz++) {
      for (let dx = -half; dx < half; dx++) {
        const info = this.game.world.getFastTopInfo(cx + dx, cz + dz);
        let r = 24, g = 34, b = 48;
        if (info) {
          const top = info.block;
          const sy = info.y;
          r = 80; g = 148; b = 64;
          if (top === BLOCK.WATER) { r = 34; g = 112; b = 196; }
          else if (top === BLOCK.SAND || top === BLOCK.SANDSTONE) { r = 216; g = 202; b = 148; }
          else if (top === BLOCK.SNOW_BLOCK || top === BLOCK.SNOW_GRASS) { r = 232; g = 240; b = 248; }
          else if (top === BLOCK.ICE) { r = 135; g = 198; b = 245; }
          else if (top === BLOCK.STONE || top === BLOCK.COBBLESTONE || top === BLOCK.STONE_BRICKS) { r = 132; g = 136; b = 142; }
          else if (top === BLOCK.OAK_LEAVES || top === BLOCK.BIRCH_LEAVES || top === BLOCK.SPRUCE_LEAVES) { r = 46; g = 104; b = 42; }
          else if (top === BLOCK.LAVA) { r = 245; g = 108; b = 24; }
          else if (top === BLOCK.ASPHALT) { r = 64; g = 68; b = 74; }
          else if (top === BLOCK.ASPHALT_LINE) { r = 220; g = 224; b = 226; }
          else if (top === BLOCK.SIDEWALK) { r = 178; g = 174; b = 168; }
          else if (top === BLOCK.CONCRETE_LIGHT) { r = 222; g = 220; b = 212; }
          else if (top === BLOCK.CONCRETE_DARK) { r = 92; g = 96; b = 104; }
          else if (top === BLOCK.RED_TRACK) { r = 186; g = 68; b = 56; }
          else if (top === BLOCK.TURF_GREEN) { r = 56; g = 158; b = 68; }
          else if (top === BLOCK.TENNIS_BLUE) { r = 48; g = 112; b = 182; }
          else if (top === BLOCK.ROOF_TILE_BLUE) { r = 52; g = 78; b = 112; }
          else if (top === BLOCK.ROOF_TILE_RED || top === BLOCK.BRICKS) { r = 164; g = 66; b = 54; }
          else if (top === BLOCK.TERRACOTTA_WALL) { r = 128; g = 68; b = 76; }
          else if (top === BLOCK.BEIGE_BRICK) { r = 208; g = 184; b = 146; }
          else if (top === BLOCK.GLASS_CURTAIN) { r = 74; g = 124; b = 164; }
          else if (top === BLOCK.LAMP_POST || top === BLOCK.GLOWSTONE) { r = 250; g = 232; b = 156; }

          const shade = 0.78 + Math.min(0.45, Math.max(-0.25, (sy - WATER_LEVEL) * 0.015));
          r = Math.min(255, r * shade);
          g = Math.min(255, g * shade);
          b = Math.min(255, b * shade);
        }

        const px = (dx + half) * 2;
        const py = (dz + half) * 2;
        for (let oy = 0; oy < 2; oy++) {
          for (let ox = 0; ox < 2; ox++) {
            const idx = ((py + oy) * w + (px + ox)) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(this._minimapImg, 0, 0);

    // Draw player directional arrow in center
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-p.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#09101a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
