// V2（凡人修仙傳 × 劍來）專屬測試：劍氣長城、掌天瓶靈液、四大流派、謹慎流、血色禁地、秘境、存檔遷移。
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  BIOMES,
  Biome,
  CELL,
  CHUNK_SIZE,
  OverworldSource,
  SWORD_WALL,
  Tile,
  generateDungeon,
  isWallGate,
  swordWallZ,
  tileAt,
} from '../src/world';
import { Game } from '../src/game/game';
import { emptyInput } from '../src/game/input';
import { CLASSES, CLASS_IDS, NATAL_SWORDS } from '../src/game/content/classes';
import { ABILITIES } from '../src/game/content/abilities';
import { RECIPES, VIAL_MAX_DEW } from '../src/game/content/alchemy';
import { SIEGE_MONSTERS } from '../src/game/content/monsters';
import * as R from '../src/game/rules';
import { MemoryStorage } from '../src/game/rules';

const step = (g: Game, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) g.update(1 / 60, emptyInput());
};

describe('劍氣長城', () => {
  const world = new OverworldSource(2024);

  it('城牆是一條橫亙東西的不可通行牆體，並留有城門缺口', () => {
    let wall = 0;
    let gate = 0;
    for (let x = -1400; x <= 1400; x += 10) {
      const z = swordWallZ(x);
      const t = tileAt(world, x, z);
      if (isWallGate(x)) {
        if (t !== Tile.Wall) gate++;
      } else if (t === Tile.Wall) wall++;
    }
    expect(wall).toBeGreaterThan(200);
    expect(gate).toBeGreaterThan(5);
  });

  it('牆南側戰場歸類為劍氣長城地貌', () => {
    let hits = 0;
    for (let x = -900; x <= 900; x += 60) {
      const z = swordWallZ(x) + SWORD_WALL.zone * 0.5;
      const c = world.getChunk(Math.floor(x / (CHUNK_SIZE * CELL)), Math.floor(z / (CHUNK_SIZE * CELL)));
      const i = Math.floor((x - c.originX) / CELL);
      const j = Math.floor((z - c.originZ) / CELL);
      if (c.biomes[j * CHUNK_SIZE + i] === Biome.SwordWall) hits++;
    }
    expect(hits).toBeGreaterThan(25);
    expect(BIOMES[Biome.SwordWall].name).toBe('劍氣長城');
  });

  it('劍氣長城內劍意回復加倍，命中所得劍意加倍', () => {
    const intent = CLASSES.sword.resource;
    const base = R.tickResource(intent, 10, { dt: 1, max: 100, regen: intent.regen, inCombat: true, still: false });
    const wall = R.tickResource(intent, 10, { dt: 1, max: 100, regen: intent.regen, inCombat: true, still: false, inSwordWall: true });
    expect(wall - 10).toBeGreaterThan(0);
    expect(wall - 10).toBeGreaterThanOrEqual((base - 10) * 2 - 1e-9);
    expect(R.intentMultiplier('intent', true)).toBe(2);
    expect(R.intentMultiplier('intent', false)).toBe(1);
    expect(R.intentMultiplier('qi', true)).toBe(1);
    expect(R.gainOnHit(0, 100, 5, 0, R.intentMultiplier('intent', true))).toBe(10);
  });

  it('子時於劍氣長城觸發蠻荒妖族攻城波次', () => {
    expect(R.siegeActive(true, true)).toBe(true);
    expect(R.siegeActive(false, true)).toBe(false);
    expect(R.siegeActive(true, false)).toBe(false);
    expect(R.siegeWaveSize(3)).toBeGreaterThan(R.siegeWaveSize(1));

    const g = new Game({ seed: 77, classId: 'sword' });
    g.monsters = [];
    g.player.x = 0;
    g.player.z = swordWallZ(0) + 40;
    g.player.y = g.groundY(g.player.x, g.player.z);
    expect(g.inSwordWall()).toBe(true);
    let waves = 0;
    g.bus.on('siege', (e) => e.active && waves++);
    g.timeOfDay = 22.99;
    step(g, 2.5);
    expect(g.midnight).toBe(true);
    expect(waves).toBeGreaterThanOrEqual(1);
    const siege = g.monsters.filter((m) => m.siege);
    expect(siege.length).toBeGreaterThan(0);
    for (const m of siege) expect(SIEGE_MONSTERS).toContain(m.def.id);
  });
});

