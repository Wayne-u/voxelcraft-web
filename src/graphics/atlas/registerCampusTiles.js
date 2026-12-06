import { TILE } from '../../core/constants.js';
import { hashTile, tileNoise, tileFbm } from './atlasNoise.js';

// Campus & Architectural HD PBR Tiles (Asphalt, Sidewalks, Concrete, Sports Courts, Roofs, Curtain Wall, Streetlamps)
export function registerCampusTiles(atlas) {
  atlas.drawTile(TILE.ASPHALT, 71, (u, v) => {
    const coarse = tileFbm(u, v, 10, 3, 711);
    const speck = tileNoise(u, v, 32, 712);
    const base = 54 + coarse * 18 + (speck > 0.72 ? 12 : -4);
    return { r: base, g: base + 2, b: base + 5, h: 0.38 + coarse * 0.22 + speck * 0.12, rough: 0.86, wet: 0.96 };
  });

  atlas.drawTile(TILE.ASPHALT_LINE, 72, (u, v) => {
    const coarse = tileFbm(u, v, 10, 3, 721);
    const speck = tileNoise(u, v, 32, 722);
    if (u > 0.36 && u < 0.64 && v > 0.08 && v < 0.92) {
      const wear = 0.92 + coarse * 0.08;
      return { r: 240 * wear, g: 242 * wear, b: 238 * wear, h: 0.56 + speck * 0.06, rough: 0.72, wet: 0.92 };
    }
    const base = 54 + coarse * 18 + (speck > 0.72 ? 12 : -4);
    return { r: base, g: base + 2, b: base + 5, h: 0.38 + coarse * 0.22 + speck * 0.12, rough: 0.86, wet: 0.96 };
  });

  atlas.drawTile(TILE.SIDEWALK, 73, (u, v) => {
    const gx = (u * 4) % 1, gy = (v * 4) % 1;
    if (gx < 0.06 || gx > 0.94 || gy < 0.06 || gy > 0.94) return { r: 126, g: 124, b: 120, h: 0.22, rough: 0.94 };
    const tileId = hashTile(Math.floor(u * 4), Math.floor(v * 4), 4, 731);
    const grain = tileFbm(u, v, 12, 2, 732);
    const tone = 180 + (tileId - 0.5) * 16 + grain * 14;
    return { r: tone + 5, g: tone + 1, b: tone - 5, h: 0.58 + grain * 0.12, rough: 0.82, wet: 0.90 };
  });

  atlas.drawTile(TILE.CONCRETE_LIGHT, 74, (u, v) => {
    const n = tileFbm(u, v, 6, 3, 741);
    const panel = Math.abs((v * 2) % 1 - 0.5) > 0.475 || Math.abs((u * 2) % 1 - 0.5) > 0.485;
    const base = panel ? 204 : 224 + n * 16;
    return { r: base + 4, g: base + 1, b: base - 5, h: panel ? 0.34 : 0.54 + n * 0.08, rough: 0.76, wet: 0.84 };
  });

  atlas.drawTile(TILE.CONCRETE_DARK, 75, (u, v) => {
    const n = tileFbm(u, v, 8, 3, 751);
    const fine = tileNoise(u, v, 24, 752);
    const seam = u < 0.03 || v < 0.03;
    const base = seam ? 64 : 88 + n * 22 + fine * 8;
    return { r: base, g: base + 3, b: base + 7, h: seam ? 0.25 : 0.52 + n * 0.14, rough: 0.78, wet: 0.90 };
  });

  atlas.drawTile(TILE.RED_TRACK, 76, (u, v) => {
    const n = tileFbm(u, v, 14, 3, 761);
    const speck = tileNoise(u, v, 36, 762);
    const s = 0.88 + n * 0.18 + (speck - 0.5) * 0.10;
    return { r: 178 * s, g: 64 * s, b: 54 * s, h: 0.44 + speck * 0.18, rough: 0.92, wet: 0.85 };
  });

  atlas.drawTile(TILE.TURF_GREEN, 77, (u, v) => {
    const n = tileFbm(u, v, 10, 3, 771);
    const blade = tileNoise(u, v, 32, 772);
    const s = (0.86 + n * 0.18 + blade * 0.08) * (Math.floor(u * 2) % 2 === 0 ? 1.04 : 0.96);
    return { r: 58 * s, g: 152 * s, b: 68 * s, h: 0.46 + blade * 0.22, rough: 0.93, wet: 0.82 };
  });

  atlas.drawTile(TILE.TENNIS_BLUE, 78, (u, v) => {
    const n = tileFbm(u, v, 12, 2, 781);
    const speck = tileNoise(u, v, 28, 782);
    const s = 0.90 + n * 0.14 + speck * 0.06;
    return { r: 46 * s, g: 108 * s, b: 174 * s, h: 0.46 + speck * 0.10, rough: 0.82, wet: 0.90 };
  });

  atlas.drawTile(TILE.ROOF_TILE_BLUE, 79, (u, v) => {
    const rib = Math.sin(u * Math.PI * 12) * 0.5 + 0.5;
    const row = (v * 4) % 1;
    const s = (0.78 + rib * 0.28 + tileFbm(u, v, 8, 2, 791) * 0.08) * (row < 0.12 ? 0.72 : 1.0);
    return { r: 52 * s, g: 76 * s, b: 108 * s, h: 0.28 + rib * 0.56 - (row < 0.12 ? 0.2 : 0), rough: 0.52, metal: 0.08, wet: 0.95 };
  });

  atlas.drawTile(TILE.ROOF_TILE_RED, 80, (u, v) => {
    const rib = Math.sin(u * Math.PI * 12) * 0.5 + 0.5;
    const row = (v * 4) % 1;
    const s = (0.78 + rib * 0.26 + tileFbm(u, v, 8, 2, 801) * 0.10) * (row < 0.12 ? 0.74 : 1.0);
    return { r: 152 * s, g: 58 * s, b: 46 * s, h: 0.30 + rib * 0.54 - (row < 0.12 ? 0.18 : 0), rough: 0.68, wet: 0.92 };
  });

  atlas.drawTile(TILE.TERRACOTTA_WALL, 81, (u, v) => {
    const row = Math.floor(v * 4);
    const bx = (u * 2 + (row % 2) * 0.5) % 1;
    const by = (v * 4) % 1;
    if (bx < 0.05 || by < 0.08) return { r: 86, g: 64, b: 64, h: 0.22, rough: 0.92 };
    const n = tileFbm(u, v, 10, 3, 811);
    const tone = 0.86 + n * 0.24;
    return { r: 122 * tone, g: 66 * tone, b: 74 * tone, h: 0.58 + n * 0.14, rough: 0.66, wet: 0.90 };
  });

  atlas.drawTile(TILE.BEIGE_BRICK, 82, (u, v) => {
    const row = Math.floor(v * 6);
    const off = (row % 2) * 0.5;
    const bx = (u * 3 + off) % 1, by = (v * 6) % 1;
    if (bx < 0.06 || by < 0.10) return { r: 178, g: 168, b: 150, h: 0.24, rough: 0.90 };
    const bid = hashTile(Math.floor(u * 3 + off), row, 6, 821);
    const n = tileFbm(u, v, 10, 2, 822);
    const s = 0.88 + (bid - 0.5) * 0.12 + n * 0.12;
    return { r: 214 * s, g: 188 * s, b: 148 * s, h: 0.56 + n * 0.10, rough: 0.72, wet: 0.86 };
  });

  atlas.drawTile(TILE.GLASS_CURTAIN, 83, (u, v) => {
    if (u < 0.065 || u > 0.935 || v < 0.07 || v > 0.93 || Math.abs(u - 0.5) < 0.03) {
      return { r: 142, g: 150, b: 160, h: 0.72, rough: 0.34, metal: 0.65, wet: 0.92 };
    }
    const grad = 0.82 + (1.0 - v) * 0.30;
    const sheen = Math.max(0, 1.0 - Math.abs((u - v * 0.7) - 0.22) * 5.0) * 32;
    return { r: 68 * grad + sheen, g: 112 * grad + sheen * 1.05, b: 148 * grad + sheen * 1.1, h: 0.42, rough: 0.14, metal: 0.38, wet: 0.98 };
  });

  atlas.drawTile(TILE.LAMP_POST, 84, (u, v) => {
    if (u < 0.10 || u > 0.90 || v < 0.10 || v > 0.90) return { r: 44, g: 48, b: 54, h: 0.76, rough: 0.42, metal: 0.72 };
    const glow = Math.max(0.75, 1.18 - Math.hypot(u - 0.5, v - 0.5) * 0.65);
    return { r: 255 * glow, g: 240 * glow, b: 196 * glow, h: 0.52, rough: 0.25, emit: 1.0 };
  });
}
