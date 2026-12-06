import * as THREE from 'three';
import { BLOCK, ITEM, isBlockSolid } from '../core/constants.js';
import { createEntityMaterial, createEntityShadowMaterial } from '../graphics/Shaders.js';

const MOB_TYPES = {
  pig: {
    name: '小猪', hostile: false, hp: 10, speed: 1.9, size: [0.85, 0.9, 1.15],
    bodyColor: 0xf2a2a8, headColor: 0xf7b2b8, legColor: 0xe38a92,
    drop: { id: ITEM.RAW_PORK, count: 2 },
  },
  sheep: {
    name: '绵羊', hostile: false, hp: 8, speed: 1.8, size: [0.85, 1.25, 1.2],
    bodyColor: 0xf0f0ee, headColor: 0xd9c2a8, legColor: 0xc2a88c,
    drop: { id: BLOCK.WOOL_WHITE, count: 2 },
  },
  cow: {
    name: '奶牛', hostile: false, hp: 10, speed: 1.75, size: [0.9, 1.35, 1.3],
    bodyColor: 0x5c3e2a, headColor: 0x4d3424, legColor: 0x422b1e,
    drop: { id: ITEM.RAW_PORK, count: 2 },
  },
  zombie: {
    name: '僵尸', hostile: true, hp: 16, speed: 2.75, size: [0.65, 1.85, 0.65],
    bodyColor: 0x267580, headColor: 0x548c44, legColor: 0x353c88,
    drop: { id: ITEM.COAL, count: 2 },
  },
};

export class MobManager {
  constructor(world, opaqueScene, shadowScene, sharedUniforms, particleDropMgr, sound) {
    this.world = world;
    this.scene = opaqueScene;
    this.shadowScene = shadowScene;
    this.sharedUniforms = sharedUniforms;
    this.particleDropMgr = particleDropMgr;
    this.sound = sound;
    this.mobs = [];
    this.spawnTimer = 1.5;
    this.maxMobs = 18;
    this.spawnPassive = true;
    this.spawnHostile = true;
    this.shadowMat = createEntityShadowMaterial();

    // Shared unit geometries (zero per-mob geometry leaks)
    this.sharedBox = new THREE.BoxGeometry(1, 1, 1);
  }

  // Helper that adds an articulated part to BOTH opaqueScene and shadowScene!
  addPart(parentVis, parentSh, size, pos, visMat, rotX = 0) {
    const mVis = new THREE.Mesh(this.sharedBox, visMat);
    mVis.scale.set(size[0], size[1], size[2]);
    mVis.position.set(pos[0], pos[1], pos[2]);
    mVis.rotation.x = rotX;
    parentVis.add(mVis);

    const mSh = new THREE.Mesh(this.sharedBox, this.shadowMat);
    mSh.scale.set(size[0], size[1], size[2]);
    mSh.position.set(pos[0], pos[1], pos[2]);
    mSh.rotation.x = rotX;
    parentSh.add(mSh);
  }

