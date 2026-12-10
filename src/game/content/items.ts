// 法寶品級、部位基底與詞綴池。

export type Slot = 'weapon' | 'robe' | 'ring' | 'amulet' | 'artifact';
export const SLOTS: readonly Slot[] = ['weapon', 'robe', 'ring', 'amulet', 'artifact'];
export const SLOT_NAMES: Record<Slot, string> = {
  weapon: '本命兵刃',
  robe: '道袍',
  ring: '儲物戒',
  amulet: '護身玉佩',
  artifact: '隨身法器',
};

export type TierId = 0 | 1 | 2 | 3 | 4;

export interface TierDef {
  id: TierId;
  name: string;
  nameEn: string;
  /** 印章色 */
  color: string;
  /** 基礎權重 */
  weight: number;
  affixMin: number;
  affixMax: number;
  mult: number;
  unique: boolean;
}

export const TIERS: readonly TierDef[] = [
  { id: 0, name: '凡品', nameEn: 'Mortal', color: '#5a534c', weight: 62, affixMin: 0, affixMax: 1, mult: 1.0, unique: false },
  { id: 1, name: '靈器', nameEn: 'Spirit', color: '#2f6b4c', weight: 25, affixMin: 1, affixMax: 2, mult: 1.15, unique: false },
  { id: 2, name: '法寶', nameEn: 'Treasure', color: '#2a5580', weight: 9, affixMin: 2, affixMax: 3, mult: 1.3, unique: false },
  { id: 3, name: '仙器', nameEn: 'Immortal', color: '#5e3f80', weight: 3.2, affixMin: 3, affixMax: 4, mult: 1.5, unique: false },
  { id: 4, name: '先天至寶', nameEn: 'Primordial', color: '#c83c23', weight: 0.8, affixMin: 4, affixMax: 4, mult: 1.8, unique: true },
];

export interface ItemBase {
  id: string;
  slot: Slot;
  name: string;
  /** 主屬性 key 與數值公式 */
  implicit: { key: string; base: number; perLevel: number };
}

export const ITEM_BASES: readonly ItemBase[] = [
  { id: 'qingfeng', slot: 'weapon', name: '青鋒劍', implicit: { key: 'atk', base: 4, perLevel: 1.6 } },
  { id: 'brush', slot: 'weapon', name: '硃砂符筆', implicit: { key: 'atk', base: 4, perLevel: 1.6 } },
  { id: 'disk', slot: 'weapon', name: '八卦陣盤', implicit: { key: 'atk', base: 4, perLevel: 1.6 } },
  { id: 'whisk', slot: 'weapon', name: '白玉拂塵', implicit: { key: 'atk', base: 4, perLevel: 1.6 } },
  { id: 'cloud_robe', slot: 'robe', name: '流雲道袍', implicit: { key: 'def', base: 3, perLevel: 1.2 } },
  { id: 'crane_robe', slot: 'robe', name: '鶴氅', implicit: { key: 'def', base: 3, perLevel: 1.2 } },
  { id: 'jade_ring', slot: 'ring', name: '碧玉戒', implicit: { key: 'crit', base: 0.02, perLevel: 0.0003 } },
  { id: 'bone_ring', slot: 'ring', name: '妖骨戒', implicit: { key: 'crit', base: 0.02, perLevel: 0.0003 } },
  { id: 'jade_pendant', slot: 'amulet', name: '羊脂玉佩', implicit: { key: 'maxHp', base: 15, perLevel: 6 } },
  { id: 'gourd', slot: 'artifact', name: '紫金葫蘆', implicit: { key: 'resMax', base: 5, perLevel: 0.25 } },
  { id: 'bell', slot: 'artifact', name: '東皇鐘', implicit: { key: 'resMax', base: 5, perLevel: 0.25 } },
  { id: 'mirror', slot: 'artifact', name: '照妖鏡', implicit: { key: 'resMax', base: 5, perLevel: 0.25 } },
];

export interface AffixDef {
  id: string;
  /** 前綴字（用於命名） */
  prefix: string;
  key: string;
  desc: string;
  base: number;
  perLevel: number;
  weight: number;
  /** 允許的部位，未填代表全部 */
  slots?: readonly Slot[];
  /** 顯示為百分比 */
  pct?: boolean;
}

