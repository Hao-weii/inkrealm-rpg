// 自動化試玩測試掛鉤：僅在 ?test=1 或開發模式由 App 掛載，正式遊玩不暴露。
import type { Game } from '../game/game';
import { BIOMES } from '../world/biomes';

export interface RpgDebugState {
  scene: 'title' | 'game';
  biome: string | null;
  seed: number | null;
  timeOfDay: number | null;
  player: {
    classId: string;
    x: number;
    z: number;
    y: number;
    hp: number;
    maxHp: number;
    level: number;
    xp: number;
    /** 本作貨幣為靈石（無金幣） */
    stones: number;
    potions: number;
    alive: boolean;
    kills: number;
  } | null;
  /** 本作目前無任務系統，固定回傳空陣列，介面先行保留 */
  quests: never[];
  inventory: { name: string; slot: string; tier: number; level: number }[];
  monstersAlive: number;
  monstersNearby: number;
}

export interface RpgDebug {
  state(): RpgDebugState;
  teleport(x: number, z: number): boolean;
  setHp(n: number): boolean;
  setStones(n: number): boolean;
  spawnCombat(): boolean;
}

declare global {
  interface Window {
    render_game_to_text?: () => string;
    __RPG_DEBUG__?: RpgDebug;
  }
}

const round = (n: number): number => Math.round(n * 100) / 100;

export function debugState(game: Game | null): RpgDebugState {
  if (!game) {
    return {
      scene: 'title',
      biome: null,
      seed: null,
      timeOfDay: null,
      player: null,
      quests: [],
      inventory: [],
      monstersAlive: 0,
      monstersNearby: 0,
    };
  }
  const p = game.player;
  const alive = game.monsters.filter((m) => m.alive);
  return {
    scene: 'game',
    biome: BIOMES[game.biomeHere()]?.name ?? String(game.biomeHere()),
    seed: game.seed,
    timeOfDay: round(game.timeOfDay),
    player: {
      classId: p.classId,
      x: round(p.x),
      z: round(p.z),
      y: round(p.y),
      hp: round(p.hp),
      maxHp: round(p.stats.maxHp),
      level: p.level,
      xp: round(p.xp),
      stones: p.stones,
      potions: p.potions,
      alive: p.alive,
      kills: p.kills,
    },
    quests: [],
    inventory: p.inventory.map((it) => ({ name: it.name, slot: it.slot, tier: it.tier, level: it.level })),
    monstersAlive: alive.length,
    monstersNearby: alive.filter((m) => Math.hypot(m.x - p.x, m.z - p.z) <= 20).length,
  };
}

let spawnSeq = 0;

/** 掛載測試掛鉤；回傳卸載函式。getGame 讓掛鉤永遠讀到目前的遊戲實例。 */
export function installDebugHooks(getGame: () => Game | null): () => void {
  const debug: RpgDebug = {
    state: () => debugState(getGame()),
    teleport: (x, z) => {
      const game = getGame();
      if (!game || !Number.isFinite(x) || !Number.isFinite(z)) return false;
      game.player.x = x;
      game.player.z = z;
      game.player.y = game.groundY(x, z);
      return true;
    },
    setHp: (n) => {
      const game = getGame();
      if (!game || !Number.isFinite(n)) return false;
      game.player.hp = Math.max(1, Math.min(game.player.stats.maxHp, n));
      return true;
    },
    setStones: (n) => {
      const game = getGame();
      if (!game || !Number.isFinite(n)) return false;
      game.player.stones = Math.max(0, Math.floor(n));
      return true;
    },
    spawnCombat: () => {
      const game = getGame();
      if (!game) return false;
      const p = game.player;
      // 在玩家前方 6 單位生成一隻與玩家同級的妖獸；避開阻擋格，逐方向嘗試
      for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, -4]] as const) {
        const x = p.x + dx;
        const z = p.z + dz;
        if (game.isBlocked(x, z)) continue;
        const m = game.spawnMonster(
          { x, z, biome: game.biomeHere(), level: Math.max(1, p.level), seed: (game.seed ^ (0x9e3779b9 + ++spawnSeq)) >>> 0 },
          `debug#${spawnSeq}`,
        );
        if (m) {
          m.brain.state = 'chase';
          return true;
        }
      }
      return false;
    },
  };
  window.__RPG_DEBUG__ = debug;
  window.render_game_to_text = () => JSON.stringify(debugState(getGame()));
  return () => {
    if (window.__RPG_DEBUG__ === debug) delete window.__RPG_DEBUG__;
    delete window.render_game_to_text;
  };
}
