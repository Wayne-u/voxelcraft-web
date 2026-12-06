// Tileable 2D procedural noise & Voronoi utilities for HD 64x64 PBR Texture Atlas generation

export function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
}

export function hashTile(ix, iy, per, seed) {
  const x = ((ix % per) + per) % per;
  const y = ((iy % per) + per) % per;
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function tileNoise(u, v, freq, seed) {
  const fx = u * freq;
  const fy = v * freq;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hashTile(ix, iy, freq, seed);
  const b = hashTile(ix + 1, iy, freq, seed);
  const c = hashTile(ix, iy + 1, freq, seed);
  const d = hashTile(ix + 1, iy + 1, freq, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

export function tileFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, f = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, f, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

export function tileVoronoi(u, v, cells, seed) {
  const fx = u * cells;
  const fy = v * cells;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  let d1 = 9, d2 = 9, cid = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = ix + ox;
      const gy = iy + oy;
      const rx = hashTile(gx, gy, cells, seed);
      const ry = hashTile(gx, gy, cells, seed + 53);
      const dist = Math.hypot(gx + rx - fx, gy + ry - fy);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        cid = hashTile(gx, gy, cells, seed + 131);
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return { d1, edge: d2 - d1, id: cid };
}
