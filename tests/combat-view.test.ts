// 戰鬥演出資料：揮劍動作狀態、命中特效不留墨團、御劍弧線與拖尾、流派文案不出現小說書名。
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Game, actionDuration, actionFor, arcBulge } from '../src/game/game';
import { emptyInput, type InputState } from '../src/game/input';
import { actionProgress, buildFrame } from '../src/game/view';
import { Camera, EntityAction, EntityKind } from '../src/gfx';
import { MONSTERS } from '../src/game/content/monsters';
import { CLASSES, CLASS_IDS } from '../src/game/content/classes';
import { Biome } from '../src/world';

function step(g: Game, seconds: number, input: Partial<InputState> = {}, dt = 1 / 60): void {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) g.update(dt, { ...emptyInput(), ...input });
}

function placeMonster(g: Game, id: string, dx: number, dz: number) {
  g.monsters = [];
  const p = g.player;
  const m = g.spawnMonster({ x: p.x + dx, z: p.z + dz, biome: Biome.BambooSea, level: 1, seed: 7 }, 'test#0')!;
  m.def = MONSTERS[id];
  m.hp = m.stats.maxHp = 1e6;
  return m;
}

describe('角色動作狀態', () => {
  it('神通形狀對應到動作與合理的動作長度', () => {
    expect(actionFor({ shape: 'melee' })).toBe('swing');
    expect(actionFor({ shape: 'cone' })).toBe('swing');
    expect(actionFor({ shape: 'projectile' })).toBe('thrust');
    expect(actionFor({ shape: 'strike' })).toBe('cast');
    expect(actionFor({ shape: 'stance' })).toBe('guard');
    expect(actionDuration({ shape: 'melee' })).toBeLessThan(actionDuration({ shape: 'strike' }));
  });

  it('普攻進入揮劍狀態、連段左右交替、結束後回到 idle', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.timeOfDay = 12;
    const m = placeMonster(g, 'iron_golem', 1.5, 0);
    g.update(1 / 60, { ...emptyInput(), attack: true, aim: [m.x, m.z] });
    expect(g.player.action).toBe('swing');
    const side0 = g.player.actionSide;
    const frame = buildFrame(g, new Camera(), 0);
    const pe = frame.entities.find((e) => e.kind === EntityKind.Cultivator)!;
    expect(pe.action).toBe(EntityAction.Swing);
    expect(pe.actionSide).toBe(side0);
    expect(pe.yaw).toBeCloseTo(Math.atan2(m.z - g.player.z, m.x - g.player.x));
    // 等冷卻後再揮一次：方向交替
    step(g, 0.5);
    g.update(1 / 60, { ...emptyInput(), attack: true, aim: [m.x, m.z] });
    expect(g.player.action).toBe('swing');
    expect(g.player.actionSide).toBe(-side0);
    step(g, 1.5);
    expect(g.player.action).toBe('idle');
  });

  it('動作進度平滑且落在 0–1', () => {
    expect(actionProgress(0, 0.3)).toBe(0);
    expect(actionProgress(0.3, 0.3)).toBe(1);
    expect(actionProgress(9, 0.3)).toBe(1);
    expect(actionProgress(0.15, 0.3)).toBeCloseTo(0.5);
    expect(actionProgress(1, 0)).toBe(0);
  });

  it('一般命中不再產生墨團（InkBurst），只濺出短命墨點', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.timeOfDay = 12;
    const m = placeMonster(g, 'iron_golem', 1.5, 0);
    m.def = { ...m.def, size: 0.01 };
    let bursts = 0;
    let crits = 0;
    let weak = 0;
    g.bus.on('hit', (e) => {
      if (e.crit) crits++;
      if (e.weakpoint) weak++;
    });
    for (let i = 0; i < 12; i++) {
      g.fx = [];
      g.player.cooldowns = {};
      g.player.castLock = 0;
      const c0 = crits + weak;
      g.update(1 / 60, { ...emptyInput(), attack: true, aim: [m.x, m.z] });
      const b = g.fx.filter((f) => f.kind === EntityKind.InkBurst).length;
      if (crits + weak === c0) expect(b).toBe(0);
      bursts += b;
      expect(g.fx.some((f) => f.kind === EntityKind.Particle)).toBe(true);
      expect(g.fx.every((f) => f.kind !== EntityKind.Particle || f.dur < 0.35)).toBe(true);
    }
    expect(bursts).toBeLessThanOrEqual(crits + weak);
  });

  it('閃避不再噴出大墨團', () => {
    const g = new Game({ seed: 3, classId: 'sword' });
    g.monsters = [];
    g.update(1 / 60, { ...emptyInput(), dodge: true, move: [1, 0] });
    expect(g.player.action).toBe('dodge');
    expect(g.fx.some((f) => f.kind === EntityKind.InkBurst)).toBe(false);
  });
});

