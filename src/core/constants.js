// World & chunk constants
export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 128;
export const WATER_LEVEL = 42;

// Atlas layout: 16x16 grid of 16x16 pixel tiles = 256x256 (crisp pixel art)
export const ATLAS_GRID = 16;
export const TILE_SIZE = 16;

// Block IDs
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  BEDROCK: 5,
  SAND: 6,
  GRAVEL: 7,
  WATER: 8,
  OAK_LOG: 9,
  OAK_LEAVES: 10,
  OAK_PLANKS: 11,
  BIRCH_LOG: 12,
  BIRCH_LEAVES: 13,
  SPRUCE_LOG: 14,
  SPRUCE_LEAVES: 15,
  GLASS: 16,
  SANDSTONE: 17,
  COAL_ORE: 18,
  IRON_ORE: 19,
  GOLD_ORE: 20,
  DIAMOND_ORE: 21,
  REDSTONE_ORE: 22,
  EMERALD_ORE: 23,
  BRICKS: 24,
  STONE_BRICKS: 25,
  SNOW_BLOCK: 26,
  SNOW_GRASS: 27,
  ICE: 28,
  CACTUS: 29,
  CRAFTING_TABLE: 30,
  FURNACE: 31,
  FURNACE_LIT: 32,
  CHEST: 33,
  TNT: 34,
  GLOWSTONE: 35,
  TORCH: 36,
  LAVA: 37,
  OBSIDIAN: 38,
  GOLD_BLOCK: 39,
  IRON_BLOCK: 40,
  DIAMOND_BLOCK: 41,
  EMERALD_BLOCK: 42,
  BOOKSHELF: 43,
  PUMPKIN: 44,
  JACK_O_LANTERN: 45,
  TALL_GRASS: 46,
  FLOWER_RED: 47,
  FLOWER_YELLOW: 48,
  FLOWER_BLUE: 49,
  MOSSY_COBBLE: 50,
  CLAY: 51,
  WOOL_WHITE: 52,
  WOOL_RED: 53,
  WOOL_BLUE: 54,
  // Campus & architectural blocks (strictly appended after existing IDs)
  ASPHALT: 55,
  ASPHALT_LINE: 56,
  SIDEWALK: 57,
  CONCRETE_LIGHT: 58,
  CONCRETE_DARK: 59,
  RED_TRACK: 60,
  TURF_GREEN: 61,
  TENNIS_BLUE: 62,
  ROOF_TILE_BLUE: 63,
  ROOF_TILE_RED: 64,
  TERRACOTTA_WALL: 65,
  BEIGE_BRICK: 66,
  GLASS_CURTAIN: 67,
  LAMP_POST: 68,
};

// Non-block item IDs (>= 200)
export const ITEM = {
  STICK: 200,
  COAL: 201,
  IRON_INGOT: 202,
  GOLD_INGOT: 203,
  DIAMOND: 204,
  EMERALD: 205,
  REDSTONE: 206,
  RAW_PORK: 207,
  COOKED_PORK: 208,
  APPLE: 209,
  WOOD_PICKAXE: 210,
  WOOD_AXE: 211,
  WOOD_SHOVEL: 212,
  WOOD_SWORD: 213,
  STONE_PICKAXE: 214,
  STONE_AXE: 215,
  STONE_SHOVEL: 216,
  STONE_SWORD: 217,
  IRON_PICKAXE: 218,
  IRON_AXE: 219,
  IRON_SHOVEL: 220,
  IRON_SWORD: 221,
  DIAMOND_PICKAXE: 222,
  DIAMOND_AXE: 223,
  DIAMOND_SHOVEL: 224,
  DIAMOND_SWORD: 225,
  FLINT_AND_STEEL: 226,
  WATER_BUCKET: 227,
  LAVA_BUCKET: 228,
};

