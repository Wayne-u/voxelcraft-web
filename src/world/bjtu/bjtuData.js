// Beijing Jiaotong University (北京交通大学 · 北京校区) 1:1 Surveyed Blueprint Data
// Coordinate system: 1 voxel = 1 meter, aligned to BJTU Main Campus principal orthogonal axis.
// Origin (x = 0, z = 0): Intersection of Siyuan/Jingshun Road (N-S ceremonial spine) & Ginkgo Avenue (E-W).
// -Z = Campus North (toward Xueyuan South Rd), +Z = Campus South (toward South Gate & East Campus)
// -X = Campus West (toward Daliushu Rd), +X = Campus East (toward Jiaoda East Rd & Beijing North Railway)
// Ground elevation GROUND_Y = 44; Water surface = WATER_LEVEL (42) for real-time planar reflections.

export const GROUND_Y = 44;

export const CAMPUS_BOUNDS = {
  minX: -460,
  maxX: 640,
  minZ: -500,
  maxZ: 560,
};

// Axis-aligned campus & urban avenues
export const RECT_ROADS = [
  // === East-West Avenues ===
  { id: 'xueyuan_south', name: '学院南路', x0: -460, z0: -460, x1: 640, z1: -444, dir: 'ew', arterial: true, sidewalk: 4, treeType: 'oak' },
  { id: 'north_corridor', name: '家属区北通道', x0: -112, z0: -242, x1: 435, z1: -234, dir: 'ew', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'zhixing_ave', name: '知行大道', x0: -342, z0: -112, x1: 438, z1: -100, dir: 'ew', arterial: false, sidewalk: 3, treeType: 'oak' },
  { id: 'ginkgo_ave', name: '银杏大道', x0: -292, z0: -5, x1: 335, z1: 5, dir: 'ew', arterial: false, sidewalk: 3, treeType: 'birch' },
  { id: 'wutong_ave', name: '梧桐大道 / 芳华路', x0: -292, z0: 100, x1: 386, z1: 108, dir: 'ew', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'tianyou_ave', name: '天佑大道', x0: -242, z0: 186, x1: 236, z1: 194, dir: 'ew', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'east_campus_mid', name: '东校区中路', x0: 165, z0: 406, x1: 416, z1: 413, dir: 'ew', arterial: false, sidewalk: 2, treeType: 'oak' },

  // === North-South Avenues ===
  { id: 'daliushu_rd', name: '大柳树路', x0: -360, z0: -460, x1: -342, z1: 96, dir: 'ns', arterial: true, sidewalk: 4, treeType: 'oak' },
  { id: 'west_dorm_rd', name: '西苑路', x0: -292, z0: -100, x1: -285, z1: 165, dir: 'ns', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'chuanxi_rd', name: '传习路', x0: -112, z0: -258, x1: -104, z1: 190, dir: 'ns', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'siyuan_rd', name: '思源路 / 京顺路 / 北交大南门路', x0: -4, z0: -112, x1: 4, z1: 286, dir: 'ns', arterial: false, sidewalk: 3, treeType: 'birch' },
  { id: 'minghu_rd', name: '明湖路', x0: 78, z0: -215, x1: 85, z1: 5, dir: 'ns', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'hongguoyuan_rd', name: '红果园路', x0: 148, z0: -235, x1: 156, z1: 192, dir: 'ns', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'keyuan_rd', name: '科苑路', x0: 325, z0: -100, x1: 333, z1: 150, dir: 'ns', arterial: false, sidewalk: 2, treeType: 'oak' },
  { id: 'jiaoda_east_rd', name: '交大东路', x0: 435, z0: -460, x1: 451, z1: 540, dir: 'ns', arterial: true, sidewalk: 4, treeType: 'oak' },
  { id: 'shangyuancun_rd', name: '上园村路', x0: 155, z0: 254, x1: 165, z1: 435, dir: 'ns', arterial: false, sidewalk: 3, treeType: 'oak' },
];