  createMobMesh(type) {
    const cfg = MOB_TYPES[type];
    const group = new THREE.Group();
    const shadowGroup = new THREE.Group();
    const materials = [];
    const makeMat = (hex) => {
      const m = createEntityMaterial(hex, this.sharedUniforms);
      materials.push(m);
      return m;
    };

    const bodyMat = makeMat(cfg.bodyColor);
    const headMat = makeMat(cfg.headColor);
    const legMat = makeMat(cfg.legColor);
    const eyeMat = makeMat(0x16161a);

    const legs = [];
    const shadowLegs = [];

    if (type === 'zombie') {
      this.addPart(group, shadowGroup, [0.52, 0.72, 0.28], [0, 1.06, 0], bodyMat);
      this.addPart(group, shadowGroup, [0.46, 0.46, 0.46], [0, 1.67, 0], headMat);
      // Eyes (visual only)
      for (const ex of [-0.11, 0.11]) {
        const eye = new THREE.Mesh(this.sharedBox, eyeMat);
        eye.scale.set(0.08, 0.06, 0.04);
        eye.position.set(ex, 1.69, 0.23);
        group.add(eye);
      }
      // Outstretched arms
      for (const sx of [-0.36, 0.36]) {
        this.addPart(group, shadowGroup, [0.2, 0.65, 0.2], [sx, 1.24, 0.28], headMat, -Math.PI * 0.44);
      }
      // Articulated legs (synced between visual & shadow groups!)
      for (const sx of [-0.14, 0.14]) {
        const pv = new THREE.Group(); pv.position.set(sx, 0.7, 0);
        const ps = new THREE.Group(); ps.position.set(sx, 0.7, 0);
        this.addPart(pv, ps, [0.22, 0.7, 0.22], [0, -0.35, 0], legMat);
        group.add(pv); shadowGroup.add(ps);
        legs.push(pv); shadowLegs.push(ps);
      }
    } else {
      const isPig = type === 'pig';
      const bodyY = isPig ? 0.56 : 0.76;
      const bodySize = isPig ? [0.62, 0.52, 0.92] : [0.68, 0.62, 1.04];
      this.addPart(group, shadowGroup, bodySize, [0, bodyY, 0], bodyMat);

      const headY = bodyY + (isPig ? 0.12 : 0.22);
      this.addPart(group, shadowGroup, [0.46, 0.44, 0.46], [0, headY, 0.70], headMat);
      for (const ex of [-0.14, 0.14]) {
        const eye = new THREE.Mesh(this.sharedBox, eyeMat);
        eye.scale.set(0.07, 0.07, 0.04);
        eye.position.set(ex, headY + 0.06, 0.93);
        group.add(eye);
      }
      if (isPig) {
        this.addPart(group, shadowGroup, [0.22, 0.14, 0.1], [0, headY - 0.06, 0.96], legMat);
      }

      const legH = isPig ? 0.34 : 0.50;
      const offsets = [[-0.2, 0.32], [0.2, 0.32], [-0.2, -0.34], [0.2, -0.34]];
      for (const [ox, oz] of offsets) {
        const pv = new THREE.Group(); pv.position.set(ox, legH, oz);
        const ps = new THREE.Group(); ps.position.set(ox, legH, oz);
        this.addPart(pv, ps, [0.18, legH, 0.18], [0, -legH * 0.5, 0], legMat);
        group.add(pv); shadowGroup.add(ps);
        legs.push(pv); shadowLegs.push(ps);
      }
    }

    return { group, shadowGroup, legs, shadowLegs, materials };
  }

  spawnMob(type, x, y, z) {
    const cfg = MOB_TYPES[type];
    const visual = this.createMobMesh(type);
    visual.group.position.set(x, y, z);
    visual.shadowGroup.position.set(x, y, z);
    this.scene.add(visual.group);
    this.shadowScene.add(visual.shadowGroup);

    const mob = {
      type,
      cfg,
      position: new THREE.Vector3(x, y, z),
      velocity: new THREE.Vector3(),
      yaw: Math.random() * Math.PI * 2,
      hp: cfg.hp,
      hurtTimer: 0,
      aiTimer: 1 + Math.random() * 3,
      attackCooldown: 0,
      fleeTimer: 0,
      walkPhase: Math.random() * 10,
      moving: false,
      onGround: false,
      ...visual,
    };
    this.mobs.push(mob);
    return mob;
  }

  tryHitMob(origin, dir, reach, damage, player) {
    let best = null;
    let bestDist = reach;

    for (const mob of this.mobs) {
      const [w, h, d] = mob.cfg.size;
      const hw = Math.max(w, d) * 0.55;
      const box = new THREE.Box3(
        new THREE.Vector3(mob.position.x - hw, mob.position.y, mob.position.z - hw),
        new THREE.Vector3(mob.position.x + hw, mob.position.y + h, mob.position.z + hw)
      );
      const ray = new THREE.Ray(origin, dir);
      const hitPt = new THREE.Vector3();
      if (ray.intersectBox(box, hitPt)) {
        const dist = origin.distanceTo(hitPt);
        if (dist < bestDist) {
          bestDist = dist;
          best = mob;
        }
      }
    }

    if (!best) return false;
    this.damageMob(best, damage, dir, player);
    return true;
  }

  damageMob(mob, damage, knockDir, player) {
    mob.hp -= damage;
    mob.hurtTimer = 0.28;
    mob.fleeTimer = 3.5;
    mob.velocity.x += knockDir.x * 5.8;
    mob.velocity.z += knockDir.z * 5.8;
    mob.velocity.y = 4.6;
    this.sound?.playMobHit();

    if (mob.hp <= 0) {
      this.particleDropMgr.spawnBurst(mob.position.x, mob.position.y + 0.7, mob.position.z, 0xe8e8e8, 12);
      if (mob.cfg.drop) {
        this.particleDropMgr.spawnDrop(mob.position.x, mob.position.y + 0.6, mob.position.z, mob.cfg.drop.id, mob.cfg.drop.count);
      }
      if (player) {
        player.xp += 18;
        if (player.xp >= 100) {
          player.xp -= 100;
          player.level += 1;
        }
      }
      this.removeMob(mob);
    }
  }

