# VoxelCraft Web

基于 **Three.js** 与 **WebGL2 自定义 PBR 光影管线** 构建的网页版体素沙盒游戏（我的世界高画质光影网页版），内置 **北京交通大学（北京校区）1:1 测绘还原地图** 与 **无限随机生物群系世界**。

## 光影与特性预览

以下预览图均在默认 **极致光影（Ultra）** 预设与 **2560×1440 (2K)** 分辨率下实时渲染截取，涵盖清晨、正午、白昼、黄昏、夜晚以及静态 3D 测绘建图：

| 清晨 · 明湖动态水体与实时平面反射 | 正午 · 北交大校园全景与体积云光影 |
| :---: | :---: |
| ![清晨明湖动态水体与实时反射](docs/screenshots/minghu-dawn.png) | ![正午北交大校园全景与体积云](docs/screenshots/bjtu-noon-panorama.png) |
| 6 频段动态风浪水体、实时平面反射、交互涟漪与朝阳丁达尔光柱 | 双级联阴影（CSM）、RDR2 双层体积云、云影投射与 24 区块远景 LOD |

| 白昼 · 随机世界水体折射与实时倒影 | 黄昏 · 随机无限世界与体积光散射 |
| :---: | :---: |
| ![白昼随机世界水体与倒影](docs/screenshots/procedural-water.png) | ![黄昏随机无限世界与体积光](docs/screenshots/procedural-sunset.png) |
| 自然淡水光学吸收、水下沙床折射焦散、蓝天体积云倒影与交互涟漪 | 无限随机生物群系、日落大气散射、3D 体积光（God Rays）与泛光 |

| 夜晚 · 星空银河与动态点光源阴影 | 静态 3D 区域测绘建图与模型导出 |
| :---: | :---: |
| ![夜晚星空银河与动态点光源阴影](docs/screenshots/campus-night-lighting.png) | ![静态 3D 区域测绘建图](docs/screenshots/static-3d-mapping.png) |
| 解析星空与银河、3D 体素 DDA 动态点光源阴影、夜景水面反射与泛光 | 1m 精细体素静态 3D 建图、长焦正交建筑视角、测绘网格与 PNG/OBJ 导出 |

## 核心特性

- **双世界模式**：
  - **北京交通大学（北京校区）**：1:1 测绘比例还原主校区、东校区、明湖及周边街道，支持地标快捷传送（`/tp 明湖`、`/landmarks`）。
  - **标准随机世界**：基于种子生成的无限生物群系地形，支持创造模式与生存模式（采集、合成、熔炼、生物与天气）。
- **WebGL2 极致光影渲染管线**：
  - **动态湖泊水体着色器**：6 频段解析风浪波谱、浑浊淡水光学吸收、GGX 太阳高光、实时平面反射、水下焦散、雨天积水与 16 组实时交互水波涟漪。
  - **体积云与大气天空**：预计算 `64³` / `32³` 3D 噪声纹理驱动的 RDR2 双层体积云（半分辨率 Early-Z 时域重投影 + 地面云影），以及全时段解析大气散射、太阳/月亮与银河星空。
  - **阴影与局部光照**：双级联方向光软阴影（Dual-Cascade CSM）、`64×48×64` 3D 体素 DDA 动态点光源阴影（最多 8 盏实时点光源）、手持光源、SSAO、体素环境光遮蔽（Voxel AO）、Bounce GI 与接触阴影。
  - **电影级 HDR 后处理**：3D 体积光（丁达尔效应 / Sun Shafts）、自适应泛光（Bloom）与 ACES Fitted 色调映射。
- **高清 PBR 纹理与高性能区块调度**：
  - `64×64` 程序化 PBR `DataArrayTexture` 材质图集。
  - 双层不相交区块流式加载（近景 Web Worker 多线程异步网格构建 + 远景 3×3 超级区域 `FarLodBuilder`）与 IndexedDB 本地存档持久化。
- **静态 3D 查看与导出**：内置静态 3D 区域测绘查看器（`Static3DViewer`），支持高分辨率 PNG 截图与 OBJ 模型导出（`Region3DExporter`）。

## 快速开始

### 环境要求

- Node.js 18+

### 安装与运行

```bash
npm install
npm run dev
```

默认开发服务器地址：`http://127.0.0.1:5173`

### 构建与预览

```bash
npm run build
npm run preview
```

## 项目结构

```text
src/
├── main.js               # 应用入口
├── Game.js               # 游戏主循环与系统协调
├── core/                 # 常量定义与确定性噪声算法
├── game/                 # 画质配置、双层区块流式调度、方块交互与聊天指令
├── world/                # 世界数据、Worker 网格构建、Far-LOD 与 BJTU 校园生成器
├── graphics/             # 多通道 HDR 渲染管线、GLSL 着色器、体积云纹理、PBR 图集与阴影
├── entities/             # 玩家物理/视角模型、生物与粒子掉落物
├── ui/                   # HUD、设置面板、背包合成/熔炼界面
├── audio/                # Web Audio 程序化音效引擎
├── storage/              # IndexedDB 存档持久化
└── tools/                # 静态 3D 区域查看器与 PNG/OBJ 导出工具
```

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