// Diagonal / angled urban arterials (rasterized via exact point-to-segment distance)
export const SEGMENT_ROADS = [
  // 高粱桥斜街 (sweeping NW -> SE along SW & South border past 柳树馆桥/慈献寺桥 and East Campus South Gate)
  { id: 'gaoliangqiao_1', name: '高粱桥斜街', x0: -351, z0: 90, x1: -210, z1: 235, halfW: 9, sidewalk: 3, arterial: true },
  { id: 'gaoliangqiao_2', name: '高粱桥斜街（柳树馆桥）', x0: -210, z0: 235, x1: -10, z1: 335, halfW: 9, sidewalk: 3, arterial: true },
  { id: 'gaoliangqiao_3', name: '高粱桥斜街（慈献寺桥）', x0: -10, z0: 335, x1: 210, z1: 430, halfW: 9, sidewalk: 3, arterial: true },
  { id: 'gaoliangqiao_4', name: '高粱桥斜街（东校区南门）', x0: 210, z0: 430, x1: 470, z1: 535, halfW: 9, sidewalk: 3, arterial: true },

  // 交通大学路 (connecting South Gate / Jiayuan northeastward to Jiaoda East Rd & Beijing North Station)
  { id: 'jiaodalu_1', name: '交通大学路', x0: -24, z0: 290, x1: 200, z1: 245, halfW: 7, sidewalk: 3, arterial: true },
  { id: 'jiaodalu_2', name: '交通大学路', x0: 200, z0: 245, x1: 443, z1: 200, halfW: 7, sidewalk: 3, arterial: true },
  { id: 'jiaodalu_3', name: '交通大学路（东段）', x0: 443, z0: 200, x1: 635, z1: 168, halfW: 7, sidewalk: 3, arterial: true },
];

// Water bodies (surface strictly at WATER_LEVEL = 42, bed at 39..41)
export const LAKES = [
  {
    id: 'minghu',
    name: '明湖',
    cx: 117,
    cz: -52,
    rx: 25,
    rz: 37,
    x0: 88,
    z0: -94,
    x1: 146,
    z1: -10,
    bridgeZ: -52,
    pavilionX: 132,
    pavilionZ: -52,
  },
];

// Zhuan River (转河) canal & Jingbao/Line-13 Railway Corridor on far east
export const EAST_CORRIDOR = {
  riverX0: 548,
  riverX1: 564,
  railX0: 574,
  railX1: 604,
  zMin: -460,
  zMax: 550,
};

// Sports fields & stadiums (1:1 surveyed dimensions)
export const SPORTS_FIELDS = [
  // 西操场 (Standard 400m oval track: 154m N-S x 88m E-W)
  {
    id: 'west_stadium',
    name: '西操场（主田径场）',
    type: 'oval_track',
    x0: -288,
    z0: -262,
    x1: -200,
    z1: -108,
    trackWidth: 10,
    grandstand: { x0: -304, z0: -215, x1: -288, z1: -155, facing: 'east' },
  },
  // 网球场 (4 acrylic blue tennis courts south of Natatorium)
  {
    id: 'tennis_courts',
    name: '网球场',
    type: 'tennis',
    x0: -194,
    z0: -142,
    x1: -120,
    z1: -114,
  },
  // 逸夫操场 (East-central turf + basketball courts)
  {
    id: 'yifu_field',
    name: '逸夫操场',
    type: 'turf_combo',
    x0: 236,
    z0: -94,
    x1: 350,
    z1: -22,
  },
  // 西区南篮球场 (North of Dorm 2, south of Tianyou Hall)
  {
    id: 'tianyou_court',
    name: '南区篮球场',
    type: 'basketball',
    x0: -84,
    z0: 168,
    x1: -36,
    z1: 184,
  },
  // 东区操场 (East Campus stadium track + turf)
  {
    id: 'east_stadium',
    name: '东区操场',
    type: 'oval_track',
    x0: 270,
    z0: 280,
    x1: 355,
    z1: 404,
    trackWidth: 8,
  },
  // 东区游泳池
  {
    id: 'east_pool',
    name: '东区游泳池',
    type: 'pool',
    x0: 184,
    z0: 268,
    x1: 214,
    z1: 300,
  },
  // 北交大附中第二分校操场 (West of Daliushu Rd)
  {
    id: 'fuzhong_west_field',
    name: '北交大附中第二分校操场',
    type: 'oval_track',
    x0: -438,
    z0: -140,
    x1: -376,
    z1: -48,
    trackWidth: 6,
  },
];