// Tile indices inside the 16x16 texture atlas
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  BEDROCK: 5,
  SAND: 6,
  GRAVEL: 7,
  WATER: 8,
  OAK_LOG_SIDE: 9,
  OAK_LOG_TOP: 10,
  OAK_LEAVES: 11,
  OAK_PLANKS: 12,
  BIRCH_LOG_SIDE: 13,
  BIRCH_LOG_TOP: 14,
  BIRCH_LEAVES: 15,
  SPRUCE_LOG_SIDE: 16,
  SPRUCE_LOG_TOP: 17,
  SPRUCE_LEAVES: 18,
  GLASS: 19,
  SANDSTONE_SIDE: 20,
  SANDSTONE_TOP: 21,
  COAL_ORE: 22,
  IRON_ORE: 23,
  GOLD_ORE: 24,
  DIAMOND_ORE: 25,
  REDSTONE_ORE: 26,
  EMERALD_ORE: 27,
  BRICKS: 28,
  STONE_BRICKS: 29,
  SNOW: 30,
  SNOW_GRASS_SIDE: 31,
  ICE: 32,
  CACTUS_SIDE: 33,
  CACTUS_TOP: 34,
  CRAFTING_TOP: 35,
  CRAFTING_SIDE: 36,
  FURNACE_FRONT: 37,
  FURNACE_LIT: 38,
  FURNACE_SIDE: 39,
  FURNACE_TOP: 40,
  CHEST_FRONT: 41,
  CHEST_SIDE: 42,
  CHEST_TOP: 43,
  TNT_SIDE: 44,
  TNT_TOP: 45,
  GLOWSTONE: 46,
  TORCH: 47,
  LAVA: 48,
  OBSIDIAN: 49,
  GOLD_BLOCK: 50,
  IRON_BLOCK: 51,
  DIAMOND_BLOCK: 52,
  EMERALD_BLOCK: 53,
  BOOKSHELF: 54,
  PUMPKIN_SIDE: 55,
  PUMPKIN_TOP: 56,
  PUMPKIN_FACE: 57,
  JACK_O_LANTERN: 58,
  TALL_GRASS: 59,
  FLOWER_RED: 60,
  FLOWER_YELLOW: 61,
  FLOWER_BLUE: 62,
  MOSSY_COBBLE: 63,
  CLAY: 64,
  WOOL_WHITE: 65,
  WOOL_RED: 66,
  WOOL_BLUE: 67,
  OAK_FROND: 68,
  BIRCH_FROND: 69,
  SPRUCE_FROND: 70,
  ASPHALT: 71,
  ASPHALT_LINE: 72,
  SIDEWALK: 73,
  CONCRETE_LIGHT: 74,
  CONCRETE_DARK: 75,
  RED_TRACK: 76,
  TURF_GREEN: 77,
  TENNIS_BLUE: 78,
  ROOF_TILE_BLUE: 79,
  ROOF_TILE_RED: 80,
  TERRACOTTA_WALL: 81,
  BEIGE_BRICK: 82,
  GLASS_CURTAIN: 83,
  LAMP_POST: 84,
};

