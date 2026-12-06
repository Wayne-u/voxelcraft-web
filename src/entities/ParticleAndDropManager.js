import * as THREE from 'three';
import { BLOCK, BLOCK_DEFS, WATER_LEVEL, ATLAS_GRID, getBlockFaceTile, isBlockSolid } from '../core/constants.js';

export class ParticleAndDropManager {
  constructor(world, overlayScene, opaqueScene, atlas, sound) {
    this.world = world;
    this.overlayScene = overlayScene;
    this.opaqueScene = opaqueScene;
    this.atlas = atlas;
    this.sound = sound;

    this.particles = [];
    this.drops = [];
    this.primedTnts = [];
    this.cameraShake = 0;

    this.unitCubeGeo = new THREE.BoxGeometry(1, 1, 1);
    this.dropCubeGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    this.splashMat = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.82 });
    this.foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
    this.bubbleMat = new THREE.MeshBasicMaterial({ color: 0xbcf2ff, transparent: true, opacity: 0.65 });
    this.leafMat1 = new THREE.MeshBasicMaterial({ color: 0x5ca842, transparent: true, opacity: 0.92 });
    this.leafMat2 = new THREE.MeshBasicMaterial({ color: 0x7bc248, transparent: true, opacity: 0.92 });
    // Daytime golden Tyndall dust motes & Nighttime HDR-glowing emerald-gold fireflies!
    this.sunMoteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.32, 0.92), transparent: true, opacity: 0.62 });
    this.fireflyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.55, 0.72), transparent: true, opacity: 0.95 });
  }

  dispose() {
    for (const p of this.particles) {
      this.overlayScene.remove(p.mesh);
    }
    this.particles.length = 0;
    for (const d of this.drops) {
      this.opaqueScene.remove(d.mesh);
      d.mesh.geometry?.dispose();
      d.mesh.material?.dispose();
    }
    this.drops.length = 0;
    for (const t of this.primedTnts) {
      this.opaqueScene.remove(t.mesh);
      t.mat?.dispose();
    }
    this.primedTnts.length = 0;
    this.cameraShake = 0;
  }

  // Sunlit golden dust / pollen mote drifting lazily through forest sunbeams!
  spawnSunMote(x, y, z) {
    if (this.particles.length > 175) return;
    const mesh = new THREE.Mesh(this.unitCubeGeo, this.sunMoteMat);
    const s = 0.032 + Math.random() * 0.028;
    mesh.scale.set(s, s, s);
    mesh.position.set(x, y, z);
    this.overlayScene.add(mesh);
    this.particles.push({
      mesh, mat: this.sunMoteMat,
      vx: (Math.random() - 0.35) * 0.28,
      vy: 0.04 + (Math.random() - 0.5) * 0.14,
      vz: (Math.random() - 0.35) * 0.24,
      life: 4.5 + Math.random() * 3.5,
      maxLife: 8.0,
      gravity: 0.0,
      kind: 'mote',
      baseScale: s,
      swayPhase: Math.random() * Math.PI * 2,
    });
  }

  // Bioluminescent HDR firefly drifting over riverbanks & grass meadows at dusk/night!
  spawnFirefly(x, y, z) {
    if (this.particles.length > 175) return;
    const mesh = new THREE.Mesh(this.unitCubeGeo, this.fireflyMat);
    const s = 0.055 + Math.random() * 0.035;
    mesh.scale.set(s, s, s);
    mesh.position.set(x, y, z);
    this.overlayScene.add(mesh);
    this.particles.push({
      mesh, mat: this.fireflyMat,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.22,
      vz: (Math.random() - 0.5) * 0.55,
      life: 5.5 + Math.random() * 4.5,
      maxLife: 10.0,
      gravity: 0.0,
      kind: 'firefly',
      baseScale: s,
      swayPhase: Math.random() * Math.PI * 2,
    });
  }

  // Rising shimmering air bubbles underwater
  spawnUnderwaterBubbles(x, y, z, count = 3) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.unitCubeGeo, this.bubbleMat);
      const s = 0.045 + Math.random() * 0.045;
      mesh.scale.set(s, s, s);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.6);
      this.overlayScene.add(mesh);
      this.particles.push({
        mesh, mat: this.bubbleMat,
        vx: (Math.random() - 0.5) * 0.35,
        vy: 1.4 + Math.random() * 0.9,
        vz: (Math.random() - 0.5) * 0.35,
        life: 0.9 + Math.random() * 0.8,
        maxLife: 1.7,
        gravity: -0.6,
        isLeaf: false,
      });
    }
  }

  // Gentle fluttering leaf drifting down from forest canopies in the wind!
  spawnFallingLeaf(x, y, z) {
    if (this.particles.length > 160) return;
    const mat = Math.random() > 0.45 ? this.leafMat1 : this.leafMat2;
    const mesh = new THREE.Mesh(this.unitCubeGeo, mat);
    mesh.scale.set(0.14, 0.03, 0.10);
    mesh.position.set(x, y, z);
    this.overlayScene.add(mesh);
    this.particles.push({
      mesh, mat,
      vx: 0.65 + Math.random() * 0.55,
      vy: -0.45 - Math.random() * 0.25,
      vz: 0.25 + (Math.random() - 0.5) * 0.45,
      life: 4.0 + Math.random() * 2.5,
      maxLife: 6.5,
      gravity: 0.0,
      isLeaf: true,
      swayPhase: Math.random() * Math.PI * 2,
    });
  }

  // Interactive physical water splash & spray droplets when player/mob wades or jumps into water!
  spawnWaterSplash(x, y, z, strength = 1.0) {
    const count = Math.max(4, Math.round(9 * strength));
    for (let i = 0; i < count; i++) {
      const mat = i % 2 === 0 ? this.splashMat : this.foamMat;
      const mesh = new THREE.Mesh(this.unitCubeGeo, mat);
      const s = (0.055 + Math.random() * 0.065) * Math.min(1.5, strength);
      mesh.scale.set(s, s, s);
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.1 + Math.random() * 2.2) * strength;
      mesh.position.set(x + Math.cos(ang) * 0.22, y + 0.05, z + Math.sin(ang) * 0.22);
      this.overlayScene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vx: Math.cos(ang) * spd,
        vy: (1.6 + Math.random() * 2.5) * Math.min(1.4, strength),
        vz: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.32,
        maxLife: 0.67,
        gravity: 13.5,
      });
    }
  }

  // Spawn debris/smoke/fire burst
  spawnBurst(x, y, z, colorHex, count = 14, speed = 3.8, size = 0.12) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.unitCubeGeo, mat);
      const s = size * (0.6 + Math.random() * 0.8);
      mesh.scale.set(s, s, s);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.65,
        y + (Math.random() - 0.5) * 0.65,
        z + (Math.random() - 0.5) * 0.65
      );
      this.overlayScene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * speed * 1.4,
        vy: 1.5 + Math.random() * speed,
        vz: (Math.random() - 0.5) * speed * 1.4,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        gravity: 16.0,
      });
    }
  }

  spawnBlockBreakParticles(bx, by, bz, blockId) {
    const colors = {
      [BLOCK.GRASS]: 0x62a842,
      [BLOCK.DIRT]: 0x866043,
      [BLOCK.STONE]: 0x888a90,
      [BLOCK.COBBLESTONE]: 0x7c7e84,
      [BLOCK.SAND]: 0xe0d3a2,
      [BLOCK.OAK_LOG]: 0x6b5134,
      [BLOCK.OAK_PLANKS]: 0xac8854,
      [BLOCK.OAK_LEAVES]: 0x4b8f34,
      [BLOCK.GLASS]: 0xc8eaf8,
      [BLOCK.ICE]: 0x88c8fa,
      [BLOCK.GOLD_BLOCK]: 0xf6ce38,
      [BLOCK.DIAMOND_BLOCK]: 0x4ce4ec,
      [BLOCK.TNT]: 0xd8382c,
      [BLOCK.GLOWSTONE]: 0xffe284,
    };
    const col = colors[blockId] || 0xa8a8a8;
    this.spawnBurst(bx + 0.5, by + 0.5, bz + 0.5, col, 16, 4.0, 0.11);
  }

  spawnDrop(x, y, z, itemId, count = 1) {
    if (!itemId) return;
    let mesh;
    if (itemId >= 200 || BLOCK_DEFS[itemId]?.renderType === 'cross' || BLOCK_DEFS[itemId]?.renderType === 'torch') {
      const img = new Image();
      img.src = this.atlas.getItemIcon(itemId);
      const tex = new THREE.Texture(img);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      img.onload = () => { tex.needsUpdate = true; };
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), mat);
    } else {
      const geo = this.dropCubeGeo.clone();
      const uvAttr = geo.attributes.uv;
      const faces = ['right', 'left', 'top', 'bottom', 'front', 'back'];
      const step = 1 / ATLAS_GRID;
      for (let f = 0; f < 6; f++) {
        const tile = getBlockFaceTile(itemId, faces[f]);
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
      const def = BLOCK_DEFS[itemId];
      const mat = new THREE.MeshLambertMaterial({
        map: this.atlas.albedoTexture,
        color: (def?.tintTop || def?.tintAll) ? 0x7ec850 : 0xffffff,
      });
      mesh = new THREE.Mesh(geo, mat);
    }

    mesh.position.set(x, y, z);
    this.opaqueScene.add(mesh);
    this.drops.push({
      mesh,
      itemId,
      count,
      position: new THREE.Vector3(x, y, z),
      velocity: new THREE.Vector3((Math.random() - 0.5) * 2.4, 3.6, (Math.random() - 0.5) * 2.4),
      age: 0,
    });
  }

  igniteTNT(bx, by, bz) {
    this.world.setBlock(bx, by, bz, BLOCK.AIR);
    const mat = new THREE.MeshLambertMaterial({ color: 0xdd3328 });
    const mesh = new THREE.Mesh(this.unitCubeGeo, mat);
    mesh.position.set(bx + 0.5, by + 0.5, bz + 0.5);
    this.opaqueScene.add(mesh);
    this.sound?.playFuse();
    this.primedTnts.push({
      mesh,
      mat,
      position: new THREE.Vector3(bx + 0.5, by + 0.5, bz + 0.5),
      velocity: new THREE.Vector3((Math.random() - 0.5) * 2, 4.2, (Math.random() - 0.5) * 2),
      fuse: 3.0,
    });
  }

  update(dt, player, mobManager, onInventoryChange, onBlocksModified = null) {
    const clampedDt = Math.min(dt, 0.05);
    this.cameraShake = Math.max(0, this.cameraShake - clampedDt * 2.2);

    // 1. Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= clampedDt;
      if (p.life <= 0) {
        this.overlayScene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * clampedDt;
      if (p.isLeaf) {
        p.swayPhase += clampedDt * 3.2;
        p.mesh.position.x += (p.vx + Math.sin(p.swayPhase) * 0.55) * clampedDt;
        p.mesh.position.y += (p.vy + Math.cos(p.swayPhase * 1.4) * 0.16) * clampedDt;
        p.mesh.position.z += (p.vz + Math.cos(p.swayPhase) * 0.45) * clampedDt;
        p.mesh.rotation.x += clampedDt * 2.2;
        p.mesh.rotation.z += clampedDt * 2.8;
      } else if (p.kind === 'mote' || p.kind === 'firefly') {
        const freq = p.kind === 'firefly' ? 2.4 : 1.3;
        p.swayPhase += clampedDt * freq;
        const drift = p.kind === 'firefly' ? 0.52 : 0.22;
        p.mesh.position.x += (p.vx + Math.sin(p.swayPhase) * drift) * clampedDt;
        p.mesh.position.y += (p.vy + Math.cos(p.swayPhase * 1.3) * (drift * 0.45)) * clampedDt;
        p.mesh.position.z += (p.vz + Math.cos(p.swayPhase * 0.85) * drift) * clampedDt;
        const fadeIn = Math.min(1, (p.maxLife - p.life) / 0.8);
        const fadeOut = Math.min(1, p.life / 0.8);
        const pulse = p.kind === 'firefly' ? (0.55 + 0.55 * Math.sin(p.swayPhase * 2.1)) : 1.0;
        const sc = p.baseScale * fadeIn * fadeOut * pulse;
        p.mesh.scale.set(sc, sc, sc);
        continue;
      } else {
        p.mesh.position.x += p.vx * clampedDt;
        p.mesh.position.y += p.vy * clampedDt;
        p.mesh.position.z += p.vz * clampedDt;
        p.mesh.rotation.x += clampedDt * 5;
        p.mesh.rotation.y += clampedDt * 4;
      }
      const scaleFade = Math.min(1, p.life / 0.25);
      p.mesh.scale.multiplyScalar(0.98 + scaleFade * 0.02);
    }

    // 2. Update 3D floating dropped items + magnetic pickup
    const playerCenter = new THREE.Vector3(player.position.x, player.position.y + 0.85, player.position.z);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += clampedDt;
      if (d.age > 120) {
        this.opaqueScene.remove(d.mesh);
        this.drops.splice(i, 1);
        continue;
      }

      const dist = d.position.distanceTo(playerCenter);
      if (d.age > 0.35 && dist < 2.6) {
        // Magnetic pull towards player!
        const pull = playerCenter.clone().sub(d.position).normalize().multiplyScalar(11.5);
        d.position.addScaledVector(pull, clampedDt);
        if (dist < 0.78) {
          if (player.addItem(d.itemId, d.count)) {
            this.sound?.playPickup();
            onInventoryChange?.();
            this.opaqueScene.remove(d.mesh);
            this.drops.splice(i, 1);
            continue;
          }
        }
      } else {
        const dropBlock = this.world.getBlock(Math.floor(d.position.x), Math.floor(d.position.y), Math.floor(d.position.z));
        if (dropBlock === BLOCK.WATER) {
          // Physical buoyancy + gentle river current drift: dropped items float at actual water column surface!
          let waterTopY = Math.floor(d.position.y);
          const wx = Math.floor(d.position.x);
          const wz = Math.floor(d.position.z);
          for (let step = 0; step < 16; step++) {
            if (this.world.getBlock(wx, waterTopY + 1, wz) === BLOCK.WATER) waterTopY++;
            else break;
          }
          const waveY = Math.sin(d.age * 3.1 + d.position.x * 0.65 + d.position.z * 0.5) * 0.06;
          const waterSurf = waterTopY + 0.84 + waveY;
          const floatErr = waterSurf - d.position.y;
          d.velocity.y += (floatErr * 15.0 - d.velocity.y * 3.5) * clampedDt;
          d.velocity.x += (0.24 - d.velocity.x) * Math.min(1, clampedDt * 2.2);
          d.velocity.z += (0.14 - d.velocity.z) * Math.min(1, clampedDt * 2.2);
        } else {
          d.velocity.y -= 18 * clampedDt;
        }
        const nx = d.position.x + d.velocity.x * clampedDt;
        const nz = d.position.z + d.velocity.z * clampedDt;
        if (!isBlockSolid(this.world.getBlock(Math.floor(nx), Math.floor(d.position.y), Math.floor(d.position.z)))) {
          d.position.x = nx;
        }
        if (!isBlockSolid(this.world.getBlock(Math.floor(d.position.x), Math.floor(d.position.y), Math.floor(nz)))) {
          d.position.z = nz;
        }
        const ny = d.position.y + d.velocity.y * clampedDt;
        if (d.velocity.y <= 0 && isBlockSolid(this.world.getBlock(Math.floor(d.position.x), Math.floor(ny - 0.16), Math.floor(d.position.z)))) {
          d.position.y = Math.floor(ny - 0.16) + 1.18;
          d.velocity.y = 0;
          d.velocity.x *= 0.8;
          d.velocity.z *= 0.8;
        } else {
          d.position.y = ny;
        }
      }

      d.mesh.position.set(d.position.x, d.position.y + Math.sin(d.age * 3.8) * 0.08, d.position.z);
      d.mesh.rotation.y = d.age * 2.2;
    }

    // 3. Update Primed TNT
    for (let i = this.primedTnts.length - 1; i >= 0; i--) {
      const t = this.primedTnts[i];
      t.fuse -= clampedDt;
      t.velocity.y -= 20 * clampedDt;
      const ny = t.position.y + t.velocity.y * clampedDt;
      if (t.velocity.y < 0 && isBlockSolid(this.world.getBlock(Math.floor(t.position.x), Math.floor(ny - 0.5), Math.floor(t.position.z)))) {
        t.position.y = Math.floor(ny - 0.5) + 1.5;
        t.velocity.y = 0;
        t.velocity.x *= 0.7;
        t.velocity.z *= 0.7;
      } else {
        t.position.y = ny;
        t.position.x += t.velocity.x * clampedDt;
        t.position.z += t.velocity.z * clampedDt;
      }
      t.mesh.position.copy(t.position);

      // Flashing white/red + pulsing scale before boom!
      const flash = Math.sin(t.fuse * (t.fuse < 1.0 ? 28 : 12)) > 0;
      t.mat.emissive.setHex(flash ? 0xffffff : 0x440000);
      const s = t.fuse < 0.35 ? 1.0 + (0.35 - t.fuse) * 0.9 : 1.0;
      t.mesh.scale.set(s, s, s);

      if (t.fuse <= 0) {
        this.opaqueScene.remove(t.mesh);
        this.primedTnts.splice(i, 1);

        // Detonate!
        const carved = this.world.explode(t.position.x, t.position.y, t.position.z, 4.3);
        onBlocksModified?.(carved);
        this.sound?.playExplosion();
        this.cameraShake = 1.0;
        this.spawnBurst(t.position.x, t.position.y, t.position.z, 0xff9922, 28, 9.0, 0.28);
        this.spawnBurst(t.position.x, t.position.y + 0.5, t.position.z, 0x444444, 24, 6.5, 0.36);

        // Drop a fraction of blasted blocks
        for (let k = 0; k < carved.length; k += 4) {
          const c = carved[k];
          if (c.block !== BLOCK.TNT) {
            this.spawnDrop(c.x + 0.5, c.y + 0.5, c.z + 0.5, BLOCK_DEFS[c.block]?.drop || c.block, 1);
          }
        }

        // Knockback & blast damage to player and mobs
        const pDist = player.position.distanceTo(t.position);
        if (pDist < 7.5) {
          const dir = player.position.clone().sub(t.position).normalize();
          const force = (1 - pDist / 7.5) * 14;
          player.velocity.addScaledVector(dir, force);
          player.velocity.y += force * 0.5;
          player.takeDamage(Math.round((1 - pDist / 7.5) * 10), this.sound);
        }
        if (mobManager) {
          for (const m of [...mobManager.mobs]) {
            const mDist = m.position.distanceTo(t.position);
            if (mDist < 7.5) {
              const dir = m.position.clone().sub(t.position).normalize();
              mobManager.damageMob(m, Math.round((1 - mDist / 7.5) * 14), dir, player);
            }
          }
        }
      }
    }
  }
}
