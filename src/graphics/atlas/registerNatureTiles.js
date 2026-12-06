import { TILE } from '../../core/constants.js';
import { mulberry32 } from '../../core/noise.js';
import { tileNoise, tileFbm, tileVoronoi } from './atlasNoise.js';

// Natural terrain, rocks, sand, wood logs/planks, botanical leaves/fronds, glass & sandstone
export function registerNatureTiles(atlas) {
  atlas.drawTile(TILE.GRASS_TOP, 1, (u, v) => {
    const macro = tileFbm(u, v, 4, 3, 11);
    const blades = tileFbm(u * 1.5, v * 0.7, 16, 2, 23);
    const fine = tileNoise(u, v, 32, 37);
    const lum = 186 + (macro - 0.5) * 44 + (blades - 0.5) * 32 + (fine - 0.5) * 14;
    return { r: lum * 0.98, g: lum * 1.02, b: lum * 0.90, h: 0.42 + blades * 0.42, rough: 0.88 };
  });

  atlas.drawTile(TILE.DIRT, 2, (u, v) => {
    const soil = tileFbm(u, v, 6, 4, 19);
    const peb = tileVoronoi(u, v, 10, 41);
    if (peb.d1 < 0.16 && peb.id > 0.65) {
      const pv = 112 + peb.id * 34;
      return { r: pv, g: pv * 0.92, b: pv * 0.84, h: 0.82 - peb.d1 * 2, rough: 0.78 };
    }
    const shade = 0.78 + soil * 0.46;
    return { r: 130 * shade, g: 92 * shade, b: 63 * shade, h: 0.30 + soil * 0.52, rough: 0.93 };
  });

  atlas.drawTile(TILE.GRASS_SIDE, 3, (u, v) => {
    const fringe = 0.21 + tileFbm(u, 0.2, 8, 3, 51) * 0.14 + Math.sin(u * Math.PI * 10) * 0.02;
    if (v < fringe) {
      const gN = tileFbm(u, v, 10, 3, 55);
      const blade = tileNoise(u, v * 0.5, 24, 61);
      const s = 0.82 + gN * 0.36 + (blade - 0.5) * 0.12;
      return { r: 96 * s, g: 158 * s, b: 62 * s, h: 0.78 + blade * 0.18, rough: 0.86 };
    }
    const soil = tileFbm(u, v, 6, 4, 19);
    const s = (0.78 + soil * 0.44) * (v < fringe + 0.06 ? 0.74 : 1.0);
    return { r: 130 * s, g: 92 * s, b: 63 * s, h: 0.34 + soil * 0.42, rough: 0.93 };
  });

  atlas.drawTile(TILE.STONE, 4, (u, v) => {
    const strata = tileFbm(u * 0.75, v * 1.65, 4, 4, 71);
    const crack = tileVoronoi(u, v, 5, 79);
    const fissure = crack.edge < 0.045 ? (crack.edge / 0.045) : 1.0;
    const grain = tileNoise(u, v, 32, 83);
    const base = (118 + (strata - 0.5) * 42 + (grain - 0.5) * 18) * (0.76 + 0.24 * fissure);
    return { r: base, g: base + 1, b: base + 4, h: (0.4 + strata * 0.42) * (0.35 + 0.65 * fissure), rough: 0.78 };
  });

  atlas.drawTile(TILE.COBBLESTONE, 5, (u, v) => {
    const cell = tileVoronoi(u, v, 5, 91);
    const grain = tileFbm(u, v, 12, 3, 97);
    const bevel = Math.min(1, cell.edge / 0.10);
    if (bevel < 0.35) {
      const m = 64 + grain * 22;
      return { r: m, g: m, b: m + 2, h: 0.12, rough: 0.94 };
    }
    const val = (126 + (grain - 0.5) * 32) * (0.82 + cell.id * 0.34) * (0.82 + 0.18 * bevel);
    return { r: val, g: val, b: val + 3, h: 0.35 + bevel * 0.55 + (grain - 0.5) * 0.12, rough: 0.80 };
  });

  atlas.drawTile(TILE.MOSSY_COBBLE, 63, (u, v) => {
    const cell = tileVoronoi(u, v, 5, 91);
    const grain = tileFbm(u, v, 12, 3, 97);
    const mossMap = tileFbm(u, v, 6, 3, 103);
    const bevel = Math.min(1, cell.edge / 0.10);
    if ((bevel < 0.48 && mossMap > 0.38) || mossMap > 0.62) {
      const ms = 0.78 + grain * 0.42;
      return { r: 74 * ms, g: 122 * ms, b: 56 * ms, h: 0.45 + grain * 0.25, rough: 0.92 };
    }
    const val = (122 + (grain - 0.5) * 30) * (0.82 + cell.id * 0.32) * (0.8 + 0.2 * bevel);
    return { r: val, g: val, b: val + 2, h: 0.35 + bevel * 0.55, rough: 0.82 };
  });

  atlas.drawTile(TILE.BEDROCK, 6, (u, v) => {
    const c = tileVoronoi(u, v, 6, 109);
    const n = tileFbm(u, v, 10, 3, 113);
    const val = 28 + (c.id > 0.5 ? 34 : 8) + n * 24;
    return { r: val, g: val, b: val + 4, h: c.edge * 0.9 + n * 0.3, rough: 0.88 };
  });

  atlas.drawTile(TILE.SAND, 7, (u, v) => {
    const ripple = Math.sin((v * 5 + tileFbm(u, v, 4, 2, 121) * 1.4) * Math.PI * 2) * 0.5 + 0.5;
    const grain = tileNoise(u, v, 32, 127);
    const s = 0.90 + ripple * 0.12 + (grain - 0.5) * 0.08;
    return { r: 222 * s, g: 206 * s, b: 158 * s, h: 0.38 + ripple * 0.35 + grain * 0.1, rough: 0.86 };
  });

  atlas.drawTile(TILE.GRAVEL, 8, (u, v) => {
    const c = tileVoronoi(u, v, 9, 131);
    const n = tileNoise(u, v, 24, 137);
    const base = 96 + c.id * 56 + (n - 0.5) * 18;
    return { r: base, g: base - 2, b: base - 4, h: 0.25 + Math.min(1, c.edge * 3) * 0.65, rough: 0.90 };
  });

  atlas.drawTile(TILE.WATER, 9, (u, v) => {
    const w = tileFbm(u, v, 6, 3, 141);
    return { r: 34 + w * 28, g: 122 + w * 46, b: 214 + w * 32, a: 215, h: 0.4 + w * 0.2, rough: 0.08 };
  });

  const drawBark = (tile, seed, baseRgb, grooveRgb, ridgeFreq, birchSpots = false) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const warp = tileFbm(u, v, 4, 2, seed + 5) * 0.08;
      const ridge = tileFbm((u + warp) * 2.2, v * 0.45, ridgeFreq, 3, seed + 13);
      const fine = tileNoise(u * 2, v, 32, seed + 29);
      if (birchSpots) {
        const spot = tileFbm(u * 0.5, v * 3.0, 6, 2, seed + 41);
        if (spot > 0.68 && tileNoise(u, v * 2, 16, seed + 47) > 0.42) {
          return { r: 52 + fine * 20, g: 48 + fine * 18, b: 44 + fine * 16, h: 0.22, rough: 0.88 };
        }
      }
      const t = Math.max(0, Math.min(1, (ridge - 0.28) * 1.75));
      return {
        r: grooveRgb[0] + (baseRgb[0] - grooveRgb[0]) * t + (fine - 0.5) * 12,
        g: grooveRgb[1] + (baseRgb[1] - grooveRgb[1]) * t + (fine - 0.5) * 10,
        b: grooveRgb[2] + (baseRgb[2] - grooveRgb[2]) * t + (fine - 0.5) * 8,
        h: 0.2 + t * 0.72, rough: 0.88,
      };
    });
  };
  const drawLogTop = (tile, seed, barkRgb, heartRgb) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const d = Math.hypot(u - 0.5, v - 0.5) * 2;
      const ang = Math.atan2(v - 0.5, u - 0.5);
      const wob = d + Math.sin(ang * 5) * 0.025 + (tileFbm(u, v, 6, 2, seed) - 0.5) * 0.06;
      if (wob > 0.86) {
        const n = tileNoise(u, v, 24, seed + 9);
        return { r: barkRgb[0] * (0.8 + n * 0.35), g: barkRgb[1] * (0.8 + n * 0.35), b: barkRgb[2] * (0.8 + n * 0.35), h: 0.82, rough: 0.90 };
      }
      const rings = Math.sin(wob * 34) * 0.5 + 0.5;
      const s = 0.82 + rings * 0.26;
      return { r: heartRgb[0] * s, g: heartRgb[1] * s, b: heartRgb[2] * s, h: 0.45 + rings * 0.2, rough: 0.78 };
    });
  };
  drawBark(TILE.OAK_LOG_SIDE, 10, [118, 92, 58], [64, 48, 28], 8, false);
  drawLogTop(TILE.OAK_LOG_TOP, 11, [92, 70, 44], [182, 146, 98]);
  drawBark(TILE.BIRCH_LOG_SIDE, 14, [238, 235, 228], [198, 194, 186], 6, true);
  drawLogTop(TILE.BIRCH_LOG_TOP, 15, [224, 222, 216], [196, 170, 122]);
  drawBark(TILE.SPRUCE_LOG_SIDE, 17, [76, 54, 34], [42, 28, 18], 10, false);
  drawLogTop(TILE.SPRUCE_LOG_TOP, 18, [64, 44, 28], [142, 104, 66]);

  const drawBotanicalLeaves = (tile, seed, tintable, baseRgb, isNeedle = false) => {
    const rng = mulberry32(seed * 9973 + 17);
    const count = isNeedle ? 34 : 26;
    const leaves = [];
    for (let i = 0; i < count; i++) {
      leaves.push({
        cx: rng(), cy: rng(), ang: rng() * Math.PI * 2,
        len: isNeedle ? (0.14 + rng() * 0.11) : (0.13 + rng() * 0.08),
        wid: isNeedle ? (0.032 + rng() * 0.018) : (0.075 + rng() * 0.045),
        shade: 0.68 + rng() * 0.44, depth: rng(),
      });
    }
    leaves.sort((a, b) => a.depth - b.depth);

    atlas.drawTile(tile, seed, (u, v) => {
      let bestH = -1, bestShade = 0, bestVein = 0;
      for (let i = 0; i < leaves.length; i++) {
        const lf = leaves[i];
        let dx = u - lf.cx; if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
        let dy = v - lf.cy; if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
        const ca = Math.cos(lf.ang), sa = Math.sin(lf.ang);
        const lx = (dx * ca + dy * sa) / lf.len;
        const ly = (-dx * sa + dy * ca) / lf.wid;
        const pinch = Math.max(1.0 - Math.min(0.85, Math.abs(lx) * 0.62), 0.25);
        const dist = lx * lx + (ly / pinch) * (ly / pinch);
        if (dist < 1.0) {
          const h = lf.depth * 0.55 + (1.0 - dist) * 0.45;
          if (h > bestH) {
            bestH = h;
            bestShade = lf.shade * (0.82 + (1.0 - dist) * 0.26);
            bestVein = Math.abs(ly) < 0.14 ? 1.08 : 1.0;
          }
        }
      }
      if (bestH < 0) {
        return { r: tintable ? 128 : baseRgb[0] * 0.58, g: tintable ? 136 : baseRgb[1] * 0.58, b: tintable ? 118 : baseRgb[2] * 0.58, a: 0, h: 0.12, rough: 0.90 };
      }
      const lit = bestShade * bestVein;
      return { r: (tintable ? 212 : baseRgb[0]) * lit, g: (tintable ? 218 : baseRgb[1]) * lit, b: (tintable ? 198 : baseRgb[2]) * lit, a: 255, h: 0.30 + bestH * 0.65, rough: 0.84 };
    });
  };

  const drawBushyFrond = (tile, seed, tintable, baseRgb, isNeedle = false) => {
    const rng = mulberry32(seed * 7919 + 41);
    const count = isNeedle ? 30 : 22;
    const leaves = [];
    for (let i = 0; i < count; i++) {
      const ring = i / count;
      const theta = i * 2.39996 + (rng() - 0.5) * 0.45;
      const rad = 0.08 + Math.sqrt(ring) * 0.28;
      leaves.push({
        cx: 0.5 + Math.cos(theta) * rad, cy: 0.5 + Math.sin(theta) * rad,
        ang: theta + (rng() - 0.5) * 0.55,
        len: isNeedle ? (0.14 + rng() * 0.09) : (0.12 + rng() * 0.075),
        wid: isNeedle ? (0.032 + rng() * 0.016) : (0.068 + rng() * 0.036),
        shade: 0.72 + (rad / 0.36) * 0.28 + (rng() - 0.5) * 0.16,
        depth: rng() * 0.4 + rad,
      });
    }
    leaves.sort((a, b) => a.depth - b.depth);

    atlas.drawTile(tile, seed, (u, v) => {
      const edgeDist = Math.hypot(u - 0.5, v - 0.5);
      if (edgeDist > 0.48) return { r: 0, g: 0, b: 0, a: 0 };
      let bestH = -1, bestShade = 0, isTwig = false;
      if ((Math.abs((u - 0.5) * 0.8 + (v - 0.5) * 0.5) < 0.018 && edgeDist < 0.26) ||
          (Math.abs((u - 0.5) * 0.6 - (v - 0.5) * 0.8) < 0.016 && edgeDist < 0.24)) {
        bestH = 0.18;
        isTwig = true;
      }
      for (let i = 0; i < leaves.length; i++) {
        const lf = leaves[i];
        const dx = u - lf.cx, dy = v - lf.cy;
        const ca = Math.cos(lf.ang), sa = Math.sin(lf.ang);
        const lx = (dx * ca + dy * sa) / lf.len;
        const ly = (-dx * sa + dy * ca) / lf.wid;
        const pinch = Math.max(1.0 - Math.min(0.86, Math.abs(lx) * 0.65), 0.24);
        const dist = lx * lx + (ly / pinch) * (ly / pinch);
        if (dist < 1.0) {
          const h = 0.28 + lf.depth * 0.42 + (1.0 - dist) * 0.32;
          if (h > bestH) { bestH = h; bestShade = lf.shade * (0.84 + (1.0 - dist) * 0.24); isTwig = false; }
        }
      }
      if (bestH < 0) return { r: 0, g: 0, b: 0, a: 0 };
      if (isTwig) return { r: 108, g: 82, b: 54, a: 255, h: 0.25, rough: 0.90 };
      return { r: (tintable ? 216 : baseRgb[0]) * bestShade, g: (tintable ? 222 : baseRgb[1]) * bestShade, b: (tintable ? 200 : baseRgb[2]) * bestShade, a: 255, h: 0.35 + bestH * 0.60, rough: 0.82 };
    });
  };
  drawBotanicalLeaves(TILE.OAK_LEAVES, 12, true, [180, 195, 165], false);
  drawBotanicalLeaves(TILE.BIRCH_LEAVES, 16, true, [195, 210, 180], false);
  drawBotanicalLeaves(TILE.SPRUCE_LEAVES, 19, false, [58, 106, 70], true);
  drawBushyFrond(TILE.OAK_FROND, 112, true, [185, 200, 170], false);
  drawBushyFrond(TILE.BIRCH_FROND, 116, true, [200, 215, 185], false);
  drawBushyFrond(TILE.SPRUCE_FROND, 119, false, [62, 112, 74], true);

  atlas.drawTile(TILE.OAK_PLANKS, 13, (u, v) => {
    const boardIdx = Math.floor(v * 4);
    const localV = (v * 4) % 1;
    const jointU = (u + (boardIdx % 2) * 0.5) % 1;
    const seam = localV < 0.06 || localV > 0.94 || jointU < 0.025 || jointU > 0.975;
    const grain = tileFbm(u * 0.6 + boardIdx * 0.3, v * 3.5, 6, 3, 151);
    const s = (0.85 + grain * 0.30) * (0.92 + ((boardIdx * 37) % 10) * 0.016) * (seam ? 0.52 : 1.0);
    return { r: 176 * s, g: 138 * s, b: 86 * s, h: seam ? 0.14 : 0.62 + grain * 0.22, rough: 0.74 };
  });

  atlas.drawTile(TILE.GLASS, 20, (u, v) => {
    const b = Math.min(u, 1 - u, v, 1 - v);
    if (b < 0.055) return { r: 204, g: 234, b: 244, a: 238, h: 0.88, rough: 0.10, metal: 0.22 };
    if (Math.abs(u + v - 0.52) < 0.045 || Math.abs(u + v - 1.48) < 0.03) return { r: 242, g: 252, b: 255, a: 145, h: 0.6, rough: 0.04, metal: 0.28 };
    return { r: 185, g: 228, b: 245, a: 42, h: 0.5, rough: 0.03, metal: 0.22 };
  });

  atlas.drawTile(TILE.SANDSTONE_SIDE, 21, (u, v) => {
    const strata = tileFbm(u * 0.7, v * 2.5, 6, 3, 161);
    const band = v < 0.22 ? 1.06 : (Math.abs(v - 0.24) < 0.025 || Math.abs(v - 0.62) < 0.025) ? 0.80 : 1.0;
    const s = (0.88 + strata * 0.24) * band;
    return { r: 218 * s, g: 202 * s, b: 152 * s, h: band < 0.9 ? 0.22 : 0.55 + strata * 0.28, rough: 0.82 };
  });
  atlas.drawTile(TILE.SANDSTONE_TOP, 22, (u, v) => {
    const n = tileFbm(u, v, 8, 3, 167);
    const s = 0.90 + n * 0.20;
    return { r: 226 * s, g: 212 * s, b: 164 * s, h: 0.45 + n * 0.25, rough: 0.84 };
  });
}