// Block registry with rich metadata
// renderType: 'solid' | 'cutout' | 'cross' | 'torch' | 'water' | 'glass'
// materialType: 'dirt' | 'stone' | 'wood' | 'sand' | 'leaves' | 'glass' | 'metal' | 'snow' | 'water'
export const BLOCK_DEFS = {
  [BLOCK.AIR]: { name: '空气', solid: false, transparent: true, renderType: 'none', hardness: 0 },
  [BLOCK.GRASS]: {
    name: '草方块', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.GRASS_TOP, bottom: TILE.DIRT, side: TILE.GRASS_SIDE },
    tintTop: true, hardness: 0.65, tool: 'shovel', drop: BLOCK.DIRT, sound: 'grass',
  },
  [BLOCK.DIRT]: {
    name: '泥土', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.DIRT }, hardness: 0.55, tool: 'shovel', sound: 'grass',
  },
  [BLOCK.STONE]: {
    name: '石头', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.STONE }, hardness: 1.6, tool: 'pickaxe', drop: BLOCK.COBBLESTONE, sound: 'stone',
  },
  [BLOCK.COBBLESTONE]: {
    name: '圆石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.COBBLESTONE }, hardness: 2.0, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.BEDROCK]: {
    name: '基岩', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.BEDROCK }, hardness: Infinity, sound: 'stone',
  },
  [BLOCK.SAND]: {
    name: '沙子', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.SAND }, hardness: 0.5, tool: 'shovel', sound: 'sand',
  },
  [BLOCK.GRAVEL]: {
    name: '沙砾', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.GRAVEL }, hardness: 0.6, tool: 'shovel', sound: 'sand',
  },
  [BLOCK.WATER]: {
    name: '水', solid: false, transparent: true, liquid: true, renderType: 'water',
    tiles: { all: TILE.WATER }, hardness: Infinity, sound: 'water',
  },
  [BLOCK.OAK_LOG]: {
    name: '橡木原木', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.OAK_LOG_TOP, bottom: TILE.OAK_LOG_TOP, side: TILE.OAK_LOG_SIDE },
    hardness: 1.5, tool: 'axe', sound: 'wood',
  },
  [BLOCK.OAK_LEAVES]: {
    name: '橡树树叶', solid: true, transparent: true, renderType: 'cutout', wind: true,
    tiles: { all: TILE.OAK_LEAVES }, tintAll: true, hardness: 0.25, sound: 'grass',
  },
  [BLOCK.OAK_PLANKS]: {
    name: '橡木木板', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.OAK_PLANKS }, hardness: 1.4, tool: 'axe', sound: 'wood',
  },
  [BLOCK.BIRCH_LOG]: {
    name: '白桦原木', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.BIRCH_LOG_TOP, bottom: TILE.BIRCH_LOG_TOP, side: TILE.BIRCH_LOG_SIDE },
    hardness: 1.5, tool: 'axe', sound: 'wood',
  },
  [BLOCK.BIRCH_LEAVES]: {
    name: '白桦树叶', solid: true, transparent: true, renderType: 'cutout', wind: true,
    tiles: { all: TILE.BIRCH_LEAVES }, tintAll: true, hardness: 0.25, sound: 'grass',
  },
  [BLOCK.SPRUCE_LOG]: {
    name: '云杉原木', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.SPRUCE_LOG_TOP, bottom: TILE.SPRUCE_LOG_TOP, side: TILE.SPRUCE_LOG_SIDE },
    hardness: 1.5, tool: 'axe', sound: 'wood',
  },
  [BLOCK.SPRUCE_LEAVES]: {
    name: '云杉树叶', solid: true, transparent: true, renderType: 'cutout', wind: true,
    tiles: { all: TILE.SPRUCE_LEAVES }, hardness: 0.25, sound: 'grass',
  },
  [BLOCK.GLASS]: {
    name: '玻璃', solid: true, transparent: true, renderType: 'glass',
    tiles: { all: TILE.GLASS }, hardness: 0.35, sound: 'glass', reflective: true,
  },
  [BLOCK.SANDSTONE]: {
    name: '砂岩', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.SANDSTONE_TOP, bottom: TILE.SANDSTONE_TOP, side: TILE.SANDSTONE_SIDE },
    hardness: 1.2, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.COAL_ORE]: {
    name: '煤矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.COAL_ORE }, hardness: 2.2, tool: 'pickaxe', drop: ITEM.COAL, sound: 'stone',
  },
  [BLOCK.IRON_ORE]: {
    name: '铁矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.IRON_ORE }, hardness: 2.6, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.GOLD_ORE]: {
    name: '金矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.GOLD_ORE }, hardness: 2.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.DIAMOND_ORE]: {
    name: '钻石矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.DIAMOND_ORE }, hardness: 3.2, tool: 'pickaxe', drop: ITEM.DIAMOND, sound: 'stone',
  },
  [BLOCK.REDSTONE_ORE]: {
    name: '红石矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.REDSTONE_ORE }, hardness: 2.6, tool: 'pickaxe', drop: ITEM.REDSTONE, light: 5, sound: 'stone',
  },
  [BLOCK.EMERALD_ORE]: {
    name: '绿宝石矿石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.EMERALD_ORE }, hardness: 3.0, tool: 'pickaxe', drop: ITEM.EMERALD, sound: 'stone',
  },
  [BLOCK.BRICKS]: {
    name: '红砖块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.BRICKS }, hardness: 2.0, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.STONE_BRICKS]: {
    name: '石砖', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.STONE_BRICKS }, hardness: 1.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.SNOW_BLOCK]: {
    name: '雪块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.SNOW }, hardness: 0.35, tool: 'shovel', sound: 'snow',
  },
  [BLOCK.SNOW_GRASS]: {
    name: '雪地草方块', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.SNOW, bottom: TILE.DIRT, side: TILE.SNOW_GRASS_SIDE },
    hardness: 0.65, tool: 'shovel', drop: BLOCK.DIRT, sound: 'snow',
  },
  [BLOCK.ICE]: {
    name: '冰块', solid: true, transparent: true, renderType: 'glass',
    tiles: { all: TILE.ICE }, hardness: 0.5, tool: 'pickaxe', sound: 'glass', slippery: true, reflective: true,
  },
  [BLOCK.CACTUS]: {
    name: '仙人掌', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.CACTUS_TOP, bottom: TILE.CACTUS_TOP, side: TILE.CACTUS_SIDE },
    hardness: 0.4, sound: 'grass',
  },
  [BLOCK.CRAFTING_TABLE]: {
    name: '工作台', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.CRAFTING_TOP, bottom: TILE.OAK_PLANKS, side: TILE.CRAFTING_SIDE },
    hardness: 1.5, tool: 'axe', interact: 'crafting', sound: 'wood',
  },
  [BLOCK.FURNACE]: {
    name: '熔炉', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.FURNACE_TOP, bottom: TILE.FURNACE_TOP, front: TILE.FURNACE_FRONT, side: TILE.FURNACE_SIDE },
    hardness: 2.2, tool: 'pickaxe', interact: 'furnace', sound: 'stone',
  },
  [BLOCK.FURNACE_LIT]: {
    name: '燃烧的熔炉', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.FURNACE_TOP, bottom: TILE.FURNACE_TOP, front: TILE.FURNACE_LIT, side: TILE.FURNACE_SIDE },
    hardness: 2.2, tool: 'pickaxe', drop: BLOCK.FURNACE, light: 13, interact: 'furnace', sound: 'stone',
  },
  [BLOCK.CHEST]: {
    name: '箱子', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.CHEST_TOP, bottom: TILE.CHEST_TOP, front: TILE.CHEST_FRONT, side: TILE.CHEST_SIDE },
    hardness: 1.5, tool: 'axe', sound: 'wood',
  },
  [BLOCK.TNT]: {
    name: 'TNT 炸药', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.TNT_TOP, bottom: TILE.TNT_TOP, side: TILE.TNT_SIDE },
    hardness: 0.2, interact: 'tnt', sound: 'grass',
  },
  [BLOCK.GLOWSTONE]: {
    name: '荧石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.GLOWSTONE }, hardness: 0.45, light: 15, emissive: true, sound: 'glass',
  },
  [BLOCK.TORCH]: {
    name: '火把', solid: false, transparent: true, renderType: 'torch',
    tiles: { all: TILE.TORCH }, hardness: 0.05, light: 14, emissive: true, sound: 'wood',
  },
  [BLOCK.LAVA]: {
    name: '岩浆', solid: false, transparent: false, liquid: true, renderType: 'solid',
    tiles: { all: TILE.LAVA }, hardness: Infinity, light: 15, emissive: true, sound: 'water',
  },
  [BLOCK.OBSIDIAN]: {
    name: '黑曜石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.OBSIDIAN }, hardness: 6.0, tool: 'pickaxe', sound: 'stone', reflective: true,
  },
  [BLOCK.GOLD_BLOCK]: {
    name: '金块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.GOLD_BLOCK }, hardness: 2.5, tool: 'pickaxe', sound: 'stone', reflective: true,
  },
  [BLOCK.IRON_BLOCK]: {
    name: '铁块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.IRON_BLOCK }, hardness: 2.5, tool: 'pickaxe', sound: 'stone', reflective: true,
  },
  [BLOCK.DIAMOND_BLOCK]: {
    name: '钻石块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.DIAMOND_BLOCK }, hardness: 3.0, tool: 'pickaxe', sound: 'stone', reflective: true,
  },
  [BLOCK.EMERALD_BLOCK]: {
    name: '绿宝石块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.EMERALD_BLOCK }, hardness: 2.8, tool: 'pickaxe', sound: 'stone', reflective: true,
  },
  [BLOCK.BOOKSHELF]: {
    name: '书架', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.OAK_PLANKS, bottom: TILE.OAK_PLANKS, side: TILE.BOOKSHELF },
    hardness: 1.2, tool: 'axe', sound: 'wood',
  },
  [BLOCK.PUMPKIN]: {
    name: '南瓜', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.PUMPKIN_TOP, bottom: TILE.PUMPKIN_TOP, front: TILE.PUMPKIN_FACE, side: TILE.PUMPKIN_SIDE },
    hardness: 0.8, tool: 'axe', sound: 'wood',
  },
  [BLOCK.JACK_O_LANTERN]: {
    name: '南瓜灯', solid: true, transparent: false, renderType: 'solid',
    tiles: { top: TILE.PUMPKIN_TOP, bottom: TILE.PUMPKIN_TOP, front: TILE.JACK_O_LANTERN, side: TILE.PUMPKIN_SIDE },
    hardness: 0.8, tool: 'axe', light: 15, emissive: true, sound: 'wood',
  },
  [BLOCK.TALL_GRASS]: {
    name: '草丛', solid: false, transparent: true, renderType: 'cross', wind: true,
    tiles: { all: TILE.TALL_GRASS }, tintAll: true, hardness: 0.05, sound: 'grass',
  },
  [BLOCK.FLOWER_RED]: {
    name: '虞美人', solid: false, transparent: true, renderType: 'cross', wind: true,
    tiles: { all: TILE.FLOWER_RED }, hardness: 0.05, sound: 'grass',
  },
  [BLOCK.FLOWER_YELLOW]: {
    name: '蒲公英', solid: false, transparent: true, renderType: 'cross', wind: true,
    tiles: { all: TILE.FLOWER_YELLOW }, hardness: 0.05, sound: 'grass',
  },
  [BLOCK.FLOWER_BLUE]: {
    name: '兰花', solid: false, transparent: true, renderType: 'cross', wind: true,
    tiles: { all: TILE.FLOWER_BLUE }, hardness: 0.05, sound: 'grass',
  },
  [BLOCK.MOSSY_COBBLE]: {
    name: '苔石', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.MOSSY_COBBLE }, hardness: 2.0, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.CLAY]: {
    name: '粘土块', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.CLAY }, hardness: 0.6, tool: 'shovel', sound: 'sand',
  },
  [BLOCK.WOOL_WHITE]: {
    name: '白色羊毛', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.WOOL_WHITE }, hardness: 0.6, sound: 'grass',
  },
  [BLOCK.WOOL_RED]: {
    name: '红色羊毛', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.WOOL_RED }, hardness: 0.6, sound: 'grass',
  },
  [BLOCK.WOOL_BLUE]: {
    name: '蓝色羊毛', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.WOOL_BLUE }, hardness: 0.6, sound: 'grass',
  },
  [BLOCK.ASPHALT]: {
    name: '柏油路面', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.ASPHALT }, hardness: 1.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.ASPHALT_LINE]: {
    name: '道路标线', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.ASPHALT_LINE }, hardness: 1.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.SIDEWALK]: {
    name: '校园方砖', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.SIDEWALK }, hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.CONCRETE_LIGHT]: {
    name: '浅白混凝土', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.CONCRETE_LIGHT }, hardness: 1.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.CONCRETE_DARK]: {
    name: '深灰石材', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.CONCRETE_DARK }, hardness: 2.0, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.RED_TRACK]: {
    name: '塑胶红跑道', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.RED_TRACK }, hardness: 0.8, sound: 'grass',
  },
  [BLOCK.TURF_GREEN]: {
    name: '操场草坪', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.TURF_GREEN }, hardness: 0.65, tool: 'shovel', sound: 'grass',
  },
  [BLOCK.TENNIS_BLUE]: {
    name: '蓝色运动场', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.TENNIS_BLUE }, hardness: 0.9, sound: 'stone',
  },
  [BLOCK.ROOF_TILE_BLUE]: {
    name: '黛蓝琉璃瓦', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.ROOF_TILE_BLUE }, hardness: 1.6, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.ROOF_TILE_RED]: {
    name: '暗红坡屋顶瓦', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.ROOF_TILE_RED }, hardness: 1.6, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.TERRACOTTA_WALL]: {
    name: '紫褐花岗岩', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.TERRACOTTA_WALL }, hardness: 2.0, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.BEIGE_BRICK]: {
    name: '暖米瓷砖墙', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.BEIGE_BRICK }, hardness: 1.8, tool: 'pickaxe', sound: 'stone',
  },
  [BLOCK.GLASS_CURTAIN]: {
    name: '现代玻璃幕墙', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.GLASS_CURTAIN }, hardness: 1.2, tool: 'pickaxe', sound: 'glass', reflective: true,
  },
  [BLOCK.LAMP_POST]: {
    name: '校园路灯', solid: true, transparent: false, renderType: 'solid',
    tiles: { all: TILE.LAMP_POST }, hardness: 0.5, light: 15, emissive: true, sound: 'glass',
  },
};

