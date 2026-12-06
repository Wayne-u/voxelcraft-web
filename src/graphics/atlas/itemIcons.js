import { ATLAS_GRID, ITEM, BLOCK_DEFS, getBlockFaceTile } from '../../core/constants.js';
import { clampByte } from './atlasNoise.js';

export function renderItemIconDataURL(atlas, id) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = id < 200;

  if (id >= 200) {
    drawItemSprite(ctx, id);
  } else {
    const def = BLOCK_DEFS[id];
    if (!def || def.renderType === 'none') return '';
    if (def.renderType === 'cross' || def.renderType === 'torch') {
      const tile = getBlockFaceTile(id, 'side');
      const S = atlas.tileSize;
      ctx.drawImage(atlas.albedoCanvas, (tile % ATLAS_GRID) * S, Math.floor(tile / ATLAS_GRID) * S, S, S, 6, 4, 36, 40);
    } else {
      drawIsometricBlockIcon(atlas, ctx, id, def);
    }
  }
  return canvas.toDataURL();
}

function drawIsometricBlockIcon(atlas, ctx, id, def) {
  const S = atlas.tileSize;
  const drawFace = (tileIdx, matrix, shade, tint) => {
    const tmp = document.createElement('canvas');
    tmp.width = 32;
    tmp.height = 32;
    const tctx = tmp.getContext('2d');
    tctx.drawImage(atlas.albedoCanvas, (tileIdx % ATLAS_GRID) * S, Math.floor(tileIdx / ATLAS_GRID) * S, S, S, 0, 0, 32, 32);
    const img = tctx.getImageData(0, 0, 32, 32);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = clampByte(img.data[i] * shade * tint[0]);
      img.data[i + 1] = clampByte(img.data[i + 1] * shade * tint[1]);
      img.data[i + 2] = clampByte(img.data[i + 2] * shade * tint[2]);
    }
    tctx.putImageData(img, 0, 0);
    ctx.save();
    ctx.setTransform(...matrix);
    ctx.drawImage(tmp, 0, 0, 32, 32, 0, 0, 16, 16);
    ctx.restore();
  };

  const topTint = def.tintTop || def.tintAll ? [0.55, 0.85, 0.36] : [1, 1, 1];
  const sideTint = def.tintAll ? [0.50, 0.80, 0.34] : [1, 1, 1];
  drawFace(getBlockFaceTile(id, 'top'), [1.05, 0.52, -1.05, 0.52, 24, 6], 1.05, topTint);
  drawFace(getBlockFaceTile(id, 'front'), [1.05, 0.52, 0, 1.15, 7.2, 14.4], 0.82, sideTint);
  drawFace(getBlockFaceTile(id, 'side'), [1.05, -0.52, 0, 1.15, 24, 22.8], 0.64, sideTint);
}

