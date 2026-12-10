import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/prng';
import { CLASSES, CLASS_IDS } from '../src/game/content/classes';
import { ABILITIES } from '../src/game/content/abilities';
import { MONSTERS } from '../src/game/content/monsters';
import { BRANCHES, SKILL_NODES } from '../src/game/content/skilltree';
import { AFFIX_MAP, TIERS, type TierId } from '../src/game/content/items';
import {
  MAX_LEVEL,
  MemoryStorage,
  SAVE_KEY,
  absorbWithShield,
  addStatus,
  addXp,
  allocate,
  armorReduction,
  canAllocate,
  computeDamage,
  computeStats,
  createBrain,
  deserializeSave,
  fullRanks,
  generateItem,
  isDisabled,
  itemMods,
  mergeMods,
  monsterStats,
  moveFactor,
  readSave,
  realmLabel,
  realmOf,
  serializeSave,
  skillMods,
  stepBrain,
  tickResource,
  tickStatuses,
  writeSave,
  xpToNext,
  type Combatant,
  type SaveData,
  type StatusEffect,
} from '../src/game/rules';

const fixed = (v: number) => () => v;

function player(level = 10, mods = {}): Combatant {
  return { level, stats: computeStats(CLASSES.sword, level, mods) };
}
function monster(level = 10, id = 'bamboo_wolf'): Combatant {
  return { level, stats: monsterStats(MONSTERS[id], level) };
}

describe('境界', () => {
  it('1–99 層對應煉氣至渡劫', () => {
    expect(realmOf(1).name).toBe('煉氣');
    expect(realmOf(31).name).toBe('金丹');
    expect(realmOf(90).name).toBe('大乘');
    expect(realmOf(99).name).toBe('渡劫');
    expect(realmLabel(3)).toBe('煉氣 三層');
    expect(realmLabel(99)).toBe('渡劫');
  });

  it('修為需求遞增，且突破大境界時有瓶頸', () => {
    for (let l = 1; l < 98; l++) expect(xpToNext(l + 1)).toBeGreaterThan(0);
    expect(xpToNext(15)).toBeGreaterThan(xpToNext(14) * 1.6);
    expect(xpToNext(MAX_LEVEL)).toBe(Infinity);
  });

  it('加修為會連升並封頂', () => {
    const r = addXp(1, 0, xpToNext(1) + xpToNext(2) + 5);
    expect(r.level).toBe(3);
    expect(r.xp).toBe(5);
    expect(addXp(98, 0, 1e12).level).toBe(99);
  });
});

