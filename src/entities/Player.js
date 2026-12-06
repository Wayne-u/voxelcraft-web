import * as THREE from 'three';
import {
  BLOCK, ITEM, BLOCK_DEFS, ITEM_DEFS, CRAFTING_RECIPES,
  getItemInfo, getItemMaxStack, isBlockSolid, getBlockFaceTile, ATLAS_GRID
} from '../core/constants.js';
import { createEntityMaterial, createEntityShadowMaterial } from '../graphics/Shaders.js';

export class Player {
  constructor(world, atlas, sharedUniforms) {
    this.world = world;
    this.atlas = atlas;
    this.sharedUniforms = sharedUniforms;

    this.position = new THREE.Vector3(0.5, 56, 0.5);
    this.velocity = new THREE.Vector3();
    this.yaw = -Math.PI * 0.72; // Face towards the scenic lake & mountains at (+X, +Z)
    this.pitch = -0.14;

    this.width = 0.6;
    this.height = 1.8;
    this.eyeHeight = 1.62;

    this.onGround = false;
    this.inWater = false;
    this.headInWater = false;
    this.isFlying = false;
    this.isSprinting = false;
    this.isSneaking = false;
    this.gamemode = 'survival'; // 'survival' | 'creative'

    // Survival vitals
    this.health = 20;
    this.maxHealth = 20;
    this.hunger = 20;
    this.maxHunger = 20;
    this.oxygen = 20;
    this.maxOxygen = 20;
    this.xp = 0;
    this.level = 1;
    this.fallStartY = 56;
    this.hurtFlash = 0;
    this.hurtCooldown = 0;
    this.hungerTimer = 0;
    this.regenTimer = 0;
    this.stepDist = 0;
    this.waterRippleTimer = 0;
    this.waterBobTime = 0;

    // Movement input state
    this.keys = {};
    this.lastSpaceTime = 0;
    this.lastWTime = 0;

    // 36-slot Inventory (0-8 hotbar, 9-35 backpack)
    this.inventory = new Array(36).fill(null);
    this.selectedHotbar = 0;
    this.seedStarterInventory();

    // Camera Mode: 0 = First-Person, 1 = Third-Person Back, 2 = Third-Person Front
    this.cameraMode = 0;

    // First-person 3D Viewmodel, Full 3D Character Rig & Shadow-Caster Silhouette
    this.swingProgress = 0;
    this.walkBobPhase = 0;
    this.walkBobAmount = 0;
    this.currentHeldId = null;
    this.setupViewmodel();
    this.setupCharacterAndShadow();
  }

  cycleCameraMode() {
    this.cameraMode = (this.cameraMode + 1) % 3;
    if (this.characterGroup) {
      this.characterGroup.visible = this.cameraMode !== 0;
    }
    return this.cameraMode;
  }

  getCameraModeName() {
    return this.cameraMode === 0 ? '第一人称' : this.cameraMode === 1 ? '第三人称(后)' : '第三人称(前)';
  }