  removeMob(mob) {
    this.scene.remove(mob.group);
    this.shadowScene.remove(mob.shadowGroup);
    for (const mat of mob.materials) mat.dispose();
    const idx = this.mobs.indexOf(mob);
    if (idx >= 0) this.mobs.splice(idx, 1);
  }

  setSpawnConfig({ passive, hostile } = {}, clearDisabled = false) {
    if (typeof passive === 'boolean') this.spawnPassive = passive;
    if (typeof hostile === 'boolean') this.spawnHostile = hostile;
    if (clearDisabled) {
      if (!this.spawnHostile) this.clearMobs('hostile');
      if (!this.spawnPassive) this.clearMobs('passive');
    }
  }

  clearMobs(filter = 'all') {
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      if (
        filter === 'all' ||
        (filter === 'hostile' && m.cfg.hostile) ||
        (filter === 'passive' && !m.cfg.hostile)
      ) {
        this.removeMob(m);
      }
    }
  }

  update(dt, player, skyInfo, waterHooks = null) {
    const clampedDt = Math.min(dt, 0.05);

    if (this.spawnPassive || this.spawnHostile) {
      this.spawnTimer -= clampedDt;
      if (this.spawnTimer <= 0 && this.mobs.length < this.maxMobs) {
        this.spawnTimer = 2.4;
        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 24;
        const sx = Math.floor(player.position.x + Math.cos(angle) * dist);
        const sz = Math.floor(player.position.z + Math.sin(angle) * dist);
        const info = this.world.getFastTopInfo(sx, sz);
        if (info && (info.block === BLOCK.GRASS || info.block === BLOCK.SAND || info.block === BLOCK.SNOW_GRASS)) {
          const isNight = skyInfo.dayFactor < 0.25;
          let type = null;
          if (this.spawnHostile && isNight && player.gamemode === 'survival' && Math.random() < 0.55) {
            type = 'zombie';
          } else if (this.spawnPassive) {
            const passives = ['pig', 'sheep', 'cow'];
            type = passives[Math.floor(Math.random() * passives.length)];
          }
          if (type) {
            this.spawnMob(type, sx + 0.5, info.y + 1.05, sz + 0.5);
          }
        }
      }
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const distToPlayer = m.position.distanceTo(player.position);

      if (distToPlayer > 82) {
        this.removeMob(m);
        continue;
      }

      // Update mob's local sky/block light for accurate cave & torch shading!
      const l = this.world.getLight(Math.floor(m.position.x), Math.floor(m.position.y + 0.8), Math.floor(m.position.z));
      const skyL = l.sky / 15;
      const blkL = l.block / 15;

      // Zombie burns in bright daylight
      if (m.type === 'zombie' && skyInfo.dayFactor > 0.65 && l.sky >= 13 && Math.random() < clampedDt * 1.2) {
        this.damageMob(m, 2, new THREE.Vector3(0, 0.2, 0), null);
        this.particleDropMgr.spawnBurst(m.position.x, m.position.y + 1.2, m.position.z, 0xff7722, 4);
        if (m.hp <= 0) continue;
      }

      if (m.hurtTimer > 0) m.hurtTimer = Math.max(0, m.hurtTimer - clampedDt);
      for (const mat of m.materials) {
        mat.uniforms.uLocalLight.value.set(skyL, blkL);
        mat.uniforms.uEmissive.value.setHex(m.hurtTimer > 0 ? 0x991111 : 0x000000);
      }

      m.attackCooldown = Math.max(0, m.attackCooldown - clampedDt);
      m.fleeTimer = Math.max(0, m.fleeTimer - clampedDt);
      m.aiTimer -= clampedDt;

      let speedMult = 1.0;
      if (m.cfg.hostile && player.gamemode === 'survival' && distToPlayer < 22) {
        const dx = player.position.x - m.position.x;
        const dz = player.position.z - m.position.z;
        m.yaw = Math.atan2(dx, dz);
        m.moving = distToPlayer > 1.3;
        if (distToPlayer < 1.65 && m.attackCooldown <= 0) {
          m.attackCooldown = 1.1;
          player.takeDamage(3, this.sound);
        }
      } else if (m.fleeTimer > 0) {
        const dx = m.position.x - player.position.x;
        const dz = m.position.z - player.position.z;
        m.yaw = Math.atan2(dx, dz);
        m.moving = true;
        speedMult = 1.65;
      } else if (m.aiTimer <= 0) {
        m.aiTimer = 2.0 + Math.random() * 4.0;
        m.moving = Math.random() > 0.35;
        if (m.moving) m.yaw += (Math.random() - 0.5) * 2.4;
      }

      // Skip physics integration if mob's chunk is not loaded (prevents falling into void)
      if (!this.world.getChunk(Math.floor(m.position.x / 16), Math.floor(m.position.z / 16))) {
        continue;
      }

      const inWater = this.world.getBlock(Math.floor(m.position.x), Math.floor(m.position.y + 0.3), Math.floor(m.position.z)) === BLOCK.WATER;
      const midInWater = this.world.getBlock(Math.floor(m.position.x), Math.floor(m.position.y + 0.55), Math.floor(m.position.z)) === BLOCK.WATER;
      const spd = m.cfg.speed * speedMult * (inWater ? 0.6 : 1.0);
      if (m.moving) {
        const tx = Math.sin(m.yaw) * spd;
        const tz = Math.cos(m.yaw) * spd;
        m.velocity.x += (tx - m.velocity.x) * Math.min(1, 6 * clampedDt);
        m.velocity.z += (tz - m.velocity.z) * Math.min(1, 6 * clampedDt);
      } else {
        m.velocity.x *= 0.85;
        m.velocity.z *= 0.85;
      }

      if (inWater) {
        if (midInWater) {
          m.velocity.y = Math.min(2.2, m.velocity.y + 12.0 * clampedDt);
        } else {
          m.velocity.y *= Math.max(0, 1 - 6.0 * clampedDt);
        }
        if (Math.random() < clampedDt * 2.2) {
          waterHooks?.onRipple?.(m.position.x, m.position.z, 0.55);
        }
      } else {
        m.velocity.y -= 24 * clampedDt;
      }

      const nx = m.position.x + m.velocity.x * clampedDt;
      const nz = m.position.z + m.velocity.z * clampedDt;
      const headCheckY = Math.floor(m.position.y + Math.min(1.4, m.cfg.size[1] - 0.25));
      const footCheckY = Math.floor(m.position.y + 0.3);
      const probeX = Math.floor(nx + Math.sign(m.velocity.x) * 0.35);
      const probeZ = Math.floor(nz + Math.sign(m.velocity.z) * 0.35);
      const blockedX =
        isBlockSolid(this.world.getBlock(probeX, footCheckY, Math.floor(m.position.z))) ||
        isBlockSolid(this.world.getBlock(probeX, headCheckY, Math.floor(m.position.z)));
      const blockedZ =
        isBlockSolid(this.world.getBlock(Math.floor(m.position.x), footCheckY, probeZ)) ||
        isBlockSolid(this.world.getBlock(Math.floor(m.position.x), headCheckY, probeZ));

      if (!blockedX) m.position.x = nx;
      else if (m.onGround) { m.velocity.y = 7.4; m.onGround = false; }

      if (!blockedZ) m.position.z = nz;
      else if (m.onGround) { m.velocity.y = 7.4; m.onGround = false; }

      const ny = m.position.y + m.velocity.y * clampedDt;
      if (m.velocity.y <= 0 && isBlockSolid(this.world.getBlock(Math.floor(m.position.x), Math.floor(ny), Math.floor(m.position.z)))) {
        m.position.y = Math.floor(ny) + 1.001;
        m.velocity.y = 0;
        m.onGround = true;
      } else if (m.velocity.y > 0 && isBlockSolid(this.world.getBlock(Math.floor(m.position.x), Math.floor(ny + m.cfg.size[1]), Math.floor(m.position.z)))) {
        m.velocity.y = 0;
        m.onGround = false;
      } else {
        m.position.y = ny;
        m.onGround = false;
      }

      // Sync visual & shadow transforms + animated limbs!
      m.group.position.copy(m.position);
      m.group.rotation.y = m.yaw;
      m.shadowGroup.position.copy(m.position);
      m.shadowGroup.rotation.y = m.yaw;
      m.shadowGroup.visible = distToPlayer < 58;

      const horizSpd = Math.hypot(m.velocity.x, m.velocity.z);
      if (horizSpd > 0.2) {
        m.walkPhase += horizSpd * clampedDt * 5.2;
        const swing = Math.sin(m.walkPhase) * 0.58;
        for (let lIdx = 0; lIdx < m.legs.length; lIdx++) {
          const rot = (lIdx % 2 === 0 ? 1 : -1) * swing;
          m.legs[lIdx].rotation.x = rot;
          m.shadowLegs[lIdx].rotation.x = rot;
        }
      } else {
        for (let lIdx = 0; lIdx < m.legs.length; lIdx++) {
          m.legs[lIdx].rotation.x *= 0.85;
          m.shadowLegs[lIdx].rotation.x = m.legs[lIdx].rotation.x;
        }
      }
    }
  }
}