describe('傷害計算', () => {
  it('同樣亂數得到同樣結果', () => {
    const a = computeDamage(player(), monster(), { power: 1, element: 'sword' }, fixed(0.5));
    const b = computeDamage(player(), monster(), { power: 1, element: 'sword' }, fixed(0.5));
    expect(a).toEqual(b);
  });

  it('會心依倍率放大', () => {
    const att = player();
    const base = computeDamage(att, monster(), { power: 1, element: 'sword', canCrit: false, noVariance: true }, fixed(0));
    const crit = computeDamage(att, monster(), { power: 1, element: 'sword', forceCrit: true, noVariance: true }, fixed(0));
    expect(crit.crit).toBe(true);
    expect(crit.amount / base.amount).toBeCloseTo(att.stats.critDmg, 1);
  });

  it('命中妖丹弱點傷害 ×1.5 且會心率提高', () => {
    const att = player();
    const n = computeDamage(att, monster(), { power: 1, element: 'sword', canCrit: false, noVariance: true }, fixed(0.99));
    const w = computeDamage(att, monster(), { power: 1, element: 'sword', canCrit: false, noVariance: true, weakpoint: true }, fixed(0.99));
    expect(w.amount / n.amount).toBeCloseTo(1.5, 1);
    // 亂數 0.2：一般會心率 0.08 不會心，弱點 +0.25 會心
    expect(computeDamage(att, monster(), { power: 1, element: 'sword', weakpoint: true }, fixed(0.2)).crit).toBe(true);
    expect(computeDamage(att, monster(), { power: 1, element: 'sword' }, fixed(0.2)).crit).toBe(false);
  });

  it('防禦越高減免越多，且有上限', () => {
    expect(armorReduction(100, 10)).toBeGreaterThan(armorReduction(10, 10));
    expect(armorReduction(1e9, 1)).toBeLessThanOrEqual(0.8);
    expect(armorReduction(100, 10, 0.5)).toBeLessThan(armorReduction(100, 10));
  });

  it('元素抗性與弱點屬性', () => {
    const att = player(20);
    const ape = monster(20, 'frost_ape'); // 抗冰 50%、弱火 -25%
    const ice = computeDamage(att, ape, { power: 1, element: 'ice', canCrit: false, noVariance: true }, fixed(0));
    const fire = computeDamage(att, ape, { power: 1, element: 'fire', canCrit: false, noVariance: true }, fixed(0));
    expect(fire.amount).toBeGreaterThan(ice.amount * 1.8);
  });

  it('子時狂暴與易傷提高傷害', () => {
    const m = monster(10);
    const p = player(10);
    const normal = computeDamage(m, p, { power: 1, element: 'physical', canCrit: false, noVariance: true }, fixed(0));
    const enraged = computeDamage({ ...m, statuses: [{ kind: 'enrage', remaining: 10, magnitude: 0.35 }] }, p, { power: 1, element: 'physical', canCrit: false, noVariance: true }, fixed(0));
    expect(enraged.amount / normal.amount).toBeCloseTo(1.35, 1);
    const vuln = computeDamage(p, { ...m, statuses: [{ kind: 'vulnerable', remaining: 3, magnitude: 0.2 }] }, { power: 1, element: 'sword', canCrit: false, noVariance: true }, fixed(0));
    const plain = computeDamage(p, m, { power: 1, element: 'sword', canCrit: false, noVariance: true }, fixed(0));
    expect(vuln.amount / plain.amount).toBeCloseTo(1.2, 1);
  });

  it('傷害至少 1，浮動在 ±8% 內', () => {
    const weak: Combatant = { level: 1, stats: { ...computeStats(CLASSES.sword, 1), atk: 0.001 } };
    expect(computeDamage(weak, monster(99, 'iron_golem'), { power: 1, element: 'physical' }, fixed(0.5)).amount).toBe(1);
    const p = player(30);
    const m = monster(30);
    const lo = computeDamage(p, m, { power: 1, element: 'sword', canCrit: false }, fixed(0)).amount;
    const hi = computeDamage(p, m, { power: 1, element: 'sword', canCrit: false }, fixed(0.9999)).amount;
    expect(hi / lo).toBeGreaterThan(1.1);
    expect(hi / lo).toBeLessThan(1.2);
  });

  it('等級成長讓角色攻擊與氣血上升', () => {
    for (const id of CLASS_IDS) {
      const a = computeStats(CLASSES[id], 1);
      const b = computeStats(CLASSES[id], 50);
      expect(b.atk).toBeGreaterThan(a.atk * 5);
      expect(b.maxHp).toBeGreaterThan(a.maxHp * 5);
    }
  });
});

describe('狀態效果', () => {
  it('灼燒按時間扣血並到期移除', () => {
    const list: StatusEffect[] = [];
    addStatus(list, { kind: 'burn', remaining: 2, magnitude: 10 });
    let total = 0;
    for (let i = 0; i < 30; i++) total += tickStatuses(list, 0.1).burn;
    expect(total).toBeCloseTo(20, 5);
    expect(list.length).toBe(0);
  });

  it('暈眩無法移動，減速降低速度，護盾吸收傷害', () => {
    const list: StatusEffect[] = [];
    addStatus(list, { kind: 'slow', remaining: 2, magnitude: 0.5 });
    expect(moveFactor(list)).toBeCloseTo(0.5);
    addStatus(list, { kind: 'stun', remaining: 1, magnitude: 1 });
    expect(isDisabled(list)).toBe(true);
    expect(moveFactor(list)).toBe(0);
    addStatus(list, { kind: 'shield', remaining: 5, magnitude: 30 });
    addStatus(list, { kind: 'shield', remaining: 5, magnitude: 20 });
    const r = absorbWithShield(list, 70);
    expect(r.absorbed).toBe(50);
    expect(r.remaining).toBe(20);
    expect(list.some((s) => s.kind === 'shield')).toBe(false);
  });
});

