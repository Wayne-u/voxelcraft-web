import * as THREE from 'three';
import { ATLAS_GRID } from '../core/constants.js';
import { mulberry32 } from '../core/noise.js';
import { clampByte } from './atlas/atlasNoise.js';
import { registerNatureTiles } from './atlas/registerNatureTiles.js';
import { registerCraftAndDecoTiles } from './atlas/registerCraftAndDecoTiles.js';
import { registerCampusTiles } from './atlas/registerCampusTiles.js';
import { renderItemIconDataURL } from './atlas/itemIcons.js';

// High-Definition 64x64 per tile -> 1024x1024 Albedo, Normal, and PBR Atlases + WebGL2 DataArrayTextures
const HD_TILE = 64;

export class TextureAtlas {
  constructor(maxAnisotropy = 8) {
    this.tileSize = HD_TILE;
    this.size = ATLAS_GRID * HD_TILE;
    this.layerCount = 128;
    this.maxAnisotropy = Math.min(16, Math.max(4, maxAnisotropy));

    this.albedoCanvas = document.createElement('canvas');
    this.albedoCanvas.width = this.size;
    this.albedoCanvas.height = this.size;
    this.albedoCtx = this.albedoCanvas.getContext('2d', { willReadFrequently: true });

    this.pbrCanvas = document.createElement('canvas');
    this.pbrCanvas.width = this.size;
    this.pbrCanvas.height = this.size;
    this.pbrCtx = this.pbrCanvas.getContext('2d', { willReadFrequently: true });
    this.pbrCtx.fillStyle = 'rgba(220, 0, 0, 0.85)';
    this.pbrCtx.fillRect(0, 0, this.size, this.size);

    this.heightField = new Float32Array(this.size * this.size);
    this.iconCache = new Map();

    registerNatureTiles(this);
    registerCraftAndDecoTiles(this);
    registerCampusTiles(this);

    this.normalCanvas = this.generateNormalMap();
    this.heightField = null;

    // 2D CanvasTextures for UI icons, held cubes, and particles
    this.albedoTexture = this.makeTexture(this.albedoCanvas, true);
    this.normalTexture = this.makeTexture(this.normalCanvas, false);
    this.pbrTexture = this.makeTexture(this.pbrCanvas, false);

    // WebGL2 DataArrayTextures (64x64x128): isolated per-tile mipmaps + native RepeatWrapping
    this.albedoArray = this.makeArrayTexture(this.albedoCanvas, true, [128, 128, 128, 255]);
    this.normalArray = this.makeArrayTexture(this.normalCanvas, false, [128, 128, 255, 255]);
    this.pbrArray = this.makeArrayTexture(this.pbrCanvas, false, [220, 0, 0, 217]);
  }

  makeTexture(canvas, isSRGB) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = this.maxAnisotropy;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  makeArrayTexture(canvas, isSRGB, defaultRGBA) {
    const S = this.tileSize;
    const layers = this.layerCount;
    const layerBytes = S * S * 4;
    const data = new Uint8Array(layerBytes * layers);

    const [dr, dg, db, da] = defaultRGBA;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = dr; data[i + 1] = dg; data[i + 2] = db; data[i + 3] = da;
    }

    const srcData = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, this.size, this.size).data;
    const maxTiles = Math.min(layers, ATLAS_GRID * ATLAS_GRID);

    for (let tileIdx = 0; tileIdx < maxTiles; tileIdx++) {
      const tx = (tileIdx % ATLAS_GRID) * S;
      const ty = Math.floor(tileIdx / ATLAS_GRID) * S;
      const layerOff = tileIdx * layerBytes;
      for (let y = 0; y < S; y++) {
        const srcRow = ((ty + y) * this.size + tx) * 4;
        const dstRow = layerOff + (S - 1 - y) * S * 4;
        data.set(srcData.subarray(srcRow, srcRow + S * 4), dstRow);
      }
    }

    const tex = new THREE.DataArrayTexture(data, S, S, layers);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = this.maxAnisotropy;
    tex.unpackAlignment = 1;
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  drawTile(tileIdx, seed, fn) {
    const S = this.tileSize;
    const tx = (tileIdx % ATLAS_GRID) * S;
    const ty = Math.floor(tileIdx / ATLAS_GRID) * S;
    const img = this.albedoCtx.createImageData(S, S);
    const pbr = this.pbrCtx.createImageData(S, S);
    const rng = mulberry32(seed * 9973 + tileIdx * 131 + 17);

    for (let y = 0; y < S; y++) {
      const v = (y + 0.5) / S;
      for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S;
        const res = fn(u, v, x, y, rng);
        const idx = (y * S + x) * 4;
        img.data[idx] = clampByte(res.r);
        img.data[idx + 1] = clampByte(res.g);
        img.data[idx + 2] = clampByte(res.b);
        img.data[idx + 3] = clampByte(res.a ?? 255);

        pbr.data[idx] = clampByte((res.rough ?? 0.86) * 255);
        pbr.data[idx + 1] = clampByte((res.metal ?? 0.0) * 255);
        pbr.data[idx + 2] = clampByte((res.emit ?? 0.0) * 255);
        pbr.data[idx + 3] = clampByte((res.wet ?? 0.85) * 255);

        this.heightField[(ty + y) * this.size + (tx + x)] = res.h ?? 0.5;
      }
    }
    this.albedoCtx.putImageData(img, tx, ty);
    this.pbrCtx.putImageData(pbr, tx, ty);
  }

  generateNormalMap() {
    const S = this.tileSize;
    const canvas = document.createElement('canvas');
    canvas.width = this.size;
    canvas.height = this.size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(this.size, this.size);

    for (let ty = 0; ty < ATLAS_GRID; ty++) {
      for (let tx = 0; tx < ATLAS_GRID; tx++) {
        const bx = tx * S, by = ty * S;
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const sample = (ox, oy) =>
              this.heightField[(by + ((y + oy + S) % S)) * this.size + (bx + ((x + ox + S) % S))];
            const tl = sample(-1, -1), t = sample(0, -1), tr = sample(1, -1);
            const l = sample(-1, 0), r = sample(1, 0);
            const bl = sample(-1, 1), b = sample(0, 1), br = sample(1, 1);
            const dx = ((tr + 2 * r + br) - (tl + 2 * l + bl)) * 1.45;
            const dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * 1.45;
            const len = Math.hypot(dx, dy, 1.0);
            const idx = ((by + y) * this.size + (bx + x)) * 4;
            img.data[idx] = clampByte(((-dx / len) * 0.5 + 0.5) * 255);
            img.data[idx + 1] = clampByte(((dy / len) * 0.5 + 0.5) * 255);
            img.data[idx + 2] = clampByte(((1.0 / len) * 0.5 + 0.5) * 255);
            img.data[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  getItemIcon(id) {
    if (this.iconCache.has(id)) return this.iconCache.get(id);
    const url = renderItemIconDataURL(this, id);
    this.iconCache.set(id, url);
    return url;
  }
}
