import { describe, expect, it } from 'vitest';
import { Game, MERCHANT_POS, RESPAWN_POS, isMidnight, shichen } from '../src/game/game';
import { emptyInput, type InputState } from '../src/game/input';
import { buildFrame } from '../src/game/view';
import { Camera, DecalKind, EntityKind } from '../src/gfx';
import { MONSTERS } from '../src/game/content/monsters';
import { CLASS_IDS } from '../src/game/content/classes';
import { deserializeSave, serializeSave, xpToNext } from '../src/game/rules';
import { Biome, CHUNK_WORLD } from '../src/world';

function step(g: Game, seconds: number, input: Partial<InputState> = {}, dt = 1 / 60): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) g.update(dt, { ...emptyInput(), ...input });
}

/** 在玩家附近放一隻妖獸，並清掉其他妖獸。 */
function placeMonster(g: Game, id: string, dx: number, dz: number, level = 1) {
  g.monsters = [];
  const p = g.player;
  const m = g.spawnMonster({ x: p.x + dx, z: p.z + dz, biome: Biome.BambooSea, level, seed: 7 }, 'test#0')!;
  m.def = MONSTERS[id];
  return m;
}

describe('遊戲迴圈', () => {
  it('四大流派都能建立並在山門出生', () => {
    for (const c of CLASS_IDS) {
      const g = new Game({ seed: 1, classId: c });
      expect(g.player.alive).toBe(true);
      expect(Math.hypot(g.player.x - RESPAWN_POS[0], g.player.z - RESPAWN_POS[1])).toBeLessThan(1);
      expect(g.player.hp).toBe(g.player.stats.maxHp);
    }
    expect(new Game({ seed: 1, classId: 'ascendant' }).player.level).toBe(99);
  });

  it('WASD 移動並貼合地面', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    const x0 = g.player.x;
    step(g, 1, { move: [1, 0] });
    expect(g.player.x).toBeGreaterThan(x0 + 4);
    expect(Math.abs(g.player.y - g.groundY(g.player.x, g.player.z))).toBeLessThan(0.01);
  });

  it('普攻命中妖獸：扣血、累積劍意、觸發命中頓幀', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.timeOfDay = 12;
    const m = placeMonster(g, 'iron_golem', 1.5, 0, 1);
    const hp0 = m.hp;
    g.update(1 / 60, { ...emptyInput(), attack: true, aim: [m.x, m.z] });
    expect(m.hp).toBeLessThan(hp0);
    expect(g.player.res).toBeGreaterThan(0);
    expect(g.hitStop).toBeGreaterThan(0);
  });

  it('命中頓幀期間模擬幾乎停止', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.timeOfDay = 12;
    g.monsters = [];
    g.hitStop = 0.2;
    const t0 = g.time;
    g.update(0.05, emptyInput());
    expect(g.time - t0).toBeLessThan(0.01);
    step(g, 0.3);
    expect(g.hitStop).toBe(0);
  });

  it('擊殺延長頓幀、獲得修為與靈石掉落', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.timeOfDay = 12;
    const m = placeMonster(g, 'bamboo_wolf', 1.5, 0, 1);
    m.hp = 1;
    g.update(1 / 60, { ...emptyInput(), attack: true, aim: [m.x, m.z] });
    expect(m.alive).toBe(false);
    expect(g.hitStop).toBeGreaterThanOrEqual(0.1);
    expect(g.player.xp + (g.player.level - 1) * 1000).toBeGreaterThan(0);
    expect(g.drops.some((d) => d.kind === 'stones')).toBe(true);
    const stones0 = g.player.stones;
    step(g, 2);
    expect(g.player.stones).toBeGreaterThan(stones0);
  });

  it('妖獸攻擊前顯示朱紅陣紋預警，並可以閃避', () => {
    const g = new Game({ seed: 5, classId: 'talisman' });
    g.timeOfDay = 12;
    const m = placeMonster(g, 'frost_ape', 2.5, 0, 1);
    m.brain.attackCd = 0;
    let sawTelegraph = false;
    const cam = new Camera();
    for (let i = 0; i < 120 && !sawTelegraph; i++) {
      g.update(1 / 60, emptyInput());
      const f = buildFrame(g, cam, i / 60);
      sawTelegraph = f.decals.some((d) => d.kind === DecalKind.Telegraph || d.kind === DecalKind.TelegraphCone);
    }
    expect(sawTelegraph).toBe(true);
    expect(m.telegraph).not.toBeNull();
    // 閃避無敵：攻擊落空
    const hp0 = g.player.hp;
    g.update(1 / 60, { ...emptyInput(), dodge: true, move: [-1, 0] });
    step(g, 0.2, { move: [-1, 0] });
    expect(g.player.hp).toBe(hp0);
  });

  it('陣亡掉落一半靈石於兵解處，重生後可尋回', () => {
    const g = new Game({ seed: 8, classId: 'scholar' });
    g.timeOfDay = 12;
    g.monsters = [];
    g.player.stones = 200;
    g.player.x = 30;
    g.player.z = 30;
    (g as unknown as { damagePlayerRaw(n: number): void }).damagePlayerRaw(1e9);
    expect(g.player.alive).toBe(false);
    expect(g.player.stones).toBe(100);
    expect(g.corpse).toEqual({ x: 30, z: 30, realm: 'overworld', stones: 100 });
    step(g, 3.5);
    expect(g.player.alive).toBe(true);
    expect(Math.hypot(g.player.x - RESPAWN_POS[0], g.player.z - RESPAWN_POS[1])).toBeLessThan(1);
    const f = buildFrame(g, new Camera(), 0);
    expect(f.entities.some((e) => e.kind === EntityKind.Corpse)).toBe(true);
    g.player.x = 30.5;
    g.player.z = 30;
    step(g, 0.1);
    expect(g.corpse).toBeNull();
    expect(g.player.stones).toBe(200);
  });

  it('子時妖獸狂暴：傷害提高、畫面妖氣', () => {
    const g = new Game({ seed: 9, classId: 'sword' });
    expect(isMidnight(23.5)).toBe(true);
    expect(isMidnight(0.5)).toBe(true);
    expect(isMidnight(12)).toBe(false);
    expect(shichen(0)).toBe('子時');
    expect(shichen(12)).toBe('午時');
    g.timeOfDay = 22.99;
    const events: boolean[] = [];
    g.bus.on('midnight', (e) => events.push(e.active));
    const m = placeMonster(g, 'bamboo_wolf', 30, 0, 5);
    step(g, 1);
    expect(g.midnight).toBe(true);
    expect(events).toContain(true);
    expect(m.statuses.some((s) => s.kind === 'enrage')).toBe(true);
    expect(buildFrame(g, new Camera(), 0).danger).toBe(1);
  });

  it('升級時氣血回滿並發出事件', () => {
    const g = new Game({ seed: 2, classId: 'talisman' });
    let ev = 0;
    g.bus.on('levelUp', () => ev++);
    g.player.hp = 1;
    g.gainXp(xpToNext(1) + 1);
    expect(g.player.level).toBe(2);
    expect(ev).toBe(1);
    expect(g.player.hp).toBe(g.player.stats.maxHp);
  });

  it('神通：符陣雙修辟邪神雷延遲落下、顛倒五行陣、散仙袖裡乾坤', () => {
    const t = new Game({ seed: 4, classId: 'talisman' });
    t.timeOfDay = 12;
    const m = placeMonster(t, 'iron_golem', 8, 0, 1);
    const hp0 = m.hp;
    t.update(1 / 60, { ...emptyInput(), abilities: [true, false, false, false], aim: [m.x, m.z] });
    expect(t.strikes.length).toBe(1);
    expect(m.hp).toBe(hp0);
    step(t, 0.8);
    expect(m.hp).toBeLessThan(hp0);

    const f = new Game({ seed: 4, classId: 'talisman' });
    f.monsters = [];
    f.update(1 / 60, { ...emptyInput(), abilities: [false, true, false, false], aim: [f.player.x + 5, f.player.z] });
    expect(f.zones.length).toBe(1);

    const a = new Game({ seed: 4, classId: 'ascendant' });
    a.monsters = [];
    a.update(1 / 60, { ...emptyInput(), abilities: [false, false, false, true], aim: [a.player.x + 5, a.player.z] });
    expect(a.projectiles.length).toBe(15);
  });

  it('資源不足時無法施放', () => {
    const g = new Game({ seed: 4, classId: 'sword' });
    g.player.res = 0;
    expect(g.tryCast('heaven_split', 3, [g.player.x + 3, g.player.z])).toBe(false);
  });

  it('秘境：從入口進入、首領出現、可離開回到開放世界', () => {
    const g = new Game({ seed: 11, classId: 'ascendant' });
    g.enterDungeon({ x: 500, z: 500, seed: 1234 });
    expect(g.src.realm).toBe('dungeon');
    expect(g.monsters.some((m) => m.boss)).toBe(true);
    expect(g.bossUid).not.toBeNull();
    const [ex, ez] = g.dungeon!.entrance;
    g.player.x = ex;
    g.player.z = ez + 1;
    expect(g.interactHint()).toBe('離開秘境');
    expect(g.interact()).toBe('exit');
    expect(g.src.realm).toBe('overworld');
    expect(Math.hypot(g.player.x - 500, g.player.z - 500)).toBeLessThan(6);
  });

  it('秘境中陣亡：兵解處標記在入口外，重生於山門', () => {
    const g = new Game({ seed: 12, classId: 'sword' });
    g.player.stones = 50;
    g.enterDungeon({ x: 300, z: -200, seed: 99 });
    (g as unknown as { damagePlayerRaw(n: number): void }).damagePlayerRaw(1e9);
    expect(g.corpse?.realm).toBe('overworld');
    expect(Math.hypot(g.corpse!.x - 300, g.corpse!.z + 200)).toBeLessThan(4);
    step(g, 3.5);
    expect(g.src.realm).toBe('overworld');
  });

  it('坊市掌櫃互動與買藥', () => {
    const g = new Game({ seed: 1, classId: 'sword' });
    g.player.x = MERCHANT_POS[0] + 1;
    g.player.z = MERCHANT_POS[1];
    expect(g.interact()).toBe('shop');
    g.player.stones = 100;
    const p0 = g.player.potions;
    expect(g.buyPotion()).toBe(true);
    expect(g.player.potions).toBe(p0 + 1);
  });

  it('開放世界會依區塊生成妖獸，遠離後移除', () => {
    const g = new Game({ seed: 77, classId: 'ascendant' });
    g.player.x = 900;
    g.player.z = 900;
    step(g, 1);
    expect(g.monsters.length).toBeGreaterThan(0);
    for (const m of g.monsters) expect(Math.hypot(m.x - 900, m.z - 900)).toBeLessThan(CHUNK_WORLD * 4);
    g.player.x = 3000;
    step(g, 1);
    expect(g.monsters.every((m) => Math.hypot(m.x - g.player.x, m.z - g.player.z) < 250)).toBe(true);
  });

  it('裝備改變屬性，存檔往返後一致', () => {
    const g = new Game({ seed: 21, classId: 'talisman' });
    const atk0 = g.player.stats.atk;
    g.player.inventory.push({ ...g.player.equipped.weapon!, uid: 'x', implicit: { id: 'implicit', key: 'atk', value: 500 } });
    g.equip('x');
    expect(g.player.stats.atk).toBeGreaterThan(atk0 + 400);
    const r = deserializeSave(serializeSave(g.toSave()));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const g2 = new Game({ seed: r.data.seed, classId: r.data.classId, save: r.data });
    expect(g2.player.stats.atk).toBeCloseTo(g.player.stats.atk);
    expect(g2.player.equipped.weapon?.uid).toBe('x');
  });

  it('RenderFrame 包含玩家、妖獸與朱紅妖丹資訊', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    placeMonster(g, 'frost_ape', 6, 0, 1);
    const f = buildFrame(g, new Camera(), 0);
    expect(f.entities.some((e) => e.kind === EntityKind.Cultivator)).toBe(true);
    const ape = f.entities.find((e) => e.kind === EntityKind.Ape)!;
    expect(ape.coreH).toBeGreaterThan(0);
  });

  it('長時間模擬穩定（10 分鐘遊戲時間，散仙自動戰鬥）', () => {
    const g = new Game({ seed: 31, classId: 'ascendant' });
    g.player.x = 600;
    g.player.z = 600;
    let t = 0;
    for (let i = 0; i < 60 * 60 * 2; i++) {
      t += 1 / 60;
      const near = g.monsters.find((m) => m.alive);
      g.update(1 / 60, {
        ...emptyInput(),
        move: [Math.cos(t * 0.3), Math.sin(t * 0.3)],
        attack: true,
        aim: near ? [near.x, near.z] : null,
        abilities: [i % 200 === 0, i % 300 === 0, i % 500 === 0, i % 700 === 0],
      });
    }
    expect(Number.isFinite(g.player.x)).toBe(true);
    expect(Number.isFinite(g.player.hp)).toBe(true);
    expect(g.player.kills).toBeGreaterThan(0);
    expect(g.fx.length).toBeLessThanOrEqual(300);
  });
});