describe('真元循環', () => {
  it('劍意戰鬥中保留、脫戰流失；浩然正氣靜坐時回得快', () => {
    const intent = CLASSES.sword.resource;
    expect(tickResource(intent, 50, { dt: 1, max: 100, regen: intent.regen, inCombat: true, still: false })).toBe(50);
    expect(tickResource(intent, 50, { dt: 1, max: 100, regen: intent.regen, inCombat: false, still: false })).toBeLessThan(50);
    const sense = CLASSES.scholar.resource;
    const moving = tickResource(sense, 0, { dt: 1, max: 100, regen: sense.regen, inCombat: false, still: false });
    const still = tickResource(sense, 0, { dt: 1, max: 100, regen: sense.regen, inCombat: false, still: true });
    expect(still).toBeGreaterThan(moving * 2);
  });

  it('四大流派各自使用不同資源，散仙為滿級沙盒', () => {
    const kinds = new Set(CLASS_IDS.map((id) => CLASSES[id].resource.kind));
    expect(kinds.size).toBe(4);
    expect(CLASSES.ascendant.sandbox).toBe(true);
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      for (const a of [c.basic, ...c.slots]) expect(ABILITIES[a]).toBeDefined();
    }
  });
});

describe('功法神通樹', () => {
  it('7 大分支，每個節點都屬於已知分支', () => {
    expect(BRANCHES.length).toBe(7);
    const ids = new Set(BRANCHES.map((b) => b.id));
    for (const n of SKILL_NODES) expect(ids.has(n.branch)).toBe(true);
    for (const b of BRANCHES) expect(SKILL_NODES.filter((n) => n.branch === b.id).length).toBeGreaterThanOrEqual(5);
  });

  it('點數、前置與階層門檻', () => {
    expect(canAllocate(1, {}, 'sword.cloud').ok).toBe(false); // 1 層沒有點數
    let r = allocate(10, {}, 'sword.cloud');
    expect(r['sword.cloud']).toBe(1);
    expect(canAllocate(10, r, 'sword.vertical').ok).toBe(false); // 第 1 階需 3 點
    r = allocate(10, r, 'sword.cloud');
    r = allocate(10, r, 'sword.cloud');
    expect(canAllocate(10, r, 'sword.vertical').ok).toBe(true);
    expect(canAllocate(10, r, 'sword.gourd').ok).toBe(false);
    expect(skillMods(r)['dmg.sword']).toBeCloseTo(0.18);
  });

  it('散仙全解鎖', () => {
    const m = skillMods(fullRanks());
    expect(m['dmg.sword']).toBeCloseTo(0.3);
    expect(m.chain).toBe(2);
  });
});