  dispose() {
    this._charBoxGeo?.dispose();
    this._charShadowMat?.dispose();
    if (this.charMaterials) {
      for (let i = 0; i < this.charMaterials.length; i++) this.charMaterials[i].dispose();
      this.charMaterials.length = 0;
    }
    if (this.viewmodelScene) {
      this.viewmodelScene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
  }

  setupCharacterAndShadow() {
    const shMat = createEntityShadowMaterial();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._charShadowMat = shMat;
    this._charBoxGeo = boxGeo;

    this.characterGroup = new THREE.Group();
    this.characterGroup.visible = false; // Visible in Third-Person (mode 1 & 2)
    this.shadowGroup = new THREE.Group();
    this.charMaterials = [];

    const makeVisMat = (hex) => {
      const m = createEntityMaterial(hex, this.sharedUniforms);
      this.charMaterials.push(m);
      return m;
    };

    const skinMat = makeVisMat(0xd49c74);
    const hairMat = makeVisMat(0x3b2618);
    const shirtMat = makeVisMat(0x1f9cb5);
    const pantsMat = makeVisMat(0x2f3b8c);
    const bootMat = makeVisMat(0x3a3a42);
    const eyeWhiteMat = makeVisMat(0xf4f6fa);
    const eyePupilMat = makeVisMat(0x2e2a72);

    const addPart = (visParent, shParent, size, pos, mat, castShadow = true) => {
      const mVis = new THREE.Mesh(boxGeo, mat);
      mVis.scale.set(size[0], size[1], size[2]);
      mVis.position.set(pos[0], pos[1], pos[2]);
      visParent.add(mVis);
      if (castShadow && shParent) {
        const mSh = new THREE.Mesh(boxGeo, shMat);
        mSh.scale.set(size[0], size[1], size[2]);
        mSh.position.set(pos[0], pos[1], pos[2]);
        shParent.add(mSh);
      }
      return mVis;
    };

    // Torso pivot (allows leaning forward when sneaking)
    this.charTorsoPivot = new THREE.Group();
    this.charTorsoPivot.position.set(0, 0.70, 0);
    this.characterGroup.add(this.charTorsoPivot);

    this.shTorsoPivot = new THREE.Group();
    this.shTorsoPivot.position.set(0, 0.70, 0);
    this.shadowGroup.add(this.shTorsoPivot);

    addPart(this.charTorsoPivot, this.shTorsoPivot, [0.50, 0.70, 0.26], [0, 0.35, 0], shirtMat);

    // Articulated Head (pitches up/down with camera pitch!)
    this.charHeadPivot = new THREE.Group();
    this.charHeadPivot.position.set(0, 0.70, 0);
    this.charTorsoPivot.add(this.charHeadPivot);

    this.shHeadPivot = new THREE.Group();
    this.shHeadPivot.position.set(0, 0.70, 0);
    this.shTorsoPivot.add(this.shHeadPivot);

    addPart(this.charHeadPivot, this.shHeadPivot, [0.46, 0.46, 0.46], [0, 0.23, 0], skinMat);
    // Hair cap + back hair
    addPart(this.charHeadPivot, null, [0.48, 0.14, 0.48], [0, 0.41, 0], hairMat, false);
    addPart(this.charHeadPivot, null, [0.48, 0.30, 0.12], [0, 0.28, -0.19], hairMat, false);
    // Eyes facing +Z (forward in character local space)
    addPart(this.charHeadPivot, null, [0.10, 0.06, 0.02], [-0.11, 0.24, 0.235], eyeWhiteMat, false);
    addPart(this.charHeadPivot, null, [0.05, 0.06, 0.025], [-0.09, 0.24, 0.238], eyePupilMat, false);
    addPart(this.charHeadPivot, null, [0.10, 0.06, 0.02], [0.11, 0.24, 0.235], eyeWhiteMat, false);
    addPart(this.charHeadPivot, null, [0.05, 0.06, 0.025], [0.09, 0.24, 0.238], eyePupilMat, false);

    // Legs (visual + shadow)
    this.charLegs = [];
    this.shadowLegs = [];
    for (const sx of [-0.13, 0.13]) {
      const vPiv = new THREE.Group();
      vPiv.position.set(sx, 0.70, 0);
      const sPiv = new THREE.Group();
      sPiv.position.set(sx, 0.70, 0);
      addPart(vPiv, sPiv, [0.22, 0.56, 0.24], [0, -0.28, 0], pantsMat);
      addPart(vPiv, sPiv, [0.23, 0.15, 0.26], [0, -0.625, 0.01], bootMat);
      this.characterGroup.add(vPiv);
      this.shadowGroup.add(sPiv);
      this.charLegs.push(vPiv);
      this.shadowLegs.push(sPiv);
    }

    // Arms (visual + shadow) + 3rd-person held item anchor on right hand!
    this.charArms = [];
    this.shadowArms = [];
    for (const sx of [-0.36, 0.36]) {
      const vPiv = new THREE.Group();
      vPiv.position.set(sx, 0.66, 0);
      const sPiv = new THREE.Group();
      sPiv.position.set(sx, 0.66, 0);
      addPart(vPiv, sPiv, [0.20, 0.24, 0.22], [0, -0.10, 0], shirtMat);
      addPart(vPiv, sPiv, [0.19, 0.44, 0.21], [0, -0.44, 0], skinMat);
      this.charTorsoPivot.add(vPiv);
      this.shTorsoPivot.add(sPiv);
      this.charArms.push(vPiv);
      this.shadowArms.push(sPiv);
    }

    this.charHandAnchor = new THREE.Group();
    this.charHandAnchor.position.set(0, -0.60, 0.16);
    this.charArms[0].add(this.charHandAnchor); // Right hand when facing +Z (x = -0.36 is character's right!)
    this.rebuildThirdPersonHeld();
  }

  rebuildThirdPersonHeld() {
    if (!this.charHandAnchor) return;
    while (this.charHandAnchor.children.length > 0) {
      const c = this.charHandAnchor.children[0];
      this.charHandAnchor.remove(c);
      c.geometry?.dispose();
    }
    const slot = this.getSelectedSlot();
    const id = slot ? slot.id : 0;
    if (!id) return;

    if (id >= 200 || BLOCK_DEFS[id]?.renderType === 'cross' || BLOCK_DEFS[id]?.renderType === 'torch') {
      const img = new Image();
      img.src = this.atlas.getItemIcon(id);
      const tex = new THREE.Texture(img);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      img.onload = () => { tex.needsUpdate = true; };
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.42),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide })
      );
      mesh.rotation.set(0.18, 0.55, 0.22);
      mesh.position.set(-0.08, -0.04, 0.16);
      this.charHandAnchor.add(mesh);
    } else {
      const geo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
      const uvAttr = geo.attributes.uv;
      const faces = ['right', 'left', 'top', 'bottom', 'front', 'back'];
      const step = 1 / ATLAS_GRID;
      for (let f = 0; f < 6; f++) {
        const tile = getBlockFaceTile(id, faces[f]);
        const tx = tile % ATLAS_GRID;
        const ty = Math.floor(tile / ATLAS_GRID);
        const u0 = tx * step + 0.001;
        const u1 = (tx + 1) * step - 0.001;
        const vTop = 1 - ty * step - 0.001;
        const vBot = 1 - (ty + 1) * step + 0.001;
        const base = f * 4;
        uvAttr.setXY(base, u0, vTop);
        uvAttr.setXY(base + 1, u1, vTop);
        uvAttr.setXY(base + 2, u0, vBot);
        uvAttr.setXY(base + 3, u1, vBot);
      }
      const def = BLOCK_DEFS[id];
      const mat = new THREE.MeshBasicMaterial({
        map: this.atlas.albedoTexture,
        color: (def?.tintTop || def?.tintAll) ? 0x7ec850 : 0xffffff,
      });
      const cube = new THREE.Mesh(geo, mat);
      cube.position.set(0, -0.02, 0.10);
      cube.rotation.set(0.25, 0.5, 0.15);
      this.charHandAnchor.add(cube);
    }
  }

  seedStarterInventory() {
    this.inventory[0] = { id: ITEM.STONE_PICKAXE, count: 1, durability: 132 };
    this.inventory[1] = { id: ITEM.STONE_AXE, count: 1, durability: 132 };
    this.inventory[2] = { id: ITEM.STONE_SWORD, count: 1, durability: 132 };
    this.inventory[3] = { id: BLOCK.TORCH, count: 24 };
    this.inventory[4] = { id: BLOCK.OAK_PLANKS, count: 32 };
    this.inventory[5] = { id: BLOCK.GLASS, count: 16 };
    this.inventory[6] = { id: BLOCK.GLOWSTONE, count: 8 };
    this.inventory[7] = { id: BLOCK.DIAMOND_BLOCK, count: 8 };
    this.inventory[8] = { id: ITEM.COOKED_PORK, count: 8 };
    // Useful extras in backpack
    this.inventory[9] = { id: BLOCK.TNT, count: 8 };
    this.inventory[10] = { id: ITEM.FLINT_AND_STEEL, count: 1, durability: 64 };
    this.inventory[11] = { id: BLOCK.CRAFTING_TABLE, count: 1 };
    this.inventory[12] = { id: BLOCK.FURNACE, count: 1 };
    this.inventory[13] = { id: ITEM.COAL, count: 16 };
    this.inventory[14] = { id: ITEM.WATER_BUCKET, count: 1 };
  }

  setupViewmodel() {
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.05, 10);

    const amb = new THREE.AmbientLight(0xffffff, 0.72);
    const dir = new THREE.DirectionalLight(0xfff4e0, 0.95);
    dir.position.set(1.5, 2.5, 1.5);
    this.viewmodelScene.add(amb, dir);
    this.vmDirLight = dir;
    this.vmAmbLight = amb;

    this.vmPivot = new THREE.Group();
    this.viewmodelScene.add(this.vmPivot);
    this.rebuildHeldMesh();
  }

  getSelectedSlot() {
    return this.inventory[this.selectedHotbar];
  }

  triggerSwing() {
    this.swingProgress = 1.0;
  }

  rebuildHeldMesh() {
    const slot = this.getSelectedSlot();
    const id = slot ? slot.id : 0;
    if (id === this.currentHeldId && this.vmPivot.children.length > 0) return;
    this.currentHeldId = id;
    this.rebuildThirdPersonHeld();

    while (this.vmPivot.children.length > 0) {
      const child = this.vmPivot.children[0];
      this.vmPivot.remove(child);
      if (child.geometry) child.geometry.dispose();
    }

    if (!id) {
      // Steve-style voxel forearm
      const geo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
      const mat = new THREE.MeshLambertMaterial({ color: 0xd29c76 });
      const arm = new THREE.Mesh(geo, mat);
      arm.position.set(0.42, -0.34, -0.62);
      arm.rotation.set(0.55, -0.32, 0.22);
      this.vmPivot.add(arm);
      return;
    }

    if (id >= 200 || BLOCK_DEFS[id]?.renderType === 'cross' || BLOCK_DEFS[id]?.renderType === 'torch') {
      // Textured flat sprite plane in 3D for tools/items/torches
      const iconUrl = this.atlas.getItemIcon(id);
      const img = new Image();
      img.src = iconUrl;
      const tex = new THREE.Texture(img);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      img.onload = () => { tex.needsUpdate = true; };
      const geo = new THREE.PlaneGeometry(0.46, 0.46);
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
      const itemMesh = new THREE.Mesh(geo, mat);
      itemMesh.position.set(0.42, -0.26, -0.66);
      itemMesh.rotation.set(-0.1, -0.62, 0.12);
      this.vmPivot.add(itemMesh);
      return;
    }

    // 3D Cube Block with accurate atlas UVs for each face!
    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const uvAttr = geo.attributes.uv;
    const faceNames = ['right', 'left', 'top', 'bottom', 'front', 'back'];
    const step = 1 / ATLAS_GRID;
    for (let f = 0; f < 6; f++) {
      const tile = getBlockFaceTile(id, faceNames[f]);
      const tx = tile % ATLAS_GRID;
      const ty = Math.floor(tile / ATLAS_GRID);
      const u0 = tx * step + 0.001;
      const u1 = (tx + 1) * step - 0.001;
      const vTop = 1 - ty * step - 0.001;
      const vBot = 1 - (ty + 1) * step + 0.001;
      const base = f * 4;
      uvAttr.setXY(base, u0, vTop);
      uvAttr.setXY(base + 1, u1, vTop);
      uvAttr.setXY(base + 2, u0, vBot);
      uvAttr.setXY(base + 3, u1, vBot);
    }
    uvAttr.needsUpdate = true;
    const def = BLOCK_DEFS[id];
    const mat = new THREE.MeshLambertMaterial({
      map: this.atlas.albedoTexture,
      transparent: def?.renderType === 'glass',
      opacity: def?.renderType === 'glass' ? 0.78 : 1.0,
      alphaTest: def?.renderType === 'cutout' ? 0.45 : 0.0,
      color: (def?.tintTop || def?.tintAll) ? 0x7ec850 : 0xffffff,
    });
    const cube = new THREE.Mesh(geo, mat);
    cube.position.set(0.44, -0.32, -0.72);
    cube.rotation.set(0.18, -0.68, 0.08);
    this.vmPivot.add(cube);
  }

  addItem(id, count = 1) {
    if (!id || count <= 0) return false;
    const maxStack = getItemMaxStack(id);
    const info = getItemInfo(id);
    let remaining = count;

    // 1. Fill existing matching stacks
    if (maxStack > 1) {
      for (let i = 0; i < this.inventory.length && remaining > 0; i++) {
        const s = this.inventory[i];
        if (s && s.id === id && s.count < maxStack) {
          const add = Math.min(remaining, maxStack - s.count);
          s.count += add;
          remaining -= add;
        }
      }
    }
    // 2. Fill empty slots
    for (let i = 0; i < this.inventory.length && remaining > 0; i++) {
      if (!this.inventory[i]) {
        const add = Math.min(remaining, maxStack);
        this.inventory[i] = {
          id,
          count: add,
          durability: info?.durability,
        };
        remaining -= add;
      }
    }
    this.rebuildHeldMesh();
    return remaining < count;
  }

  consumeSelected(amount = 1) {
    if (this.gamemode === 'creative') return;
    const s = this.inventory[this.selectedHotbar];
    if (!s) return;
    s.count -= amount;
    if (s.count <= 0) {
      this.inventory[this.selectedHotbar] = null;
      this.rebuildHeldMesh();
    }
  }

  damageHeldTool(amount = 1) {
    if (this.gamemode === 'creative') return;
    const s = this.inventory[this.selectedHotbar];
    if (!s || s.durability === undefined) return;
    s.durability -= amount;
    if (s.durability <= 0) {
      this.inventory[this.selectedHotbar] = null;
      this.rebuildHeldMesh();
    }
  }

  countItem(id) {
    let total = 0;
    for (const s of this.inventory) {
      if (s && s.id === id) total += s.count;
    }
    return total;
  }

  removeItem(id, count) {
    let rem = count;
    for (let i = 0; i < this.inventory.length && rem > 0; i++) {
      const s = this.inventory[i];
      if (s && s.id === id) {
        const take = Math.min(rem, s.count);
        s.count -= take;
        rem -= take;
        if (s.count <= 0) this.inventory[i] = null;
      }
    }
    this.rebuildHeldMesh();
    return rem === 0;
  }

  getRecipeRequirements(recipe) {
    const req = new Map();
    if (recipe.shapeless) {
      for (const id of recipe.shapeless) req.set(id, (req.get(id) || 0) + 1);
    } else if (recipe.pattern) {
      for (const row of recipe.pattern) {
        for (const ch of row) {
          if (ch !== ' ' && recipe.key[ch]) {
            const id = recipe.key[ch];
            req.set(id, (req.get(id) || 0) + 1);
          }
        }
      }
    }
    return req;
  }

  canCraftRecipe(recipe) {
    const req = this.getRecipeRequirements(recipe);
    for (const [id, need] of req) {
      if (this.countItem(id) < need) return false;
    }
    return true;
  }

  craftRecipeDirect(recipe) {
    if (!this.canCraftRecipe(recipe)) return false;
    const req = this.getRecipeRequirements(recipe);
    for (const [id, need] of req) {
      this.removeItem(id, need);
    }
    this.addItem(recipe.result.id, recipe.result.count);
    return true;
  }

  // Match a 2x2 or 3x3 grid array against all crafting recipes
  matchCraftingGrid(grid, size) {
    // 1. Check shapeless recipes
    const nonEmpty = grid.filter(Boolean);
    if (nonEmpty.length === 0) return null;

    for (const recipe of CRAFTING_RECIPES) {
      if (recipe.shapeless) {
        if (nonEmpty.length !== recipe.shapeless.length) continue;
        const need = [...recipe.shapeless].sort((a, b) => a - b);
        const have = nonEmpty.map((s) => s.id).sort((a, b) => a - b);
        if (need.every((v, i) => v === have[i])) return recipe;
      }
    }

    // 2. Trim bounding box for shaped recipes
    let minR = size, maxR = -1, minC = size, maxC = -1;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r * size + c]) {
          if (r < minR) minR = r;
          if (r > maxR) maxR = r;
          if (c < minC) minC = c;
          if (c > maxC) maxC = c;
        }
      }
    }
    const h = maxR - minR + 1;
    const w = maxC - minC + 1;

    for (const recipe of CRAFTING_RECIPES) {
      if (!recipe.pattern) continue;
      const ph = recipe.pattern.length;
      const pw = Math.max(...recipe.pattern.map((row) => row.length));
      if (ph !== h || pw !== w) continue;

      let match = true;
      for (let r = 0; r < ph && match; r++) {
        for (let c = 0; c < pw && match; c++) {
          const ch = recipe.pattern[r][c] || ' ';
          const expected = ch === ' ' ? 0 : recipe.key[ch];
          const actual = grid[(minR + r) * size + (minC + c)]?.id || 0;
          if (expected !== actual) match = false;
        }
      }
      if (match) return recipe;
    }
    return null;
  }

  takeDamage(amount, sound) {
    if (this.gamemode === 'creative' || this.hurtCooldown > 0) return;
    this.health = Math.max(0, this.health - amount);
    this.hurtFlash = 1.0;
    this.hurtCooldown = 0.5;
    sound?.playHurt();

    if (this.health <= 0) {
      // Respawn cleanly at spawn point
      this.respawn();
    }
  }

  respawn() {
    const sp = this.world.findSafeSpawn();
    this.position.set(sp.x, sp.y, sp.z);
    this.velocity.set(0, 0, 0);
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.oxygen = this.maxOxygen;
    this.fallStartY = sp.y;
  }

  getEyePosition(out = new THREE.Vector3()) {
    const sneakOff = this.isSneaking ? -0.18 : 0;
    return out.set(this.position.x, this.position.y + this.eyeHeight + sneakOff, this.position.z);
  }

  getLookDirection(out = new THREE.Vector3()) {
    const cosP = Math.cos(this.pitch);
    return out.set(
      -Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosP
    ).normalize();
  }

  collidesAt(x, y, z) {
    const hw = this.width * 0.5;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + this.height - 0.01);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (isBlockSolid(this.world.getBlock(bx, by, bz))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  hasGroundSupport(x, y, z) {
    const hw = this.width * 0.5;
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const by = Math.floor(y - 0.08);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);
    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        if (isBlockSolid(this.world.getBlock(bx, by, bz))) {
          return true;
        }
      }
    }
    return false;
  }

  getWaterSurfaceYAt(wx, wy, wz) {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    let iy = Math.floor(wy);
    for (let step = 0; step < 24; step++) {
      if (this.world.getBlock(ix, iy + 1, iz) === BLOCK.WATER) {
        iy += 1;
      } else {
        break;
      }
    }
    return iy + 0.88;
  }

  intersectsBlock(bx, by, bz) {
    const hw = this.width * 0.5;
    return (
      this.position.x + hw > bx && this.position.x - hw < bx + 1 &&
      this.position.y + this.height > by && this.position.y < by + 1 &&
      this.position.z + hw > bz && this.position.z - hw < bz + 1
    );
  }

  onKeyDown(code) {
    const now = performance.now();
    if (code === 'Space' && !this.keys[code]) {
      if (this.gamemode === 'creative' && now - this.lastSpaceTime < 280) {
        this.isFlying = !this.isFlying;
        this.velocity.y = 0;
      }
      this.lastSpaceTime = now;
    }
    if (code === 'KeyW' && !this.keys[code]) {
      if (now - this.lastWTime < 260) {
        this.isSprinting = true;
      }
      this.lastWTime = now;
    }
    this.keys[code] = true;
  }

  onKeyUp(code) {
    this.keys[code] = false;
    if (code === 'KeyW') this.isSprinting = false;
  }

  update(dt, controlsEnabled, sound, camera, skyInfo, waterHooks = null) {
    const clampedDt = Math.min(dt, 0.05);
    this.hurtFlash = Math.max(0, this.hurtFlash - clampedDt * 2.8);
    this.hurtCooldown = Math.max(0, this.hurtCooldown - clampedDt);
    this.waterBobTime += clampedDt;
    this.waterRippleTimer = Math.max(0, this.waterRippleTimer - clampedDt);

    // Check water immersion
    const feetBlock = this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + 0.25), Math.floor(this.position.z));
    const headBlock = this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y + this.eyeHeight - 0.05), Math.floor(this.position.z));
    const wasInWater = this.inWater;
    this.inWater = feetBlock === BLOCK.WATER || headBlock === BLOCK.WATER;
    this.headInWater = headBlock === BLOCK.WATER;
    if (!wasInWater && this.inWater) {
      const impact = Math.min(2.4, Math.max(0.7, Math.abs(this.velocity.y) * 0.22));
      sound?.playSplash();
      const surfY = this.getWaterSurfaceYAt(this.position.x, this.position.y + 0.25, this.position.z);
      waterHooks?.onSplash?.(this.position.x, surfY, this.position.z, impact);
      if (impact > 1.25) {
        waterHooks?.onBubble?.(this.position.x, this.position.y + 0.5, this.position.z);
        waterHooks?.onBubble?.(this.position.x + 0.2, this.position.y + 0.3, this.position.z - 0.2);
      }
    }

    // Lava hazard in survival
    if (feetBlock === BLOCK.LAVA && this.gamemode === 'survival') {
      this.takeDamage(3, sound);
    }

    // Oxygen underwater
    if (this.gamemode === 'survival') {
      if (this.headInWater) {
        this.oxygen = Math.max(0, this.oxygen - clampedDt * 1.6);
        if (this.oxygen <= 0) {
          this.takeDamage(2, sound);
        }
      } else {
        this.oxygen = Math.min(this.maxOxygen, this.oxygen + clampedDt * 6.0);
      }

      // Hunger & natural health regeneration
      if (this.hunger >= 18 && this.health < this.maxHealth) {
        this.regenTimer += clampedDt;
        if (this.regenTimer >= 2.2) {
          this.regenTimer = 0;
          this.health = Math.min(this.maxHealth, this.health + 1);
        }
      }
    } else {
      this.oxygen = this.maxOxygen;
    }

    // Movement vector from yaw
    let moveForward = 0;
    let moveRight = 0;
    if (controlsEnabled) {
      if (this.keys['KeyW']) moveForward += 1;
      if (this.keys['KeyS']) moveForward -= 1;
      if (this.keys['KeyD']) moveRight += 1;
      if (this.keys['KeyA']) moveRight -= 1;
    }

    this.isSneaking = controlsEnabled && !!this.keys['ShiftLeft'] && !this.isFlying;
    if (controlsEnabled && (this.keys['ControlLeft'] || this.keys['ControlRight']) && moveForward > 0) {
      this.isSprinting = true;
    }
    if (moveForward <= 0 || this.isSneaking || this.hunger <= 4) {
      this.isSprinting = false;
    }

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let wishX = forwardX * moveForward + rightX * moveRight;
    let wishZ = forwardZ * moveForward + rightZ * moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    let speed = 4.65;
    if (this.isFlying) speed = this.isSprinting ? 15.0 : 10.2;
    else if (this.inWater) speed = 3.1;
    else if (this.isSneaking) speed = 2.0;
    else if (this.isSprinting) speed = 6.6;

    // Acceleration & friction
    const accel = this.onGround || this.isFlying ? 14.0 : 5.5;
    const targetVx = wishX * speed;
    const targetVz = wishZ * speed;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, accel * clampedDt);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, accel * clampedDt);

    // Unloaded chunk guard: prevent falling into the void while chunks stream in
    const curChunkLoaded = !!this.world.getChunk(Math.floor(this.position.x / 16), Math.floor(this.position.z / 16));

    // Vertical physics
    if (this.isFlying) {
      let targetVy = 0;
      if (controlsEnabled && this.keys['Space']) targetVy += 8.2;
      if (controlsEnabled && this.keys['ShiftLeft']) targetVy -= 8.2;
      this.velocity.y += (targetVy - this.velocity.y) * Math.min(1, 10 * clampedDt);
      this.fallStartY = this.position.y;
    } else if (!curChunkLoaded) {
      this.velocity.y = 0;
      this.fallStartY = this.position.y;
    } else if (this.inWater) {
      // Realistic buoyant floating across multi-block water depth, river current drift & shore hop-out impulse:
      const waterSurfaceY = this.getWaterSurfaceYAt(this.position.x, this.position.y + 0.25, this.position.z);
      const submergeDepth = waterSurfaceY - (this.position.y + 0.9);
      const buoyancy = Math.max(-4.5, Math.min(10.0, submergeDepth * 11.2));
      const waveBob = Math.sin(this.waterBobTime * 2.9 + this.position.x * 0.6 + this.position.z * 0.5) * 1.85;
      this.velocity.y += (buoyancy + waveBob - this.velocity.y * 2.5) * clampedDt;
      // Subtle river current drift aligned with shader wave flow
      if (wishLen < 0.05) {
        this.velocity.x += 0.34 * clampedDt;
        this.velocity.z += 0.20 * clampedDt;
      }
      if (controlsEnabled && this.keys['Space']) {
        // Extra crisp hop-out boost when swimming up against a riverbank ledge
        const nearWall = wishLen > 0.1 && this.collidesAt(this.position.x + wishX * 0.42, this.position.y + 0.2, this.position.z + wishZ * 0.42);
        const maxUp = nearWall ? 7.4 : 5.4;
        this.velocity.y = Math.min(maxUp, this.velocity.y + (nearWall ? 26.0 : 18.5) * clampedDt);
      } else if (controlsEnabled && this.keys['ShiftLeft']) {
        this.velocity.y = Math.max(-4.8, this.velocity.y - 16.0 * clampedDt);
      }
      this.velocity.x *= Math.pow(0.84, clampedDt * 10);
      this.velocity.z *= Math.pow(0.84, clampedDt * 10);
      this.fallStartY = this.position.y;
    } else {
      // Gravity & jump
      this.velocity.y -= 26.0 * clampedDt;
      if (this.velocity.y < -42) this.velocity.y = -42;
      if (controlsEnabled && this.keys['Space'] && this.onGround) {
        this.velocity.y = 8.7;
        this.onGround = false;
      }
    }

    // Sub-stepped axis-separated movement (prevents high-speed fall tunneling, snaps cleanly to floors/ceilings, foot-only sneak ledge check!)
    const oldX = this.position.x;
    const oldZ = this.position.z;
    const maxDisp = Math.max(
      Math.abs(this.velocity.x * clampedDt),
      Math.abs(this.velocity.y * clampedDt),
      Math.abs(this.velocity.z * clampedDt)
    );
    const subSteps = Math.max(1, Math.min(8, Math.ceil(maxDisp / 0.35)));
    const stepDt = clampedDt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      const nextX = this.position.x + this.velocity.x * stepDt;
      if (!this.collidesAt(nextX, this.position.y, this.position.z)) {
        if (this.isSneaking && this.onGround && !this.hasGroundSupport(nextX, this.position.y, this.position.z)) {
          this.velocity.x = 0;
        } else {
          this.position.x = nextX;
        }
      } else {
        this.velocity.x = 0;
      }

      const nextZ = this.position.z + this.velocity.z * stepDt;
      if (!this.collidesAt(this.position.x, this.position.y, nextZ)) {
        if (this.isSneaking && this.onGround && !this.hasGroundSupport(this.position.x, this.position.y, nextZ)) {
          this.velocity.z = 0;
        } else {
          this.position.z = nextZ;
        }
      } else {
        this.velocity.z = 0;
      }

      const nextY = this.position.y + this.velocity.y * stepDt;
      if (!this.collidesAt(this.position.x, nextY, this.position.z)) {
        this.position.y = nextY;
        this.onGround = false;
      } else {
        if (this.velocity.y < 0) {
          // Landed!
          const fallDist = this.fallStartY - this.position.y;
          if (!this.onGround && fallDist > 4.2 && this.gamemode === 'survival' && !this.inWater) {
            const dmg = Math.floor(fallDist - 3.2);
            if (dmg > 0) this.takeDamage(dmg, sound);
          }
          this.position.y = Math.floor(nextY) + 1.0001;
          this.onGround = true;
        } else if (this.velocity.y > 0) {
          // Cleanly snap below ceiling block
          this.position.y = Math.floor(nextY + this.height - 0.01) - this.height - 0.001;
        }
        this.velocity.y = 0;
      }
    }

    if (this.onGround || this.velocity.y > 0) {
      this.fallStartY = Math.max(this.fallStartY, this.position.y);
      if (this.onGround) this.fallStartY = this.position.y;
    }

    // Interactive wading/swimming Kelvin V-wake ripples, splash spray, underwater bubbles & audio!
    const movedHoriz = Math.hypot(this.position.x - oldX, this.position.z - oldZ);
    if (this.inWater && !this.isFlying && this.waterRippleTimer <= 0) {
      const moving = movedHoriz > 0.008;
      const moveIntensity = moving ? (this.isSprinting ? 1.25 : 0.92) : 0.30;
      this.waterRippleTimer = moving ? 0.16 : 0.75;
      const surfaceY = this.getWaterSurfaceYAt(this.position.x, this.position.y + 0.25, this.position.z);
      const nearSurface = Math.abs(surfaceY - (this.position.y + 0.8)) < 1.35;

      if (moving && nearSurface) {
        // Staggered left/right Kelvin wake ripples trailing behind feet!
        const side = (Math.floor(this.waterBobTime * 6) % 2 === 0 ? 1 : -1) * 0.28;
        const rx = this.position.x + Math.cos(this.yaw) * side;
        const rz = this.position.z - Math.sin(this.yaw) * side;
        waterHooks?.onRipple?.(rx, rz, moveIntensity);
        waterHooks?.onSplash?.(this.position.x, surfaceY, this.position.z, moveIntensity * 0.72);
        if (Math.random() < 0.48) sound?.playSplash();
      } else if (nearSurface) {
        waterHooks?.onRipple?.(this.position.x, this.position.z, moveIntensity);
      }

      if (this.headInWater) {
        waterHooks?.onBubble?.(this.position.x, this.position.y + 1.4, this.position.z);
      }
    }

    // Footstep sound & hunger burn
    if (this.onGround && !this.isFlying && movedHoriz > 0.001) {
      this.stepDist += movedHoriz;
      this.walkBobPhase += movedHoriz * 2.4;
      this.walkBobAmount = Math.min(1, this.walkBobAmount + clampedDt * 8);
      if (this.stepDist > (this.isSprinting ? 2.1 : 1.75)) {
        this.stepDist = 0;
        const underBlock = this.world.getBlock(Math.floor(this.position.x), Math.floor(this.position.y - 0.2), Math.floor(this.position.z));
        sound?.playFootstep(BLOCK_DEFS[underBlock]?.sound || 'stone');
      }
      if (this.gamemode === 'survival') {
        this.hungerTimer += movedHoriz * (this.isSprinting ? 0.065 : 0.014);
        if (this.hungerTimer >= 1.0) {
          this.hungerTimer = 0;
          this.hunger = Math.max(0, this.hunger - 1);
        }
      }
    } else {
      this.walkBobAmount = Math.max(0, this.walkBobAmount - clampedDt * 7);
    }

    // Update main camera (Supports First-Person, Third-Person Back, and Third-Person Front with voxel collision!)
    const eye = this.getEyePosition();
    const bobY = Math.sin(this.walkBobPhase * 2) * 0.036 * this.walkBobAmount;
    const lookDir = this.getLookDirection();

    camera.rotation.order = 'YXZ';
    if (this.cameraMode === 0) {
      camera.position.set(eye.x, eye.y + bobY, eye.z);
      camera.rotation.y = this.yaw;
      camera.rotation.x = this.pitch;
      camera.rotation.z = 0;
    } else {
      const desiredDist = this.cameraMode === 1 ? 4.4 : 4.2;
      const yOffset = this.cameraMode === 1 ? 0.32 : 0.15;
      const armDir = this.cameraMode === 1 ? lookDir.clone().negate() : lookDir.clone();
      const desiredTarget = eye.clone().addScaledVector(armDir, desiredDist);
      desiredTarget.y += yOffset;
      const camVec = desiredTarget.sub(eye);
      const camLen = camVec.length();
      const camDir = camLen > 1e-4 ? camVec.divideScalar(camLen) : armDir;
      let safeDist = camLen;
      const hit = this.world.raycast(eye, camDir, camLen + 0.35);
      if (hit) {
        safeDist = Math.max(0.45, hit.distance - 0.32);
      }
      camera.position.copy(eye).addScaledVector(camDir, safeDist);
      if (this.cameraMode === 1) {
        camera.rotation.y = this.yaw;
        camera.rotation.x = this.pitch;
        camera.rotation.z = 0;
      } else {
        camera.rotation.y = this.yaw + Math.PI;
        camera.rotation.x = -this.pitch;
        camera.rotation.z = 0;
      }
    }

    // Sprint FOV kick
    const baseFov = camera.userData.baseFov || 72;
    const targetFov = baseFov + (this.isSprinting ? 7 : 0) + (this.isFlying ? 4 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, clampedDt * 10);
      camera.updateProjectionMatrix();
    }

    // Animate 3D first-person viewmodel & player character/shadow rig!
    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - clampedDt * 4.4);
    }
    const swing = Math.sin(this.swingProgress * Math.PI);
    const vmBobX = Math.cos(this.walkBobPhase) * 0.025 * this.walkBobAmount;
    const vmBobY = Math.abs(Math.sin(this.walkBobPhase)) * 0.028 * this.walkBobAmount;
    this.vmPivot.position.set(vmBobX - swing * 0.14, -vmBobY - swing * 0.10, -swing * 0.18);
    this.vmPivot.rotation.set(-swing * 0.65, swing * 0.25, swing * 0.22);

    const locLight = this.world.getLight(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
    if (this.characterGroup && this.shadowGroup) {
      const charY = this.position.y - (this.isSneaking ? 0.10 : 0.0);
      const facingYaw = this.yaw + Math.PI;
      const isSwimming = this.inWater && !this.onGround && !this.isFlying;
      const swimPhase = this.waterBobTime * 5.2;
      const limbSwing = isSwimming
        ? Math.sin(swimPhase) * 0.85
        : Math.sin(this.walkBobPhase * 1.3) * 0.62 * this.walkBobAmount;
      const sneakLean = isSwimming ? 0.52 : (this.isSneaking ? 0.26 : (this.isFlying ? 0.12 : 0.0));
      const headPitch = -this.pitch * 0.85;

      this.characterGroup.position.set(this.position.x, charY, this.position.z);
      this.characterGroup.rotation.y = facingYaw;
      this.shadowGroup.position.set(this.position.x, charY, this.position.z);
      this.shadowGroup.rotation.y = facingYaw;

      this.charTorsoPivot.rotation.x = sneakLean;
      this.shTorsoPivot.rotation.x = sneakLean;
      this.charHeadPivot.rotation.x = headPitch - sneakLean * 0.7;
      this.shHeadPivot.rotation.x = headPitch - sneakLean * 0.7;

      this.charLegs[0].rotation.x = limbSwing;
      this.charLegs[1].rotation.x = -limbSwing;
      this.shadowLegs[0].rotation.x = limbSwing;
      this.shadowLegs[1].rotation.x = -limbSwing;

      const rightArmRot = isSwimming
        ? -1.1 + Math.cos(swimPhase) * 0.75
        : -limbSwing * 0.78 - swing * 1.35 - (this.currentHeldId ? 0.25 : 0);
      const leftArmRot = isSwimming
        ? -1.1 - Math.cos(swimPhase) * 0.75
        : limbSwing * 0.78;
      this.charArms[0].rotation.x = rightArmRot;
      this.charArms[1].rotation.x = leftArmRot;
      this.shadowArms[0].rotation.x = rightArmRot;
      this.shadowArms[1].rotation.x = leftArmRot;

      const skyF = locLight.sky / 15;
      const blkF = locLight.block / 15;
      for (const mat of this.charMaterials) {
        mat.uniforms.uLocalLight.value.set(skyF, blkF);
        mat.uniforms.uEmissive.value.setHex(this.hurtFlash > 0.3 ? 0xbb2222 : 0x000000);
      }
    }

    // Match viewmodel lighting to sky & local block light
    const skyLevel = Math.max(0.2, (locLight.sky / 15) * (0.25 + 0.75 * skyInfo.dayFactor));
    const blkLevel = locLight.block / 15;
    const bright = Math.min(1.2, Math.max(skyLevel, blkLevel));
    this.vmAmbLight.intensity = 0.35 + bright * 0.55;
    this.vmDirLight.intensity = 0.35 + bright * 0.75;
    this.vmDirLight.color.setRGB(
      1.0,
      0.92 + blkLevel * 0.05,
      0.85 - blkLevel * 0.25
    );
  }
}
