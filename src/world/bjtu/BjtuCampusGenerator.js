// High-performance deterministic voxel generator for Beijing Jiaotong University (Beijing Campus)
// Upgraded with dedicated architectural builders for Siyuan ("一鸟两翼" + 25m steel lattice spire),
// South Gate (ribbed barrel-vault railway tunnel + guardhouses + flanking walls), Library (west terrace,
// colonnade & glazed skylight atrium), Tianyou/Science Halls (pediment & portico), Yifu/9th Bldg
// (corner stairwell towers & sunshade ledges), Sports Arenas (steel arch ribs), and 3D balcony Dorms.
import { CHUNK_SIZE, CHUNK_HEIGHT, WATER_LEVEL, BLOCK, BIOMES } from '../../core/constants.js';
import { hash2D } from '../../core/noise.js';
import { blockIndex } from '../World.js';
import {
  GROUND_Y,
  CAMPUS_BOUNDS,
  RECT_ROADS,
  SEGMENT_ROADS,
  LAKES,
  EAST_CORRIDOR,
  SPORTS_FIELDS,
  PARKS,
  MONUMENTS,
  BUILDINGS,
  BJTU_LANDMARKS,
} from './bjtuData.js';

function aabbOverlap(ax0, az0, ax1, az1, bx0, bz0, bx1, bz1) {
  return ax0 <= bx1 && ax1 >= bx0 && az0 <= bz1 && az1 >= bz0;
}

function pointToSegmentDistSq(px, pz, x0, z0, x1, z1) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    const ex = px - x0, ez = pz - z0;
    return { distSq: ex * ex + ez * ez, t: 0, along: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / lenSq));
  const cx = x0 + t * dx;
  const cz = z0 + t * dz;
  const ex = px - cx;
  const ez = pz - cz;
  return { distSq: ex * ex + ez * ez, t, along: t * Math.sqrt(lenSq) };
}

function getBuildingHeight(b) {
  if (b.style === 'south_gate') return 17;
  if (b.style === 'gate_arch') return 9;
  const baseH = b.floors * b.floorH;
  if (b.roof === 'siyuan_spire') return baseH + 24;
  if (b.roof === 'pitched_red') return baseH + 6;
  if (b.roof === 'vault') return baseH + 6;
  if (b.style === 'library_campus') return baseH + 5;
  if (b.style === 'modern_academic') return baseH + 3;
  return baseH + 2;
}

function getBuildingPalette(b) {
  switch (b.style) {
    case 'south_gate':
      return { wall: BLOCK.TERRACOTTA_WALL, trim: BLOCK.CONCRETE_DARK, roof: BLOCK.TERRACOTTA_WALL, glass: BLOCK.GLASS };
    case 'gate_arch':
      return { wall: BLOCK.TERRACOTTA_WALL, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS };
    case 'siyuan_main':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.CONCRETE_DARK, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    case 'siyuan_wing':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.STONE_BRICKS, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    case 'red_brick_classic':
      return { wall: BLOCK.BRICKS, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.ROOF_TILE_RED, glass: BLOCK.GLASS };
    case 'red_brick_hall':
      return { wall: BLOCK.BRICKS, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.ROOF_TILE_RED, glass: BLOCK.GLASS };
    case 'library_campus':
      return { wall: BLOCK.BRICKS, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    case 'modern_academic':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.BEIGE_BRICK, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    case 'gym_stadium':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.CONCRETE_DARK, roof: BLOCK.CONCRETE_LIGHT, glass: BLOCK.GLASS_CURTAIN };
    case 'dorm_midrise':
      return { wall: BLOCK.BEIGE_BRICK, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS };
    case 'dorm_highrise':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.BEIGE_BRICK, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    case 'hospital':
      return { wall: BLOCK.CONCRETE_LIGHT, trim: BLOCK.STONE_BRICKS, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS };
    case 'urban_tower':
      return { wall: BLOCK.GLASS_CURTAIN, trim: BLOCK.CONCRETE_DARK, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS_CURTAIN };
    default:
      return { wall: BLOCK.BEIGE_BRICK, trim: BLOCK.CONCRETE_LIGHT, roof: BLOCK.CONCRETE_DARK, glass: BLOCK.GLASS };
  }
}

export class BjtuCampusGenerator {
  constructor(seed = 1896) {
    this.seed = seed;
    this.segRoads = SEGMENT_ROADS.map((s) => {
      const pad = s.halfW + (s.sidewalk || 2) + 4;
      return {
        ...s,
        minX: Math.min(s.x0, s.x1) - pad,
        maxX: Math.max(s.x0, s.x1) + pad,
        minZ: Math.min(s.z0, s.z1) - pad,
        maxZ: Math.max(s.z0, s.z1) + pad,
      };
    });

    this.buildings = BUILDINGS.map((b) => ({
      ...b,
      totalH: getBuildingHeight(b),
      palette: getBuildingPalette(b),
    }));
  }

  getBiomeAt(_wx, _wz) {
    return BIOMES.PLAINS;
  }

  computeTerrainHeight(_wx, _wz) {
    return GROUND_Y;
  }

  getDefaultSpawn() {
    return { x: 0.5, y: GROUND_Y + 1.1, z: 238.5, yaw: 0, pitch: -0.05 };
  }

  getPreviewOrbitCenter() {
    return { x: 18, y: 56, z: -18, radius: 78, height: 80 };
  }

  getLandmarks() {
    return BJTU_LANDMARKS;
  }

  findSafeSpawn(world) {
    const def = this.getDefaultSpawn();
    const ix = Math.floor(def.x);
    const iz = Math.floor(def.z);
    const sy = world.getSurfaceY(ix, iz);
    if (sy >= WATER_LEVEL + 1 && sy < GROUND_Y + 6) {
      return { x: def.x, y: sy + 1.1, z: def.z, yaw: def.yaw, pitch: def.pitch };
    }
    return def;
  }