describe('法寶生成', () => {
  it('同種子同等級生成相同法寶', () => {
    expect(generateItem(123, 20)).toEqual(generateItem(123, 20));
    expect(generateItem(123, 20)).not.toEqual(generateItem(124, 20));
  });

  it('五階品級的詞綴數量符合規則，且不重複', () => {
    for (const tier of [0, 1, 2, 3, 4] as TierId[]) {
      for (let s = 0; s < 50; s++) {
        const it = generateItem(s * 31 + tier, 40, { tier });
        const def = TIERS[tier];
        expect(it.affixes.length).toBeGreaterThanOrEqual(def.affixMin);
        expect(it.affixes.length).toBeLessThanOrEqual(def.affixMax);
        expect(new Set(it.affixes.map((a) => a.id)).size).toBe(it.affixes.length);
        expect(!!it.unique).toBe(tier === 4);
        for (const a of it.affixes) {
          const ad = AFFIX_MAP[a.id];
          expect(!ad.slots || ad.slots.includes(it.slot)).toBe(true);
          expect(a.value).toBeGreaterThan(0);
        }
      }
    }
  });

  it('品級分佈：凡品最多、先天至寶稀有；首領掉落至少法寶', () => {
    const counts = [0, 0, 0, 0, 0];
    for (let s = 0; s < 4000; s++) counts[generateItem(s, 10).tier]++;
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
    expect(counts[2]).toBeGreaterThan(counts[4]);
    expect(counts[4]).toBeLessThan(120);
    for (let s = 0; s < 200; s++) expect(generateItem(s, 30, { boss: true }).tier).toBeGreaterThanOrEqual(2);
  });

  it('詞綴數值隨等級與品級成長', () => {
    const lo = generateItem(5, 5, { tier: 2, slot: 'weapon' });
    const hi = generateItem(5, 80, { tier: 2, slot: 'weapon' });
    expect(hi.implicit.value).toBeGreaterThan(lo.implicit.value * 5);
    const t0 = generateItem(5, 50, { tier: 0, slot: 'weapon' });
    const t4 = generateItem(5, 50, { tier: 4, slot: 'weapon' });
    expect(t4.implicit.value).toBeGreaterThan(t0.implicit.value);
  });

  it('裝備修改器套用到屬性', () => {
    const it = generateItem(9, 30, { tier: 3, slot: 'weapon' });
    const m = mergeMods(itemMods(it));
    const with_ = computeStats(CLASSES.sword, 30, m);
    const without = computeStats(CLASSES.sword, 30);
    expect(with_.atk).toBeGreaterThan(without.atk);
  });
});

describe('妖獸狀態機', () => {
  const def = MONSTERS.bamboo_wolf;
  const rng = new Rng(1);
  const ctx = (pos: [number, number], target: [number, number] | null, dt = 0.1, enraged = false, disabled = false) => ({
    dt, pos, target, def, rand: () => rng.next(), enraged, disabled, hpFrac: 1,
  });

  it('發現玩家 → 追擊 → 朱紅預警 → 出手 → 收招', () => {
    const b = createBrain([0, 0]);
    let out = stepBrain(b, ctx([0, 0], [10, 0]));
    expect(b.state).toBe('chase');
    expect(out.events[0].type).toBe('aggro');
    out = stepBrain(b, ctx([0, 0], [10, 0]));
    expect(out.move![0]).toBeGreaterThan(0.99);
    b.attackCd = 0;
    out = stepBrain(b, ctx([8.5, 0], [10, 0]));
    expect(b.state).toBe('telegraph');
    const tele = out.events.find((e) => e.type === 'telegraph');
    expect(tele).toBeDefined();
    let fired = false;
    for (let i = 0; i < 20 && !fired; i++) {
      out = stepBrain(b, ctx([8.5, 0], [10, 0]));
      fired = out.events.some((e) => e.type === 'attack');
    }
    expect(fired).toBe(true);
    expect(b.state).toBe('recover');
    expect(b.attackCd).toBeGreaterThan(0);
  });

  it('子時狂暴：預警更短、仇恨範圍更大', () => {
    const calm = createBrain([0, 0]);
    stepBrain(calm, ctx([0, 0], [20, 0]));
    expect(calm.state).toBe('idle');
    const mad = createBrain([0, 0]);
    stepBrain(mad, ctx([0, 0], [20, 0], 0.1, true));
    expect(mad.state).toBe('chase');

    const t = (enraged: boolean): number => {
      const b = createBrain([0, 0]);
      b.state = 'chase';
      b.attackCd = 0;
      const o = stepBrain(b, ctx([0, 0], [1, 0], 0.01, enraged));
      const e = o.events.find((x) => x.type === 'telegraph');
      return e && e.type === 'telegraph' ? e.duration : -1;
    };
    expect(t(true)).toBeLessThan(t(false));
  });

  it('暈眩中不行動，離家太遠會返回', () => {
    const b = createBrain([0, 0]);
    b.state = 'chase';
    const o = stepBrain(b, ctx([1, 0], [2, 0], 0.1, false, true));
    expect(b.state).toBe('disabled');
    expect(o.move).toBeNull();
    const r = createBrain([0, 0]);
    r.state = 'chase';
    stepBrain(r, ctx([100, 0], [110, 0]));
    expect(r.state).toBe('return');
  });

  it('首領與一般妖獸的強度差距', () => {
    expect(monsterStats(MONSTERS.tomb_lord, 20).maxHp).toBeGreaterThan(monsterStats(MONSTERS.bamboo_wolf, 20).maxHp * 5);
  });
});