export const ITEM_DEFS = {
  [ITEM.STICK]: { name: '木棍', maxStack: 64 },
  [ITEM.COAL]: { name: '煤炭', maxStack: 64, fuel: 80 },
  [ITEM.IRON_INGOT]: { name: '铁锭', maxStack: 64 },
  [ITEM.GOLD_INGOT]: { name: '金锭', maxStack: 64 },
  [ITEM.DIAMOND]: { name: '钻石', maxStack: 64 },
  [ITEM.EMERALD]: { name: '绿宝石', maxStack: 64 },
  [ITEM.REDSTONE]: { name: '红石粉', maxStack: 64 },
  [ITEM.RAW_PORK]: { name: '生猪排', maxStack: 64, food: 3 },
  [ITEM.COOKED_PORK]: { name: '熟猪排', maxStack: 64, food: 8 },
  [ITEM.APPLE]: { name: '苹果', maxStack: 64, food: 4 },
  [ITEM.WOOD_PICKAXE]: { name: '木镐', maxStack: 1, tool: 'pickaxe', speed: 2.5, damage: 2, durability: 60 },
  [ITEM.WOOD_AXE]: { name: '木斧', maxStack: 1, tool: 'axe', speed: 2.5, damage: 3, durability: 60 },
  [ITEM.WOOD_SHOVEL]: { name: '木锹', maxStack: 1, tool: 'shovel', speed: 2.5, damage: 2, durability: 60 },
  [ITEM.WOOD_SWORD]: { name: '木剑', maxStack: 1, tool: 'sword', speed: 1.5, damage: 5, durability: 60 },
  [ITEM.STONE_PICKAXE]: { name: '石镐', maxStack: 1, tool: 'pickaxe', speed: 4.5, damage: 3, durability: 132 },
  [ITEM.STONE_AXE]: { name: '石斧', maxStack: 1, tool: 'axe', speed: 4.5, damage: 4, durability: 132 },
  [ITEM.STONE_SHOVEL]: { name: '石锹', maxStack: 1, tool: 'shovel', speed: 4.5, damage: 3, durability: 132 },
  [ITEM.STONE_SWORD]: { name: '石剑', maxStack: 1, tool: 'sword', speed: 1.5, damage: 6, durability: 132 },
  [ITEM.IRON_PICKAXE]: { name: '铁镐', maxStack: 1, tool: 'pickaxe', speed: 7.0, damage: 4, durability: 250 },
  [ITEM.IRON_AXE]: { name: '铁斧', maxStack: 1, tool: 'axe', speed: 7.0, damage: 5, durability: 250 },
  [ITEM.IRON_SHOVEL]: { name: '铁锹', maxStack: 1, tool: 'shovel', speed: 7.0, damage: 4, durability: 250 },
  [ITEM.IRON_SWORD]: { name: '铁剑', maxStack: 1, tool: 'sword', speed: 1.5, damage: 7, durability: 250 },
  [ITEM.DIAMOND_PICKAXE]: { name: '钻石镐', maxStack: 1, tool: 'pickaxe', speed: 10.0, damage: 5, durability: 1561 },
  [ITEM.DIAMOND_AXE]: { name: '钻石斧', maxStack: 1, tool: 'axe', speed: 10.0, damage: 6, durability: 1561 },
  [ITEM.DIAMOND_SHOVEL]: { name: '钻石锹', maxStack: 1, tool: 'shovel', speed: 10.0, damage: 5, durability: 1561 },
  [ITEM.DIAMOND_SWORD]: { name: '钻石剑', maxStack: 1, tool: 'sword', speed: 1.5, damage: 9, durability: 1561 },
  [ITEM.FLINT_AND_STEEL]: { name: '打火石', maxStack: 1, durability: 64 },
  [ITEM.WATER_BUCKET]: { name: '水桶', maxStack: 1, placesBlock: BLOCK.WATER },
  [ITEM.LAVA_BUCKET]: { name: '岩浆桶', maxStack: 1, placesBlock: BLOCK.LAVA },
};