// Parks, lawns, gardens & plazas
export const PARKS = [
  { id: 'siyuan_lawn', name: '思源大草坪', x0: -98, z0: 10, x1: -10, z1: 96, style: 'ceremonial_lawn' },
  { id: 'qijiao_lawn', name: '七教南侧草坪', x0: 10, z0: 40, x1: 104, z1: 96, style: 'lawn_trees' },
  { id: 'fanghuayuan', name: '芳华园', x0: 162, z0: 10, x1: 268, z1: 74, style: 'garden_pavilion' },
  { id: 'jixiuyuan', name: '积秀园', x0: -88, z0: 96, x1: -34, z1: 124, style: 'pocket_garden' },
  { id: 'xiaoshulin', name: '小树林与詹天佑雕像', x0: -30, z0: 132, x1: -7, z1: 182, style: 'grove' },
  { id: 'erjiao_lawn', name: '思源北草坪', x0: -96, z0: -72, x1: -14, z1: -58, style: 'lawn_trees' },
  { id: 'south_gate_plaza', name: '南门广场', x0: -32, z0: 226, x1: 32, z1: 276, style: 'plaza' },
];

// Special sculpted campus monuments
export const MONUMENTS = [
  { id: 'zhan_tianyou_statue', name: '詹天佑雕像', x: -16, z: 148, type: 'statue' },
  { id: 'century_bell', name: '世纪之声钟塔', x: 78, z: 104, type: 'bell_tower' },
  { id: 'mao_yisheng_statue', name: '茅以升雕像', x: 159, z: -50, type: 'statue' },
];