  getZoneLabelAt(wx, wz) {
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (wx >= b.x0 - 4 && wx <= b.x1 + 4 && wz >= b.z0 - 4 && wz <= b.z1 + 4) {
        return b.name;
      }
    }
    for (let i = 0; i < LAKES.length; i++) {
      const l = LAKES[i];
      if (wx >= l.x0 && wx <= l.x1 && wz >= l.z0 && wz <= l.z1) return l.name;
    }
    for (let i = 0; i < SPORTS_FIELDS.length; i++) {
      const s = SPORTS_FIELDS[i];
      if (wx >= s.x0 && wx <= s.x1 && wz >= s.z0 && wz <= s.z1) return s.name;
    }
    for (let i = 0; i < PARKS.length; i++) {
      const p = PARKS[i];
      if (wx >= p.x0 && wx <= p.x1 && wz >= p.z0 && wz <= p.z1) return p.name;
    }
    for (let i = 0; i < RECT_ROADS.length; i++) {
      const r = RECT_ROADS[i];
      const pad = r.sidewalk || 2;
      if (wx >= r.x0 - pad && wx <= r.x1 + pad && wz >= r.z0 - pad && wz <= r.z1 + pad) {
        return r.name;
      }
    }
    for (let i = 0; i < this.segRoads.length; i++) {
      const s = this.segRoads[i];
      if (wx < s.minX || wx > s.maxX || wz < s.minZ || wz > s.maxZ) continue;
      const { distSq } = pointToSegmentDistSq(wx, wz, s.x0, s.z0, s.x1, s.z1);
      const r = s.halfW + (s.sidewalk || 2);
      if (distSq <= r * r) return s.name;
    }
    if (wx >= EAST_CORRIDOR.riverX0 - 4 && wx <= EAST_CORRIDOR.riverX1 + 4 && wz >= EAST_CORRIDOR.zMin && wz <= EAST_CORRIDOR.zMax) {
      return '转河';
    }
    if (wx >= EAST_CORRIDOR.railX0 - 2 && wx <= EAST_CORRIDOR.railX1 + 2 && wz >= EAST_CORRIDOR.zMin && wz <= EAST_CORRIDOR.zMax) {
      return '京包铁路 / 地铁13号线';
    }
    if (wx >= 165 && wx <= 435 && wz >= 250 && wz <= 510) return '北京交通大学 · 东校区';
    if (wx >= -342 && wx <= 435 && wz >= -240 && wz <= 265) return '北京交通大学 · 主校区';
    return '海淀区 · 上园村周边';
  }

  isInsideMingLake(l, wx, wz) {
    const dx = (wx - l.cx) / l.rx;
    const dz = (wz - l.cz) / l.rz;
    const ang = Math.atan2(dz, dx);
    const wobble = 0.08 * Math.sin(ang * 3 + 0.5) + 0.05 * Math.cos(ang * 5 - 0.8);
    return dx * dx + dz * dz <= 1.0 + wobble;
  }

  // Enhanced Far-LOD & 2m/4m Static 3D sampler (preserves Siyuan wings+spire, Library skylight, pitched roofs!)
  sampleFarLodCell(wx, wz) {
    // 1. Buildings with accurate stepped silhouettes
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (wx >= b.x0 && wx <= b.x1 && wz >= b.z0 && wz <= b.z1) {
        const cx = (b.x0 + b.x1) * 0.5;
        const cz = (b.z0 + b.z1) * 0.5;
        const width = b.x1 - b.x0;
        const depth = b.z1 - b.z0;

        // Courtyard cutout in large hollow complexes
        if (b.courtyard && width >= 46 && depth >= 36) {
          if (wx > b.x0 + 13 && wx < b.x1 - 13 && wz > b.z0 + 12 && wz < b.z1 - 12) {
            return { h: GROUND_Y, topBlock: BLOCK.GRASS, sideBlock: BLOCK.DIRT, isWater: false };
          }
        }

        if (b.style === 'siyuan_main') {
          const sdx = Math.abs(wx - cx);
          const sdz = Math.abs(wz - cz);
          if (sdx <= 5 && sdz <= 5) {
            return { h: GROUND_Y + 64, topBlock: BLOCK.IRON_BLOCK, sideBlock: BLOCK.GLASS_CURTAIN, isWater: false, isBuilding: true, hasWindows: true, floorH: 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
          }
          if (sdx <= 15 && sdz <= 11) {
            return { h: GROUND_Y + 49, topBlock: BLOCK.CONCRETE_DARK, sideBlock: BLOCK.GLASS_CURTAIN, isWater: false, isBuilding: true, hasWindows: true, floorH: 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
          }
          const isWing = sdx > 22;
          const hWing = isWing ? (GROUND_Y + 34) : (GROUND_Y + 41);
          return { h: hWing, topBlock: BLOCK.CONCRETE_DARK, sideBlock: BLOCK.CONCRETE_LIGHT, isWater: false, isBuilding: true, hasWindows: true, floorH: 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
        }

        if (b.style === 'library_campus') {
          const sdx = Math.abs(wx - cx);
          const sdz = Math.abs(wz - cz);
          if (sdx <= 14 && sdz <= 16) {
            return { h: GROUND_Y + b.floors * b.floorH + 4, topBlock: BLOCK.GLASS_CURTAIN, sideBlock: BLOCK.CONCRETE_LIGHT, isWater: false, isBuilding: true, hasWindows: true, floorH: b.floorH || 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
          }
          return { h: GROUND_Y + b.floors * b.floorH + 1, topBlock: BLOCK.CONCRETE_DARK, sideBlock: BLOCK.BRICKS, isWater: false, isBuilding: true, hasWindows: true, floorH: b.floorH || 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
        }

        if (b.roof === 'pitched_red') {
          const distEdge = Math.min(wx - b.x0, b.x1 - wx, wz - b.z0, b.z1 - wz);
          const ridge = Math.min(6, Math.floor(distEdge * 0.45) + 1);
          return { h: GROUND_Y + b.floors * b.floorH + ridge, topBlock: BLOCK.ROOF_TILE_RED, sideBlock: b.palette.wall, isWater: false, isBuilding: true, hasWindows: true, floorH: b.floorH || 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
        }

        if (b.roof === 'vault') {
          const norm = Math.abs(wx - cx) / Math.max(1, width * 0.5);
          const lift = Math.max(0, Math.round((1 - norm * norm) * 6));
          return { h: GROUND_Y + b.floors * b.floorH + lift, topBlock: BLOCK.CONCRETE_LIGHT, sideBlock: BLOCK.GLASS_CURTAIN, isWater: false, isBuilding: true, hasWindows: true, floorH: b.floorH || 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
        }

        if (b.style === 'south_gate') {
          const adx = Math.abs(wx - cx);
          const gh = adx <= 9 ? 17 : adx <= 12 ? 13 : 10;
          return { h: GROUND_Y + gh, topBlock: BLOCK.TERRACOTTA_WALL, sideBlock: BLOCK.TERRACOTTA_WALL, isWater: false, isBuilding: true, hasWindows: false };
        }

        return {
          h: Math.min(CHUNK_HEIGHT - 2, GROUND_Y + b.floors * b.floorH + 1),
          topBlock: b.palette.roof,
          sideBlock: b.palette.wall,
          isWater: false,
          isBuilding: true,
          hasWindows: b.style !== 'gate_arch',
          floorH: b.floorH || 4,
          windowBlock: BLOCK.GLASS_CURTAIN,
          trimBlock: BLOCK.CONCRETE_DARK,
        };
      }
    }

    // 2. Ming Lake
    for (let i = 0; i < LAKES.length; i++) {
      const l = LAKES[i];
      if (wx >= l.x0 && wx <= l.x1 && wz >= l.z0 && wz <= l.z1 && this.isInsideMingLake(l, wx, wz)) {
        if (Math.hypot(wx - l.pavilionX, wz - l.pavilionZ) <= 5.5) {
          return { h: GROUND_Y + 8, topBlock: BLOCK.ROOF_TILE_BLUE, sideBlock: BLOCK.TERRACOTTA_WALL, isWater: false };
        }
        if (Math.abs(wz - l.bridgeZ) <= 2.5) {
          return { h: GROUND_Y + 1, topBlock: BLOCK.OAK_PLANKS, sideBlock: BLOCK.STONE_BRICKS, isWater: false };
        }
        return { h: WATER_LEVEL - 2, topBlock: BLOCK.SAND, sideBlock: BLOCK.STONE_BRICKS, isWater: true };
      }
    }

    // 3. Zhuan River
    if (wx >= EAST_CORRIDOR.riverX0 && wx <= EAST_CORRIDOR.riverX1 && wz >= EAST_CORRIDOR.zMin && wz <= EAST_CORRIDOR.zMax) {
      return { h: WATER_LEVEL - 2, topBlock: BLOCK.SAND, sideBlock: BLOCK.STONE_BRICKS, isWater: true };
    }

    // 4. Sports fields
    for (let i = 0; i < SPORTS_FIELDS.length; i++) {
      const s = SPORTS_FIELDS[i];
      if (s.grandstand && wx >= s.grandstand.x0 && wx <= s.grandstand.x1 && wz >= s.grandstand.z0 && wz <= s.grandstand.z1) {
        return { h: GROUND_Y + 10, topBlock: BLOCK.CONCRETE_DARK, sideBlock: BLOCK.CONCRETE_LIGHT, isWater: false };
      }
      if (wx >= s.x0 && wx <= s.x1 && wz >= s.z0 && wz <= s.z1) {
        if (s.type === 'oval_track') {
          const inner = this.isInsideOvalInfield(s, wx, wz);
          return { h: GROUND_Y, topBlock: inner ? BLOCK.TURF_GREEN : BLOCK.RED_TRACK, sideBlock: BLOCK.DIRT, isWater: false };
        }
        if (s.type === 'tennis' || s.type === 'basketball') {
          return { h: GROUND_Y, topBlock: BLOCK.TENNIS_BLUE, sideBlock: BLOCK.CONCRETE_DARK, isWater: false };
        }
        if (s.type === 'pool') {
          return { h: WATER_LEVEL - 2, topBlock: BLOCK.TENNIS_BLUE, sideBlock: BLOCK.CONCRETE_LIGHT, isWater: true };
        }
        return { h: GROUND_Y, topBlock: BLOCK.TURF_GREEN, sideBlock: BLOCK.DIRT, isWater: false };
      }
    }

    // 5. Roads
    for (let i = 0; i < RECT_ROADS.length; i++) {
      const r = RECT_ROADS[i];
      if (wx >= r.x0 && wx <= r.x1 && wz >= r.z0 && wz <= r.z1) {
        return { h: GROUND_Y, topBlock: BLOCK.ASPHALT, sideBlock: BLOCK.CONCRETE_DARK, isWater: false };
      }
    }
    for (let i = 0; i < this.segRoads.length; i++) {
      const s = this.segRoads[i];
      if (wx >= s.minX && wx <= s.maxX && wz >= s.minZ && wz <= s.maxZ) {
        const { distSq } = pointToSegmentDistSq(wx, wz, s.x0, s.z0, s.x1, s.z1);
        if (distSq <= s.halfW * s.halfW) {
          return { h: GROUND_Y, topBlock: BLOCK.ASPHALT, sideBlock: BLOCK.CONCRETE_DARK, isWater: false };
        }
      }
    }

    // 6. Parks & lawns
    for (let i = 0; i < PARKS.length; i++) {
      const p = PARKS[i];
      if (wx >= p.x0 && wx <= p.x1 && wz >= p.z0 && wz <= p.z1) {
        return { h: GROUND_Y, topBlock: p.style === 'plaza' ? BLOCK.SIDEWALK : BLOCK.GRASS, sideBlock: BLOCK.DIRT, isWater: false };
      }
    }

    // 7. Outside detailed campus perimeter: gentle Beijing Haidian urban grid
    if (wx < CAMPUS_BOUNDS.minX || wx > CAMPUS_BOUNDS.maxX || wz < CAMPUS_BOUNDS.minZ || wz > CAMPUS_BOUNDS.maxZ) {
      const gx = ((wx % 72) + 72) % 72;
      const gz = ((wz % 72) + 72) % 72;
      if (gx < 10 || gz < 10) {
        return { h: GROUND_Y, topBlock: BLOCK.ASPHALT, sideBlock: BLOCK.CONCRETE_DARK, isWater: false };
      }
      if (gx >= 18 && gx <= 62 && gz >= 18 && gz <= 62) {
        const bh = 12 + Math.floor(hash2D(Math.floor(wx / 72), Math.floor(wz / 72), 901) * 18);
        return { h: GROUND_Y + bh, topBlock: BLOCK.CONCRETE_DARK, sideBlock: BLOCK.BEIGE_BRICK, isWater: false, isBuilding: true, hasWindows: true, floorH: 4, windowBlock: BLOCK.GLASS_CURTAIN, trimBlock: BLOCK.CONCRETE_DARK };
      }
      return { h: GROUND_Y, topBlock: BLOCK.GRASS, sideBlock: BLOCK.DIRT, isWater: false };
    }

    return { h: GROUND_Y, topBlock: BLOCK.SIDEWALK, sideBlock: BLOCK.DIRT, isWater: false };
  }

  isInsideOvalInfield(s, wx, wz) {
    const cx = (s.x0 + s.x1) * 0.5;
    const cz = (s.z0 + s.z1) * 0.5;
    const halfW = (s.x1 - s.x0) * 0.5;
    const halfL = (s.z1 - s.z0) * 0.5;
    const tw = s.trackWidth || 9;
    const inW = halfW - tw;
    const straightHalf = Math.max(4, halfL - halfW);
    const dz = Math.max(0, Math.abs(wz - cz) - straightHalf);
    const dx = Math.abs(wx - cx);
    return dx * dx + dz * dz <= inW * inW;
  }

  isInsideOvalOuter(s, wx, wz) {
    const cx = (s.x0 + s.x1) * 0.5;
    const cz = (s.z0 + s.z1) * 0.5;
    const halfW = (s.x1 - s.x0) * 0.5;
    const halfL = (s.z1 - s.z0) * 0.5;
    const straightHalf = Math.max(4, halfL - halfW);
    const dz = Math.max(0, Math.abs(wz - cz) - straightHalf);
    const dx = Math.abs(wx - cx);
    return dx * dx + dz * dz <= halfW * halfW;
  }

  generateChunk(chunk, modifiedBlocks) {
    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    const maxX = baseX + CHUNK_SIZE - 1;
    const maxZ = baseZ + CHUNK_SIZE - 1;

    const setB = (lx, y, lz, id) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= CHUNK_HEIGHT) return;
      chunk.blocks[blockIndex(lx, y, lz)] = id;
    };

    const getB = (lx, y, lz) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= CHUNK_HEIGHT) return BLOCK.AIR;
      return chunk.blocks[blockIndex(lx, y, lz)];
    };

    const inDetailed = aabbOverlap(
      baseX, baseZ, maxX, maxZ,
      CAMPUS_BOUNDS.minX, CAMPUS_BOUNDS.minZ, CAMPUS_BOUNDS.maxX, CAMPUS_BOUNDS.maxZ
    );

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        chunk.biomes[lz * CHUNK_SIZE + lx] = BIOMES.PLAINS.id;
        chunk.blocks[blockIndex(lx, 0, lz)] = BLOCK.BEDROCK;
        for (let y = 1; y <= 40; y++) chunk.blocks[blockIndex(lx, y, lz)] = BLOCK.STONE;
        for (let y = 41; y <= 43; y++) chunk.blocks[blockIndex(lx, y, lz)] = BLOCK.DIRT;
        const isCampusGround =
          wx >= CAMPUS_BOUNDS.minX && wx <= CAMPUS_BOUNDS.maxX &&
          wz >= CAMPUS_BOUNDS.minZ && wz <= CAMPUS_BOUNDS.maxZ;
        chunk.blocks[blockIndex(lx, GROUND_Y, lz)] = isCampusGround ? BLOCK.SIDEWALK : BLOCK.GRASS;
      }
    }

    if (!inDetailed) {
      this.generatePerimeterCityChunk(chunk, baseX, baseZ, setB);
      this.finalizeChunk(chunk, baseX, baseZ, modifiedBlocks);
      return;
    }

    const nearRectRoads = RECT_ROADS.filter((r) => {
      const pad = (r.sidewalk || 2) + 3;
      return aabbOverlap(baseX, baseZ, maxX, maxZ, r.x0 - pad, r.z0 - pad, r.x1 + pad, r.z1 + pad);
    });
    const nearSegRoads = this.segRoads.filter((s) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, s.minX, s.minZ, s.maxX, s.maxZ)
    );
    const nearLakes = LAKES.filter((l) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, l.x0 - 4, l.z0 - 4, l.x1 + 4, l.z1 + 4)
    );
    const nearSports = SPORTS_FIELDS.filter((s) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, s.x0 - 18, s.z0 - 4, s.x1 + 4, s.z1 + 4)
    );
    const nearParks = PARKS.filter((p) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, p.x0 - 2, p.z0 - 2, p.x1 + 2, p.z1 + 2)
    );
    const nearBuildings = this.buildings.filter((b) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, b.x0 - 8, b.z0 - 8, b.x1 + 8, b.z1 + 8)
    );
    const nearMonuments = MONUMENTS.filter((m) =>
      aabbOverlap(baseX, baseZ, maxX, maxZ, m.x - 8, m.z - 8, m.x + 8, m.z + 8)
    );
    const nearEastCorridor = aabbOverlap(
      baseX, baseZ, maxX, maxZ,
      EAST_CORRIDOR.riverX0 - 4, EAST_CORRIDOR.zMin, EAST_CORRIDOR.railX1 + 4, EAST_CORRIDOR.zMax
    );

    for (let i = 0; i < nearParks.length; i++) this.paintPark(nearParks[i], baseX, baseZ, setB);
    for (let i = 0; i < nearSports.length; i++) this.paintSportsField(nearSports[i], baseX, baseZ, setB);
    for (let i = 0; i < nearRectRoads.length; i++) this.paintRectRoad(nearRectRoads[i], baseX, baseZ, setB);
    for (let i = 0; i < nearSegRoads.length; i++) this.paintSegmentRoad(nearSegRoads[i], baseX, baseZ, setB);
    for (let i = 0; i < nearLakes.length; i++) this.paintMingLake(nearLakes[i], baseX, baseZ, setB);
    if (nearEastCorridor) this.paintEastCorridor(baseX, baseZ, setB, nearRectRoads, nearSegRoads);
    for (let i = 0; i < nearBuildings.length; i++) this.paintBuilding(nearBuildings[i], baseX, baseZ, setB);
    for (let i = 0; i < nearMonuments.length; i++) this.paintMonument(nearMonuments[i], baseX, baseZ, setB);
    this.paintCampusBoundaryWall(baseX, baseZ, setB, getB);
    this.paintCampusTrees(chunk, baseX, baseZ, nearRectRoads, nearParks, nearLakes, nearBuildings, setB, getB);
    this.finalizeChunk(chunk, baseX, baseZ, modifiedBlocks);
  }

  paintCampusBoundaryWall(baseX, baseZ, setB, getB) {
    // Iconic BJTU terracotta-pillar perimeter fence along West border (x = -336) and East border (x = 428)
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const onWestBorder = wx === -336 && wz >= -240 && wz <= 60 && (wz < -116 || wz > -96);
        const onEastBorder = wx === 428 && wz >= -220 && wz <= 145 && (wz < -116 || wz > -96);
        if (!onWestBorder && !onEastBorder) continue;
        if (getB(lx, GROUND_Y, lz) === BLOCK.ASPHALT || getB(lx, GROUND_Y + 1, lz) !== BLOCK.AIR) continue;
        const isPillar = ((wz % 8) + 8) % 8 === 0;
        setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
        if (isPillar) {
          setB(lx, GROUND_Y + 2, lz, BLOCK.TERRACOTTA_WALL);
          setB(lx, GROUND_Y + 3, lz, BLOCK.TERRACOTTA_WALL);
          setB(lx, GROUND_Y + 4, lz, BLOCK.CONCRETE_LIGHT);
        } else {
          setB(lx, GROUND_Y + 2, lz, BLOCK.TERRACOTTA_WALL);
          if (wz % 2 === 0) setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_DARK);
        }
      }
    }
  }

  paintPark(p, baseX, baseZ, setB) {
    const cx = (p.x0 + p.x1) * 0.5;
    const cz = (p.z0 + p.z1) * 0.5;
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < p.z0 || wz > p.z1) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < p.x0 || wx > p.x1) continue;

        if (p.style === 'plaza') {
          const grid = (Math.abs(wx) % 8 === 0) || (Math.abs(wz) % 8 === 0);
          setB(lx, GROUND_Y, lz, grid ? BLOCK.STONE_BRICKS : BLOCK.SIDEWALK);
          continue;
        }

        const onEdge = wx <= p.x0 + 1 || wx >= p.x1 - 1 || wz <= p.z0 + 1 || wz >= p.z1 - 1;
        if (onEdge) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }

        setB(lx, GROUND_Y, lz, BLOCK.GRASS);

        if (p.style === 'ceremonial_lawn') {
          const dx = Math.abs(wx - cx);
          const dz = Math.abs(wz - cz);
          const onCross = dx <= 1.5 || dz <= 1.5;
          const onDiag = Math.abs(dx - dz * ((p.x1 - p.x0) / (p.z1 - p.z0))) <= 1.6;
          if (onCross || onDiag) {
            setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          } else if (dx <= 5 && dz <= 5) {
            setB(lx, GROUND_Y, lz, BLOCK.GRASS);
            if (Math.hypot(dx, dz) <= 3.5) {
              setB(lx, GROUND_Y + 1, lz, (wx + wz) % 2 === 0 ? BLOCK.FLOWER_RED : BLOCK.FLOWER_YELLOW);
            }
          }
        } else if (p.style === 'garden_pavilion') {
          const dx = wx - cx;
          const dz = wz - cz;
          const dist = Math.hypot(dx, dz);
          const onPath = Math.abs(dz - Math.sin(dx * 0.08) * 8) <= 1.5 || Math.abs(dx) <= 1.5;
          if (onPath || dist <= 7.5) {
            setB(lx, GROUND_Y, lz, dist <= 5.5 ? BLOCK.STONE_BRICKS : BLOCK.SIDEWALK);
          }
          if (dist <= 5.5) {
            const adx = Math.abs(dx), adz = Math.abs(dz);
            if (adx + adz <= 7.2) {
              setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
              if (Math.abs(adx - 3.5) < 0.8 && Math.abs(adz - 3.5) < 0.8) {
                for (let y = GROUND_Y + 2; y <= GROUND_Y + 6; y++) setB(lx, y, lz, BLOCK.TERRACOTTA_WALL);
              }
              const roofH = Math.max(0, Math.floor(3.8 - dist * 0.55));
              if (dist <= 5.4) setB(lx, GROUND_Y + 6 + roofH, lz, BLOCK.ROOF_TILE_BLUE);
              if (dist < 1.0) setB(lx, GROUND_Y + 6, lz, BLOCK.LAMP_POST);
            }
          } else if (!onPath) {
            const r = hash2D(wx, wz, this.seed + 303);
            if (r > 0.94) setB(lx, GROUND_Y + 1, lz, r > 0.97 ? BLOCK.FLOWER_RED : BLOCK.FLOWER_YELLOW);
            else if (r > 0.84) setB(lx, GROUND_Y + 1, lz, BLOCK.TALL_GRASS);
          }
        } else {
          const r = hash2D(wx, wz, this.seed + 309);
          if (r > 0.96) setB(lx, GROUND_Y + 1, lz, BLOCK.FLOWER_YELLOW);
          else if (r > 0.88) setB(lx, GROUND_Y + 1, lz, BLOCK.TALL_GRASS);
        }
      }
    }
  }

  paintSportsField(s, baseX, baseZ, setB) {
    const cx = (s.x0 + s.x1) * 0.5;
    const cz = (s.z0 + s.z1) * 0.5;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;

        if (s.grandstand) {
          const g = s.grandstand;
          if (wx >= g.x0 && wx <= g.x1 && wz >= g.z0 && wz <= g.z1) {
            const step = Math.floor((g.x1 - wx) * 0.45);
            for (let y = GROUND_Y; y <= GROUND_Y + 1 + step; y++) {
              setB(lx, y, lz, y === GROUND_Y + 1 + step ? BLOCK.CONCRETE_LIGHT : BLOCK.CONCRETE_DARK);
            }
            if (wx <= g.x0 + 1) {
              for (let y = GROUND_Y + 1; y <= GROUND_Y + 11; y++) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            }
            if (wx <= g.x0 + 11 && wz >= g.z0 + 4 && wz <= g.z1 - 4) {
              setB(lx, GROUND_Y + 11, lz, BLOCK.CONCRETE_DARK);
              if (wx === g.x0 + 10 && wz % 10 === 0) setB(lx, GROUND_Y + 10, lz, BLOCK.LAMP_POST);
            }
            continue;
          }
        }

        if (wx < s.x0 || wx > s.x1 || wz < s.z0 || wz > s.z1) continue;

        if (s.type === 'oval_track') {
          if (!this.isInsideOvalOuter(s, wx, wz)) {
            setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
            continue;
          }
          if (this.isInsideOvalInfield(s, wx, wz)) {
            const halfW = (s.x1 - s.x0) * 0.5 - (s.trackWidth || 9);
            const halfL = (s.z1 - s.z0) * 0.5 - (s.trackWidth || 9);
            const adx = Math.abs(wx - cx);
            const adz = Math.abs(wz - cz);
            const distC = Math.hypot(wx - cx, wz - cz);
            const pitchW = halfW - 4;
            const pitchL = halfL - 10;
            const isLine =
              (Math.abs(adx - pitchW) < 0.7 && adz <= pitchL) ||
              (Math.abs(adz - pitchL) < 0.7 && adx <= pitchW) ||
              (adz < 0.7 && adx <= pitchW) ||
              (Math.abs(distC - 8.5) < 0.65);
            setB(lx, GROUND_Y, lz, isLine ? BLOCK.CONCRETE_LIGHT : BLOCK.TURF_GREEN);

            if (Math.abs(adz - pitchL) < 0.8 && adx <= 4.0) {
              if (Math.abs(adx - 3.5) < 0.8) {
                setB(lx, GROUND_Y + 1, lz, BLOCK.IRON_BLOCK);
                setB(lx, GROUND_Y + 2, lz, BLOCK.IRON_BLOCK);
                setB(lx, GROUND_Y + 3, lz, BLOCK.IRON_BLOCK);
              } else {
                setB(lx, GROUND_Y + 3, lz, BLOCK.IRON_BLOCK);
              }
            }
          } else {
            const halfW = (s.x1 - s.x0) * 0.5;
            const halfL = (s.z1 - s.z0) * 0.5;
            const straightHalf = Math.max(4, halfL - halfW);
            const dz = Math.max(0, Math.abs(wz - cz) - straightHalf);
            const rad = Math.hypot(Math.abs(wx - cx), dz);
            const laneOffset = halfW - rad;
            const isLaneLine = Math.abs(laneOffset % 2.5) < 0.32;
            setB(lx, GROUND_Y, lz, isLaneLine ? BLOCK.CONCRETE_LIGHT : BLOCK.RED_TRACK);
          }
        } else if (s.type === 'tennis') {
          const localX = wx - s.x0;
          const localZ = wz - s.z0;
          const courtW = 18;
          const cxIn = localX % courtW;
          const isBorder = cxIn === 0 || cxIn === courtW - 1 || localZ === 0 || localZ === (s.z1 - s.z0);
          const isLine = cxIn === 3 || cxIn === courtW - 4 || localZ === 4 || localZ === (s.z1 - s.z0) - 4 || Math.abs(localZ - (s.z1 - s.z0) * 0.5) < 0.6;
          setB(lx, GROUND_Y, lz, isBorder ? BLOCK.SIDEWALK : isLine ? BLOCK.CONCRETE_LIGHT : BLOCK.TENNIS_BLUE);
          if (Math.abs(localZ - (s.z1 - s.z0) * 0.5) < 0.6 && cxIn >= 3 && cxIn <= courtW - 4) {
            setB(lx, GROUND_Y + 1, lz, BLOCK.GLASS);
          }
        } else if (s.type === 'basketball') {
          const isBorder = wx === s.x0 || wx === s.x1 || wz === s.z0 || wz === s.z1;
          const isMid = Math.abs(wx - cx) < 0.7;
          setB(lx, GROUND_Y, lz, isBorder || isMid ? BLOCK.CONCRETE_LIGHT : BLOCK.TENNIS_BLUE);
        } else if (s.type === 'turf_combo') {
          const splitX = s.x0 + 32;
          if (wx < splitX) {
            const isLine = wx === s.x0 + 2 || wx === splitX - 2 || wz === s.z0 + 2 || wz === s.z1 - 2 || Math.abs(wz - cz) < 0.7;
            setB(lx, GROUND_Y, lz, isLine ? BLOCK.CONCRETE_LIGHT : BLOCK.TENNIS_BLUE);
          } else {
            const isBorder = wx === splitX + 1 || wx === s.x1 - 1 || wz === s.z0 + 1 || wz === s.z1 - 1;
            setB(lx, GROUND_Y, lz, isBorder ? BLOCK.RED_TRACK : BLOCK.TURF_GREEN);
          }
        } else if (s.type === 'pool') {
          const isRim = wx <= s.x0 + 2 || wx >= s.x1 - 2 || wz <= s.z0 + 2 || wz >= s.z1 - 2;
          if (isRim) {
            setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
          } else {
            setB(lx, GROUND_Y, lz, BLOCK.AIR);
            setB(lx, GROUND_Y - 1, lz, BLOCK.AIR);
            setB(lx, WATER_LEVEL, lz, BLOCK.WATER);
            setB(lx, WATER_LEVEL - 1, lz, BLOCK.WATER);
            setB(lx, WATER_LEVEL - 2, lz, BLOCK.TENNIS_BLUE);
          }
        }
      }
    }
  }

  paintRectRoad(r, baseX, baseZ, setB) {
    const sw = r.sidewalk || 2;
    const midX = (r.x0 + r.x1) * 0.5;
    const midZ = (r.z0 + r.z1) * 0.5;
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < r.z0 - sw || wz > r.z1 + sw) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < r.x0 - sw || wx > r.x1 + sw) continue;

        const inRoad = wx >= r.x0 && wx <= r.x1 && wz >= r.z0 && wz <= r.z1;
        if (!inRoad) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          const lampPos = r.dir === 'ew'
            ? ((wz === r.z0 - 1 || wz === r.z1 + 1) && (((wx % 24) + 24) % 24 === 12))
            : ((wx === r.x0 - 1 || wx === r.x1 + 1) && (((wz % 24) + 24) % 24 === 12));
          if (lampPos) {
            setB(lx, GROUND_Y + 1, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 4, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 5, lz, BLOCK.LAMP_POST);
          }
          continue;
        }

        // Crosswalk zebra stripes near key intersections (Siyuan Rd x Ginkgo/Zhixing/Wutong/Tianyou)
        let isLine = false;
        if (r.dir === 'ew') {
          const nearCross = Math.abs(wx - 7) <= 1 || Math.abs(wx + 7) <= 1 || Math.abs(wx - 144) <= 1 || Math.abs(wx - 160) <= 1;
          if (nearCross && (wz % 2 === 0)) isLine = true;
          else if (Math.abs(wz - midZ) < 0.6 && (((wx % 8) + 8) % 8 < 4)) isLine = true;
        } else {
          const nearCross = Math.abs(wz - 8) <= 1 || Math.abs(wz + 8) <= 1 || Math.abs(wz + 115) <= 1 || Math.abs(wz - 197) <= 1;
          if (nearCross && (wx % 2 === 0)) isLine = true;
          else if (Math.abs(wx - midX) < 0.6 && (((wz % 8) + 8) % 8 < 4)) isLine = true;
        }
        setB(lx, GROUND_Y, lz, isLine ? BLOCK.ASPHALT_LINE : BLOCK.ASPHALT);
        setB(lx, GROUND_Y + 1, lz, BLOCK.AIR);
      }
    }
  }

  paintSegmentRoad(s, baseX, baseZ, setB) {
    const outerR = s.halfW + (s.sidewalk || 3);
    const outerRSq = outerR * outerR;
    const roadRSq = s.halfW * s.halfW;
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < s.minZ || wz > s.maxZ) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < s.minX || wx > s.maxX) continue;
        const { distSq, along } = pointToSegmentDistSq(wx, wz, s.x0, s.z0, s.x1, s.z1);
        if (distSq > outerRSq) continue;

        if (distSq <= roadRSq) {
          const isCenterLine = distSq < 0.45 && (Math.floor(along) % 8 < 4);
          setB(lx, GROUND_Y, lz, isCenterLine ? BLOCK.ASPHALT_LINE : BLOCK.ASPHALT);
          setB(lx, GROUND_Y + 1, lz, BLOCK.AIR);
        } else {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          const dist = Math.sqrt(distSq);
          if (Math.abs(dist - (s.halfW + 1.2)) < 0.55 && (Math.floor(along) % 26 === 0)) {
            setB(lx, GROUND_Y + 1, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 4, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 5, lz, BLOCK.LAMP_POST);
          }
        }
      }
    }
  }

  paintMingLake(l, baseX, baseZ, setB) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < l.z0 - 3 || wz > l.z1 + 3) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < l.x0 - 3 || wx > l.x1 + 3) continue;

        const inLake = this.isInsideMingLake(l, wx, wz);
        const dx = (wx - l.cx) / (l.rx + 2.4);
        const dz = (wz - l.cz) / (l.rz + 2.4);
        const inBank = !inLake && (dx * dx + dz * dz <= 1.12);

        if (inBank) {
          setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
          setB(lx, GROUND_Y - 1, lz, BLOCK.STONE_BRICKS);
          setB(lx, WATER_LEVEL, lz, BLOCK.STONE_BRICKS);
        } else if (inLake) {
          setB(lx, GROUND_Y, lz, BLOCK.AIR);
          setB(lx, GROUND_Y - 1, lz, BLOCK.AIR);
          setB(lx, WATER_LEVEL, lz, BLOCK.WATER);
          setB(lx, WATER_LEVEL - 1, lz, BLOCK.WATER);
          setB(lx, WATER_LEVEL - 2, lz, BLOCK.WATER);
          setB(lx, WATER_LEVEL - 3, lz, BLOCK.SAND);
          setB(lx, WATER_LEVEL - 4, lz, BLOCK.CLAY);
        }

        if (Math.abs(wz - l.bridgeZ) <= 2 && wx >= l.cx - l.rx - 2 && wx <= l.cx + l.rx + 2) {
          const spanNorm = Math.min(1, Math.abs(wx - l.cx) / Math.max(1, l.rx));
          const archLift = Math.round((1 - spanNorm * spanNorm) * 2.2);
          const deckY = GROUND_Y + archLift;
          setB(lx, deckY, lz, BLOCK.OAK_PLANKS);
          setB(lx, deckY - 1, lz, BLOCK.STONE_BRICKS);
          if (Math.abs(wz - l.bridgeZ) === 2) {
            setB(lx, deckY + 1, lz, BLOCK.STONE_BRICKS);
            if (Math.abs(wx - l.cx) % 10 === 0) setB(lx, deckY + 2, lz, BLOCK.LAMP_POST);
          }
        }

        const pdx = wx - l.pavilionX;
        const pdz = wz - l.pavilionZ;
        const pdist = Math.hypot(pdx, pdz);
        if (pdist <= 5.4) {
          setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
          setB(lx, GROUND_Y - 1, lz, BLOCK.STONE_BRICKS);
          setB(lx, WATER_LEVEL, lz, BLOCK.STONE_BRICKS);
          if (pdist <= 4.4) setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          if (Math.abs(Math.abs(pdx) - 3) < 0.7 && Math.abs(Math.abs(pdz) - 3) < 0.7) {
            for (let y = GROUND_Y + 2; y <= GROUND_Y + 6; y++) setB(lx, y, lz, BLOCK.TERRACOTTA_WALL);
          }
          const roofTier = Math.max(0, Math.floor(3.8 - pdist * 0.6));
          setB(lx, GROUND_Y + 6 + roofTier, lz, BLOCK.ROOF_TILE_BLUE);
          if (pdist < 0.9) {
            setB(lx, GROUND_Y + 6, lz, BLOCK.LAMP_POST);
            setB(lx, GROUND_Y + 10, lz, BLOCK.GOLD_BLOCK);
          }
        }
      }
    }
  }

  paintEastCorridor(baseX, baseZ, setB, nearRectRoads, nearSegRoads) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < EAST_CORRIDOR.zMin || wz > EAST_CORRIDOR.zMax) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        let onBridge = false;
        for (let i = 0; i < nearRectRoads.length; i++) {
          const r = nearRectRoads[i];
          if (r.dir === 'ew' && wz >= r.z0 - 3 && wz <= r.z1 + 3) { onBridge = true; break; }
        }
        if (!onBridge) {
          for (let i = 0; i < nearSegRoads.length; i++) {
            const s = nearSegRoads[i];
            if (pointToSegmentDistSq(wx, wz, s.x0, s.z0, s.x1, s.z1).distSq <= (s.halfW + 3) * (s.halfW + 3)) {
              onBridge = true;
              break;
            }
          }
        }

        if (wx >= EAST_CORRIDOR.riverX0 && wx <= EAST_CORRIDOR.riverX1) {
          if (onBridge) {
            setB(lx, WATER_LEVEL, lz, BLOCK.WATER);
            setB(lx, WATER_LEVEL - 1, lz, BLOCK.WATER);
            setB(lx, GROUND_Y - 1, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y, lz, BLOCK.ASPHALT);
          } else {
            const isBank = wx === EAST_CORRIDOR.riverX0 || wx === EAST_CORRIDOR.riverX1;
            if (isBank) {
              setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
              setB(lx, GROUND_Y - 1, lz, BLOCK.STONE_BRICKS);
              setB(lx, WATER_LEVEL, lz, BLOCK.STONE_BRICKS);
            } else {
              setB(lx, GROUND_Y, lz, BLOCK.AIR);
              setB(lx, GROUND_Y - 1, lz, BLOCK.AIR);
              setB(lx, WATER_LEVEL, lz, BLOCK.WATER);
              setB(lx, WATER_LEVEL - 1, lz, BLOCK.WATER);
              setB(lx, WATER_LEVEL - 2, lz, BLOCK.SAND);
            }
          }
        }

        if (wx >= EAST_CORRIDOR.railX0 && wx <= EAST_CORRIDOR.railX1 && !onBridge) {
          const localX = wx - EAST_CORRIDOR.railX0;
          const trackMod = localX % 7;
          if (trackMod === 2 || trackMod === 4) setB(lx, GROUND_Y, lz, BLOCK.IRON_BLOCK);
          else if (trackMod === 3 && ((wz % 2 + 2) % 2 === 0)) setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_DARK);
          else setB(lx, GROUND_Y, lz, BLOCK.GRAVEL);
        }
      }
    }
  }

  paintMonument(m, baseX, baseZ, setB) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const dx = wx - m.x;
        const dz = wz - m.z;
        const adx = Math.abs(dx);
        const adz = Math.abs(dz);

        if (m.type === 'statue') {
          if (adx > 3 || adz > 3) continue;
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          if (adx <= 2 && adz <= 2) setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          if (adx <= 1 && adz <= 1) {
            setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_DARK);
          }
          if (adx === 0 && adz === 0) {
            setB(lx, GROUND_Y + 4, lz, BLOCK.TERRACOTTA_WALL);
            setB(lx, GROUND_Y + 5, lz, BLOCK.TERRACOTTA_WALL);
            setB(lx, GROUND_Y + 6, lz, BLOCK.GOLD_BLOCK);
          }
          if (adx === 2 && adz === 2) setB(lx, GROUND_Y + 2, lz, BLOCK.LAMP_POST);
        } else if (m.type === 'bell_tower') {
          if (adx > 4 || adz > 4) continue;
          if (adx <= 3 && adz <= 3) setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          if (adx <= 2 && adz <= 2) {
            for (let y = GROUND_Y + 2; y <= GROUND_Y + 16; y++) {
              const onShell = adx === 2 || adz === 2;
              if (onShell) {
                const isClock = y >= GROUND_Y + 12 && y <= GROUND_Y + 14 && (adx <= 1 || adz <= 1);
                setB(lx, y, lz, isClock ? BLOCK.LAMP_POST : BLOCK.CONCRETE_LIGHT);
              } else {
                setB(lx, y, lz, BLOCK.AIR);
              }
            }
          }
          if (adx <= 1 && adz <= 1) {
            for (let y = GROUND_Y + 17; y <= GROUND_Y + 20; y++) setB(lx, y, lz, BLOCK.CONCRETE_DARK);
          }
          if (adx === 0 && adz === 0) {
            setB(lx, GROUND_Y + 21, lz, BLOCK.GOLD_BLOCK);
            setB(lx, GROUND_Y + 22, lz, BLOCK.LAMP_POST);
          }
        }
      }
    }
  }

  // Dispatch to specialized high-detail architectural builders
  paintBuilding(b, baseX, baseZ, setB) {
    if (b.style === 'south_gate') return this.paintSouthGate(b, baseX, baseZ, setB);
    if (b.style === 'gate_arch') return this.paintCampusGate(b, baseX, baseZ, setB);
    if (b.style === 'siyuan_main') return this.paintSiyuanBuilding(b, baseX, baseZ, setB);
    if (b.style === 'library_campus') return this.paintLibrary(b, baseX, baseZ, setB);
    if (b.style === 'red_brick_hall') return this.paintCeremonialHall(b, baseX, baseZ, setB);
    if (b.style === 'gym_stadium') return this.paintGymArena(b, baseX, baseZ, setB);
    if (b.style === 'red_brick_classic') return this.paintRedBrickClassic(b, baseX, baseZ, setB);
    if (b.style === 'dorm_midrise' || b.style === 'dorm_highrise') return this.paintDormitory(b, baseX, baseZ, setB);
    return this.paintModernAcademic(b, baseX, baseZ, setB);
  }

  // 1. 北京交通大学思源楼 ("一鸟两翼" + 2m台基大台阶 + 6柱大门廊 + 25m三维钢桁架尖塔)
  paintSiyuanBuilding(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5; // -54
    const cz = (b.z0 + b.z1) * 0.5; // -33
    const mainTopY = GROUND_Y + 40; // 10F central body (y=84)
    const wingTopY = GROUND_Y + 32; // 8F stepped east/west wings (y=76)

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 2 || wz > b.z1 + 6) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 2 || wx > b.x1 + 2) continue;

        const adx = Math.abs(wx - cx);
        const adz = Math.abs(wz - cz);

        // Grand ceremonial south staircase & cantilevered portico canopy (z = b.z1 + 1 .. b.z1 + 5)
        if (wz > b.z1 && wz <= b.z1 + 5 && adx <= 14) {
          const stepDist = wz - b.z1;
          if (stepDist <= 2) {
            setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
            if (stepDist === 1) setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_LIGHT);
          } else if (stepDist === 3 && adx <= 12) {
            setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          }
          // 6 Monumental portico columns & overhanging double-height canopy
          if (stepDist === 3 && (adx === 11 || adx === 7 || adx === 3)) {
            for (let y = GROUND_Y + 2; y <= GROUND_Y + 8; y++) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
          }
          if (stepDist <= 4 && adx <= 12) {
            setB(lx, GROUND_Y + 9, lz, BLOCK.CONCRETE_DARK);
            setB(lx, GROUND_Y + 10, lz, BLOCK.CONCRETE_LIGHT);
            if (stepDist === 2 && adx % 4 === 0) setB(lx, GROUND_Y + 8, lz, BLOCK.LAMP_POST);
          }
          continue;
        }

        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }

        // Stepped "一鸟两翼" massing: wings (adx > 22) step back 3m on south face & stand 8 stories tall
        const isWing = adx > 22;
        const isWingEndPavilion = adx >= 34;
        const localZ1 = (isWing && !isWingEndPavilion) ? (b.z1 - 3) : b.z1;
        const localZ0 = (isWing && !isWingEndPavilion) ? (b.z0 + 3) : b.z0;
        if (wz > localZ1 || wz < localZ0) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }

        const topY = isWing ? (isWingEndPavilion ? wingTopY + 2 : wingTopY) : mainTopY;
        const onOuterX = wx === b.x0 || wx === b.x1 || (Math.abs(adx - 22) < 0.8 && (wz > b.z1 - 3 || wz < b.z0 + 3));
        const onOuterZ = wz === localZ0 || wz === localZ1;
        const onWall = onOuterX || onOuterZ;
        const isCorner = onOuterX && onOuterZ;

        // 2m Granite podium slab
        setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
        setB(lx, GROUND_Y + 1, lz, BLOCK.CONCRETE_LIGHT);

        for (let y = GROUND_Y + 2; y <= topY; y++) {
          const ry = y - GROUND_Y;
          const fl = (ry - 2) % 4;
          const isSlab = (ry - 2) % 4 === 0;

          if (onWall) {
            // Double-height transparent glass lobby on south facade
            if (wz === localZ1 && adx <= 10 && ry <= 8) {
              if (adx <= 3 && ry <= 5) setB(lx, y, lz, BLOCK.AIR);
              else setB(lx, y, lz, (adx % 4 === 0) ? BLOCK.CONCRETE_LIGHT : BLOCK.GLASS);
              continue;
            }
            // Central vertical reflective curtain-wall atrium flanked by twin stone fins
            if (onOuterZ && adx <= 8) {
              if (adx === 8 || adx === 7) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
              else setB(lx, y, lz, isSlab ? BLOCK.CONCRETE_DARK : BLOCK.GLASS_CURTAIN);
              continue;
            }
            if (isCorner || ry === 2) {
              setB(lx, y, lz, ry === 2 ? BLOCK.STONE_BRICKS : BLOCK.CONCRETE_LIGHT);
              continue;
            }
            if (isSlab) {
              setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            } else {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              const isPilaster = along % 4 === 0;
              setB(lx, y, lz, isPilaster ? BLOCK.CONCRETE_LIGHT : (fl === 1 || fl === 2 ? BLOCK.GLASS_CURTAIN : BLOCK.CONCRETE_LIGHT));
            }
          } else {
            if (isSlab) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else if (fl === 2 && ((wx - b.x0) % 8 === 4) && ((wz - b.z0) % 8 === 4)) setB(lx, y, lz, BLOCK.GLOWSTONE);
            else setB(lx, y, lz, BLOCK.AIR);
          }
        }

        // Crisp parapet coping + stepped upper crown
        if (onWall) {
          setB(lx, topY + 1, lz, BLOCK.CONCRETE_DARK);
          setB(lx, topY + 2, lz, BLOCK.CONCRETE_LIGHT);
        }

        // Central upper glass pavilion (y = mainTopY+1 .. mainTopY+9)
        if (adx <= 14 && adz <= 10) {
          const pavTop = mainTopY + 9;
          const onPav = Math.abs(adx - 14) < 0.8 || Math.abs(adz - 10) < 0.8;
          for (let y = mainTopY + 1; y <= pavTop; y++) {
            if (onPav) setB(lx, y, lz, (y % 4 === 0) ? BLOCK.CONCRETE_LIGHT : BLOCK.GLASS_CURTAIN);
            else if (y === pavTop) setB(lx, y, lz, BLOCK.CONCRETE_DARK);
          }
        }

        // Iconic 25m open 3D steel lattice spire tower (y = mainTopY+10 .. mainTopY+24 = 108!)
        if (adx <= 5 && adz <= 5) {
          const spireBase = mainTopY + 10;
          const spireTop = Math.min(CHUNK_HEIGHT - 3, mainTopY + 24);
          for (let y = spireBase; y <= spireTop; y++) {
            const frac = (y - spireBase) / Math.max(1, spireTop - spireBase);
            const rad = Math.max(0, Math.round(5 * (1 - frac * 0.82)));
            if (adx <= rad && adz <= rad) {
              const isCornerLeg = (adx === rad && adz === rad);
              const isRingBeam = ((y - spireBase) % 4 === 0) && (adx === rad || adz === rad);
              const isCore = rad >= 2 && adx <= 1 && adz <= 1;
              if (isCornerLeg || isRingBeam || y === spireTop) {
                setB(lx, y, lz, BLOCK.IRON_BLOCK);
              } else if (isCore) {
                setB(lx, y, lz, BLOCK.GLASS_CURTAIN);
              }
            }
          }
          if (adx < 0.8 && adz < 0.8) {
            setB(lx, Math.min(CHUNK_HEIGHT - 2, spireTop + 1), lz, BLOCK.LAMP_POST);
          }
        }
      }
    }
  }

  // 2. 北京交通大学南门 (多肋拱券铁路涵洞 + 5x5蓝金校徽 + 金色横匾 + 两侧红瓦门卫室 + 围墙与石狮)
  paintSouthGate(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5; // 0
    const cz = (b.z0 + b.z1) * 0.5; // 219
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 3 || wz > b.z1 + 6) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 8 || wx > b.x1 + 8) continue;

        const adx = Math.abs(wx - cx);
        const adz = Math.abs(wz - cz);

        // Flanking security guardhouses with pitched red-tile roofs (adx in [15..20], wz in [b.z0+2..b.z1-2])
        if (adx >= 15 && adx <= 20 && wz >= b.z0 + 2 && wz <= b.z1 - 2) {
          const onGWall = adx === 15 || adx === 20 || wz === b.z0 + 2 || wz === b.z1 - 2;
          setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
          for (let y = GROUND_Y + 1; y <= GROUND_Y + 5; y++) {
            const ry = y - GROUND_Y;
            if (onGWall) {
              setB(lx, y, lz, (ry === 2 || ry === 3) && (adx === 17 || adx === 18 || wz === cz) ? BLOCK.GLASS : BLOCK.TERRACOTTA_WALL);
            } else {
              setB(lx, y, lz, ry === 4 && adx === 17 && wz === cz ? BLOCK.GLOWSTONE : BLOCK.AIR);
            }
          }
          const gDist = Math.min(adx - 15, 20 - adx, wz - (b.z0 + 2), (b.z1 - 2) - wz);
          setB(lx, GROUND_Y + 6 + Math.min(2, gDist), lz, BLOCK.ROOF_TILE_RED);
          continue;
        }

        // Flanking stone lions on stepped granite pedestals (z = b.z1 + 4, x = ±10)
        if (Math.abs(wz - (b.z1 + 4)) <= 1 && Math.abs(adx - 10) <= 1) {
          setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_DARK);
          if (wz === b.z1 + 4 && Math.abs(adx - 10) < 0.8) {
            setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_LIGHT);
            setB(lx, GROUND_Y + 4, lz, BLOCK.CONCRETE_LIGHT);
          } else if (wz === b.z1 + 3 && Math.abs(adx - 10) < 0.8) {
            setB(lx, GROUND_Y + 3, lz, BLOCK.CONCRETE_LIGHT);
          }
          continue;
        }

        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) continue;

        // Stepped monumental outer silhouette (peak 17m at central pediment)
        const maxH = adx <= 6 ? 17 : adx <= 10 ? 15 : adx <= 12 ? 12 : 10;
        const isFacade = wz === b.z0 || wz === b.z1;
        const isRib = (Math.abs(wz - cz) % 3 === 0);

        for (let y = GROUND_Y + 1; y <= GROUND_Y + maxH; y++) {
          const ry = y - GROUND_Y;

          // 1. Central railway-tunnel barrel vault (width 10m: adx <= 5, ribbed arch)
          if (adx <= 5) {
            const archR = Math.hypot(adx, Math.max(0, ry - 5));
            const clearR = isRib ? 4.75 : 5.05;
            if (ry <= 5 || archR < clearR) {
              setB(lx, y, lz, BLOCK.AIR);
              continue;
            }
          }

          // 2. Side pedestrian arches (adx in [7.5..10.5])
          if (adx >= 7.5 && adx <= 10.5 && ry <= 6) {
            const pedR = Math.hypot(adx - 9.0, Math.max(0, ry - 4));
            if (ry <= 4 || pedR < 1.65) {
              setB(lx, y, lz, BLOCK.AIR);
              continue;
            }
          }

          // 3. Prominent 5x5 blue & gold BJTU emblem + framed golden "交通大学" plaque
          if (isFacade && ry >= 13 && ry <= 16 && adx <= 2) {
            const dEm = Math.hypot(adx, ry - 14.5);
            if (dEm <= 1.3) setB(lx, y, lz, BLOCK.GOLD_BLOCK);
            else if (dEm <= 2.2) setB(lx, y, lz, BLOCK.WOOL_BLUE);
            else setB(lx, y, lz, BLOCK.TERRACOTTA_WALL);
          } else if (isFacade && ry === 11 && adx <= 7) {
            setB(lx, y, lz, BLOCK.GOLD_BLOCK);
          } else if (isFacade && (ry === 12 || ry === 10) && adx <= 8) {
            setB(lx, y, lz, BLOCK.CONCRETE_DARK);
          } else if (ry === maxH || ry === 1) {
            setB(lx, y, lz, BLOCK.CONCRETE_DARK);
          } else if (isFacade && ry === 9 && Math.abs(adx - 6) < 0.8) {
            setB(lx, y, lz, BLOCK.LAMP_POST);
          } else {
            setB(lx, y, lz, BLOCK.TERRACOTTA_WALL);
          }
        }

        if (adx <= 1 && adz % 4 === 0) {
          setB(lx, GROUND_Y + 10, lz, BLOCK.LAMP_POST);
        }
      }
    }
  }

  // 3. 图书馆 (西向高台大台阶 + 2层浅石柱廊门厅 + 外凸砖柱 + 屋顶退台式玻璃采光天窗 + 内部书架)
  paintLibrary(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const wallTopY = GROUND_Y + b.floors * b.floorH; // y=68

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 2 || wz > b.z1 + 2) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 5 || wx > b.x1 + 2) continue;

        const adx = Math.abs(wx - cx);
        const adz = Math.abs(wz - cz);

        // West grand granite terrace, steps & classical colonnade portico facing Ming Lake
        if (wx < b.x0 && wx >= b.x0 - 4 && adz <= 12) {
          const stepD = b.x0 - wx;
          if (stepD <= 2) setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          if (stepD === 1) setB(lx, GROUND_Y + 2, lz, BLOCK.CONCRETE_LIGHT);
          // 6 tall classical light-stone portico columns
          if (stepD === 3 && (adz === 10 || adz === 6 || adz === 2)) {
            for (let y = GROUND_Y + 1; y <= GROUND_Y + 9; y++) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
          }
          // Portico entablature & overhang
          if (stepD <= 4 && adz <= 11) {
            setB(lx, GROUND_Y + 10, lz, BLOCK.CONCRETE_LIGHT);
            setB(lx, GROUND_Y + 11, lz, BLOCK.CONCRETE_DARK);
            if (stepD === 2 && adz % 4 === 0) setB(lx, GROUND_Y + 9, lz, BLOCK.LAMP_POST);
          }
          continue;
        }

        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }

        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onWall = onOuterX || onOuterZ;
        const isCorner = onOuterX && onOuterZ;

        setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
        setB(lx, GROUND_Y + 1, lz, BLOCK.CONCRETE_LIGHT);

        for (let y = GROUND_Y + 2; y <= wallTopY; y++) {
          const ry = y - GROUND_Y;
          const fl = (ry - 2) % 4;
          const isSlab = (ry - 2) % 4 === 0;

          if (onWall) {
            // West grand glazed entrance lobby
            if (wx === b.x0 && adz <= 8 && ry <= 8) {
              if (adz <= 3 && ry <= 5) setB(lx, y, lz, BLOCK.AIR);
              else setB(lx, y, lz, (adz % 4 === 0) ? BLOCK.CONCRETE_LIGHT : BLOCK.GLASS);
              continue;
            }
            if (isCorner || ry === 2) {
              setB(lx, y, lz, ry === 2 ? BLOCK.STONE_BRICKS : BLOCK.CONCRETE_LIGHT);
            } else if (isSlab) {
              setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            } else {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              const bay = along % 4;
              setB(lx, y, lz, (bay === 1 || bay === 2) && (fl === 1 || fl === 2) ? BLOCK.GLASS_CURTAIN : BLOCK.BRICKS);
            }
          } else {
            if (isSlab) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else if (fl === 2 && ((wx - b.x0) % 8 === 4) && ((wz - b.z0) % 8 === 4)) setB(lx, y, lz, BLOCK.GLOWSTONE);
            else if (ry <= 4 && ((wx - b.x0) % 6 === 3) && adz < 20) setB(lx, y, lz, BLOCK.BOOKSHELF);
            else setB(lx, y, lz, BLOCK.AIR);
          }
        }

        // Decorative rooftop parapet + corner turrets
        if (onWall) {
          setB(lx, wallTopY + 1, lz, BLOCK.CONCRETE_LIGHT);
          setB(lx, wallTopY + 2, lz, BLOCK.CONCRETE_DARK);
          if (adx >= (b.x1 - b.x0) * 0.5 - 3 && adz >= (b.z1 - b.z0) * 0.5 - 3) {
            setB(lx, wallTopY + 3, lz, BLOCK.BRICKS);
            setB(lx, wallTopY + 4, lz, BLOCK.CONCRETE_LIGHT);
          }
        }

        // Stepped central glazed reading-room skylight atrium
        if (adx <= 14 && adz <= 16) {
          const onSkylightWall = Math.abs(adx - 14) < 0.8 || Math.abs(adz - 16) < 0.8;
          for (let y = wallTopY + 1; y <= wallTopY + 4; y++) {
            if (onSkylightWall) setB(lx, y, lz, y === wallTopY + 4 ? BLOCK.CONCRETE_DARK : BLOCK.GLASS_CURTAIN);
            else if (y === wallTopY + 4) setB(lx, y, lz, (adx % 4 === 0 || adz % 4 === 0) ? BLOCK.CONCRETE_DARK : BLOCK.GLASS);
            else if (y === wallTopY + 3 && adx % 6 === 0 && adz % 6 === 0) setB(lx, y, lz, BLOCK.GLOWSTONE);
          }
        }
      }
    }
  }

  // 4. 天佑会堂 & 科学会堂 (古典前伸柱廊 + 三角形山花门楣 + 双层高大窗 + 双坡暗红瓦屋顶)
  paintCeremonialHall(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const wallTopY = GROUND_Y + b.floors * b.floorH;
    const isEastFace = b.entranceSide === 'east';
    const isWestFace = b.entranceSide === 'west';

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 2 || wz > b.z1 + 2) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 5 || wx > b.x1 + 5) continue;

        const adz = Math.abs(wz - cz);
        const inPortico =
          (isEastFace && wx > b.x1 && wx <= b.x1 + 4 && adz <= 9) ||
          (isWestFace && wx < b.x0 && wx >= b.x0 - 4 && adz <= 9);

        if (inPortico) {
          const stepD = isEastFace ? (wx - b.x1) : (b.x0 - wx);
          if (stepD <= 2) setB(lx, GROUND_Y + 1, lz, BLOCK.STONE_BRICKS);
          // 4 monumental portico columns
          if (stepD === 3 && (adz === 8 || adz === 4)) {
            for (let y = GROUND_Y + 1; y <= GROUND_Y + 10; y++) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
          }
          // Classical triangular pediment gable above portico
          if (stepD <= 4) {
            const pedH = Math.max(0, Math.floor(4.5 - adz * 0.48));
            setB(lx, GROUND_Y + 11, lz, BLOCK.CONCRETE_LIGHT);
            for (let py = 1; py <= pedH; py++) {
              setB(lx, GROUND_Y + 11 + py, lz, py === pedH ? BLOCK.ROOF_TILE_RED : (stepD === 4 && adz <= 1 && py === 2 ? BLOCK.GOLD_BLOCK : BLOCK.CONCRETE_LIGHT));
            }
            if (stepD === 2 && adz % 4 === 0) setB(lx, GROUND_Y + 10, lz, BLOCK.LAMP_POST);
          }
          continue;
        }

        if (wx < b.x0 - 1 || wx > b.x1 + 1 || wz < b.z0 - 1 || wz > b.z1 + 1) continue;

        // Overhanging roof eaves (+1 block projection)
        const outsideFoot = wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1;
        if (outsideFoot) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          setB(lx, wallTopY + 1, lz, BLOCK.ROOF_TILE_RED);
          continue;
        }

        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onWall = onOuterX || onOuterZ;
        const isCorner = onOuterX && onOuterZ;

        setB(lx, GROUND_Y, lz, BLOCK.STONE_BRICKS);
        for (let y = GROUND_Y + 1; y <= wallTopY; y++) {
          const ry = y - GROUND_Y;
          if (onWall) {
            const isDoor = ((isEastFace && wx === b.x1) || (isWestFace && wx === b.x0)) && adz <= 3 && ry <= 5;
            if (isDoor) { setB(lx, y, lz, ry === 5 ? BLOCK.CONCRETE_DARK : BLOCK.AIR); continue; }
            if (isCorner || ry <= 2 || ry === b.floors * b.floorH) {
              setB(lx, y, lz, ry <= 2 ? BLOCK.STONE_BRICKS : BLOCK.CONCRETE_LIGHT);
            } else {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              const bay = along % 5;
              const tallWin = (bay === 2 || bay === 3) && ry >= 5 && ry <= b.floors * b.floorH - 3;
              setB(lx, y, lz, tallWin ? BLOCK.GLASS : BLOCK.BRICKS);
            }
          } else {
            if (ry === b.floors * b.floorH - 1 && ((wx - b.x0) % 8 === 4) && ((wz - b.z0) % 8 === 4)) {
              setB(lx, y, lz, BLOCK.GLOWSTONE);
            } else {
              setB(lx, y, lz, BLOCK.AIR);
            }
          }
        }

        // True hipped dark-red tile roof with ridge cap
        const distEdge = Math.min(wx - b.x0, b.x1 - wx, wz - b.z0, b.z1 - wz);
        const ridgeH = Math.min(6, Math.floor(distEdge * 0.42) + 1);
        for (let ry = 1; ry <= ridgeH; ry++) {
          setB(lx, wallTopY + ry, lz, ry === ridgeH ? (ridgeH === 6 ? BLOCK.CONCRETE_DARK : BLOCK.ROOF_TILE_RED) : BLOCK.BRICKS);
        }
      }
    }
  }

  // 5. 历史红砖教学楼 (一教/二教/五教/东教一楼/运输设备教学馆: 勒脚 + 砖柱 + 白色窗楣 + 外挑檐坡屋顶)
  paintRedBrickClassic(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const wallTopY = GROUND_Y + b.floors * b.floorH;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 1 || wz > b.z1 + 1) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 1 || wx > b.x1 + 1) continue;

        const outsideFoot = wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1;
        if (outsideFoot) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          if (b.roof === 'pitched_red') setB(lx, wallTopY + 1, lz, BLOCK.ROOF_TILE_RED);
          continue;
        }

        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onWall = onOuterX || onOuterZ;
        const isCorner = onOuterX && onOuterZ;

        setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
        let isDoorway = false;
        if (b.entranceSide === 'south' && wz === b.z1 && Math.abs(wx - cx) <= 2) isDoorway = true;
        else if (b.entranceSide === 'north' && wz === b.z0 && Math.abs(wx - cx) <= 2) isDoorway = true;
        else if (b.entranceSide === 'west' && wx === b.x0 && Math.abs(wz - cz) <= 2) isDoorway = true;

        for (let y = GROUND_Y + 1; y <= wallTopY; y++) {
          const ry = y - GROUND_Y;
          const fl = (ry - 1) % b.floorH;
          const isSlab = ry % b.floorH === 0;
          if (onWall) {
            if (isDoorway && ry <= 4) { setB(lx, y, lz, ry === 4 ? BLOCK.CONCRETE_LIGHT : BLOCK.AIR); continue; }
            if (isCorner || ry <= 2) setB(lx, y, lz, ry <= 2 ? BLOCK.STONE_BRICKS : BLOCK.CONCRETE_LIGHT);
            else if (isSlab) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              const bay = along % 4;
              setB(lx, y, lz, (bay === 1 || bay === 2) && (fl === 1 || fl === 2) ? BLOCK.GLASS : BLOCK.BRICKS);
            }
          } else {
            if (isSlab) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else if (fl === b.floorH - 2 && ((wx - b.x0) % 8 === 4) && ((wz - b.z0) % 8 === 4)) setB(lx, y, lz, BLOCK.GLOWSTONE);
            else setB(lx, y, lz, BLOCK.AIR);
          }
        }

        if (b.roof === 'pitched_red') {
          const distEdge = Math.min(wx - b.x0, b.x1 - wx, wz - b.z0, b.z1 - wz);
          const ridgeH = Math.min(5, Math.floor(distEdge * 0.45) + 1);
          for (let ry = 1; ry <= ridgeH; ry++) {
            setB(lx, wallTopY + ry, lz, ry === ridgeH ? BLOCK.ROOF_TILE_RED : BLOCK.BRICKS);
          }
        } else if (onWall) {
          setB(lx, wallTopY + 1, lz, BLOCK.CONCRETE_DARK);
        }
      }
    }
  }

  // 6. 体育场馆 (拱壳屋顶 + 每6m外露钢拱肋 + 底层通高玻璃回廊)
  paintGymArena(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5;
    const width = b.x1 - b.x0;
    const wallTopY = GROUND_Y + b.floors * b.floorH;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 1 || wz > b.z1 + 1) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 1 || wx > b.x1 + 1) continue;
        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }
        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onWall = onOuterX || onOuterZ;

        setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
        for (let y = GROUND_Y + 1; y <= wallTopY; y++) {
          const ry = y - GROUND_Y;
          if (onWall) {
            if (wz === b.z1 && Math.abs(wx - cx) <= 4 && ry <= 5) {
              setB(lx, y, lz, ry === 5 ? BLOCK.CONCRETE_DARK : BLOCK.AIR);
            } else if (ry <= 6) {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              setB(lx, y, lz, along % 5 === 0 ? BLOCK.CONCRETE_DARK : BLOCK.GLASS_CURTAIN);
            } else {
              setB(lx, y, lz, ry % 4 === 0 ? BLOCK.CONCRETE_DARK : BLOCK.CONCRETE_LIGHT);
            }
          } else {
            if (ry === b.floors * b.floorH - 1 && ((wx - b.x0) % 10 === 5) && ((wz - b.z0) % 10 === 5)) {
              setB(lx, y, lz, BLOCK.GLOWSTONE);
            } else {
              setB(lx, y, lz, BLOCK.AIR);
            }
          }
        }

        // Sweeping vaulted barrel shell with protruding IRON_BLOCK structural ribs every 6m
        const norm = Math.abs(wx - cx) / Math.max(1, width * 0.5);
        const lift = Math.max(0, Math.round((1 - norm * norm) * 6));
        const isRib = ((wz - b.z0) % 6 === 0);
        for (let ry = 1; ry <= lift; ry++) {
          if (ry === lift) {
            setB(lx, wallTopY + ry, lz, isRib ? BLOCK.IRON_BLOCK : BLOCK.CONCRETE_LIGHT);
            if (isRib) setB(lx, wallTopY + ry + 1, lz, BLOCK.IRON_BLOCK);
          } else if (onOuterZ) {
            setB(lx, wallTopY + ry, lz, BLOCK.GLASS_CURTAIN);
          }
        }
      }
    }
  }

  // 7. 现代教学与科研大楼 (逸夫楼/九教/思源东楼/机械楼/土木楼/医院: 四角电梯塔 + 层间遮阳带 + 屋顶机房)
  paintModernAcademic(b, baseX, baseZ, setB) {
    const pal = b.palette;
    const width = b.x1 - b.x0;
    const depth = b.z1 - b.z0;
    const wallTopY = GROUND_Y + b.floors * b.floorH;
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const hasCourtyard = b.courtyard && width >= 46 && depth >= 36;
    const cyX0 = b.x0 + 13, cyX1 = b.x1 - 13, cyZ0 = b.z0 + 12, cyZ1 = b.z1 - 12;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 2 || wz > b.z1 + 2) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 2 || wx > b.x1 + 2) continue;

        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          // Entrance cantilevered glass canopy
          const onEntCanopy =
            (b.entranceSide === 'south' && wz === b.z1 + 1 && Math.abs(wx - cx) <= 4) ||
            (b.entranceSide === 'north' && wz === b.z0 - 1 && Math.abs(wx - cx) <= 4) ||
            (b.entranceSide === 'west' && wx === b.x0 - 1 && Math.abs(wz - cz) <= 4) ||
            (b.entranceSide === 'east' && wx === b.x1 + 1 && Math.abs(wz - cz) <= 4);
          if (onEntCanopy) setB(lx, GROUND_Y + 5, lz, BLOCK.GLASS_CURTAIN);
          continue;
        }

        if (hasCourtyard && wx > cyX0 && wx < cyX1 && wz > cyZ0 && wz < cyZ1) {
          const isPath = Math.abs(wx - cx) <= 1.5 || Math.abs(wz - cz) <= 1.5;
          setB(lx, GROUND_Y, lz, isPath ? BLOCK.SIDEWALK : BLOCK.GRASS);
          continue;
        }

        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onInnerX = hasCourtyard && (wx === cyX0 || wx === cyX1) && wz >= cyZ0 && wz <= cyZ1;
        const onInnerZ = hasCourtyard && (wz === cyZ0 || wz === cyZ1) && wx >= cyX0 && wx <= cyX1;
        const onWall = onOuterX || onOuterZ || onInnerX || onInnerZ;
        const isCorner = (onOuterX && onOuterZ) || (onInnerX && onInnerZ);
        const inCornerTower = width >= 40 && depth >= 28 &&
          (wx <= b.x0 + 5 || wx >= b.x1 - 5) && (wz <= b.z0 + 5 || wz >= b.z1 - 5);
        const localTopY = inCornerTower ? (wallTopY + 3) : wallTopY;

        setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
        let isDoorway = false;
        if (b.entranceSide === 'south' && wz === b.z1 && Math.abs(wx - cx) <= 3) isDoorway = true;
        else if (b.entranceSide === 'north' && wz === b.z0 && Math.abs(wx - cx) <= 3) isDoorway = true;
        else if (b.entranceSide === 'west' && wx === b.x0 && Math.abs(wz - cz) <= 3) isDoorway = true;
        else if (b.entranceSide === 'east' && wx === b.x1 && Math.abs(wz - cz) <= 3) isDoorway = true;

        for (let y = GROUND_Y + 1; y <= localTopY; y++) {
          const relY = y - GROUND_Y;
          const floorLocalY = (relY - 1) % b.floorH;
          const isSlab = relY % b.floorH === 0;
          if (onWall || (inCornerTower && y > wallTopY && (wx === b.x0 + 5 || wx === b.x1 - 5 || wz === b.z0 + 5 || wz === b.z1 - 5))) {
            if (isDoorway && relY <= 4) { setB(lx, y, lz, relY === 4 ? BLOCK.CONCRETE_DARK : BLOCK.AIR); continue; }
            if (isCorner || relY === 1) { setB(lx, y, lz, relY === 1 ? BLOCK.STONE_BRICKS : pal.trim); continue; }
            if (b.style === 'hospital' && wz === b.z1 && Math.abs(wx - cx) <= 2 && relY >= 9 && relY <= 13) {
              if (Math.abs(wx - cx) === 0 || Math.abs(relY - 11) === 0) { setB(lx, y, lz, BLOCK.WOOL_RED); continue; }
            }
            if (isSlab) setB(lx, y, lz, pal.trim);
            else {
              const along = (onOuterZ || onInnerZ) ? (wx - b.x0) : (wz - b.z0);
              const bay = along % 4;
              const isWin = floorLocalY >= 1 && floorLocalY <= b.floorH - 2;
              setB(lx, y, lz, (bay === 1 || bay === 2) && isWin ? pal.glass : pal.wall);
            }
          } else {
            if (isSlab || y === localTopY) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else if (floorLocalY === b.floorH - 2 && ((wx - b.x0) % 8 === 4) && ((wz - b.z0) % 8 === 4)) setB(lx, y, lz, BLOCK.GLOWSTONE);
            else setB(lx, y, lz, BLOCK.AIR);
          }
        }
        if (onWall) setB(lx, localTopY + 1, lz, BLOCK.CONCRETE_DARK);
      }
    }
  }

  // 8. 学生公寓与高层住宅 (真实内凹立体阳台 + 竖向楼梯间玻璃带 + 屋顶电梯机房)
  paintDormitory(b, baseX, baseZ, setB) {
    const pal = b.palette;
    const wallTopY = GROUND_Y + b.floors * b.floorH;
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 - 1 || wz > b.z1 + 1) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 - 1 || wx > b.x1 + 1) continue;
        if (wx < b.x0 || wx > b.x1 || wz < b.z0 || wz > b.z1) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
          continue;
        }

        const onOuterX = wx === b.x0 || wx === b.x1;
        const onOuterZ = wz === b.z0 || wz === b.z1;
        const onInsetZ = (wz === b.z0 + 1 || wz === b.z1 - 1) && wx > b.x0 && wx < b.x1;
        const onWall = onOuterX || onOuterZ;
        const isCorner = onOuterX && onOuterZ;

        setB(lx, GROUND_Y, lz, BLOCK.CONCRETE_LIGHT);
        for (let y = GROUND_Y + 1; y <= wallTopY; y++) {
          const ry = y - GROUND_Y;
          const fl = (ry - 1) % b.floorH;
          const isSlab = ry % b.floorH === 0;
          const bayX = (wx - b.x0) % 5;
          const isBalconyBay = (bayX === 2 || bayX === 3) && Math.abs(wx - cx) > 3;

          if (onWall) {
            if (isCorner || ry === 1) {
              setB(lx, y, lz, ry === 1 ? BLOCK.STONE_BRICKS : pal.trim);
            } else if (onOuterZ && Math.abs(wx - cx) <= 2) {
              // Vertical glazed stairwell shaft
              setB(lx, y, lz, isSlab ? pal.trim : BLOCK.GLASS_CURTAIN);
            } else if (onOuterZ && isBalconyBay && ry > b.floorH) {
              // True 1-block recessed 3D balcony pocket (railing at fl===0, open air above!)
              setB(lx, y, lz, fl === 0 ? pal.trim : BLOCK.AIR);
            } else if (isSlab) {
              setB(lx, y, lz, pal.trim);
            } else {
              const along = onOuterZ ? (wx - b.x0) : (wz - b.z0);
              setB(lx, y, lz, (along % 4 === 1 || along % 4 === 2) && fl === 1 ? pal.glass : pal.wall);
            }
          } else if (onInsetZ && isBalconyBay && ry > b.floorH) {
            // Balcony back wall with glass door + warm interior visibility
            setB(lx, y, lz, isSlab ? BLOCK.CONCRETE_LIGHT : BLOCK.GLASS);
          } else {
            if (isSlab) setB(lx, y, lz, BLOCK.CONCRETE_LIGHT);
            else if (fl === b.floorH - 1 && ((wx - b.x0) % 7 === 3) && ((wz - b.z0) % 7 === 3)) setB(lx, y, lz, BLOCK.GLOWSTONE);
            else setB(lx, y, lz, BLOCK.AIR);
          }
        }

        if (onWall) setB(lx, wallTopY + 1, lz, BLOCK.CONCRETE_DARK);
        // Rooftop elevator bulkhead
        if (Math.abs(wx - cx) <= 4 && Math.abs(wz - cz) <= 3) {
          for (let y = wallTopY + 1; y <= wallTopY + 3; y++) {
            setB(lx, y, lz, y === wallTopY + 3 ? BLOCK.CONCRETE_DARK : BLOCK.CONCRETE_LIGHT);
          }
        }
      }
    }
  }

  paintCampusGate(b, baseX, baseZ, setB) {
    const cx = (b.x0 + b.x1) * 0.5;
    const cz = (b.z0 + b.z1) * 0.5;
    const isNS = (b.x1 - b.x0) > (b.z1 - b.z0);
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < b.z0 || wz > b.z1) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        if (wx < b.x0 || wx > b.x1) continue;
        const distCenter = isNS ? Math.abs(wx - cx) : Math.abs(wz - cz);
        const halfSpan = isNS ? (b.x1 - b.x0) * 0.5 : (b.z1 - b.z0) * 0.5;
        const isPillar = distCenter >= halfSpan - 2.2;
        for (let y = GROUND_Y + 1; y <= GROUND_Y + 9; y++) {
          const ry = y - GROUND_Y;
          if (isPillar) setB(lx, y, lz, ry === 9 ? BLOCK.GOLD_BLOCK : BLOCK.TERRACOTTA_WALL);
          else if (ry >= 7) setB(lx, y, lz, ry === 8 ? BLOCK.GOLD_BLOCK : BLOCK.TERRACOTTA_WALL);
          else setB(lx, y, lz, BLOCK.AIR);
        }
      }
    }
  }

  paintCampusTrees(chunk, baseX, baseZ, nearRectRoads, nearParks, nearLakes, nearBuildings, setB, getB) {
    const isBlockedByBuilding = (wx, wz) => {
      for (let i = 0; i < nearBuildings.length; i++) {
        const b = nearBuildings[i];
        if (wx >= b.x0 - 4 && wx <= b.x1 + 4 && wz >= b.z0 - 4 && wz <= b.z1 + 4) return true;
      }
      return false;
    };

    const placeTree = (lx, lz, type, wx, wz) => {
      if (lx < 2 || lx > CHUNK_SIZE - 3 || lz < 2 || lz > CHUNK_SIZE - 3) return;
      const baseB = getB(lx, GROUND_Y, lz);
      if (baseB !== BLOCK.GRASS && baseB !== BLOCK.SIDEWALK) return;
      if (getB(lx, GROUND_Y + 1, lz) !== BLOCK.AIR) return;
      if (isBlockedByBuilding(wx, wz)) return;

      const h = 4 + Math.floor(hash2D(wx, wz, this.seed + 51) * 3);
      const logB = type === 'birch' ? BLOCK.BIRCH_LOG : BLOCK.OAK_LOG;
      const leafB = type === 'birch' ? BLOCK.BIRCH_LEAVES : BLOCK.OAK_LEAVES;

      for (let dy = 1; dy <= h; dy++) setB(lx, GROUND_Y + dy, lz, logB);
      for (let dy = h - 1; dy <= h + 2; dy++) {
        const rad = dy >= h + 1 ? 1 : 2;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            if (Math.abs(dx) === rad && Math.abs(dz) === rad && dy !== h) continue;
            if (getB(lx + dx, GROUND_Y + dy, lz + dz) === BLOCK.AIR) {
              setB(lx + dx, GROUND_Y + dy, lz + dz, leafB);
            }
          }
        }
      }
    };

    for (let i = 0; i < nearRectRoads.length; i++) {
      const r = nearRectRoads[i];
      const sw = r.sidewalk || 2;
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        const wz = baseZ + lz;
        for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
          const wx = baseX + lx;
          if (r.dir === 'ew') {
            if ((wz === r.z0 - sw || wz === r.z1 + sw) && wx >= r.x0 && wx <= r.x1 && (((wx % 12) + 12) % 12 === 6)) {
              placeTree(lx, lz, r.treeType || 'oak', wx, wz);
            }
          } else {
            if ((wx === r.x0 - sw || wx === r.x1 + sw) && wz >= r.z0 && wz <= r.z1 && (((wz % 12) + 12) % 12 === 6)) {
              placeTree(lx, lz, r.treeType || 'oak', wx, wz);
            }
          }
        }
      }
    }

    for (let i = 0; i < nearParks.length; i++) {
      const p = nearParks[i];
      if (p.style === 'plaza' || p.style === 'ceremonial_lawn') continue;
      const density = p.style === 'grove' ? 0.035 : p.style === 'garden_pavilion' ? 0.018 : 0.012;
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        const wz = baseZ + lz;
        if (wz < p.z0 + 3 || wz > p.z1 - 3) continue;
        for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
          const wx = baseX + lx;
          if (wx < p.x0 + 3 || wx > p.x1 - 3) continue;
          if (hash2D(wx, wz, this.seed + 881) < density) {
            placeTree(lx, lz, hash2D(wx, wz, 882) < 0.35 ? 'birch' : 'oak', wx, wz);
          }
        }
      }
    }

    for (let i = 0; i < nearLakes.length; i++) {
      const l = nearLakes[i];
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        const wz = baseZ + lz;
        if (wz < l.z0 - 3 || wz > l.z1 + 3) continue;
        for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
          const wx = baseX + lx;
          if (wx < l.x0 - 3 || wx > l.x1 + 3) continue;
          if (!this.isInsideMingLake(l, wx, wz)) {
            const dx = (wx - l.cx) / (l.rx + 3.0);
            const dz = (wz - l.cz) / (l.rz + 3.0);
            const d2 = dx * dx + dz * dz;
            if (d2 >= 0.92 && d2 <= 1.25 && hash2D(wx, wz, 919) < 0.04) {
              placeTree(lx, lz, 'birch', wx, wz);
            }
          }
        }
      }
    }
  }

  generatePerimeterCityChunk(_chunk, baseX, baseZ, setB) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      const gz = ((wz % 72) + 72) % 72;
      const cellZ = Math.floor(wz / 72);
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const gx = ((wx % 72) + 72) % 72;
        const cellX = Math.floor(wx / 72);

        if (gx < 10 || gz < 10) {
          const isLine = (gx === 5 && gz % 8 < 4) || (gz === 5 && gx % 8 < 4);
          setB(lx, GROUND_Y, lz, isLine ? BLOCK.ASPHALT_LINE : BLOCK.ASPHALT);
        } else if (gx < 13 || gz < 13) {
          setB(lx, GROUND_Y, lz, BLOCK.SIDEWALK);
        } else if (gx >= 18 && gx <= 62 && gz >= 18 && gz <= 62) {
          const bh = 12 + Math.floor(hash2D(cellX, cellZ, 901) * 18);
          const onWall = gx === 18 || gx === 62 || gz === 18 || gz === 62;
          const wallB = hash2D(cellX, cellZ, 902) > 0.5 ? BLOCK.BEIGE_BRICK : BLOCK.CONCRETE_LIGHT;
          for (let y = GROUND_Y + 1; y <= GROUND_Y + bh; y++) {
            const ry = y - GROUND_Y;
            if (onWall) {
              const isWin = (ry % 3 === 2) && (((gx + gz) % 4) === 1 || ((gx + gz) % 4) === 2);
              setB(lx, y, lz, isWin ? BLOCK.GLASS_CURTAIN : wallB);
            } else if (y === GROUND_Y + bh) {
              setB(lx, y, lz, BLOCK.CONCRETE_DARK);
            }
          }
        }
      }
    }
  }

  finalizeChunk(chunk, baseX, baseZ, modifiedBlocks) {
    if (modifiedBlocks && modifiedBlocks.size > 0) {
      for (const [k, bid] of modifiedBlocks) {
        const [mx, my, mz] = k.split(',').map(Number);
        if (Math.floor(mx / CHUNK_SIZE) === chunk.cx && Math.floor(mz / CHUNK_SIZE) === chunk.cz) {
          const lx = ((mx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
          const lz = ((mz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
          if (my >= 0 && my < CHUNK_HEIGHT) chunk.blocks[blockIndex(lx, my, lz)] = bid;
        }
      }
    }

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        let topY = GROUND_Y;
        for (let y = CHUNK_HEIGHT - 1; y >= 1; y--) {
          const b = chunk.blocks[blockIndex(lx, y, lz)];
          if (b !== BLOCK.AIR && b !== BLOCK.TALL_GRASS && b !== BLOCK.FLOWER_RED && b !== BLOCK.FLOWER_YELLOW && b !== BLOCK.FLOWER_BLUE) {
            topY = y;
            break;
          }
        }
        chunk.heightMap[lz * CHUNK_SIZE + lx] = topY;
      }
    }
  }
}