export function getItemInfo(id) {
  if (id >= 200) return ITEM_DEFS[id] || null;
  return BLOCK_DEFS[id] || null;
}

export function getItemMaxStack(id) {
  if (id >= 200) return ITEM_DEFS[id]?.maxStack ?? 64;
  return 64;
}

export function getBlockFaceTile(blockId, face) {
  const def = BLOCK_DEFS[blockId];
  if (!def || !def.tiles) return 0;
  if (def.tiles.all !== undefined) return def.tiles.all;
  if (face === 'top') return def.tiles.top ?? def.tiles.side ?? 0;
  if (face === 'bottom') return def.tiles.bottom ?? def.tiles.top ?? def.tiles.side ?? 0;
  if (face === 'front' && def.tiles.front !== undefined) return def.tiles.front;
  return def.tiles.side ?? 0;
}

export function isBlockSolid(id) {
  return !!BLOCK_DEFS[id]?.solid;
}

export function isBlockTransparent(id) {
  return id === 0 || !!BLOCK_DEFS[id]?.transparent;
}

export function getBlockLight(id) {
  return BLOCK_DEFS[id]?.light || 0;
}

// Crafting Recipes (pattern rows using legend, or shapeless ingredients)
export const CRAFTING_RECIPES = [
  { id: 'planks_oak', name: '橡木木板', shapeless: [BLOCK.OAK_LOG], result: { id: BLOCK.OAK_PLANKS, count: 4 } },
  { id: 'planks_birch', name: '白桦木板', shapeless: [BLOCK.BIRCH_LOG], result: { id: BLOCK.OAK_PLANKS, count: 4 } },
  { id: 'planks_spruce', name: '云杉木板', shapeless: [BLOCK.SPRUCE_LOG], result: { id: BLOCK.OAK_PLANKS, count: 4 } },
  {
    id: 'sticks', name: '木棍',
    pattern: ['P', 'P'], key: { P: BLOCK.OAK_PLANKS },
    result: { id: ITEM.STICK, count: 4 },
  },
  {
    id: 'crafting_table', name: '工作台',
    pattern: ['PP', 'PP'], key: { P: BLOCK.OAK_PLANKS },
    result: { id: BLOCK.CRAFTING_TABLE, count: 1 },
  },
  {
    id: 'torch', name: '火把',
    pattern: ['C', 'S'], key: { C: ITEM.COAL, S: ITEM.STICK },
    result: { id: BLOCK.TORCH, count: 4 },
  },
  {
    id: 'furnace', name: '熔炉',
    pattern: ['CCC', 'C C', 'CCC'], key: { C: BLOCK.COBBLESTONE },
    result: { id: BLOCK.FURNACE, count: 1 },
  },
  {
    id: 'chest', name: '箱子',
    pattern: ['PPP', 'P P', 'PPP'], key: { P: BLOCK.OAK_PLANKS },
    result: { id: BLOCK.CHEST, count: 1 },
  },
  {
    id: 'stone_bricks', name: '石砖',
    pattern: ['SS', 'SS'], key: { S: BLOCK.STONE },
    result: { id: BLOCK.STONE_BRICKS, count: 4 },
  },
  {
    id: 'sandstone', name: '砂岩',
    pattern: ['SS', 'SS'], key: { S: BLOCK.SAND },
    result: { id: BLOCK.SANDSTONE, count: 2 },
  },
  {
    id: 'bricks', name: '红砖块',
    pattern: ['CC', 'CC'], key: { C: BLOCK.CLAY },
    result: { id: BLOCK.BRICKS, count: 4 },
  },
  {
    id: 'jack_o_lantern', name: '南瓜灯',
    pattern: ['P', 'T'], key: { P: BLOCK.PUMPKIN, T: BLOCK.TORCH },
    result: { id: BLOCK.JACK_O_LANTERN, count: 1 },
  },
  {
    id: 'tnt', name: 'TNT 炸药',
    pattern: ['CSC', 'SCS', 'CSC'], key: { C: ITEM.COAL, S: BLOCK.SAND },
    result: { id: BLOCK.TNT, count: 2 },
  },
  {
    id: 'glowstone', name: '荧石',
    pattern: ['TT', 'TT'], key: { T: BLOCK.TORCH },
    result: { id: BLOCK.GLOWSTONE, count: 1 },
  },
  {
    id: 'iron_block', name: '铁块',
    pattern: ['III', 'III', 'III'], key: { I: ITEM.IRON_INGOT },
    result: { id: BLOCK.IRON_BLOCK, count: 1 },
  },
  {
    id: 'gold_block', name: '金块',
    pattern: ['GGG', 'GGG', 'GGG'], key: { G: ITEM.GOLD_INGOT },
    result: { id: BLOCK.GOLD_BLOCK, count: 1 },
  },
  {
    id: 'diamond_block', name: '钻石块',
    pattern: ['DDD', 'DDD', 'DDD'], key: { D: ITEM.DIAMOND },
    result: { id: BLOCK.DIAMOND_BLOCK, count: 1 },
  },
  // Wood tools
  { id: 'wood_pick', name: '木镐', pattern: ['PPP', ' S ', ' S '], key: { P: BLOCK.OAK_PLANKS, S: ITEM.STICK }, result: { id: ITEM.WOOD_PICKAXE, count: 1 } },
  { id: 'wood_axe', name: '木斧', pattern: ['PP', 'PS', ' S'], key: { P: BLOCK.OAK_PLANKS, S: ITEM.STICK }, result: { id: ITEM.WOOD_AXE, count: 1 } },
  { id: 'wood_shovel', name: '木锹', pattern: ['P', 'S', 'S'], key: { P: BLOCK.OAK_PLANKS, S: ITEM.STICK }, result: { id: ITEM.WOOD_SHOVEL, count: 1 } },
  { id: 'wood_sword', name: '木剑', pattern: ['P', 'P', 'S'], key: { P: BLOCK.OAK_PLANKS, S: ITEM.STICK }, result: { id: ITEM.WOOD_SWORD, count: 1 } },
  // Stone tools
  { id: 'stone_pick', name: '石镐', pattern: ['CCC', ' S ', ' S '], key: { C: BLOCK.COBBLESTONE, S: ITEM.STICK }, result: { id: ITEM.STONE_PICKAXE, count: 1 } },
  { id: 'stone_axe', name: '石斧', pattern: ['CC', 'CS', ' S'], key: { C: BLOCK.COBBLESTONE, S: ITEM.STICK }, result: { id: ITEM.STONE_AXE, count: 1 } },
  { id: 'stone_shovel', name: '石锹', pattern: ['C', 'S', 'S'], key: { C: BLOCK.COBBLESTONE, S: ITEM.STICK }, result: { id: ITEM.STONE_SHOVEL, count: 1 } },
  { id: 'stone_sword', name: '石剑', pattern: ['C', 'C', 'S'], key: { C: BLOCK.COBBLESTONE, S: ITEM.STICK }, result: { id: ITEM.STONE_SWORD, count: 1 } },
  // Iron tools
  { id: 'iron_pick', name: '铁镐', pattern: ['III', ' S ', ' S '], key: { I: ITEM.IRON_INGOT, S: ITEM.STICK }, result: { id: ITEM.IRON_PICKAXE, count: 1 } },
  { id: 'iron_axe', name: '铁斧', pattern: ['II', 'IS', ' S'], key: { I: ITEM.IRON_INGOT, S: ITEM.STICK }, result: { id: ITEM.IRON_AXE, count: 1 } },
  { id: 'iron_shovel', name: '铁锹', pattern: ['I', 'S', 'S'], key: { I: ITEM.IRON_INGOT, S: ITEM.STICK }, result: { id: ITEM.IRON_SHOVEL, count: 1 } },
  { id: 'iron_sword', name: '铁剑', pattern: ['I', 'I', 'S'], key: { I: ITEM.IRON_INGOT, S: ITEM.STICK }, result: { id: ITEM.IRON_SWORD, count: 1 } },
  // Diamond tools
  { id: 'diamond_pick', name: '钻石镐', pattern: ['DDD', ' S ', ' S '], key: { D: ITEM.DIAMOND, S: ITEM.STICK }, result: { id: ITEM.DIAMOND_PICKAXE, count: 1 } },
  { id: 'diamond_axe', name: '钻石斧', pattern: ['DD', 'DS', ' S'], key: { D: ITEM.DIAMOND, S: ITEM.STICK }, result: { id: ITEM.DIAMOND_AXE, count: 1 } },
  { id: 'diamond_shovel', name: '钻石锹', pattern: ['D', 'S', 'S'], key: { D: ITEM.DIAMOND, S: ITEM.STICK }, result: { id: ITEM.DIAMOND_SHOVEL, count: 1 } },
  { id: 'diamond_sword', name: '钻石剑', pattern: ['D', 'D', 'S'], key: { D: ITEM.DIAMOND, S: ITEM.STICK }, result: { id: ITEM.DIAMOND_SWORD, count: 1 } },
  { id: 'flint_steel', name: '打火石', shapeless: [ITEM.IRON_INGOT, BLOCK.GRAVEL], result: { id: ITEM.FLINT_AND_STEEL, count: 1 } },
];

