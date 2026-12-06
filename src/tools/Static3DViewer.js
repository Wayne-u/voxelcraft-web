// Real-Time Interactive Static 3D Inspector & Multi-Time-of-Day High-Res Renderer
// Reuses the game's WebGL2 Renderer, TextureAtlas, PBR Shaders, Dual-CSM Shadows, and SkyAndWeather
// with zero extra WebGL contexts and full mouse orbit/pan/zoom + WASD controls.
import * as THREE from 'three';
import { WORLD_MAPS } from '../core/constants.js';
import { REGION_PRESETS, buildRegion3D, exportRegionToOBJ } from './Region3DExporter.js';

export const STATIC_TIME_PRESETS = [
  { id: 'dawn', name: '黎明', clock: '06:07', value: 0.255 },
  { id: 'morning', name: '上午', clock: '08:24', value: 0.35 },
  { id: 'noon', name: '正午', clock: '11:31', value: 0.48 },
  { id: 'sunset', name: '黄昏', clock: '17:48', value: 0.742 },
  { id: 'night', name: '夜晚', clock: '00:28', value: 0.02 },
];

export class Static3DViewer {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.fromInGame = false;
    this.building = false;
    this.abortCtrl = null;

    this.opaqueScene = new THREE.Scene();
    this.waterScene = new THREE.Scene();
    this.overlayScene = new THREE.Scene();
    this.shadowScene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.5, 2800);
    this.telephotoMode = false; // false = 52° Perspective, true = 18° Architectural Ortho-like Telephoto

    // Orbit camera state (smoothly damped)
    this.target = new THREE.Vector3(60, 48, 0);
    this.targetGoal = new THREE.Vector3(60, 48, 0);
    this.azimuth = 0.62;
    this.azimuthGoal = 0.62;
    this.polar = 0.92; // radians from +Y vertical (0.03 = top-down, 1.48 = eye-level)
    this.polarGoal = 0.92;
    this.distance = 240;
    this.distanceGoal = 240;

    // Static scene state
    this.mapId = 'bjtu_campus';
    this.seed = WORLD_MAPS.bjtu_campus.defaultSeed;
    this.bounds = { ...REGION_PRESETS[0].bounds };
    this.resolutionMode = 'auto';
    this.timeOfDay = 0.35;
    this.weather = 'clear';
    this.showGrid = true;
    this.enableShadows = true;

    this.currentGeoms = null;
    this.currentStats = null;
    this.meshes = { solid: null, cutout: null, glass: null, water: null, shSolid: null, shCutout: null };
    this.gridGroup = new THREE.Group();
    this.overlayScene.add(this.gridGroup);

    // Saved game state to restore cleanly on close
    this._savedSky = null;
    this._savedFog = null;

    // Mouse & keyboard interaction state
    this.dragMode = null; // 'orbit' | 'pan' | null
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.keys = {};

    this.onProgressCallback = null;
    this.onStatsCallback = null;

    this._bindEvents();
  }

  _bindEvents() {
    const canvas = this.game.canvas;

    this._onMouseDown = (e) => {
      if (!this.active) return;
      if (e.target !== canvas) return;
      e.preventDefault();
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (e.button === 0 && !e.shiftKey) {
        this.dragMode = 'orbit';
      } else if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
        this.dragMode = 'pan';
      }
    };

    this._onMouseMove = (e) => {
      if (!this.active || !this.dragMode) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;

      if (this.dragMode === 'orbit') {
        this.azimuthGoal -= dx * 0.0065;
        this.polarGoal = Math.max(0.03, Math.min(1.52, this.polarGoal - dy * 0.0062));
      } else if (this.dragMode === 'pan') {
        const panScale = this.distance * (this.telephotoMode ? 0.00062 : 0.00145);
        const right = new THREE.Vector3(Math.cos(this.azimuth), 0, -Math.sin(this.azimuth));
        const forward = new THREE.Vector3(-Math.sin(this.azimuth), 0, -Math.cos(this.azimuth));
        this.targetGoal.addScaledVector(right, -dx * panScale);
        this.targetGoal.addScaledVector(forward, dy * panScale);
      }
    };

    this._onMouseUp = () => {
      this.dragMode = null;
    };

    this._onWheel = (e) => {
      if (!this.active) return;
      if (e.target !== canvas) return;
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0011);
      const minD = this.telephotoMode ? 45 : 16;
      const maxD = this.telephotoMode ? 2200 : 1400;
      this.distanceGoal = Math.max(minD, Math.min(maxD, this.distanceGoal * factor));
    };

    this._onDblClick = (e) => {
      if (!this.active || e.target !== canvas) return;
      this.recenterOnBounds();
    };

    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys[e.code] = true;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.game.closeStaticViewer();
      }
    };

    this._onKeyUp = (e) => {
      this.keys[e.code] = false;
    };

    canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('dblclick', this._onDblClick);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  disposeCurrentMeshes() {
    const rm = (scene, mesh, disposeGeo = true) => {
      if (!mesh) return;
      scene.remove(mesh);
      if (disposeGeo) mesh.geometry?.dispose();
    };
    rm(this.opaqueScene, this.meshes.solid, true);
    rm(this.opaqueScene, this.meshes.cutout, true);
    rm(this.overlayScene, this.meshes.glass, true);
    rm(this.waterScene, this.meshes.water, true);
    rm(this.shadowScene, this.meshes.shSolid, false);
    rm(this.shadowScene, this.meshes.shCutout, false);
    this.meshes = { solid: null, cutout: null, glass: null, water: null, shSolid: null, shCutout: null };
    this.currentGeoms = null;
  }

  rebuildGridOverlay() {
    while (this.gridGroup.children.length > 0) {
      const c = this.gridGroup.children.pop();
      c.geometry?.dispose();
      c.material?.dispose();
    }
    this.gridGroup.visible = this.showGrid;
    if (!this.bounds) return;

    const { minX, maxX, minZ, maxZ } = this.bounds;
    const y = 45.18;
    const minorPts = [];
    const majorPts = [];

    const startX = Math.floor(minX / 25) * 25;
    const startZ = Math.floor(minZ / 25) * 25;
    for (let x = startX; x <= maxX; x += 25) {
      const arr = (x % 100 === 0) ? majorPts : minorPts;
      arr.push(x, y, minZ, x, y, maxZ);
    }
    for (let z = startZ; z <= maxZ; z += 25) {
      const arr = (z % 100 === 0) ? majorPts : minorPts;
      arr.push(minX, y, z, maxX, y, z);
    }

    if (minorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
      this.gridGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x7ee7ff, transparent: true, opacity: 0.22 })));
    }
    if (majorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
      this.gridGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52 })));
    }

    // Crisp outer bounding box frame + North (-Z) compass arrow
    const cx = (minX + maxX) * 0.5;
    const borderPts = [
      minX, y + 0.15, minZ, maxX, y + 0.15, minZ,
      maxX, y + 0.15, minZ, maxX, y + 0.15, maxZ,
      maxX, y + 0.15, maxZ, minX, y + 0.15, maxZ,
      minX, y + 0.15, maxZ, minX, y + 0.15, minZ,
      // North arrow pointing to -Z
      cx, y + 0.4, minZ - 4, cx, y + 0.4, minZ - 26,
      cx, y + 0.4, minZ - 26, cx - 7, y + 0.4, minZ - 17,
      cx, y + 0.4, minZ - 26, cx + 7, y + 0.4, minZ - 17,
    ];
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(borderPts, 3));
    this.gridGroup.add(new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85 })));
  }

  recenterOnBounds(keepAngles = false) {
    const cx = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const cz = (this.bounds.minZ + this.bounds.maxZ) * 0.5;
    const span = Math.max(this.bounds.maxX - this.bounds.minX, this.bounds.maxZ - this.bounds.minZ);
    this.targetGoal.set(cx, 50, cz);
    const baseDist = Math.max(85, span * 0.88);
    this.distanceGoal = this.telephotoMode ? baseDist * 2.45 : baseDist;
    if (!keepAngles) {
      this.azimuthGoal = 0.58;
      this.polarGoal = 0.88;
    }
  }

  setCameraPreset(presetId) {
    const cx = (this.bounds.minX + this.bounds.maxX) * 0.5;
    const cz = (this.bounds.minZ + this.bounds.maxZ) * 0.5;
    const span = Math.max(this.bounds.maxX - this.bounds.minX, this.bounds.maxZ - this.bounds.minZ);
    const mult = this.telephotoMode ? 2.45 : 1.0;
    this.targetGoal.set(cx, 50, cz);

    if (presetId === 'top') {
      this.azimuthGoal = 0.0;
      this.polarGoal = 0.03;
      this.distanceGoal = Math.max(120, span * 1.15) * mult;
    } else if (presetId === 'iso') {
      this.azimuthGoal = 0.62;
      this.polarGoal = 0.86;
      this.distanceGoal = Math.max(95, span * 0.88) * mult;
    } else if (presetId === 'se') {
      this.azimuthGoal = 0.78;
      this.polarGoal = 0.94;
      this.distanceGoal = Math.max(95, span * 0.86) * mult;
    } else if (presetId === 'sw') {
      this.azimuthGoal = -0.78;
      this.polarGoal = 0.94;
      this.distanceGoal = Math.max(95, span * 0.86) * mult;
    } else if (presetId === 'eye_south') {
      this.azimuthGoal = 0.0;
      this.polarGoal = 1.38;
      this.distanceGoal = Math.max(60, span * 0.52) * mult;
      this.targetGoal.set(cx, 58, cz);
    } else if (presetId === 'eye_east') {
      this.azimuthGoal = Math.PI * 0.5;
      this.polarGoal = 1.36;
      this.distanceGoal = Math.max(60, span * 0.52) * mult;
      this.targetGoal.set(cx, 58, cz);
    }
  }

  setTelephotoMode(enabled) {
    if (this.telephotoMode === !!enabled) return;
    const oldFov = this.telephotoMode ? 18 : 52;
    const newFov = enabled ? 18 : 52;
    const ratio = Math.tan(THREE.MathUtils.degToRad(oldFov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(newFov * 0.5));
    this.telephotoMode = !!enabled;
    this.camera.fov = newFov;
    this.camera.updateProjectionMatrix();
    this.distance *= ratio;
    this.distanceGoal *= ratio;
  }

  setTimeOfDay(val) {
    this.timeOfDay = ((val % 1) + 1) % 1;
  }

  setWeather(w) {
    this.weather = w === 'rain' ? 'rain' : 'clear';
  }

  setShowGrid(v) {
    this.showGrid = !!v;
    this.gridGroup.visible = this.showGrid;
  }

  setEnableShadows(v) {
    this.enableShadows = !!v;
  }

  async open(options = {}) {
    if (document.pointerLockElement) document.exitPointerLock();

    if (!this.active) {
      this._savedSky = {
        timeOfDay: this.game.sky.timeOfDay,
        freezeTime: this.game.sky.freezeTime,
        weather: this.game.sky.weather,
        rainIntensity: this.game.sky.rainIntensity,
      };
      this._savedFog = {
        near: this.game.sharedUniforms.uFogNear.value,
        far: this.game.sharedUniforms.uFogFar.value,
      };
      this.game.opaqueScene.remove(this.game.sky.skyMesh);
      this.opaqueScene.add(this.game.sky.skyMesh);
    }

    this.active = true;
    this.fromInGame = !!options.fromInGame;
    this.mapId = options.mapId || this.game.world?.mapId || 'bjtu_campus';
    this.seed = options.seed || this.game.world?.seedString || WORLD_MAPS[this.mapId]?.defaultSeed || 'BJTU-Beijing-1896';

    if (options.bounds) this.bounds = { ...options.bounds };
    if (options.resolutionMode) this.resolutionMode = options.resolutionMode;
    if (typeof options.timeOfDay === 'number') this.timeOfDay = options.timeOfDay;
    if (options.weather) this.weather = options.weather;
    if (typeof options.telephotoMode === 'boolean') {
      this.telephotoMode = options.telephotoMode;
      this.camera.fov = this.telephotoMode ? 18 : 52;
      this.camera.updateProjectionMatrix();
    }

    if (options.cameraState) {
      const c = options.cameraState;
      this.target.set(c.tx, c.ty, c.tz);
      this.targetGoal.copy(this.target);
      this.azimuth = this.azimuthGoal = c.azimuth;
      this.polar = this.polarGoal = c.polar;
      this.distance = this.distanceGoal = c.distance;
    } else {
      this.recenterOnBounds(false);
      this.target.copy(this.targetGoal);
      this.azimuth = this.azimuthGoal;
      this.polar = this.polarGoal;
      this.distance = this.distanceGoal;
    }

    await this.rebuildRegion();
  }

  close() {
    if (!this.active) return;
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    this.active = false;
    this.dragMode = null;
    this.keys = {};

    this.opaqueScene.remove(this.game.sky.skyMesh);
    this.game.opaqueScene.add(this.game.sky.skyMesh);

    if (this._savedSky) {
      this.game.sky.timeOfDay = this._savedSky.timeOfDay;
      this.game.sky.freezeTime = this._savedSky.freezeTime;
      this.game.sky.weather = this._savedSky.weather;
      this.game.sky.rainIntensity = this._savedSky.rainIntensity;
    }
    if (this._savedFog) {
      this.game.sharedUniforms.uFogNear.value = this._savedFog.near;
      this.game.sharedUniforms.uFogFar.value = this._savedFog.far;
    } else {
      this.game.updateFogRange();
    }
  }

  async rebuildRegion(customBounds = null, customResMode = null) {
    if (this.abortCtrl) this.abortCtrl.abort();
    this.abortCtrl = new AbortController();
    const signal = this.abortCtrl.signal;

    if (customBounds) this.bounds = { ...customBounds };
    if (customResMode) this.resolutionMode = customResMode;

    this.building = true;
    this.onProgressCallback?.(0.02, '准备构建静态 3D 区域...');

    try {
      const modBlocks = this.game.world?.mapId === this.mapId ? this.game.world.modifiedBlocks : null;
      const result = await buildRegion3D({
        mapId: this.mapId,
        seed: this.seed,
        modifiedBlocks: modBlocks,
        bounds: this.bounds,
        resolutionMode: this.resolutionMode,
        onProgress: (p, msg) => this.onProgressCallback?.(p, msg),
        signal,
      });

      if (!result || signal.aborted) return false;

      this.disposeCurrentMeshes();
      this.currentGeoms = result.geoms;
      this.currentStats = result.stats;

      if (result.geoms.solid) {
        this.meshes.solid = new THREE.Mesh(result.geoms.solid, this.game.solidMat);
        this.opaqueScene.add(this.meshes.solid);
        this.meshes.shSolid = new THREE.Mesh(result.geoms.solid, this.game.shadowSolidMat);
        this.shadowScene.add(this.meshes.shSolid);
      }
      if (result.geoms.cutout) {
        this.meshes.cutout = new THREE.Mesh(result.geoms.cutout, this.game.cutoutMat);
        this.opaqueScene.add(this.meshes.cutout);
        this.meshes.shCutout = new THREE.Mesh(result.geoms.cutout, this.game.shadowCutoutMat);
        this.shadowScene.add(this.meshes.shCutout);
      }
      if (result.geoms.glass) {
        this.meshes.glass = new THREE.Mesh(result.geoms.glass, this.game.glassMat);
        this.overlayScene.add(this.meshes.glass);
      }
      if (result.geoms.water) {
        this.meshes.water = new THREE.Mesh(result.geoms.water, this.game.waterMat);
        this.waterScene.add(this.meshes.water);
      }

      this.rebuildGridOverlay();
      this.onStatsCallback?.(result.stats);
      return true;
    } finally {
      this.building = false;
      this.onProgressCallback?.(1.0, '');
    }
  }

  getConfigSnapshot() {
    return {
      mapId: this.mapId,
      seed: this.seed,
      bounds: { ...this.bounds },
      resolutionMode: this.resolutionMode,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      telephotoMode: this.telephotoMode,
      showGrid: this.showGrid,
      cameraState: {
        tx: this.targetGoal.x,
        ty: this.targetGoal.y,
        tz: this.targetGoal.z,
        azimuth: this.azimuthGoal,
        polar: this.polarGoal,
        distance: this.distanceGoal,
      },
      savedAt: Date.now(),
    };
  }

  _updateCameraTransform(dt) {
    // Keyboard WASD / Arrow panning + Q/E elevation
    const panSpd = this.distance * 0.55 * dt;
    const right = new THREE.Vector3(Math.cos(this.azimuth), 0, -Math.sin(this.azimuth));
    const forward = new THREE.Vector3(-Math.sin(this.azimuth), 0, -Math.cos(this.azimuth));
    if (this.keys.KeyW || this.keys.ArrowUp) this.targetGoal.addScaledVector(forward, panSpd);
    if (this.keys.KeyS || this.keys.ArrowDown) this.targetGoal.addScaledVector(forward, -panSpd);
    if (this.keys.KeyD || this.keys.ArrowRight) this.targetGoal.addScaledVector(right, panSpd);
    if (this.keys.KeyA || this.keys.ArrowLeft) this.targetGoal.addScaledVector(right, -panSpd);
    if (this.keys.KeyE) this.targetGoal.y = Math.min(125, this.targetGoal.y + panSpd * 0.5);
    if (this.keys.KeyQ) this.targetGoal.y = Math.max(40, this.targetGoal.y - panSpd * 0.5);

    const damp = 1 - Math.exp(-12 * Math.max(0.001, dt));
    this.target.lerp(this.targetGoal, damp);
    this.azimuth += (this.azimuthGoal - this.azimuth) * damp;
    this.polar += (this.polarGoal - this.polar) * damp;
    this.distance += (this.distanceGoal - this.distance) * damp;

    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    const camX = this.target.x + this.distance * sinP * Math.sin(this.azimuth);
    const camY = this.target.y + this.distance * cosP;
    const camZ = this.target.z + this.distance * sinP * Math.cos(this.azimuth);

    this.camera.position.set(camX, camY, camZ);
    this.camera.rotation.order = 'YXZ';
    const dx = this.target.x - camX;
    const dy = this.target.y - camY;
    const dz = this.target.z - camZ;
    this.camera.rotation.y = Math.atan2(-dx, -dz);
    this.camera.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
    this.camera.rotation.z = 0;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
  }

  _buildRenderSettings() {
    return {
      ...this.game.settings,
      shadows: this.enableShadows,
      volumetricLight: false,
      ssao: this.game.settings.ssao,
      waterReflection: this.game.settings.waterReflection,
      bloom: this.game.settings.bloom,
      sunShafts: this.game.settings.sunShafts,
      volumetricClouds: this.game.settings.volumetricClouds,
    };
  }

  renderFrame(dt) {
    if (!this.active) return;
    this._updateCameraTransform(dt);

    // Wide fog range so full 1.1km campus renders crystal clear with no horizon washout
    this.game.sharedUniforms.uFogNear.value = 1800.0;
    this.game.sharedUniforms.uFogFar.value = 3200.0;
    this.game.sharedUniforms.uHeldLightColor.value.set(0, 0, 0);

    const sky = this.game.sky;
    sky.freezeTime = true;
    sky.timeOfDay = this.timeOfDay;
    sky.weather = this.weather;
    const skyInfo = sky.update(dt, this.game.elapsed, this.camera.position);

    this.game.pipeline.render(
      {
        opaqueScene: this.opaqueScene,
        waterScene: this.waterScene,
        overlayScene: this.overlayScene,
        shadowScene: this.shadowScene,
        skyMesh: this.game.sky.skyMesh,
        viewmodelScene: null,
        viewmodelCamera: null,
      },
      this.camera,
      this.target,
      skyInfo,
      this._buildRenderSettings(),
      0,
      { isCameraUnderwater: false }
    );
  }

  formatClock(t) {
    const mins = Math.floor((((t % 1) + 1) % 1) * 24 * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }

  // Synchronously render a single crisp snapshot at custom resolution & time-of-day onto a 2D canvas
  renderSnapshotCanvas(width, height, timeOfDay, weather, badgeLabel = '') {
    const renderer = this.game.renderer;
    const pipeline = this.game.pipeline;
    const sky = this.game.sky;

    const prevW = window.innerWidth;
    const prevH = window.innerHeight;
    const prevDpr = renderer.getPixelRatio();
    const prevTime = this.timeOfDay;
    const prevWeather = this.weather;
    const prevRain = sky.rainIntensity;
    const prevGridVis = this.gridGroup.visible;

    try {
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      pipeline.resize(width, height, 1);

      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld(true);

      sky.freezeTime = true;
      sky.timeOfDay = timeOfDay;
      sky.weather = weather;
      sky.rainIntensity = weather === 'rain' ? 1.0 : 0.0;
      const skyInfo = sky.update(0, this.game.elapsed, this.camera.position);

      this.game.sharedUniforms.uFogNear.value = 1800.0;
      this.game.sharedUniforms.uFogFar.value = 3200.0;

      pipeline.render(
        {
          opaqueScene: this.opaqueScene,
          waterScene: this.waterScene,
          overlayScene: this.overlayScene,
          shadowScene: this.shadowScene,
          skyMesh: this.game.sky.skyMesh,
          viewmodelScene: null,
          viewmodelCamera: null,
        },
        this.camera,
        this.target,
        skyInfo,
        this._buildRenderSettings(),
        0,
        { isCameraUnderwater: false }
      );

      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      const ctx = out.getContext('2d');
      ctx.drawImage(this.game.canvas, 0, 0, width, height);

      // Architectural surveying legend bar along bottom
      const barH = Math.max(36, Math.round(height * 0.048));
      ctx.fillStyle = 'rgba(10, 16, 28, 0.78)';
      ctx.fillRect(0, height - barH, width, barH);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 ${Math.round(barH * 0.42)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      const mapName = WORLD_MAPS[this.mapId]?.name || this.mapId;
      const clock = this.formatClock(timeOfDay);
      const stepStr = `${this.currentStats?.step || 1}m`;
      const projStr = this.telephotoMode ? '测绘长焦 18°' : '透视 52°';
      const leftText = `${mapName}  |  X[${this.bounds.minX}..${this.bounds.maxX}] Z[${this.bounds.minZ}..${this.bounds.maxZ}]  |  精度 ${stepStr} · ${projStr}`;
      const rightText = `${badgeLabel ? badgeLabel + ' · ' : ''}${clock} (${weather === 'rain' ? '降雨' : '晴朗'})`;
      ctx.fillText(leftText, 18, height - barH * 0.34);
      const rw = ctx.measureText(rightText).width;
      ctx.fillStyle = '#7ee7ff';
      ctx.fillText(rightText, width - rw - 18, height - barH * 0.34);
      return out;
    } finally {
      renderer.setPixelRatio(prevDpr);
      renderer.setSize(prevW, prevH);
      pipeline.resize(prevW, prevH, prevDpr);
      this.camera.aspect = prevW / prevH;
      this.camera.updateProjectionMatrix();
      this.timeOfDay = prevTime;
      this.weather = prevWeather;
      sky.rainIntensity = prevRain;
      this.gridGroup.visible = prevGridVis;
    }
  }

  _downloadDataURL(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  exportCurrentPNG(width = 1920, height = 1080) {
    const canvas = this.renderSnapshotCanvas(width, height, this.timeOfDay, this.weather, '当前视角');
    const url = canvas.toDataURL('image/png');
    this._downloadDataURL(url, `bjtu-3d-${this.formatClock(this.timeOfDay).replace(':', '')}-${Date.now()}.png`);
    return url;
  }

  exportFourTimeSheetPNG(tileW = 1280, tileH = 720) {
    const times = [
      { label: '黎明 Dawn', value: 0.255 },
      { label: '正午 Noon', value: 0.48 },
      { label: '黄昏 Sunset', value: 0.742 },
      { label: '夜晚 Night', value: 0.02 },
    ];
    const sheet = document.createElement('canvas');
    sheet.width = tileW * 2;
    sheet.height = tileH * 2;
    const ctx = sheet.getContext('2d');

    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      const sub = this.renderSnapshotCanvas(tileW, tileH, t.value, this.weather, t.label);
      const col = i % 2;
      const row = Math.floor(i / 2);
      ctx.drawImage(sub, col * tileW, row * tileH);
    }

    // Crisp divider lines between 2x2 quadrants
    ctx.strokeStyle = 'rgba(126, 231, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tileW, 0); ctx.lineTo(tileW, tileH * 2);
    ctx.moveTo(0, tileH); ctx.lineTo(tileW * 2, tileH);
    ctx.stroke();

    const url = sheet.toDataURL('image/png');
    this._downloadDataURL(url, `bjtu-3d-4times-${Date.now()}.png`);
    return url;
  }

  exportOBJ() {
    if (!this.currentGeoms) return null;
    const text = exportRegionToOBJ(this.currentGeoms, {
      mapId: this.mapId,
      bounds: this.bounds,
      step: this.currentStats?.step || 1,
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    this._downloadDataURL(url, `bjtu-region-${this.bounds.minX}_${this.bounds.maxX}_${this.bounds.minZ}_${this.bounds.maxZ}.obj`);
    URL.revokeObjectURL(url);
    return text.length;
  }
}
