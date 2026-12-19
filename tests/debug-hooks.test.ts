// 自動化試玩掛鉤 + 無瀏覽器環境的模擬試玩（遊戲核心不依賴 DOM，可在 Node 全程跑）。
import { describe, expect, it } from 'vitest';
import { Game, MERCHANT_POS } from '../src/game/game';
import { emptyInput } from '../src/game/input';
import { debugState, installDebugHooks } from '../src/ui/debugHooks';
import { readUrlFlags } from '../src/ui/config';

function stubWindow(): Record<string, unknown> {
  const w: Record<string, unknown> = {};
  (globalThis as { window?: unknown }).window = w;
  return w;
}

describe('debug hooks', () => {
  it('?test=1 才啟用測試模式', () => {
    expect(readUrlFlags('?test=1').test).toBe(true);
    expect(readUrlFlags('?test=0').test).toBe(false);
    expect(readUrlFlags('').test).toBe(false);
  });

  it('render_game_to_text 回傳場景、座標、血量、靈石、任務與背包 JSON', () => {
    const w = stubWindow();
    const game = new Game({ seed: 42, classId: 'sword' });
    const uninstall = installDebugHooks(() => game);
    const render = w.render_game_to_text as () => string;
    const state = JSON.parse(render());
    expect(state.scene).toBe('game');
    expect(state.player.x).toBeCloseTo(game.player.x);
    expect(state.player.hp).toBeGreaterThan(0);
    expect(state.player.maxHp).toBeGreaterThanOrEqual(state.player.hp);
    expect(state.player.stones).toBe(game.player.stones);
    expect(state.quests).toEqual([]);
    expect(Array.isArray(state.inventory)).toBe(true);
    uninstall();
    expect(w.render_game_to_text).toBeUndefined();
    expect(w.__RPG_DEBUG__).toBeUndefined();
  });

  it('標題畫面（無遊戲）回傳 title 場景', () => {
    expect(debugState(null).scene).toBe('title');
    expect(debugState(null).player).toBeNull();
  });

  it('__RPG_DEBUG__ 傳送、改數值（夾範圍）與觸發戰鬥', () => {
    const w = stubWindow();
    const game = new Game({ seed: 42, classId: 'sword' });
    installDebugHooks(() => game);
    const dbg = w.__RPG_DEBUG__ as {
      teleport(x: number, z: number): boolean;
      setHp(n: number): boolean;
      setStones(n: number): boolean;
      spawnCombat(): boolean;
      state(): ReturnType<typeof debugState>;
    };
    expect(dbg.teleport(10, 12)).toBe(true);
    expect(game.player.x).toBe(10);
    expect(game.player.z).toBe(12);
    expect(dbg.setHp(999999)).toBe(true);
    expect(game.player.hp).toBe(game.player.stats.maxHp);
    expect(dbg.setHp(-5)).toBe(true);
    expect(game.player.hp).toBe(1);
    expect(dbg.setStones(-3)).toBe(true);
    expect(game.player.stones).toBe(0);
    const before = dbg.state().monstersAlive;
    expect(dbg.spawnCombat()).toBe(true);
    expect(dbg.state().monstersAlive).toBe(before + 1);
    expect(dbg.state().monstersNearby).toBeGreaterThan(0);
  });
});

describe('模擬試玩（15 秒遊戲時間）', () => {
  it('四方向移動、商人互動、戰鬥結算與數值變化', () => {
    const w = stubWindow();
    const game = new Game({ seed: 42, classId: 'sword' });
    installDebugHooks(() => game);
    const dbg = w.__RPG_DEBUG__ as { teleport(x: number, z: number): boolean; spawnCombat(): boolean };
    const step = (seconds: number, input = emptyInput()) => {
      const frames = Math.round(seconds * 60);
      for (let i = 0; i < frames; i++) game.update(1 / 60, input);
    };

    // 四方向移動：每方向 1 秒，座標應有明顯位移（碰撞擋住時至少不 NaN）
    for (const move of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      dbg.teleport(0, 3);
      const [x0, z0] = [game.player.x, game.player.z];
      step(1, { ...emptyInput(), move: [move[0], move[1]] });
      const moved = Math.hypot(game.player.x - x0, game.player.z - z0);
      expect(Number.isFinite(game.player.x)).toBe(true);
      expect(moved).toBeGreaterThan(0.5);
    }

    // NPC 互動：傳送到坊市掌櫃旁，互動應開啟商店
    dbg.teleport(MERCHANT_POS[0] + 1, MERCHANT_POS[1]);
    expect(game.interactHint()).toContain('坊市掌櫃');
    expect(game.interact()).toBe('shop');

    // 戰鬥：生成妖獸，持續普攻 8 秒，妖獸應受傷或死亡，玩家狀態保持有限值
    dbg.teleport(0, 3);
    expect(dbg.spawnCombat()).toBe(true);
    const monster = game.monsters[game.monsters.length - 1];
    const hp0 = monster.hp;
    for (let i = 0; i < 8 * 60 && monster.alive; i++) {
      game.update(1 / 60, { ...emptyInput(), attack: true, aim: [monster.x, monster.z] });
    }
    expect(monster.hp).toBeLessThan(hp0);
    expect(Number.isFinite(game.player.hp)).toBe(true);

    // 數值變化：受傷後喝回春丹，血量上升、丹藥減少
    game.player.hp = Math.max(1, game.player.stats.maxHp * 0.3);
    game.player.potionCd = 0;
    const potions0 = game.player.potions;
    const hpBefore = game.player.hp;
    game.drinkPotion();
    expect(game.player.potions).toBe(potions0 - 1);
    expect(game.player.hp).toBeGreaterThan(hpBefore);
  });

  it('滿血時喝回春丹不應浪費丹藥', () => {
    const game = new Game({ seed: 42, classId: 'sword' });
    game.player.hp = game.player.stats.maxHp;
    game.player.potionCd = 0;
    const potions0 = game.player.potions;
    game.drinkPotion();
    expect(game.player.potions).toBe(potions0);
    expect(game.player.potionCd).toBe(0);
  });
});