describe('存檔序列化', () => {
  const sample = (): SaveData => ({
    version: 2,
    seed: 42,
    classId: 'talisman',
    level: 17,
    xp: 123,
    hp: 300,
    resource: 55,
    pos: [12.5, -40],
    stones: 999,
    inventory: [generateItem(1, 17), generateItem(2, 17, { tier: 4 })],
    equipped: { weapon: generateItem(3, 15, { slot: 'weapon', tier: 2 }) },
    skills: { 'thunder.summon': 3 },
    corpse: { x: 5, z: 6, realm: 'overworld', stones: 120 },
    timeOfDay: 23.5,
    playtime: 3600,
    kills: 77,
    deepestDungeon: 2,
    savedAt: 1,
    day: 3,
    potions: 4,
    dew: 2,
    herbs: { jade_marrow: 2, purple_monkey: 1 },
    pills: { foundation: 1 },
    natalSword: 'shiwu',
    gourd: 12,
    fortuneDay: 2,
  });

  it('序列化 → 反序列化完全還原', () => {
    const s = sample();
    const r = deserializeSave(serializeSave(s));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data).toEqual(s);
  });

  it('使用帶前綴的鍵名寫入儲存空間', () => {
    const st = new MemoryStorage();
    writeSave(st, sample());
    expect(SAVE_KEY).toBe('inkrealm_xianxia_save_v2');
    expect(st.getItem(SAVE_KEY)).not.toBeNull();
    const r = readSave(st);
    expect(r.ok && r.data.level).toBe(17);
  });

  it('損毀或惡意存檔不會拋錯，而是回報錯誤或清洗資料', () => {
    expect(deserializeSave('{not json').ok).toBe(false);
    expect(deserializeSave('null').ok).toBe(false);
    expect(deserializeSave(JSON.stringify({ version: 1, seed: 1, classId: 'nope' })).ok).toBe(false);
    expect(deserializeSave(JSON.stringify({ version: 99, seed: 1, classId: 'sword' })).ok).toBe(false);
    const r = deserializeSave(
      JSON.stringify({ version: 1, seed: 1, classId: 'sword', level: 500, inventory: [{ junk: true }, generateItem(1, 5)], equipped: { weapon: generateItem(4, 5, { slot: 'robe' }) }, pos: 'x', timeOfDay: -1 }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.level).toBe(99);
      expect(r.data.inventory.length).toBe(1);
      expect(r.data.equipped.weapon).toBeUndefined();
      expect(r.data.pos).toEqual([0, 0]);
      expect(r.data.timeOfDay).toBeGreaterThanOrEqual(0);
    }
  });

  it('散仙讀檔永遠是 99 層', () => {
    const r = deserializeSave(JSON.stringify({ ...sample(), classId: 'ascendant', level: 3 }));
    expect(r.ok && r.data.level).toBe(99);
  });
});
