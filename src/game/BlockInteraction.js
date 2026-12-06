import * as THREE from 'three';
import { BLOCK, BLOCK_DEFS, SMELTING_RECIPES, FUEL_VALUES, getItemInfo } from '../core/constants.js';

// Handles block selection wireframe, mining cracks, breaking/placing, TNT/crafting/furnace interactions
export class BlockInteraction {
  constructor(game) {
    this.game = game;
    this.miningTarget = null;
    this.miningProgress = 0;
    this.placeCooldown = 0;
    this.furnaces = new Map();
    this.lastCrackStage = -1;

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
    this.highlightMesh = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
    );
    this.highlightMesh.visible = false;
    game.overlayScene.add(this.highlightMesh);

    this.crackCanvas = document.createElement('canvas');
    this.crackCanvas.width = 64;
    this.crackCanvas.height = 64;
    this.crackCtx = this.crackCanvas.getContext('2d');
    this.crackTex = new THREE.CanvasTexture(this.crackCanvas);
    this.crackTex.magFilter = THREE.NearestFilter;
    this.crackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.01, 1.01, 1.01),
      new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthWrite: false })
    );
    this.crackMesh.visible = false;
    game.overlayScene.add(this.crackMesh);
  }

  resetMining() {
    this.miningTarget = null;
    this.miningProgress = 0;
    this.crackMesh.visible = false;
    this.game.ui?.updateMiningProgress(0);
  }

  hideOverlays() {
    this.highlightMesh.visible = false;
    this.crackMesh.visible = false;
  }

  updateCrackTexture(stage) {
    if (stage === this.lastCrackStage) return;
    this.lastCrackStage = stage;
    const ctx = this.crackCtx;
    ctx.clearRect(0, 0, 64, 64);
    if (stage <= 0) return;
    ctx.strokeStyle = 'rgba(12, 12, 16, 0.78)';
    ctx.lineWidth = 3;
    const branches = stage + 2;
    for (let i = 0; i < branches; i++) {
      const a = (i / branches) * Math.PI * 2 + 0.4;
      const len = 6 + stage * 3.1;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * len * 0.55, 32 + Math.sin(a) * len * 0.55);
      ctx.lineTo(32 + Math.cos(a + 0.25) * len, 32 + Math.sin(a + 0.25) * len);
      ctx.stroke();
    }
    this.crackTex.needsUpdate = true;
  }

  handleLeftClick() {
    const g = this.game;
    g.player.triggerSwing();
    const eye = g.player.getEyePosition();
    const dir = g.player.getLookDirection();
    const held = g.player.getSelectedSlot();
    const damage = (held ? getItemInfo(held.id)?.damage : null) || 2;

    if (g.mobs.tryHitMob(eye, dir, 4.2, damage, g.player)) {
      g.player.damageHeldTool(1);
      g.ui.renderHotbar();
      return;
    }

    const hit = g.world.raycast(eye, dir, 6.0);
    if (hit && g.player.gamemode === 'creative') {
      this.breakBlock(hit.x, hit.y, hit.z, hit.block, false);
    } else if (!hit) {
      g.sound.playSwing();
    }
  }

  handleRightClick() {
    const g = this.game;
    if (this.placeCooldown > 0) return;
    this.placeCooldown = 0.18;

    const eye = g.player.getEyePosition();
    const dir = g.player.getLookDirection();
    const held = g.player.getSelectedSlot();
    const heldInfo = held ? getItemInfo(held.id) : null;

    const hit = g.world.raycast(eye, dir, 6.0);
    if (hit && !g.player.isSneaking) {
      const targetDef = BLOCK_DEFS[hit.block];
      if (targetDef?.interact === 'crafting') { g.ui.openInventory(3); return; }
      if (targetDef?.interact === 'furnace') { g.ui.openFurnace(`${hit.x},${hit.y},${hit.z}`); return; }
      if (targetDef?.interact === 'tnt') {
        g.particles.igniteTNT(hit.x, hit.y, hit.z);
        g.workerPool.syncBlockEdit(hit.x, hit.y, hit.z, BLOCK.AIR);
        g.pointLights?.markDirty();
        if (g.pipeline) g.pipeline.farShadowDirty = true;
        g.player.triggerSwing();
        return;
      }
    }

    if (held && heldInfo?.food && g.player.hunger < g.player.maxHunger) {
      g.player.hunger = Math.min(g.player.maxHunger, g.player.hunger + heldInfo.food);
      g.player.health = Math.min(g.player.maxHealth, g.player.health + 2);
      g.player.consumeSelected(1);
      g.player.triggerSwing();
      g.sound.playEat();
      g.ui.renderHotbar();
      g.ui.renderVitals();
      return;
    }

    if (!hit || !held) return;
    const placeBlockId = held.id < 200 ? held.id : heldInfo?.placesBlock;
    if (!placeBlockId) return;

    const px = hit.x + hit.nx;
    const py = hit.y + hit.ny;
    const pz = hit.z + hit.nz;
    const placeDef = BLOCK_DEFS[placeBlockId];
    if (placeDef?.solid && g.player.intersectsBlock(px, py, pz)) return;

    if (g.setWorldBlockSynced(px, py, pz, placeBlockId)) {
      g.player.triggerSwing();
      g.sound.playBlockPlace(placeDef?.sound || 'stone');
      if (held.id < 200) {
        g.player.consumeSelected(1);
        g.ui.renderHotbar();
      }
    }
  }

  breakBlock(x, y, z, blockId, dropItems = true) {
    const g = this.game;
    const def = BLOCK_DEFS[blockId];
    if (!def || def.hardness === Infinity) return;
    if (blockId === BLOCK.FURNACE || blockId === BLOCK.FURNACE_LIT) {
      const fKey = `${x},${y},${z}`;
      this.furnaces.delete(fKey);
      if (g.ui?.activeModal === 'furnace' && g.ui.activeFurnaceKey === fKey) {
        g.ui.closeModal(true);
      }
    }
    g.setWorldBlockSynced(x, y, z, BLOCK.AIR);
    g.sound.playBlockBreak(def.sound || 'stone');
    g.particles.spawnBlockBreakParticles(x, y, z, blockId);
    if (dropItems) {
      const dropId = def.drop !== undefined ? def.drop : blockId;
      g.particles.spawnDrop(x + 0.5, y + 0.5, z + 0.5, dropId, 1);
      g.player.damageHeldTool(1);
      g.player.xp += 3;
      if (g.player.xp >= 100) { g.player.xp -= 100; g.player.level += 1; }
      g.ui.renderHotbar();
      g.ui.renderVitals();
    }
  }

  update(dt, mouseDownLeft, pointerLocked) {
    const g = this.game;
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);

    const target = g.world.raycast(g.player.getEyePosition(), g.player.getLookDirection(), 6.0);
    if (target && !g.ui.activeModal) {
      this.highlightMesh.visible = true;
      this.highlightMesh.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    } else {
      this.highlightMesh.visible = false;
    }

    if (!mouseDownLeft || !pointerLocked || g.player.gamemode === 'creative' || !target) {
      if (!target || this.miningProgress > 0) this.resetMining();
      else this.crackMesh.visible = false;
      this.updateFurnaces(dt);
      return;
    }

    const def = BLOCK_DEFS[target.block];
    if (def && def.hardness !== Infinity) {
      const key = `${target.x},${target.y},${target.z}`;
      if (this.miningTarget !== key) {
        this.miningTarget = key;
        this.miningProgress = 0;
      }
      const held = g.player.getSelectedSlot();
      const heldInfo = held ? getItemInfo(held.id) : null;
      const speed = heldInfo?.tool && heldInfo.tool === def.tool ? (heldInfo.speed || 2.5) : 1.0;

      this.miningProgress += (dt * speed) / Math.max(0.08, def.hardness);
      g.ui.updateMiningProgress(this.miningProgress);
      this.crackMesh.visible = true;
      this.crackMesh.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
      this.updateCrackTexture(Math.min(8, Math.floor(this.miningProgress * 8) + 1));
      if (g.player.swingProgress <= 0.05) g.player.triggerSwing();

      if (this.miningProgress >= 1.0) {
        this.breakBlock(target.x, target.y, target.z, target.block, true);
        this.resetMining();
      }
    }

    this.updateFurnaces(dt);
  }

  getOrCreateFurnace(key) {
    let f = this.furnaces.get(key);
    if (!f) {
      f = { key, input: null, fuel: null, output: null, burnTime: 0, cookProgress: 0, outputDirty: false };
      this.furnaces.set(key, f);
    }
    return f;
  }

  updateFurnaces(dt) {
    const g = this.game;
    for (const [key, f] of this.furnaces) {
      const recipe = f.input ? SMELTING_RECIPES[f.input.id] : null;
      const canOutput = recipe && (!f.output || (f.output.id === recipe.id && f.output.count < 64));
      const wasLit = f.burnTime > 0;

      if (f.burnTime > 0) f.burnTime = Math.max(0, f.burnTime - dt * 10);
      if (f.burnTime <= 0 && canOutput && f.fuel && FUEL_VALUES[f.fuel.id]) {
        f.burnTime = FUEL_VALUES[f.fuel.id];
        f.fuel.count -= 1;
        if (f.fuel.count <= 0) f.fuel = null;
        f.outputDirty = true;
      }

      if (f.burnTime > 0 && canOutput) {
        f.cookProgress += dt;
        if (f.cookProgress >= 4.0) {
          f.cookProgress = 0;
          f.input.count -= 1;
          if (f.input.count <= 0) f.input = null;
          if (!f.output) f.output = { id: recipe.id, count: recipe.count };
          else f.output.count += recipe.count;
          f.outputDirty = true;
        }
      } else {
        f.cookProgress = Math.max(0, f.cookProgress - dt * 2);
      }

      const isLit = f.burnTime > 0;
      if (wasLit !== isLit) {
        const [fx, fy, fz] = key.split(',').map(Number);
        const cur = g.world.getBlock(fx, fy, fz);
        if (cur === BLOCK.FURNACE || cur === BLOCK.FURNACE_LIT) {
          g.setWorldBlockSynced(fx, fy, fz, isLit ? BLOCK.FURNACE_LIT : BLOCK.FURNACE);
        }
      }
    }
  }
}