export const SMELTING_RECIPES = {
  [BLOCK.IRON_ORE]: { id: ITEM.IRON_INGOT, count: 1 },
  [BLOCK.GOLD_ORE]: { id: ITEM.GOLD_INGOT, count: 1 },
  [BLOCK.SAND]: { id: BLOCK.GLASS, count: 1 },
  [BLOCK.COBBLESTONE]: { id: BLOCK.STONE, count: 1 },
  [ITEM.RAW_PORK]: { id: ITEM.COOKED_PORK, count: 1 },
  [BLOCK.OAK_LOG]: { id: ITEM.COAL, count: 1 },
  [BLOCK.BIRCH_LOG]: { id: ITEM.COAL, count: 1 },
  [BLOCK.SPRUCE_LOG]: { id: ITEM.COAL, count: 1 },
};

export const FUEL_VALUES = {
  [ITEM.COAL]: 80,
  [BLOCK.OAK_PLANKS]: 20,
  [BLOCK.OAK_LOG]: 25,
  [BLOCK.BIRCH_LOG]: 25,
  [BLOCK.SPRUCE_LOG]: 25,
  [ITEM.STICK]: 10,
};

export const CREATIVE_PALETTE = [
  BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.COBBLESTONE, BLOCK.STONE_BRICKS, BLOCK.MOSSY_COBBLE,
  BLOCK.OAK_LOG, BLOCK.OAK_PLANKS, BLOCK.OAK_LEAVES, BLOCK.BIRCH_LOG, BLOCK.SPRUCE_LOG,
  BLOCK.SAND, BLOCK.SANDSTONE, BLOCK.GRAVEL, BLOCK.CLAY, BLOCK.BRICKS,
  BLOCK.GLASS, BLOCK.ICE, BLOCK.SNOW_BLOCK, BLOCK.OBSIDIAN, BLOCK.BOOKSHELF,
  BLOCK.TORCH, BLOCK.GLOWSTONE, BLOCK.JACK_O_LANTERN, BLOCK.PUMPKIN, BLOCK.TNT,
  BLOCK.CRAFTING_TABLE, BLOCK.FURNACE, BLOCK.CHEST,
  BLOCK.GOLD_BLOCK, BLOCK.IRON_BLOCK, BLOCK.DIAMOND_BLOCK, BLOCK.EMERALD_BLOCK,
  BLOCK.COAL_ORE, BLOCK.IRON_ORE, BLOCK.GOLD_ORE, BLOCK.DIAMOND_ORE, BLOCK.REDSTONE_ORE, BLOCK.EMERALD_ORE,
  BLOCK.WOOL_WHITE, BLOCK.WOOL_RED, BLOCK.WOOL_BLUE,
  BLOCK.ASPHALT, BLOCK.ASPHALT_LINE, BLOCK.SIDEWALK, BLOCK.CONCRETE_LIGHT, BLOCK.CONCRETE_DARK,
  BLOCK.RED_TRACK, BLOCK.TURF_GREEN, BLOCK.TENNIS_BLUE, BLOCK.ROOF_TILE_BLUE, BLOCK.ROOF_TILE_RED,
  BLOCK.TERRACOTTA_WALL, BLOCK.BEIGE_BRICK, BLOCK.GLASS_CURTAIN, BLOCK.LAMP_POST,
  BLOCK.FLOWER_RED, BLOCK.FLOWER_YELLOW, BLOCK.FLOWER_BLUE, BLOCK.TALL_GRASS,
  ITEM.WATER_BUCKET, ITEM.LAVA_BUCKET, ITEM.FLINT_AND_STEEL,
  ITEM.DIAMOND_PICKAXE, ITEM.DIAMOND_AXE, ITEM.DIAMOND_SHOVEL, ITEM.DIAMOND_SWORD,
  ITEM.COOKED_PORK, ITEM.APPLE,
];