describe('掌天瓶靈液（日夜循環連動）', () => {
  it('只有子時月圓才凝聚一滴，瓶滿不再凝聚', () => {
    const full = [0, 1, 2, 3, 4].filter((d) => R.isFullMoon(d));
    expect(full.length).toBeGreaterThan(0);
    expect(full.length).toBeLessThan(5);
    const fd = full[0];
    expect(R.condenseDew(0, fd)).toEqual({ dew: 1, condensed: true });
    expect(R.condenseDew(0, fd + 1).condensed).toBe(false);
    expect(R.condenseDew(VIAL_MAX_DEW, fd).condensed).toBe(false);
  });

  it('遊戲時間推進到月圓子時，儲物袋中的小瓶自動凝露', () => {
    const g = new Game({ seed: 5, classId: 'talisman' });
    g.monsters = [];
    let events = 0;
    g.bus.on('vial', () => events++);
    let nights = 0;
    for (let i = 0; i < 6; i++) {
      g.timeOfDay = 22.5;
      const before = g.player.dew;
      const fm = R.isFullMoon(g.day + 1);
      g.advanceTime(1);
      expect(g.midnight).toBe(true);
      expect(g.player.dew - before).toBe(fm ? 1 : 0);
      if (fm) nights++;
      g.advanceTime(3);
      expect(g.midnight).toBe(false);
    }
    expect(nights).toBeGreaterThan(0);
    expect(events).toBe(nights);
  });

  it('造化露可催熟靈草與溫養本命法寶', () => {
    const r = R.ripenHerb({ jade_marrow: 1 }, 'jade_marrow', 1);
    expect(r.ok && r.value.jade_marrow).toBe(4);
    expect(r.ok && r.dew).toBe(0);
    expect(R.ripenHerb({}, 'jade_marrow', 0).ok).toBe(false);
    const n = R.nurtureSpirit(0, 2);
    expect(n.ok && n.value).toBe(1);

    const g = new Game({ seed: 6, classId: 'sword' });
    const atk0 = g.player.stats.atk;
    g.player.dew = 1;
    expect(g.nurtureWeapon()).toBe(g.player.equipped.weapon !== undefined);
    if (g.player.equipped.weapon) expect(g.player.stats.atk).toBeGreaterThan(atk0);
  });

  it('煉丹：築基丹需玉髓芝、紫猴花與一滴造化露作藥引', () => {
    const rec = R.recipeFor('foundation');
    expect(rec.herbs.jade_marrow).toBeGreaterThan(0);
    expect(rec.herbs.purple_monkey).toBeGreaterThan(0);
    expect(rec.dew).toBe(1);
    expect(R.canBrew(rec, { jade_marrow: 1, purple_monkey: 1 }, 0).ok).toBe(false);
    const res = R.brew(rec, { jade_marrow: 1, purple_monkey: 1 }, 1, () => 0.99);
    expect(res).toEqual({ herbs: { jade_marrow: 0, purple_monkey: 0 }, dew: 0, made: 1 });
    expect(RECIPES.map((r) => r.pill).sort()).toEqual(['foundation', 'spring_pill', 'yellow_dragon_pill']);

    const g = new Game({ seed: 3, classId: 'scholar' });
    g.player.herbs = { jade_marrow: 1, purple_monkey: 1 };
    g.player.dew = 1;
    expect(g.brewPill('foundation')).toBe(true);
    expect(g.player.pills.foundation).toBe(1);
    const lv = g.player.level;
    expect(g.takePill('foundation')).toBe(true);
    expect(g.player.level).toBeGreaterThanOrEqual(lv);
  });
});

