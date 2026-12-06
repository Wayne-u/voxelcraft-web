// Deterministic PRNG & fast 2D/3D Gradient/Value Noise for world generation

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const GRAD3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

export class Noise {
  constructor(seed = 1337) {
    this.seed = seed >>> 0;
    const rng = mulberry32(this.seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    this.perm12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
      this.perm12[i] = this.perm[i] % 12;
    }
  }

  // Fast 2D Perlin noise in [-1, 1]
  noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

    const perm = this.perm;
    const p12 = this.perm12;
    const aa = p12[perm[X] + Y];
    const ab = p12[perm[X] + Y + 1];
    const ba = p12[perm[X + 1] + Y];
    const bb = p12[perm[X + 1] + Y + 1];

    const gAA = GRAD3[aa], gBA = GRAD3[ba], gAB = GRAD3[ab], gBB = GRAD3[bb];
    const x1 = (gAA[0] * xf + gAA[1] * yf) * (1 - u) + (gBA[0] * (xf - 1) + gBA[1] * yf) * u;
    const x2 = (gAB[0] * xf + gAB[1] * (yf - 1)) * (1 - u) + (gBB[0] * (xf - 1) + gBB[1] * (yf - 1)) * u;
    return x1 * (1 - v) + x2 * v;
  }

  // Fast 3D Perlin noise in [-1, 1]
  noise3D(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);

    const perm = this.perm;
    const p12 = this.perm12;
    const A = perm[X] + Y;
    const B = perm[X + 1] + Y;
    const AA = perm[A] + Z;
    const AB = perm[A + 1] + Z;
    const BA = perm[B] + Z;
    const BB = perm[B + 1] + Z;

    const dot = (gi, dx, dy, dz) => {
      const g = GRAD3[gi];
      return g[0] * dx + g[1] * dy + g[2] * dz;
    };

    const x1 = dot(p12[AA], xf, yf, zf) * (1 - u) + dot(p12[BA], xf - 1, yf, zf) * u;
    const x2 = dot(p12[AB], xf, yf - 1, zf) * (1 - u) + dot(p12[BB], xf - 1, yf - 1, zf) * u;
    const y1 = x1 * (1 - v) + x2 * v;

    const x3 = dot(p12[AA + 1], xf, yf, zf - 1) * (1 - u) + dot(p12[BA + 1], xf - 1, yf, zf - 1) * u;
    const x4 = dot(p12[AB + 1], xf, yf - 1, zf - 1) * (1 - u) + dot(p12[BB + 1], xf - 1, yf - 1, zf - 1) * u;
    const y2 = x3 * (1 - v) + x4 * v;

    return y1 * (1 - w) + y2 * w;
  }

  fbm2D(x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
    let amp = 1.0;
    let freq = 1.0;
    let sum = 0.0;
    let norm = 0.0;
    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  ridged2D(x, y, octaves = 3) {
    let amp = 1.0;
    let freq = 1.0;
    let sum = 0.0;
    let norm = 0.0;
    for (let i = 0; i < octaves; i++) {
      const n = 1.0 - Math.abs(this.noise2D(x * freq, y * freq));
      sum += n * n * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.05;
    }
    return sum / norm;
  }
}

export function hash2D(x, z, seed = 0) {
  let n = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