export const BIOMES = {
  PLAINS: { id: 0, name: '草原', grassTint: [0.49, 0.78, 0.31], leafTint: [0.36, 0.67, 0.24] },
  FOREST: { id: 1, name: '森林', grassTint: [0.40, 0.72, 0.29], leafTint: [0.29, 0.61, 0.21] },
  BIRCH_FOREST: { id: 2, name: '白桦林', grassTint: [0.51, 0.76, 0.34], leafTint: [0.43, 0.70, 0.28] },
  DESERT: { id: 3, name: '沙漠', grassTint: [0.76, 0.72, 0.35], leafTint: [0.64, 0.63, 0.25] },
  SNOW_TAIGA: { id: 4, name: '雪地针叶林', grassTint: [0.46, 0.67, 0.56], leafTint: [0.29, 0.48, 0.41] },
  MOUNTAINS: { id: 5, name: '高山峡谷', grassTint: [0.45, 0.69, 0.42], leafTint: [0.34, 0.56, 0.32] },
  OCEAN: { id: 6, name: '海洋与海滩', grassTint: [0.50, 0.76, 0.36], leafTint: [0.38, 0.67, 0.26] },
};

export const WORLD_MAPS = {
  bjtu_campus: {
    id: 'bjtu_campus',
    name: '北京交通大学（北京校区）',
    subtitle: '海淀主校区 + 东校区 + 周边街道 · 1:1 真实测绘',
    defaultGamemode: 'creative',
    defaultSeed: 'BJTU-Beijing-1896',
  },
  procedural: {
    id: 'procedural',
    name: '标准随机世界',
    subtitle: '无限生物群系 · 生存与创造',
    defaultGamemode: 'survival',
    defaultSeed: 'VoxelCraft2026',
  },
};