const all = undefined;
export const AFFIXES: readonly AffixDef[] = [
  { id: 'atk', prefix: '鋒銳', key: 'atk', desc: '攻擊', base: 1, perLevel: 0.5, weight: 10, slots: ['weapon', 'ring', 'amulet'] },
  { id: 'atkPct', prefix: '凌厲', key: 'atkPct', desc: '攻擊', base: 0.04, perLevel: 0.0007, weight: 6, pct: true, slots: ['weapon', 'ring', 'artifact'] },
  { id: 'hp', prefix: '長生', key: 'maxHp', desc: '氣血', base: 8, perLevel: 4, weight: 10, slots: ['robe', 'amulet', 'ring'] },
  { id: 'hpPct', prefix: '厚土', key: 'hpPct', desc: '氣血', base: 0.04, perLevel: 0.0007, weight: 5, pct: true, slots: ['robe', 'amulet'] },
  { id: 'def', prefix: '玄甲', key: 'def', desc: '防禦', base: 2, perLevel: 0.8, weight: 8, slots: ['robe', 'amulet', 'artifact'] },
  { id: 'crit', prefix: '破妄', key: 'crit', desc: '會心率', base: 0.02, perLevel: 0.0003, weight: 7, pct: true, slots: all },
  { id: 'critDmg', prefix: '誅心', key: 'critDmg', desc: '會心傷害', base: 0.1, perLevel: 0.002, weight: 6, pct: true, slots: ['weapon', 'ring', 'amulet'] },
  { id: 'speed', prefix: '流風', key: 'speedPct', desc: '移動速度', base: 0.03, perLevel: 0.0005, weight: 5, pct: true, slots: ['robe', 'artifact'] },
  { id: 'cdr', prefix: '通玄', key: 'cdr', desc: '冷卻縮減', base: 0.02, perLevel: 0.0004, weight: 4, pct: true, slots: ['artifact', 'amulet', 'ring'] },
  { id: 'lifesteal', prefix: '飲血', key: 'lifesteal', desc: '吸血', base: 0.01, perLevel: 0.0002, weight: 4, pct: true, slots: ['weapon', 'ring'] },
  { id: 'pen', prefix: '碎甲', key: 'armorPen', desc: '破甲', base: 0.04, perLevel: 0.0006, weight: 4, pct: true, slots: ['weapon', 'artifact'] },
  { id: 'dmgSword', prefix: '劍嘯', key: 'dmg.sword', desc: '劍氣傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgThunder', prefix: '雷鳴', key: 'dmg.thunder', desc: '雷法傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgFire', prefix: '焚天', key: 'dmg.fire', desc: '離火傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgIce', prefix: '凝霜', key: 'dmg.ice', desc: '玄冰傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgYin', prefix: '幽冥', key: 'dmg.yin', desc: '幽冥傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgPhys', prefix: '崩山', key: 'dmg.physical', desc: '拳腳傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'dmgHoly', prefix: '浩然', key: 'dmg.holy', desc: '浩然傷害', base: 0.05, perLevel: 0.001, weight: 5, pct: true, slots: all },
  { id: 'resThunder', prefix: '避雷', key: 'res.thunder', desc: '雷法抗性', base: 0.05, perLevel: 0.0007, weight: 3, pct: true, slots: ['robe', 'amulet', 'ring'] },
  { id: 'resFire', prefix: '避火', key: 'res.fire', desc: '離火抗性', base: 0.05, perLevel: 0.0007, weight: 3, pct: true, slots: ['robe', 'amulet', 'ring'] },
  { id: 'resIce', prefix: '避寒', key: 'res.ice', desc: '玄冰抗性', base: 0.05, perLevel: 0.0007, weight: 3, pct: true, slots: ['robe', 'amulet', 'ring'] },
  { id: 'resYin', prefix: '辟邪', key: 'res.yin', desc: '幽冥抗性', base: 0.05, perLevel: 0.0007, weight: 3, pct: true, slots: ['robe', 'amulet', 'ring'] },
  { id: 'resRegen', prefix: '聚靈', key: 'resRegenPct', desc: '資源回復', base: 0.05, perLevel: 0.001, weight: 4, pct: true, slots: ['artifact', 'amulet', 'robe'] },
  { id: 'resMax', prefix: '納海', key: 'resMax', desc: '資源上限', base: 5, perLevel: 0.15, weight: 4, slots: ['artifact', 'robe'] },
  { id: 'mf', prefix: '尋寶', key: 'magicFind', desc: '尋寶機緣', base: 0.05, perLevel: 0.001, weight: 3, pct: true, slots: ['ring', 'amulet'] },
];

/** 先天至寶專屬天道詞綴 */
export const UNIQUE_AFFIXES: readonly AffixDef[] = [
  { id: 'thunderOnCrit', prefix: '天罰', key: 'thunderOnCrit', desc: '會心時降下天雷（攻擊倍率）', base: 1.5, perLevel: 0.01, weight: 1, pct: true },
  { id: 'killHeal', prefix: '輪迴', key: 'killHeal', desc: '擊殺回復氣血', base: 0.05, perLevel: 0.0003, weight: 1, pct: true },
  { id: 'reflect', prefix: '鏡花', key: 'reflect', desc: '反彈所受傷害', base: 0.2, perLevel: 0.001, weight: 1, pct: true },
  { id: 'echo', prefix: '回響', key: 'echo', desc: '神通二次施放機率', base: 0.12, perLevel: 0.0005, weight: 1, pct: true },
];

export const AFFIX_MAP: Record<string, AffixDef> = Object.fromEntries([...AFFIXES, ...UNIQUE_AFFIXES].map((a) => [a.id, a]));
export const BASE_MAP: Record<string, ItemBase> = Object.fromEntries(ITEM_BASES.map((b) => [b.id, b]));
