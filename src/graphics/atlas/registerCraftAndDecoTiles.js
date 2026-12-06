import { TILE } from '../../core/constants.js';
import { hashTile, tileNoise, tileFbm, tileVoronoi } from './atlasNoise.js';

// Ores, bricks, snow/ice, cactus, utility blocks (crafting/furnace/chest/TNT), emissives, flowers & wool
export function registerCraftAndDecoTiles(atlas) {
  const makeOre = (tile, seed, color, opts = {}) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const oreCell = tileVoronoi(u, v, 4, seed + 3);
      const strata = tileFbm(u * 0.75, v * 1.65, 4, 4, 71);
      if (oreCell.d1 < 0.23 && oreCell.id > 0.48) {
        const facet = 0.78 + (1 - oreCell.d1 / 0.23) * 0.48;
        return {
          r: color[0] * facet, g: color[1] * facet, b: color[2] * facet,
          h: 0.78 + (1 - oreCell.d1 * 3) * 0.22,
          rough: opts.rough ?? 0.20, metal: opts.metal ?? 0.70, emit: opts.emit ?? 0.0,
        };
      }
      const base = 118 + (strata - 0.5) * 40;
      return { r: base, g: base + 1, b: base + 4, h: 0.4 + strata * 0.35, rough: 0.80 };
    });
  };
  makeOre(TILE.COAL_ORE, 23, [32, 34, 38], { rough: 0.52, metal: 0.12 });
  makeOre(TILE.IRON_ORE, 24, [224, 182, 148], { rough: 0.30, metal: 0.68 });
  makeOre(TILE.GOLD_ORE, 25, [255, 214, 58], { rough: 0.16, metal: 0.92 });
  makeOre(TILE.DIAMOND_ORE, 26, [68, 242, 246], { rough: 0.10, metal: 0.78, emit: 0.22 });
  makeOre(TILE.REDSTONE_ORE, 27, [240, 36, 36], { rough: 0.22, metal: 0.35, emit: 0.62 });
  makeOre(TILE.EMERALD_ORE, 28, [34, 228, 96], { rough: 0.12, metal: 0.72, emit: 0.24 });

  atlas.drawTile(TILE.BRICKS, 29, (u, v) => {
    const row = Math.floor(v * 4);
    const lv = (v * 4) % 1;
    const lu = ((u * 2) + (row % 2) * 0.5) % 1;
    const n = tileFbm(u, v, 10, 3, 173);
    if (lv < 0.10 || lu < 0.05) return { r: 192 + n * 16, g: 186 + n * 16, b: 176 + n * 14, h: 0.16, rough: 0.92 };
    const s = (0.86 + n * 0.28) * (0.88 + hashTile(Math.floor(u * 2 + (row % 2) * 0.5), row, 4, 179) * 0.24);
    return { r: 158 * s, g: 76 * s, b: 56 * s, h: 0.74 + n * 0.18, rough: 0.80 };
  });

  atlas.drawTile(TILE.STONE_BRICKS, 30, (u, v) => {
    const row = Math.floor(v * 2);
    const lv = (v * 2) % 1;
    const lu = (u + (row % 2) * 0.5) % 1;
    const n = tileFbm(u, v, 8, 4, 181);
    if (lv < 0.06 || lu < 0.035) return { r: 68, g: 70, b: 74, h: 0.14, rough: 0.92 };
    const bev = Math.min(1, Math.min(lv - 0.06, 1 - lv, lu - 0.035, 1 - lu) * 14);
    const val = (128 + (n - 0.5) * 32) * (0.86 + 0.14 * bev);
    return { r: val, g: val + 1, b: val + 4, h: 0.58 + bev * 0.28 + (n - 0.5) * 0.1, rough: 0.76 };
  });

  atlas.drawTile(TILE.SNOW, 31, (u, v) => {
    const drift = tileFbm(u, v, 4, 3, 191);
    const val = 236 + (drift - 0.5) * 18;
    return { r: val - 3, g: val, b: val + 5, h: 0.48 + drift * 0.26, rough: 0.78 };
  });
  atlas.drawTile(TILE.SNOW_GRASS_SIDE, 32, (u, v) => {
    if (v < 0.25 + tileFbm(u, 0.2, 8, 3, 197) * 0.14) {
      const n = tileFbm(u, v, 8, 2, 199);
      return { r: 234 + n * 14, g: 240 + n * 12, b: 248 + n * 8, h: 0.80, rough: 0.70 };
    }
    const soil = tileFbm(u, v, 6, 4, 19);
    const s = 0.78 + soil * 0.44;
    return { r: 130 * s, g: 92 * s, b: 63 * s, h: 0.36 + soil * 0.4, rough: 0.92 };
  });
  atlas.drawTile(TILE.ICE, 33, (u, v) => {
    const crack = tileVoronoi(u, v, 4, 211);
    const frost = tileFbm(u, v, 8, 3, 223);
    const sheen = crack.edge < 0.05 ? 36 : 0;
    return { r: 126 + frost * 34 + sheen, g: 194 + frost * 32 + sheen, b: 248 + sheen * 0.4, a: 192, h: 0.5 + frost * 0.22, rough: 0.06, metal: 0.24 };
  });

  atlas.drawTile(TILE.CACTUS_SIDE, 34, (u, v) => {
    const rib = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
    if (Math.abs(((u * 4) % 1) - 0.5) < 0.08 && Math.abs(((v * 4) % 1) - 0.5) < 0.08) return { r: 226, g: 220, b: 174, h: 0.96, rough: 0.78 };
    const s = 0.76 + rib * 0.36 + (tileNoise(u, v, 24, 227) - 0.5) * 0.1;
    return { r: 74 * s, g: 136 * s, b: 54 * s, h: 0.3 + rib * 0.55, rough: 0.82 };
  });
  atlas.drawTile(TILE.CACTUS_TOP, 35, (u, v) => {
    const n = tileFbm(u, v, 8, 2, 229);
    return { r: 82 + n * 24, g: 146 + n * 26, b: 58 + n * 18, h: 0.55 + n * 0.2, rough: 0.82 };
  });

  atlas.drawTile(TILE.CRAFTING_TOP, 36, (u, v) => {
    if (Math.min(u, 1 - u, v, 1 - v) < 0.07) return { r: 104, g: 68, b: 38, h: 0.78, rough: 0.80 };
    const gx = Math.abs((u - 0.07) / 0.86 * 3 - Math.round((u - 0.07) / 0.86 * 3));
    const gy = Math.abs((v - 0.07) / 0.86 * 3 - Math.round((v - 0.07) / 0.86 * 3));
    if (gx < 0.05 || gy < 0.05) return { r: 72, g: 46, b: 26, h: 0.18, rough: 0.86 };
    const n = tileFbm(u, v, 8, 3, 233);
    return { r: 168 + n * 26, g: 126 + n * 22, b: 76 + n * 16, h: 0.65, rough: 0.76 };
  });
  atlas.drawTile(TILE.CRAFTING_SIDE, 37, (u, v) => {
    if (v < 0.2) return { r: 118, g: 78, b: 42, h: 0.78, rough: 0.80 };
    if ((u > 0.25 && u < 0.42 && v > 0.32 && v < 0.72) || (u > 0.60 && u < 0.78 && v > 0.36 && v < 0.76)) {
      return { r: 184, g: 192, b: 202, h: 0.90, rough: 0.26, metal: 0.82 };
    }
    const n = tileFbm(u, v * 3, 6, 3, 151);
    return { r: 162 + n * 24, g: 126 + n * 20, b: 76 + n * 16, h: 0.55, rough: 0.78 };
  });

  const drawFurnaceFront = (tile, lit) => {
    atlas.drawTile(tile, lit ? 39 : 38, (u, v) => {
      const lower = u > 0.22 && u < 0.78 && v > 0.56 && v < 0.84;
      const upper = u > 0.28 && u < 0.72 && v > 0.18 && v < 0.40;
      if (lower || upper) {
        if (lit && lower) {
          const glow = 1.0 - Math.abs(u - 0.5) * 1.4;
          const flame = tileFbm(u * 2, v * 2, 8, 2, 239);
          return { r: 255 * glow, g: (145 + flame * 95) * glow, b: 32, h: 0.12, rough: 0.25, emit: 1.0 };
        }
        return { r: 26, g: 26, b: 30, h: 0.1, rough: 0.95 };
      }
      const val = 122 + (tileFbm(u, v, 8, 3, 181) - 0.5) * 32;
      return { r: val, g: val, b: val + 3, h: 0.72, rough: 0.82 };
    });
  };
  drawFurnaceFront(TILE.FURNACE_FRONT, false);
  drawFurnaceFront(TILE.FURNACE_LIT, true);
  atlas.drawTile(TILE.FURNACE_SIDE, 40, (u, v) => {
    const seam = Math.abs(v - 0.5) < 0.04;
    const val = seam ? 80 : 128 + (tileFbm(u, v, 8, 3, 181) - 0.5) * 28;
    return { r: val, g: val, b: val + 3, h: seam ? 0.22 : 0.70, rough: 0.82 };
  });
  atlas.drawTile(TILE.FURNACE_TOP, 41, (u, v) => {
    const b = Math.min(u, 1 - u, v, 1 - v) < 0.08;
    const val = b ? 92 : 136 + (tileFbm(u, v, 8, 3, 181) - 0.5) * 24;
    return { r: val, g: val, b: val + 3, h: b ? 0.35 : 0.72, rough: 0.80 };
  });

  const drawChestFace = (tile, seed, hasLatch) => {
    atlas.drawTile(tile, seed, (u, v) => {
      if (hasLatch && Math.abs(u - 0.5) < 0.10 && v > 0.24 && v < 0.48) return { r: 238, g: 206, b: 86, h: 0.96, rough: 0.22, metal: 0.88 };
      if (Math.min(u, 1 - u, v, 1 - v) < 0.07 || Math.abs(v - 0.33) < 0.03) return { r: 68, g: 46, b: 24, h: 0.35, rough: 0.84 };
      const n = tileFbm(u, v * 3, 6, 3, 241);
      return { r: 162 + n * 24, g: 112 + n * 18, b: 48 + n * 14, h: 0.72, rough: 0.74 };
    });
  };
  drawChestFace(TILE.CHEST_FRONT, 42, true);
  drawChestFace(TILE.CHEST_SIDE, 43, false);
  drawChestFace(TILE.CHEST_TOP, 44, false);

  atlas.drawTile(TILE.TNT_SIDE, 45, (u, v) => {
    if (v > 0.32 && v < 0.68) {
      if (v < 0.36 || v > 0.64) return { r: 215, g: 210, b: 198, h: 0.64, rough: 0.85 };
      const lx = u * 16, ly = (v - 0.32) / 0.36 * 6;
      const isT1 = (ly < 1.3 && lx >= 1.5 && lx <= 5.0) || (lx >= 2.8 && lx <= 3.7 && ly < 5.2);
      const isN = (lx >= 6.2 && lx <= 7.0 && ly < 5.2) || (lx >= 9.0 && lx <= 9.8 && ly < 5.2) || (Math.abs((lx - 6.6) * 1.4 - ly) < 0.75 && lx >= 6.5 && lx <= 9.5);
      const isT2 = (ly < 1.3 && lx >= 11.0 && lx <= 14.5) || (lx >= 12.3 && lx <= 13.2 && ly < 5.2);
      if (isT1 || isN || isT2) return { r: 28, g: 28, b: 32, h: 0.56, rough: 0.80 };
      return { r: 240, g: 236, b: 226, h: 0.62, rough: 0.84 };
    }
    const stick = Math.sin(u * Math.PI * 12) * 0.5 + 0.5;
    return { r: 186 + stick * 40, g: 42 + stick * 18, b: 36 + stick * 12, h: 0.35 + stick * 0.48, rough: 0.76 };
  });
  atlas.drawTile(TILE.TNT_TOP, 46, (u, v) => {
    if (Math.hypot(u - 0.5, v - 0.5) < 0.14) return { r: 42, g: 42, b: 46, h: 0.92, rough: 0.82 };
    const r = tileVoronoi(u, v, 6, 251);
    return { r: 188 + r.edge * 42, g: 52 + r.edge * 22, b: 42 + r.edge * 16, h: 0.55 + r.edge * 0.3, rough: 0.78 };
  });

  atlas.drawTile(TILE.GLOWSTONE, 47, (u, v) => {
    const c = tileVoronoi(u, v, 5, 257);
    if (c.edge > 0.08) {
      const s = 0.88 + c.id * 0.24;
      return { r: 255 * s, g: 226 * s, b: 132 * s, h: 0.88, rough: 0.28, emit: 0.96 };
    }
    return { r: 172, g: 120, b: 54, h: 0.25, rough: 0.65, emit: 0.42 };
  });
  atlas.drawTile(TILE.TORCH, 48, (u, v) => {
    if (u < 0.38 || u > 0.62 || v < 0.18) return { r: 0, g: 0, b: 0, a: 0, h: 0.1 };
    if (v < 0.42) {
      const core = Math.max(0, 1 - Math.hypot((u - 0.5) * 4, (v - 0.30) * 4));
      return { r: 255, g: 180 + core * 75, b: 40 + core * 140, a: 255, h: 0.95, rough: 0.2, emit: 1.0 };
    }
    const n = tileFbm(u * 2, v, 8, 2, 263);
    return { r: 126 + n * 28, g: 88 + n * 22, b: 48 + n * 16, a: 255, h: 0.65, rough: 0.85 };
  });
  atlas.drawTile(TILE.LAVA, 49, (u, v) => {
    const swirl = tileFbm(u, v, 5, 4, 269);
    if (swirl > 0.62) return { r: 255, g: 230, b: 92, h: 0.80, rough: 0.20, emit: 1.0 };
    if (swirl > 0.38) return { r: 248, g: 118, b: 22, h: 0.56, rough: 0.32, emit: 0.92 };
    return { r: 168, g: 38, b: 14, h: 0.32, rough: 0.55, emit: 0.68 };
  });
  atlas.drawTile(TILE.OBSIDIAN, 50, (u, v) => {
    const c = tileVoronoi(u, v, 5, 271);
    const n = tileFbm(u, v, 8, 3, 277);
    const glint = c.edge < 0.08 ? 36 : 0;
    return { r: 24 + n * 18 + glint * 0.7, g: 16 + n * 14 + glint * 0.4, b: 42 + n * 26 + glint, h: 0.35 + c.edge * 0.55, rough: 0.14, metal: 0.42 };
  });

  const makeGemBlock = (tile, seed, base, light, dark, metal, rough) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const edge = Math.min(u, 1 - u, v, 1 - v);
      if (edge < 0.06) {
        const topLeft = u < 0.06 || v < 0.06;
        const c = topLeft ? light : dark;
        return { r: c[0], g: c[1], b: c[2], h: topLeft ? 0.94 : 0.22, rough, metal };
      }
      const sheen = Math.max(0, 1 - Math.abs(u - v) * 2.5) * 32;
      const micro = (tileNoise(u, v, 24, seed) - 0.5) * 8;
      const inner = Math.abs(edge - 0.14) < 0.02;
      const mul = inner ? 0.86 : 1.0;
      return { r: (base[0] + sheen) * mul + micro, g: (base[1] + sheen) * mul + micro, b: (base[2] + sheen) * mul + micro, h: inner ? 0.45 : 0.70, rough, metal };
    });
  };
  makeGemBlock(TILE.GOLD_BLOCK, 51, [246, 204, 52], [255, 246, 164], [182, 130, 22], 0.94, 0.12);
  makeGemBlock(TILE.IRON_BLOCK, 52, [216, 222, 232], [248, 252, 255], [142, 152, 164], 0.90, 0.16);
  makeGemBlock(TILE.DIAMOND_BLOCK, 53, [72, 230, 238], [192, 255, 255], [28, 160, 176], 0.80, 0.08);
  makeGemBlock(TILE.EMERALD_BLOCK, 54, [38, 214, 92], [156, 255, 184], [16, 136, 52], 0.76, 0.10);

  atlas.drawTile(TILE.BOOKSHELF, 55, (u, v) => {
    if (v < 0.12 || v > 0.88 || (v > 0.44 && v < 0.56)) {
      const n = tileFbm(u, v * 3, 6, 2, 151);
      return { r: 166 + n * 22, g: 128 + n * 18, b: 76 + n * 14, h: 0.82, rough: 0.78 };
    }
    const colors = [[166, 42, 42], [44, 86, 158], [52, 132, 62], [176, 136, 46], [122, 54, 146], [146, 78, 42]];
    const book = colors[(Math.floor(u * 8) + (v > 0.5 ? 3 : 0)) % colors.length];
    const localU = (u * 8) % 1;
    const spine = localU < 0.14 ? -28 : (localU < 0.45 ? 14 : -6);
    return { r: book[0] + spine, g: book[1] + spine, b: book[2] + spine, h: localU < 0.14 ? 0.25 : 0.62, rough: 0.82 };
  });

  atlas.drawTile(TILE.PUMPKIN_SIDE, 56, (u, v) => {
    const rib = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
    const s = 0.80 + rib * 0.30 + (tileFbm(u, v, 8, 2, 281) - 0.5) * 0.12;
    return { r: 214 * s, g: 122 * s, b: 26 * s, h: 0.32 + rib * 0.54, rough: 0.74 };
  });
  atlas.drawTile(TILE.PUMPKIN_TOP, 57, (u, v) => {
    if (Math.hypot(u - 0.5, v - 0.5) < 0.14) return { r: 88, g: 110, b: 50, h: 0.92, rough: 0.84 };
    const rib = Math.sin(Math.atan2(v - 0.5, u - 0.5) * 8) * 0.5 + 0.5;
    return { r: 196 + rib * 28, g: 110 + rib * 22, b: 24 + rib * 8, h: 0.45 + rib * 0.3, rough: 0.76 };
  });
  const drawPumpkinFace = (tile, lit) => {
    atlas.drawTile(tile, lit ? 59 : 58, (u, v) => {
      const eyeL = u > 0.20 && u < 0.36 && v > 0.26 && v < 0.42;
      const eyeR = u > 0.64 && u < 0.80 && v > 0.26 && v < 0.42;
      const mouth = v > 0.58 && v < 0.78 && u > 0.20 && u < 0.80 && !(Math.abs(u - 0.38) < 0.05 && v < 0.66) && !(Math.abs(u - 0.62) < 0.05 && v > 0.70);
      if (eyeL || eyeR || mouth) {
        return lit ? { r: 255, g: 226, b: 96, h: 0.14, rough: 0.2, emit: 1.0 } : { r: 42, g: 22, b: 10, h: 0.14, rough: 0.92 };
      }
      const rib = Math.sin(u * Math.PI * 8) * 0.5 + 0.5;
      return { r: 192 + rib * 34, g: 108 + rib * 24, b: 24, h: 0.35 + rib * 0.5, rough: 0.74 };
    });
  };
  drawPumpkinFace(TILE.PUMPKIN_FACE, false);
  drawPumpkinFace(TILE.JACK_O_LANTERN, true);

  atlas.drawTile(TILE.TALL_GRASS, 60, (u, v) => {
    const blades = [
      { x: 0.14, curve: -0.14, top: 0.28, w: 0.044, lum: 0.88 },
      { x: 0.22, curve: -0.09, top: 0.16, w: 0.048, lum: 0.96 },
      { x: 0.30, curve: -0.06, top: 0.34, w: 0.042, lum: 0.84 },
      { x: 0.38, curve: -0.04, top: 0.10, w: 0.052, lum: 1.02 },
      { x: 0.46, curve: 0.02, top: 0.22, w: 0.046, lum: 0.92 },
      { x: 0.53, curve: 0.04, top: 0.08, w: 0.052, lum: 1.05 },
      { x: 0.61, curve: 0.07, top: 0.26, w: 0.044, lum: 0.90 },
      { x: 0.70, curve: 0.10, top: 0.14, w: 0.048, lum: 0.98 },
      { x: 0.79, curve: 0.14, top: 0.30, w: 0.042, lum: 0.86 },
      { x: 0.86, curve: 0.16, top: 0.38, w: 0.038, lum: 0.82 },
    ];
    let hitLum = 0;
    for (let i = 0; i < blades.length; i++) {
      const b = blades[i];
      if (v < b.top) continue;
      const hFrac = 1.0 - (v - b.top) / Math.max(0.01, 1.0 - b.top);
      if (Math.abs(u - (b.x + b.curve * hFrac * hFrac)) < b.w * (1.0 - hFrac * 0.82)) {
        const grad = (0.58 + hFrac * 0.48) * b.lum;
        if (grad > hitLum) hitLum = grad;
      }
    }
    if (hitLum <= 0) return { r: 90, g: 140, b: 60, a: 0 };
    const lum = Math.min(248, hitLum * 228);
    return { r: lum * 0.96, g: lum, b: lum * 0.86, a: 255, h: 0.55 + hitLum * 0.3, rough: 0.86 };
  });

  const drawFlower = (tile, seed, petalRgb) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const stems = [
        { bx: 0.50, tx: 0.50, ty: 0.30, r: 0.17 },
        { bx: 0.42, tx: 0.28, ty: 0.46, r: 0.12 },
        { bx: 0.58, tx: 0.72, ty: 0.48, r: 0.11 },
      ];
      for (let i = 0; i < stems.length; i++) {
        const st = stems[i];
        const d = Math.hypot(u - st.tx, v - st.ty);
        const petalRad = st.r + Math.cos(Math.atan2(v - st.ty, u - st.tx) * 5 + i) * (st.r * 0.28);
        if (d < st.r * 0.42) return { r: 255, g: 224, b: 62, a: 255, h: 0.88, rough: 0.70 };
        if (d < petalRad) {
          const s = 0.84 + (1 - d / petalRad) * 0.26;
          return { r: petalRgb[0] * s, g: petalRgb[1] * s, b: petalRgb[2] * s, a: 255, h: 0.82, rough: 0.74 };
        }
      }
      for (let i = 0; i < stems.length; i++) {
        const st = stems[i];
        if (v > st.ty + st.r * 0.5) {
          const sx = st.tx + (st.bx - st.tx) * ((v - st.ty) / Math.max(0.01, 1.0 - st.ty));
          if (Math.abs(u - sx) < 0.032) return { r: 54, g: 138, b: 48, a: 255, h: 0.52, rough: 0.85 };
        }
      }
      if (v > 0.58) {
        const hF = (1.0 - v) / 0.42;
        if (Math.abs(u - (0.46 - hF * 0.24)) < 0.042 * (1 - hF * 0.6) ||
            Math.abs(u - (0.54 + hF * 0.24)) < 0.042 * (1 - hF * 0.6)) {
          return { r: 62, g: 152, b: 54, a: 255, h: 0.56, rough: 0.86 };
        }
      }
      return { r: 0, g: 0, b: 0, a: 0 };
    });
  };
  drawFlower(TILE.FLOWER_RED, 61, [236, 46, 52]);
  drawFlower(TILE.FLOWER_YELLOW, 62, [254, 214, 42]);
  drawFlower(TILE.FLOWER_BLUE, 63, [64, 182, 252]);

  atlas.drawTile(TILE.CLAY, 64, (u, v) => {
    const n = tileFbm(u, v, 6, 3, 283);
    const s = 0.88 + n * 0.24;
    return { r: 158 * s, g: 166 * s, b: 178 * s, h: 0.45 + n * 0.25, rough: 0.82 };
  });

  const makeWool = (tile, seed, col) => {
    atlas.drawTile(tile, seed, (u, v) => {
      const weave = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16) * 0.5 + 0.5;
      const n = tileFbm(u, v, 8, 3, seed);
      const s = 0.84 + weave * 0.14 + n * 0.16;
      return { r: col[0] * s, g: col[1] * s, b: col[2] * s, h: 0.35 + weave * 0.45, rough: 0.96 };
    });
  };
  makeWool(TILE.WOOL_WHITE, 65, [236, 236, 240]);
  makeWool(TILE.WOOL_RED, 66, [188, 46, 44]);
  makeWool(TILE.WOOL_BLUE, 67, [52, 88, 186]);
}