describe('四大修仙流派', () => {
  it('本命劍修、符陣雙修、文聖儒修、十四境散仙各有獨立資源', () => {
    expect(CLASS_IDS).toEqual(['sword', 'talisman', 'scholar', 'ascendant']);
    expect(CLASSES.sword.resource.kind).toBe('intent');
    expect(CLASSES.talisman.resource.kind).toBe('qi');
    expect(CLASSES.scholar.resource.kind).toBe('righteous');
    expect(CLASSES.ascendant.resource.kind).toBe('essence');
    expect(CLASSES.scholar.resource.name).toBe('浩然正氣');
    for (const id of CLASS_IDS) expect(ABILITIES[CLASSES[id].guard]).toBeDefined();
  });

  it('本命劍修：四柄本命飛劍（籠中雀、井中月、十五、初一）依境界解鎖', () => {
    expect(NATAL_SWORDS.map((n) => n.name).sort()).toEqual(['井中月', '初一', '十五', '籠中雀'].sort());
    expect(ABILITIES.wall_myriad.name).toContain('萬劍齊鳴');
    const g = new Game({ seed: 9, classId: 'sword' });
    const late = NATAL_SWORDS.reduce((a, b) => (b.unlock > a.unlock ? b : a));
    expect(g.setNatalSword(late.id)).toBe(g.player.level >= late.unlock);
    g.gainXp(1e9);
    expect(g.setNatalSword(late.id)).toBe(true);
    expect(g.natalSword().id).toBe(late.id);
  });

  it('本命劍修：脫戰時劍意收入養劍葫，再戰時回流', () => {
    const t = R.tickGourd(50, 0, { dt: 1, max: 100, cap: 50, inCombat: false, decay: 10, flow: 8 });
    expect(t.gourd).toBe(10); // 本會流失的劍意收入葫中（流失本身由 tickResource 處理）
    expect(t.intent).toBe(50);
    const back = R.tickGourd(0, 20, { dt: 1, max: 100, cap: 50, inCombat: true, decay: 10, flow: 8 });
    expect(back.intent).toBeGreaterThan(0);
    expect(back.gourd).toBeLessThan(20);
  });

  it('符陣雙修：顛倒五行陣可預先佈設兩座', () => {
    const g = new Game({ seed: 4, classId: 'talisman' });
    g.monsters = [];
    g.player.res = 999;
    const cast = (): void => {
      g.player.cooldowns = {};
      g.update(1 / 60, { ...emptyInput(), abilities: [false, true, false, false], aim: [g.player.x + 5, g.player.z] });
      step(g, 0.8);
    };
    cast();
    cast();
    cast();
    expect(g.zones.filter((z) => z.ability.id === 'five_element_array').length).toBe(2);
  });

  it('文聖儒修：言出法隨，「定」「鎮」「誅」字化為地面墨跡法陣', () => {
    expect([ABILITIES.glyph_ding.glyph, ABILITIES.glyph_zhen.glyph, ABILITIES.glyph_zhu.glyph]).toEqual(['定', '鎮', '誅']);
    const g = new Game({ seed: 4, classId: 'scholar' });
    g.monsters = [];
    g.player.res = 999;
    const chars: string[] = [];
    g.bus.on('glyph', (e) => chars.push(e.char));
    for (let i = 0; i < 3; i++) {
      const ab: [boolean, boolean, boolean, boolean] = [i === 0, i === 1, i === 2, false];
      g.update(1 / 60, { ...emptyInput(), abilities: ab, aim: [g.player.x + 6, g.player.z] });
      step(g, 1.2);
    }
    expect(chars).toEqual(['定', '鎮', '誅']);
  });

  it('十四境散仙：開局即 Lv.99、全神通解鎖', () => {
    const g = new Game({ seed: 1, classId: 'ascendant' });
    expect(g.player.level).toBe(99);
    expect(R.realmStage(99)).toMatch(/大乘|渡劫/);
    expect(['sleeve_universe', 'magnetic_mountain', 'nine_tribulation'].every((id) => CLASSES.ascendant.slots.includes(id))).toBe(true);
  });
});

describe('謹慎流保命：神行百變符', () => {
  it('氣血低於兩成自動觸發，並有冷卻', () => {
    expect(R.CAUTIOUS_HP_FRAC).toBe(0.2);
    expect(R.shouldTriggerCautious(0.19, 0, true)).toBe(true);
    expect(R.shouldTriggerCautious(0.21, 0, true)).toBe(false);
    expect(R.shouldTriggerCautious(0.1, 5, true)).toBe(false);
    expect(R.shouldTriggerCautious(0.1, 0, false)).toBe(false);

    const g = new Game({ seed: 12, classId: 'sword' });
    g.monsters = [];
    let fired = 0;
    g.bus.on('cautious', () => fired++);
    const speed0 = g.player.stats.speed;
    g.player.hp = g.player.stats.maxHp * 0.15;
    g.update(1 / 60, emptyInput());
    expect(fired).toBe(1);
    expect(g.player.cautiousT).toBeGreaterThan(0);
    expect(g.player.cautiousCd).toBeGreaterThan(0);
    g.update(1 / 60, emptyInput());
    expect(fired).toBe(1);
    expect(speed0).toBeGreaterThan(0);
  });
});