function drawItemSprite(ctx, id) {
  const px = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * 3, y * 3, w * 3, h * 3);
  };
  const drawTool = (headColor, hiColor, kind) => {
    for (let i = 0; i < 9; i++) px(3 + i, 12 - i, 1, 1, i % 2 === 0 ? '#7c532c' : '#9c6b3b');
    if (kind === 'pickaxe') {
      px(6, 2, 5, 2, headColor); px(10, 3, 2, 2, headColor); px(11, 5, 2, 3, headColor);
      px(7, 2, 3, 1, hiColor); px(12, 4, 1, 2, hiColor);
    } else if (kind === 'axe') {
      px(8, 2, 4, 2, headColor); px(9, 4, 4, 3, headColor); px(10, 7, 2, 2, headColor); px(9, 2, 2, 1, hiColor);
    } else if (kind === 'shovel') {
      px(9, 2, 4, 4, headColor); px(10, 2, 2, 1, hiColor); px(11, 3, 2, 2, hiColor);
    } else if (kind === 'sword') {
      px(5, 8, 2, 2, '#6b4522'); px(6, 9, 2, 2, '#6b4522');
      for (let i = 0; i < 8; i++) { px(6 + i, 8 - i, 2, 2, headColor); px(6 + i, 7 - i, 1, 1, hiColor); }
    }
  };
  const tiers = {
    WOOD: ['#b3894c', '#d4aa6a'], STONE: ['#9499a0', '#c0c5cc'],
    IRON: ['#dce2ea', '#ffffff'], DIAMOND: ['#46e6eb', '#b8ffff'],
  };
  switch (id) {
    case ITEM.STICK: for (let i = 0; i < 10; i++) px(3 + i, 12 - i, 2, 1, i % 2 ? '#8f6234' : '#6d4722'); break;
    case ITEM.COAL: px(5, 4, 6, 8, '#282a2e'); px(4, 5, 8, 6, '#1f2124'); px(6, 5, 2, 2, '#4a4e57'); break;
    case ITEM.IRON_INGOT: px(3, 6, 10, 5, '#b8c0ca'); px(4, 5, 8, 4, '#e4eaf2'); px(5, 6, 5, 1, '#ffffff'); break;
    case ITEM.GOLD_INGOT: px(3, 6, 10, 5, '#d99e1a'); px(4, 5, 8, 4, '#ffe152'); px(5, 6, 5, 1, '#fff6b0'); break;
    case ITEM.DIAMOND: px(6, 3, 4, 10, '#36d6e0'); px(4, 5, 8, 6, '#5cf2f8'); px(6, 5, 3, 3, '#d4ffff'); break;
    case ITEM.EMERALD: px(5, 3, 6, 10, '#1eb854'); px(4, 5, 8, 6, '#3ef07a'); px(6, 5, 2, 3, '#b8ffd0'); break;
    case ITEM.REDSTONE: px(5, 6, 6, 5, '#c71e1e'); px(6, 5, 4, 6, '#ff3838'); px(7, 6, 2, 2, '#ff9999'); break;
    case ITEM.RAW_PORK: px(3, 5, 10, 6, '#e88b8b'); px(5, 6, 6, 4, '#f5b8b8'); px(4, 7, 3, 2, '#d46262'); break;
    case ITEM.COOKED_PORK: px(3, 5, 10, 6, '#a86432'); px(5, 6, 6, 4, '#cc8448'); px(6, 7, 4, 2, '#e3a668'); break;
    case ITEM.APPLE: px(7, 2, 2, 3, '#6b4226'); px(4, 5, 8, 7, '#d92626'); px(5, 4, 6, 9, '#ef3636'); px(5, 6, 2, 2, '#ff8e8e'); break;
    case ITEM.FLINT_AND_STEEL: px(4, 5, 5, 6, '#cfd6df'); px(5, 6, 3, 4, '#20242c'); px(9, 7, 3, 4, '#444852'); px(8, 4, 2, 2, '#ffb838'); break;
    case ITEM.WATER_BUCKET: px(4, 4, 8, 9, '#aeb6c2'); px(5, 5, 6, 7, '#cfd8e3'); px(5, 5, 6, 3, '#2d92f2'); px(6, 5, 3, 1, '#8fd0ff'); break;
    case ITEM.LAVA_BUCKET: px(4, 4, 8, 9, '#aeb6c2'); px(5, 5, 6, 7, '#cfd8e3'); px(5, 5, 6, 3, '#ff6214'); px(6, 5, 3, 1, '#ffdd55'); break;
    case ITEM.WOOD_PICKAXE: drawTool(...tiers.WOOD, 'pickaxe'); break;
    case ITEM.WOOD_AXE: drawTool(...tiers.WOOD, 'axe'); break;
    case ITEM.WOOD_SHOVEL: drawTool(...tiers.WOOD, 'shovel'); break;
    case ITEM.WOOD_SWORD: drawTool(...tiers.WOOD, 'sword'); break;
    case ITEM.STONE_PICKAXE: drawTool(...tiers.STONE, 'pickaxe'); break;
    case ITEM.STONE_AXE: drawTool(...tiers.STONE, 'axe'); break;
    case ITEM.STONE_SHOVEL: drawTool(...tiers.STONE, 'shovel'); break;
    case ITEM.STONE_SWORD: drawTool(...tiers.STONE, 'sword'); break;
    case ITEM.IRON_PICKAXE: drawTool(...tiers.IRON, 'pickaxe'); break;
    case ITEM.IRON_AXE: drawTool(...tiers.IRON, 'axe'); break;
    case ITEM.IRON_SHOVEL: drawTool(...tiers.IRON, 'shovel'); break;
    case ITEM.IRON_SWORD: drawTool(...tiers.IRON, 'sword'); break;
    case ITEM.DIAMOND_PICKAXE: drawTool(...tiers.DIAMOND, 'pickaxe'); break;
    case ITEM.DIAMOND_AXE: drawTool(...tiers.DIAMOND, 'axe'); break;
    case ITEM.DIAMOND_SHOVEL: drawTool(...tiers.DIAMOND, 'shovel'); break;
    case ITEM.DIAMOND_SWORD: drawTool(...tiers.DIAMOND, 'sword'); break;
    default: px(4, 4, 8, 8, '#cccccc');
  }
}
