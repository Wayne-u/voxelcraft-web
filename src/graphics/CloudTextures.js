import * as THREE from 'three';

// 100% Seam-Free Tileable RDR2-Style (SIGGRAPH 2019 Fabian Bauer) Volumetric Cloud Data Model:
// 1. 64x64x64 RGBA shape3D Data3DTexture: smooth Perlin-Worley cumulus mass + medium billows + 3D curl
// 2. 32x32x32 RGBA detail3D Data3DTexture: dedicated L1-cache-friendly high-frequency Worley cauliflower wisps
// 3. 256x256 RGBA Weather Map: strictly integer-period tileable across [0,1]^2 -> ZERO sky dividing lines EVER!

function hash3Raw(ix, iy, iz, seed) {
  let n =
    Math.imul(ix, 374761393) ^
    Math.imul(iy, 668265263) ^
    Math.imul(iz, 1274126177) ^
    Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) * (1 / 4294967296);
}

function wrapInt(v, per) {
  const m = v % per;
  return m < 0 ? m + per : m;
}

function hash3(x, y, z, perX, perY, perZ, seed) {
  return hash3Raw(wrapInt(x, perX), wrapInt(y, perY), wrapInt(z, perZ), seed);
}

// Strictly periodic 2D noise with independent integer periods (perX, perY) for anisotropic streaks without seams!
function tileNoise2D(u, v, perX, perY, seed) {
  const fx = u * perX, fy = v * perY;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const x0 = wrapInt(ix, perX);
  const x1 = x0 + 1 === perX ? 0 : x0 + 1;
  const y0 = wrapInt(iy, perY);
  const y1 = y0 + 1 === perY ? 0 : y0 + 1;
  const a = hash3Raw(x0, y0, 0, seed);
  const b = hash3Raw(x1, y0, 0, seed);
  const c = hash3Raw(x0, y1, 0, seed);
  const d = hash3Raw(x1, y1, 0, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function tileFbm2D(u, v, basePerX, basePerY, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0;
  let px = basePerX, py = basePerY;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise2D(u, v, px, py, seed + i * 79) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function tileNoise3D(u, v, w, freq, seed) {
  const fx = u * freq, fy = v * freq, fz = w * freq;
  const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
  const tx = fx - ix, ty = fy - iy, tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const sz = tz * tz * (3 - 2 * tz);

  const x0 = wrapInt(ix, freq), x1 = x0 + 1 === freq ? 0 : x0 + 1;
  const y0 = wrapInt(iy, freq), y1 = y0 + 1 === freq ? 0 : y0 + 1;
  const z0 = wrapInt(iz, freq), z1 = z0 + 1 === freq ? 0 : z0 + 1;

  const c000 = hash3Raw(x0, y0, z0, seed);
  const c100 = hash3Raw(x1, y0, z0, seed);
  const c010 = hash3Raw(x0, y1, z0, seed);
  const c110 = hash3Raw(x1, y1, z0, seed);
  const c001 = hash3Raw(x0, y0, z1, seed);
  const c101 = hash3Raw(x1, y0, z1, seed);
  const c011 = hash3Raw(x0, y1, z1, seed);
  const c111 = hash3Raw(x1, y1, z1, seed);

  const x00 = c000 + (c100 - c000) * sx;
  const x10 = c010 + (c110 - c010) * sx;
  const x01 = c001 + (c101 - c001) * sx;
  const x11 = c011 + (c111 - c011) * sx;
  const y0v = x00 + (x10 - x00) * sy;
  const y1v = x01 + (x11 - x01) * sy;
  return y0v + (y1v - y0v) * sz;
}

// Fast 3D Inverted Worley Billow Noise -> silky rounded RDR2 cumulus cauliflower lobes!
function tileWorley3D(u, v, w, cells, seed) {
  const fx = u * cells, fy = v * cells, fz = w * cells;
  const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
  let minD2 = 10.0;
  for (let oz = -1; oz <= 1; oz++) {
    const gz = ix === 0 ? iz + oz : iz + oz;
    const wz = wrapInt(gz, cells);
    for (let oy = -1; oy <= 1; oy++) {
      const gy = iy + oy;
      const wy = wrapInt(gy, cells);
      for (let ox = -1; ox <= 1; ox++) {
        const gx = ix + ox;
        const wx = wrapInt(gx, cells);
        const rx = hash3Raw(wx, wy, wz, seed);
        const ry = hash3Raw(wx, wy, wz, seed + 31);
        const rz = hash3Raw(wx, wy, wz, seed + 67);
        const dx = gx + rx - fx;
        const dy = gy + ry - fy;
        const dz = gz + rz - fz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
  }
  const d = Math.sqrt(minD2);
  // Smooth organic cumulus dome falloff
  const b = Math.max(0, 1.0 - d * 1.02);
  return b * b * (3.0 - 2.0 * b);
}

function clampByte(v) {
  return v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
}

function make3DTexture(data, size) {
  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export class CloudTextures {
  constructor() {
    this.shape3D = this.buildShapeVolume3D(64);
    this.detail3D = this.buildDetailVolume3D(32);
    this.weatherMap = this.buildWeatherMap2D(256);
  }

  // 64x64x64 Tileable RGBA Data3DTexture (hardware trilinear, clean power-of-two!)
  // R: Smooth Perlin-Worley base cumulus mass
  // G: Medium Worley billow lobes (6 & 10)
  // B: Secondary Worley breakup (12)
  // A: Smooth 3D turbulence / curl offset
  buildShapeVolume3D(size) {
    const data = new Uint8Array(size * size * size * 4);
    let idx = 0;

    for (let z = 0; z < size; z++) {
      const w = (z + 0.5) / size;
      for (let y = 0; y < size; y++) {
        const v = (y + 0.5) / size;
        for (let x = 0; x < size; x++) {
          const u = (x + 0.5) / size;

          const perlin =
            tileNoise3D(u, v, w, 4, 11) * 0.56 +
            tileNoise3D(u, v, w, 8, 29) * 0.30 +
            tileNoise3D(u, v, w, 16, 53) * 0.14;

          const w1 = tileWorley3D(u, v, w, 4, 101);
          const w2 = tileWorley3D(u, v, w, 8, 211);
          const w3 = tileWorley3D(u, v, w, 12, 307);

          const worleyFbm = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
          // Remap Perlin using Worley FBM (classic Schneider / Bauer Perlin-Worley cumulus formula)
          const pw = Math.max(0, Math.min(1, perlin * 0.42 + worleyFbm * 0.72));
          const med = w1 * 0.35 + w2 * 0.65;
          const fine = w2 * 0.35 + w3 * 0.65;
          const curl =
            tileNoise3D(u + 0.25, v + 0.5, w + 0.125, 4, 409) * 0.65 +
            tileNoise3D(u + 0.1, v + 0.3, w + 0.7, 8, 521) * 0.35;

          data[idx++] = clampByte(pw);
          data[idx++] = clampByte(med);
          data[idx++] = clampByte(fine);
          data[idx++] = clampByte(curl);
        }
      }
    }

    return make3DTexture(data, size);
  }

  // 32x32x32 Dedicated High-Frequency Detail Volume (128 KB -> stays hot in GPU L1 cache!)
  // R: Worley 4 | G: Worley 8 | B: Worley 12 | A: Soft Perlin wisp 6
  buildDetailVolume3D(size) {
    const data = new Uint8Array(size * size * size * 4);
    let idx = 0;

    for (let z = 0; z < size; z++) {
      const w = (z + 0.5) / size;
      for (let y = 0; y < size; y++) {
        const v = (y + 0.5) / size;
        for (let x = 0; x < size; x++) {
          const u = (x + 0.5) / size;

          const d1 = tileWorley3D(u, v, w, 4, 601);
          const d2 = tileWorley3D(u, v, w, 8, 709);
          const d3 = tileWorley3D(u, v, w, 12, 823);
          const wisp = tileNoise3D(u, v, w, 6, 919);

          data[idx++] = clampByte(d1);
          data[idx++] = clampByte(d2);
          data[idx++] = clampByte(d3);
          data[idx++] = clampByte(wisp);
        }
      }
    }

    return make3DTexture(data, size);
  }

  // 256x256 100% Seam-Free Integer-Periodic Weather Map (ZERO sky border seams!)
  buildWeatherMap2D(size) {
    const data = new Uint8Array(size * size * 4);
    let idx = 0;

    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) / size;
      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) / size;

        // Organic wind-sheared domain warp (strictly periodic on [0,1]^2)
        const warpU = (tileFbm2D(u, v, 3, 3, 2, 17) - 0.5) * 0.18;
        const warpV = (tileFbm2D(u, v, 3, 3, 2, 37) - 0.5) * 0.18;

        // Distinct RDR2 sculptural cumulus islands with wide clean blue sky corridors between them
        const macro = tileFbm2D(u + warpU, v + warpV, 3, 3, 4, 59);
        const clusters = tileFbm2D(u - warpV * 0.6, v + warpU * 0.6, 5, 5, 3, 97);
        const covRaw = macro * 0.72 + clusters * 0.28;
        // S-curve separation creates crisp isolated puffy cumulus clouds & majestic hero formations
        const covNorm = Math.max(0, Math.min(1, (covRaw - 0.30) * 2.25));
        const cov = covNorm * covNorm * (3.0 - 2.0 * covNorm);

        // Cloud Type: fair-weather flat-base cumulus (0.25-0.55) to towering sculpted cumulus/anvil (0.65-1.0)
        const typeRaw = tileFbm2D(u + 0.25 + warpU * 0.5, v + 0.5 + warpV * 0.5, 2, 2, 3, 131);
        const cloudType = Math.max(0, Math.min(1, (typeRaw - 0.15) * 1.42));

        // Optical density / dark-core thickness weight
        const thickness = Math.max(0, Math.min(1, tileFbm2D(u + 0.5, v + 0.25, 4, 4, 3, 193) * 1.15 - 0.05));

        // Dual-layer delicate high-altitude Cirrus wisps (swept silky streaks like RDR2 midday sky!)
        const cWarp = (tileFbm2D(u, v, 4, 4, 2, 241) - 0.5) * 0.14;
        const cLayer1 = tileFbm2D(u + cWarp, v + cWarp * 0.45, 9, 2, 4, 281);
        const cLayer2 = tileFbm2D(u + cWarp * 0.6 + 0.3, v - cWarp * 0.5 + 0.2, 5, 3, 3, 349);
        const cirrus1 = Math.max(0, Math.min(1, (cLayer1 - 0.54) * 3.1));
        const cirrus2 = Math.max(0, Math.min(1, (cLayer2 - 0.60) * 2.8));
        const cirrus = Math.max(0, Math.min(1, cirrus1 * 0.72 + cirrus2 * 0.48));

        data[idx++] = clampByte(cov);
        data[idx++] = clampByte(cloudType);
        data[idx++] = clampByte(thickness);
        data[idx++] = clampByte(cirrus);
      }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }
}