describe('血色禁地與秘境', () => {
  const world = new OverworldSource(99);

  it('血色禁地盛產玉髓芝與紫猴花，並佈有隱蔽禁制', () => {
    const def = BIOMES[Biome.BloodForbidden];
    expect(def.name).toBe('血色禁地');
    expect(def.herbs?.kinds).toEqual(expect.arrayContaining(['jade_marrow', 'purple_monkey']));
    expect(def.hazardDensity ?? 0).toBeGreaterThan(0);
    let herbs = 0;
    let hazards = 0;
    for (let cz = -12; cz <= 12 && (herbs === 0 || hazards === 0); cz++) {
      for (let cx = -12; cx <= 12; cx++) {
        const c = world.getChunk(cx, cz);
        herbs += c.herbs.filter((h) => h.kind === 'jade_marrow' || h.kind === 'purple_monkey').length;
        hazards += c.hazards.length;
      }
    }
    expect(herbs).toBeGreaterThan(0);
    expect(hazards).toBeGreaterThan(0);
  });

  it('墜魔谷／虛天殿：深層秘境有空間裂縫，鎮守妖王掉落通天靈寶', () => {
    const shallow = generateDungeon(7, 1);
    const deep = generateDungeon(7, 4);
    expect(shallow.name).toContain('墜魔谷');
    expect(deep.name).toContain('虛天殿');
    expect(deep.biome).toBe(Biome.DemonAbyss);
    expect(deep.rifts.length).toBeGreaterThan(0);
    const lb = R.generateItem(11, 40, { lingbao: true });
    expect(lb.lingbao).toBe(true);
    expect(lb.tier).toBeGreaterThanOrEqual(3);
    expect(lb.name.startsWith('通天靈寶・')).toBe(true);
    expect(lb.unique).toBeDefined();
  });
});

describe('V2 存檔', () => {
  it('v1 存檔（舊鍵名、舊流派）自動遷移為 v2', () => {
    const st = new MemoryStorage();
    st.setItem(R.LEGACY_SAVE_KEY, JSON.stringify({ version: 1, seed: 5, classId: 'formation', level: 12, stones: 50, inventory: [], equipped: {} }));
    const r = R.readSave(st);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.version).toBe(2);
      expect(r.data.classId).toBe('talisman');
      expect(r.data.level).toBe(12);
      expect(r.data.dew).toBe(0);
      expect(r.data.natalSword).toBe('chuyi');
      expect(r.migrated).toBe(true);
    }
    R.clearSave(st);
    expect(st.getItem(R.LEGACY_SAVE_KEY)).toBeNull();
  });

  it('掌天瓶、靈草、丹藥與本命飛劍隨存檔保存', () => {
    const g = new Game({ seed: 21, classId: 'sword' });
    g.player.dew = 3;
    g.player.herbs = { jade_marrow: 2 };
    g.player.pills = { foundation: 1 };
    const s = g.toSave();
    const r = R.deserializeSave(R.serializeSave(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const g2 = new Game({ seed: r.data.seed, classId: r.data.classId, save: r.data });
    expect(g2.player.dew).toBe(3);
    expect(g2.player.herbs.jade_marrow).toBe(2);
    expect(g2.player.pills.foundation).toBe(1);
    expect(g2.day).toBe(g.day);
  });
});

describe('匯入方向與零資產（V2）', () => {
  const ROOT = resolve(__dirname, '..', 'src');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|css)$/.test(f) ? [p] : [];
    });
  const files = walk(ROOT);

  it('原始碼不引用 .mockups 設計稿', () => {
    expect(files.filter((f) => readFileSync(f, 'utf8').includes('.mockups'))).toEqual([]);
  });

  it('game/rules 不依賴 ui、audio 或 gfx 的渲染器', () => {
    const offenders = files
      .filter((f) => /[\\/]game[\\/]rules[\\/]/.test(f))
      .filter((f) => /from\s+['"][^'"]*\/(ui|audio)\//.test(readFileSync(f, 'utf8')) || /from\s+['"][^'"]*gfx\/renderer/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('ui 與 audio 不互相 import', () => {
    const bad = files.filter((f) => {
      const src = readFileSync(f, 'utf8');
      if (/[\\/]ui[\\/]/.test(f)) return /from\s+['"][^'"]*\/audio\//.test(src);
      if (/[\\/]audio[\\/]/.test(f)) return /from\s+['"][^'"]*\/ui\//.test(src);
      return false;
    });
    expect(bad).toEqual([]);
  });
});