describe('御劍弧線與拖尾', () => {
  it('弧線形狀：兩端為 0、中段鼓起', () => {
    expect(arcBulge(0)).toBe(0);
    expect(arcBulge(1)).toBe(0);
    expect(arcBulge(2)).toBe(0);
    expect(arcBulge(0.4)).toBeGreaterThan(0.6);
  });

  it('飛劍先抬升、側擺後回到直線，並留下拖尾與 3D 方向', () => {
    const g = new Game({ seed: 4, classId: 'sword' });
    g.monsters = [];
    g.timeOfDay = 12;
    const p = g.player;
    expect(g.tryCast('flying_sword', 0, [p.x + 20, p.z])).toBe(true);
    expect(p.action).toBe('thrust');
    const pr = g.projectiles[0];
    expect(pr.arc).toBeDefined();
    const startY = pr.y;
    let maxLat = 0;
    let maxY = startY;
    const lat = (): number => Math.abs((pr.x - pr.arc!.ox) * -pr.dz + (pr.z - pr.arc!.oz) * pr.dx);
    for (let i = 0; i < 30 && g.projectiles.includes(pr); i++) {
      g.update(1 / 120, emptyInput());
      maxLat = Math.max(maxLat, lat());
      maxY = Math.max(maxY, pr.y);
    }
    expect(maxLat).toBeGreaterThan(0.5);
    expect(maxY).toBeGreaterThan(startY);
    expect(pr.trail!.length).toBeGreaterThanOrEqual(3);
    expect(pr.trail!.length).toBeLessThanOrEqual(8);
    const d = pr.dir3!;
    expect(Math.hypot(d[0], d[1], d[2])).toBeCloseTo(1);
    // 過了弧段後回到直線
    step(g, 0.2, {}, 1 / 120);
    if (g.projectiles.includes(pr)) expect(lat()).toBeLessThan(0.05);

    const g2 = new Game({ seed: 4, classId: 'sword' });
    g2.monsters = [];
    g2.tryCast('flying_sword', 0, [g2.player.x + 20, g2.player.z]);
    g2.update(1 / 60, emptyInput());
    g2.update(1 / 60, emptyInput());
    const e = buildFrame(g2, new Camera(), 0).entities.find((x) => x.kind === EntityKind.FlyingSword)!;
    expect(e.dir).toHaveLength(3);
    expect(e.trail!.length).toBeGreaterThan(0);
    expect(typeof e.yaw).toBe('number');
  });

  it('萬劍齊出時每把劍弧線錯開', () => {
    const a = new Game({ seed: 4, classId: 'ascendant' });
    a.monsters = [];
    a.update(1 / 60, { ...emptyInput(), abilities: [false, false, false, true], aim: [a.player.x + 5, a.player.z] });
    const sides = new Set(a.projectiles.filter((p) => p.arc).map((p) => p.arc!.side.toFixed(2)));
    expect(sides.size).toBeGreaterThan(3);
  });
});

describe('流派文案', () => {
  it('玩家可見的流派文案不出現小說書名或角色人名', () => {
    const banned = /劍來|凡人修仙|《凡人》|韓立/;
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      for (const text of [c.name, c.title, c.lineage, c.desc]) expect(text, id).not.toMatch(banned);
    }
    const title = readFileSync(resolve(__dirname, '../src/ui/screens/TitleScreen.tsx'), 'utf8').replace(/\/\/.*$/gm, '');
    expect(title).not.toMatch(banned);
  });
});
