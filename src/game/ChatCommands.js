import { BLOCK, ITEM, BLOCK_DEFS, getItemInfo } from '../core/constants.js';

export function executeChatCommand(game, text) {
  if (!text.startsWith('/')) {
    game.ui.pushMessage(`💬 玩家: ${text}`);
    return;
  }
  const parts = text.slice(1).trim().split(/\s+/);
  const cmd = parts[0].toLowerCase();

  if (cmd === 'time' && parts[1] === 'set' && parts[2]) {
    game.sky.setTimePreset(parts[2]);
    game.ui.pushMessage(`⏰ 时间已设置为 ${parts[2]}`);
  } else if (cmd === 'time' && parts[1] === 'speed' && parts[2] !== undefined) {
    const mult = parseFloat(parts[2]);
    if (!Number.isNaN(mult)) {
      game.sky.setTimeSpeed(mult);
      game.ui.syncSettingsUI();
      game.ui.pushMessage(`⏱ 时间流逝速率已设为 ${game.sky.timeSpeedMultiplier.toFixed(2).replace(/\.00$/, '')}×`);
    } else {
      game.ui.pushMessage('📖 用法：/time speed <0~30倍率>，例如 /time speed 5');
    }
  } else if (cmd === 'weather' && parts[1]) {
    game.sky.setWeather(parts[1] === 'rain' ? 'rain' : 'clear');
    game.ui.pushMessage(`🌦 天气已切换为 ${parts[1] === 'rain' ? '降雨' : '晴朗'}`);
  } else if (cmd === 'gamemode' || cmd === 'gm') {
    const m = parts[1] === 'creative' || parts[1] === '1' || parts[1] === 'c' ? 'creative' : 'survival';
    game.player.gamemode = m;
    if (m === 'survival') game.player.isFlying = false;
    game.ui.renderVitals(true);
    game.ui.pushMessage(`🎮 游戏模式已设为 ${m}`);
  } else if (cmd === 'tp' && parts.length >= 2) {
    if (parts.length >= 4 && !Number.isNaN(parseFloat(parts[1])) && !Number.isNaN(parseFloat(parts[2])) && !Number.isNaN(parseFloat(parts[3]))) {
      const x = parseFloat(parts[1]), y = parseFloat(parts[2]), z = parseFloat(parts[3]);
      game.chunkStream.ensureImmediateAround(x, z);
      game.player.position.set(x, y, z);
      game.player.velocity.set(0, 0, 0);
      game.player.fallStartY = y;
      game.chunkStream.invalidatePlayerChunk();
      game.ui.pushMessage(`✨ 已传送到 (${x}, ${y}, ${z})`);
    } else {
      const landmarkQuery = parts.slice(1).join(' ');
      if (!game.teleportToLandmark(landmarkQuery)) {
        game.ui.pushMessage(`❓ 未找到地标 "${landmarkQuery}"，输入 /landmarks 查看可用地标`);
      }
    }
  } else if (cmd === 'landmarks') {
    const lms = game.world.getLandmarks();
    if (lms.length === 0) {
      game.ui.pushMessage('🗺 当前随机世界暂无预设地标');
    } else {
      game.ui.pushMessage(`📍 可用地标：${lms.map((l) => l.aliases?.[0] || l.name).join('、')}`);
    }
  } else if (cmd === 'mobs' && parts[1]) {
    const mode = parts[1].toLowerCase();
    if (mode === 'off' || mode === 'none') {
      game.setMobSpawnOptions({ spawnPassiveMobs: false, spawnHostileMobs: false }, true);
      game.ui.pushMessage('🚫 已关闭所有怪物与野生生物生成并清理现有生物');
    } else if (mode === 'peaceful') {
      game.setMobSpawnOptions({ spawnPassiveMobs: true, spawnHostileMobs: false }, true);
      game.ui.pushMessage('🕊 已切换为和平模式（仅生成野生动物，不刷夜晚僵尸）');
    } else if (mode === 'on' || mode === 'all') {
      game.setMobSpawnOptions({ spawnPassiveMobs: true, spawnHostileMobs: true }, false);
      game.ui.pushMessage('🐾 已开启全部生物与夜晚怪物生成');
    } else {
      game.ui.pushMessage('📖 用法：/mobs off | peaceful | on');
    }
  } else if (cmd === 'give' && parts[1]) {
    const name = parts[1].toUpperCase();
    const count = Math.max(1, Math.min(64, parseInt(parts[2] || '16', 10)));
    const id = BLOCK[name] ?? ITEM[name];
    if (id) {
      game.player.addItem(id, count);
      game.ui.renderHotbar();
      game.ui.pushMessage(`🎁 已给予 ${getItemInfo(id)?.name || name} ×${count}`);
    } else {
      game.ui.pushMessage(`❓ 未找到物品 "${parts[1]}"，可尝试 diamond / tnt / glowstone / torch`);
    }
  } else if (cmd === 'setblock' && parts[1]) {
    const name = parts[1].toUpperCase();
    const id = BLOCK[name];
    if (id !== undefined) {
      const bx = parts.length >= 5 ? Math.floor(parseFloat(parts[2])) : Math.floor(game.player.position.x);
      const by = parts.length >= 5 ? Math.floor(parseFloat(parts[3])) : Math.floor(game.player.position.y);
      const bz = parts.length >= 5 ? Math.floor(parseFloat(parts[4])) : Math.floor(game.player.position.z);
      if (game.setWorldBlockSynced(bx, by, bz, id)) {
        game.ui.pushMessage(`🧱 已在 (${bx}, ${by}, ${bz}) 放置 ${BLOCK_DEFS[id]?.name || name}`);
      } else {
        game.ui.pushMessage(`⚠️ 无法在 (${bx}, ${by}, ${bz}) 放置方块（区块未加载或坐标越界）`);
      }
    } else {
      game.ui.pushMessage(`❓ 未知方块 "${parts[1]}"，可尝试 torch / glowstone / glass / tnt`);
    }
  } else if (cmd === 'seed') {
    game.ui.pushMessage(`🌱 当前世界种子: ${game.world.seedString}`);
  } else {
    game.ui.pushMessage('📖 指令: /time set day|sunset|night | /weather clear|rain | /gamemode creative|survival | /mobs off|peaceful|on | /tp <地标或xyz> | /landmarks');
  }
}