// 70+ Surveyed Campus & Immediate Neighbor Buildings
// Styles:
//   'south_gate'       - Iconic purple-brown railway-tunnel arch gate (16m high)
//   'gate_arch'        - Campus East/West/East-South monumental gates
//   'siyuan_main'      - Siyuan Building (10F white concrete + curtain glass + stepped crown + 25m steel spire to y=104)
//   'siyuan_wing'      - Siyuan East Building (modern light stone + glass)
//   'red_brick_classic'- Historic BJTU red-brick teaching buildings with pitched dark-red roof
//   'red_brick_hall'   - Grand red-brick ceremonial hall (Tianyou Hall, Science Hall) with colonnade
//   'library_campus'   - Main Library (red-brick + stone colonnade + glazed reading atrium)
//   'modern_academic'  - Modern light-stone/beige + glass teaching complexes (Yifu, 9th Bldg, Mechanical, Civil)
//   'gym_stadium'      - Curved vaulted roof sports arena (BJTU Gym, Natatorium, East Gym)
//   'dorm_midrise'     - 6-story campus student dormitory with rhythmic balconies
//   'dorm_highrise'    - 14-16 story high-rise apartments (Jiayuan A/C, Jiaoda Jiayuan, Changhewan)
//   'hospital'         - Campus Hospital with white facade & red cross
//   'urban_tower'      - Modern surrounding glass/stone office tower (Ronghui Int'l, Kejiao Bldg)
//   'urban_block'      - Surrounding Beijing Haidian residential / institutional blocks
export const BUILDINGS = [
  // === 1. Iconic Gates ===
  { id: 'south_gate', name: '北京交通大学南门', zone: '南门广场', x0: -14, z0: 212, x1: 14, z1: 226, floors: 4, floorH: 4, style: 'south_gate', roof: 'custom', entranceSide: 'south' },
  { id: 'west_gate', name: '北京交通大学西门', zone: '西门', x0: -342, z0: -112, x1: -332, z1: -100, floors: 2, floorH: 4, style: 'gate_arch', roof: 'flat', entranceSide: 'west' },
  { id: 'east_gate', name: '北京交通大学东门', zone: '东门', x0: 426, z0: -112, x1: 435, z1: -100, floors: 2, floorH: 4, style: 'gate_arch', roof: 'flat', entranceSide: 'east' },
  { id: 'east_campus_gate', name: '东校区南门', zone: '东校区', x0: 296, z0: 468, x1: 318, z1: 478, floors: 2, floorH: 4, style: 'gate_arch', roof: 'flat', entranceSide: 'south' },

  // === 2. Central Ceremonial Core ===
  { id: 'siyuan_main', name: '思源楼', zone: '思源楼', x0: -96, z0: -56, x1: -12, z1: -10, floors: 10, floorH: 4, style: 'siyuan_main', roof: 'siyuan_spire', entranceSide: 'south', courtyard: false },
  { id: 'siyuan_east', name: '思源东楼', zone: '思源东楼', x0: 10, z0: -40, x1: 72, z1: -10, floors: 7, floorH: 4, style: 'siyuan_wing', roof: 'flat', entranceSide: 'south' },
  { id: 'science_hall', name: '科学会堂', zone: '科学会堂', x0: 10, z0: -84, x1: 72, z1: -44, floors: 4, floorH: 4, style: 'red_brick_hall', roof: 'pitched_red', entranceSide: 'west' },
  { id: 'tianyou_hall', name: '天佑会堂', zone: '天佑会堂', x0: -86, z0: 130, x1: -34, z1: 164, floors: 4, floorH: 5, style: 'red_brick_hall', roof: 'pitched_red', entranceSide: 'east' },
  { id: 'library', name: '图书馆', zone: '图书馆', x0: 162, z0: -88, x1: 228, z1: -14, floors: 6, floorH: 4, style: 'library_campus', roof: 'flat', entranceSide: 'west', courtyard: true },
  { id: 'bldg_9', name: '第九教学楼（九教）', zone: '第九教学楼', x0: 22, z0: 114, x1: 138, z1: 178, floors: 6, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'north', courtyard: true },
  { id: 'yifu_bldg', name: '逸夫教学楼 & 研究生院', zone: '逸夫教学楼', x0: 276, z0: 10, x1: 382, z1: 52, floors: 8, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'north', courtyard: true },

  // === 3. Historic & Departmental Academic Buildings ===
  { id: 'bldg_1', name: '一号教学楼', zone: '一号教学楼', x0: 10, z0: -100, x1: 74, z1: -86, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'south' },
  { id: 'bldg_2', name: '二号教学楼', zone: '二号教学楼', x0: -96, z0: -98, x1: -14, z1: -74, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'south' },
  { id: 'bldg_7', name: '第七教学楼', zone: '第七教学楼', x0: 12, z0: 12, x1: 104, z1: 36, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south' },
  { id: 'bldg_5', name: '第五教学楼与东阶梯教室', zone: '第五教学楼', x0: 108, z0: 12, x1: 142, z1: 92, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'west' },
  { id: 'bldg_8', name: '第八教学楼', zone: '第八教学楼', x0: 88, z0: -148, x1: 144, z1: -116, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south' },
  { id: 'transport_hall', name: '运输设备教学馆', zone: '运输设备教学馆', x0: 82, z0: -210, x1: 144, z1: -158, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'south' },
  { id: 'info_center', name: '信息中心', zone: '信息中心', x0: -154, z0: -96, x1: -116, z1: -58, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'east' },
  { id: 'arch_art_bldg', name: '建筑与艺术楼', zone: '建筑与艺术楼', x0: -214, z0: -56, x1: -156, z1: -12, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south' },
  { id: 'mech_lab', name: '机械实验馆', zone: '机械实验馆', x0: 244, z0: 58, x1: 304, z1: 96, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'flat', entranceSide: 'south' },
  { id: 'mech_bldg', name: '机械楼', zone: '机械楼', x0: 312, z0: 58, x1: 382, z1: 96, floors: 6, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south' },
  { id: 'civil_bldg', name: '土木工程楼', zone: '土木工程楼', x0: 306, z0: 114, x1: 388, z1: 146, floors: 6, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'north' },
  { id: 'dorm_1_historic', name: '一号宿舍楼', zone: '红果园片区', x0: 162, z0: 78, x1: 226, z1: 96, floors: 4, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'south' },
  { id: 'hongguoyuan_hotel', name: '红果园宾馆', zone: '红果园宾馆', x0: 162, z0: 112, x1: 228, z1: 148, floors: 6, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'west', courtyard: true },
  { id: 'expert_bldg', name: '专家楼', zone: '红果园片区', x0: 162, z0: 154, x1: 226, z1: 180, floors: 5, floorH: 4, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },
  { id: 'campus_hospital', name: '校医院', zone: '校医院', x0: 364, z0: -158, x1: 422, z1: -116, floors: 4, floorH: 4, style: 'hospital', roof: 'flat', entranceSide: 'south' },

  // === 4. West Sports Arenas ===
  { id: 'bjtu_gym', name: '交大体育馆', zone: '西区体育场馆', x0: -334, z0: -168, x1: -292, z1: -116, floors: 4, floorH: 4, style: 'gym_stadium', roof: 'vault', entranceSide: 'south' },
  { id: 'natatorium', name: '交大游泳馆 / 综合体育馆', zone: '综合体育馆', x0: -194, z0: -252, x1: -122, z1: -148, floors: 5, floorH: 4, style: 'gym_stadium', roof: 'vault', entranceSide: 'south' },

  // === 5. West & Central Student Dormitories ===
  { id: 'dorm_15', name: '15号学生公寓', zone: '西区学生公寓', x0: -214, z0: 10, x1: -124, z1: 32, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'south' },
  { id: 'dorm_8', name: '8号公寓', zone: '西区学生公寓', x0: -214, z0: 42, x1: -124, z1: 62, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'south' },
  { id: 'dorm_7', name: '7号公寓', zone: '西区学生公寓', x0: -214, z0: 70, x1: -124, z1: 92, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'south' },
  { id: 'dorm_12', name: '12号学生公寓', zone: '西区学生公寓', x0: -214, z0: 112, x1: -124, z1: 136, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'south' },
  { id: 'dorm_19', name: '19号学生公寓', zone: '西区学生公寓', x0: -214, z0: 146, x1: -124, z1: 176, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'south' },
  { id: 'dorm_20', name: '20号宿舍楼', zone: '西区学生公寓', x0: -278, z0: 112, x1: -224, z1: 136, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'dorm_22', name: '22号学生公寓', zone: '西区学生公寓', x0: -272, z0: 144, x1: -224, z1: 168, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'xuehuo_bath', name: '学活浴室与食堂', zone: '西区生活区', x0: -282, z0: 12, x1: -224, z1: 92, floors: 4, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'east' },
  { id: 'dorm_2', name: '2号学生公寓', zone: '南区宿舍', x0: -92, z0: 198, x1: -22, z1: 218, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'north' },
  { id: 'dorm_16', name: '16号学生公寓', zone: '北区学生公寓', x0: 162, z0: -216, x1: 220, z1: -176, floors: 7, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },
  { id: 'dorm_18', name: '18号学生公寓', zone: '北区学生公寓', x0: 162, z0: -168, x1: 220, z1: -120, floors: 7, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },

  // === 6. Jiayuan High-Rise Apartments (South-East Main Campus) ===
  { id: 'jiayuan_a', name: '嘉园A座', zone: '嘉园学生公寓', x0: 20, z0: 204, x1: 64, z1: 252, floors: 15, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'west' },
  { id: 'jiayuan_c', name: '嘉园C座', zone: '嘉园学生公寓', x0: 76, z0: 200, x1: 124, z1: 244, floors: 15, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'south' },
  { id: 'jiaoda_jiayuan_1', name: '交大嘉园1号楼', zone: '交大嘉园', x0: 140, z0: 196, x1: 208, z1: 228, floors: 14, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'south' },
  { id: 'jiaoda_jiayuan_2', name: '交大嘉园2号楼', zone: '交大嘉园', x0: 222, z0: 180, x1: 298, z1: 214, floors: 14, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'south' },
  { id: 'jiaoda_jiayuan_3', name: '交大嘉园3号楼', zone: '交大嘉园', x0: 312, z0: 162, x1: 416, z1: 194, floors: 14, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'south' },

  // === 7. North Campus Residential, Changyuan, Xinyuan & Affiliated Middle School ===
  { id: 'yiyuan_1', name: '宜园（52区）1号楼', zone: '北区家属区', x0: -96, z0: -230, x1: -22, z1: -160, floors: 6, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },
  { id: 'xiangyang_office', name: '向阳办公区', zone: '北区办公区', x0: -12, z0: -230, x1: 66, z1: -162, floors: 5, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },
  { id: 'xinyuan_8', name: '新园8-11号楼', zone: '新园家属区', x0: -12, z0: -320, x1: 140, z1: -248, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south', courtyard: true },
  { id: 'fuzhong_south', name: '北京交通大学附属中学（南校区）', zone: '交大附中南校区', x0: 158, z0: -330, x1: 278, z1: -248, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south', courtyard: true },
  { id: 'changyuan_4', name: '畅园4号楼', zone: '畅园', x0: 236, z0: -214, x1: 288, z1: -176, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },
  { id: 'changyuan_2', name: '畅园2号楼', zone: '畅园', x0: 298, z0: -214, x1: 350, z1: -176, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },
  { id: 'changyuan_3', name: '畅园3号楼', zone: '畅园', x0: 236, z0: -164, x1: 294, z1: -124, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },
  { id: 'changyuan_6', name: '畅园6号楼', zone: '畅园', x0: 306, z0: -164, x1: 354, z1: -124, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south' },

  // === 8. Xueyuan Apartments (East of Jiaoda East Rd) ===
  { id: 'xueyuan_1', name: '学苑公寓1-2号楼', zone: '学苑公寓', x0: 460, z0: -240, x1: 496, z1: -170, floors: 8, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },
  { id: 'xueyuan_5', name: '学苑公寓5-7号楼', zone: '学苑公寓', x0: 504, z0: -240, x1: 540, z1: -158, floors: 8, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },
  { id: 'xueyuan_4', name: '学苑公寓4号与8号楼', zone: '学苑公寓', x0: 460, z0: -150, x1: 536, z1: -116, floors: 7, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'west' },
  { id: 'fuxiao_east', name: '交大附小（东校区）', zone: '交大附小', x0: 460, z0: -104, x1: 536, z1: -44, floors: 4, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'west' },

  // === 9. East Campus (北京交通大学东校区 · 高粱桥斜街44号) ===
  { id: 'east_gym', name: '东区体育馆', zone: '东校区', x0: 222, z0: 274, x1: 262, z1: 314, floors: 3, floorH: 4, style: 'gym_stadium', roof: 'vault', entranceSide: 'south' },
  { id: 'east_dorm_5', name: '东5公寓', zone: '东校区宿舍', x0: 194, z0: 320, x1: 256, z1: 336, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'east_dorm_4', name: '东4公寓', zone: '东校区宿舍', x0: 194, z0: 342, x1: 256, z1: 358, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'east_dorm_3', name: '东3公寓', zone: '东校区宿舍', x0: 194, z0: 364, x1: 256, z1: 380, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'east_dorm_2', name: '东2公寓', zone: '东校区宿舍', x0: 194, z0: 386, x1: 256, z1: 402, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'east_dorm_1', name: '东1公寓', zone: '东校区宿舍', x0: 194, z0: 416, x1: 256, z1: 432, floors: 6, floorH: 3, style: 'dorm_midrise', roof: 'flat', entranceSide: 'east' },
  { id: 'east_teach_1', name: '东教一楼', zone: '东校区教学区', x0: 276, z0: 418, x1: 366, z1: 458, floors: 5, floorH: 4, style: 'red_brick_classic', roof: 'pitched_red', entranceSide: 'north' },
  { id: 'east_teach_3', name: '东教三楼', zone: '东校区教学区', x0: 196, z0: 438, x1: 262, z1: 462, floors: 5, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'north' },
  { id: 'east_kejiao', name: '科教大楼', zone: '东校区', x0: 214, z0: 466, x1: 282, z1: 492, floors: 9, floorH: 4, style: 'urban_tower', roof: 'flat', entranceSide: 'north' },
  { id: 'east_canteen', name: '东校区食堂与综合楼', zone: '东校区', x0: 368, z0: 320, x1: 422, z1: 402, floors: 4, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'west' },

  // === 10. Immediate Surrounding Streets & Neighboring Landmarks ===
  // North-West: 中国铁道科学研究院 (CARS) & 铁科院家属区
  { id: 'cars_main', name: '中国铁道科学研究院', zone: '铁科院（校园西北邻）', x0: -328, z0: -432, x1: -130, z1: -278, floors: 6, floorH: 4, style: 'modern_academic', roof: 'flat', entranceSide: 'south', courtyard: true },
  { id: 'cars_res_1', name: '铁科院家属区西', zone: '学院南路南侧', x0: -110, z0: -432, x1: 40, z1: -346, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south', courtyard: true },
  { id: 'cars_res_2', name: '铁科院家属区东', zone: '学院南路南侧', x0: 60, z0: -432, x1: 260, z1: -346, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'south', courtyard: true },
  { id: 'tianheng_xueyuanli', name: '天恒·学院里', zone: '交大东路北口', x0: 300, z0: -432, x1: 420, z1: -346, floors: 11, floorH: 3, style: 'urban_tower', roof: 'flat', entranceSide: 'north' },

  // West of Daliushu Rd: 北交大附中第二分校 & Haidian street blocks
  { id: 'west_street_1', name: '大柳树路西侧办公区', zone: '大柳树路西', x0: -446, z0: -430, x1: -374, z1: -280, floors: 6, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'east' },
  { id: 'west_street_2', name: '大柳树路商住楼', zone: '大柳树路西', x0: -446, z0: -254, x1: -374, z1: -156, floors: 8, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'east' },
  { id: 'west_street_3', name: '大慧寺路东口街区', zone: '大慧寺路东口', x0: -446, z0: -32, x1: -374, z1: 86, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'east' },

  // South of Jiaoda Road / West of Shangyuancun Rd: 上园饭店、台体宾馆、融汇国际
  { id: 'taiti_hotel', name: '台体宾馆', zone: '上园村', x0: 14, z0: 296, x1: 68, z1: 332, floors: 7, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'north' },
  { id: 'shangyuan_hotel', name: '上园饭店', zone: '上园村', x0: 78, z0: 274, x1: 146, z1: 330, floors: 9, floorH: 3, style: 'urban_tower', roof: 'flat', entranceSide: 'north' },
  { id: 'ronghui_intl', name: '融汇国际大厦', zone: '高粱桥斜街', x0: 78, z0: 344, x1: 146, z1: 396, floors: 14, floorH: 3, style: 'urban_tower', roof: 'flat', entranceSide: 'south' },

  // South of Gaoliangqiao Xiejie: 长河湾 & 钻河公馆
  { id: 'changhewan_1', name: '长河湾1号楼', zone: '长河湾', x0: -16, z0: 396, x1: 66, z1: 456, floors: 16, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'north' },
  { id: 'changhewan_2', name: '长河湾2号楼', zone: '长河湾', x0: 82, z0: 446, x1: 168, z1: 506, floors: 16, floorH: 3, style: 'dorm_highrise', roof: 'flat', entranceSide: 'north' },

  // East of Jiaoda East Rd: 交大东路沿街商住与酒店
  { id: 'east_rd_hotel', name: '交大东路商旅楼', zone: '交大东路', x0: 462, z0: 14, x1: 536, z1: 146, floors: 9, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'west', courtyard: true },
  { id: 'east_rd_res', name: '交大东路住宅群', zone: '交大东路', x0: 462, z0: 232, x1: 536, z1: 410, floors: 10, floorH: 3, style: 'urban_block', roof: 'flat', entranceSide: 'west', courtyard: true },
];

// Fast-Travel Campus Landmarks (used by Settings UI & /tp <地标> command)
export const BJTU_LANDMARKS = [
  { id: 'south_gate', name: '南门（正门）', aliases: ['南门', '正门', 'nanmen'], x: 0.5, y: GROUND_Y + 1.1, z: 236.5, yaw: 0, pitch: -0.06 },
  { id: 'siyuan', name: '思源楼 & 思源大草坪', aliases: ['思源楼', '思源', 'siyuan'], x: -54.5, y: GROUND_Y + 1.1, z: 16.5, yaw: 0, pitch: 0.22 },
  { id: 'minghu', name: '明湖 & 明湖亭', aliases: ['明湖', 'minghu', '湖'], x: 87.5, y: GROUND_Y + 1.1, z: -52.5, yaw: -Math.PI / 2, pitch: -0.04 },
  { id: 'library', name: '图书馆', aliases: ['图书馆', 'library', 'tushuguan'], x: 154.5, y: GROUND_Y + 1.1, z: -50.5, yaw: -Math.PI / 2, pitch: 0.08 },
  { id: 'fanghuayuan', name: '芳华园', aliases: ['芳华园', 'fanghuayuan'], x: 215.5, y: GROUND_Y + 1.1, z: 42.5, yaw: 0, pitch: -0.04 },
  { id: 'tianyou', name: '天佑会堂 & 詹天佑雕像', aliases: ['天佑会堂', '詹天佑', 'tianyou'], x: -16.5, y: GROUND_Y + 1.1, z: 160.5, yaw: 0.65, pitch: 0.06 },
  { id: 'bldg_9', name: '第九教学楼（九教）', aliases: ['九教', '第九教学楼', '世纪钟'], x: 78.5, y: GROUND_Y + 1.1, z: 96.5, yaw: Math.PI, pitch: 0.08 },
  { id: 'yifu', name: '逸夫教学楼', aliases: ['逸夫楼', '逸夫教学楼', 'yifu'], x: 328.5, y: GROUND_Y + 1.1, z: -4.5, yaw: Math.PI, pitch: 0.12 },
  { id: 'west_stadium', name: '西操场（400m田径场）', aliases: ['西操场', '主操场', '操场', 'stadium'], x: -244.5, y: GROUND_Y + 1.1, z: -116.5, yaw: 0, pitch: 0.04 },
  { id: 'natatorium', name: '综合体育馆 / 游泳馆', aliases: ['体育馆', '综合体育馆', '游泳馆'], x: -158.5, y: GROUND_Y + 1.1, z: -118.5, yaw: 0, pitch: 0.08 },
  { id: 'hongguoyuan', name: '红果园宾馆', aliases: ['红果园', '红果园宾馆'], x: 152.5, y: GROUND_Y + 1.1, z: 130.5, yaw: -Math.PI / 2, pitch: 0.08 },
  { id: 'mech_bldg', name: '机械楼 & 土木工程楼', aliases: ['机械楼', '土木楼', '土木工程楼'], x: 329.5, y: GROUND_Y + 1.1, z: 104.5, yaw: 0.4, pitch: 0.08 },
  { id: 'east_gate', name: '东门 & 交大东路', aliases: ['东门', '交大东路', 'dongmen'], x: 443.5, y: GROUND_Y + 1.1, z: -106.5, yaw: Math.PI / 2, pitch: 0.02 },
  { id: 'jiayuan', name: '嘉园学生公寓', aliases: ['嘉园', '嘉园公寓', 'jiayuan'], x: 42.5, y: GROUND_Y + 1.1, z: 266.5, yaw: 0, pitch: 0.18 },
  { id: 'east_campus', name: '东校区（东区操场）', aliases: ['东校区', '东区操场', '东区'], x: 312.5, y: GROUND_Y + 1.1, z: 410.5, yaw: 0, pitch: 0.06 },
  { id: 'east_teach_1', name: '东校区·东教一楼', aliases: ['东教一楼', '东教一', '东教三楼'], x: 318.5, y: GROUND_Y + 1.1, z: 410.5, yaw: Math.PI, pitch: 0.10 },
  { id: 'aerial_view', name: '高空俯瞰（思源中轴）', aliases: ['俯瞰', '鸟瞰', 'aerial'], x: 20.5, y: 112.0, z: 120.5, yaw: 0.18, pitch: -0.58 },
];
