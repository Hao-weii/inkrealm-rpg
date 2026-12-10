// 四大修仙流派（V2）。玩家可見文案只用遊戲世界內的流派稱號，不提及任何小說書名或人名。
import type { ClassId, ResourceKind } from '../rules/types';

export interface ResourceDef {
  kind: ResourceKind;
  name: string;
  nameEn: string;
  max: number;
  /** 每秒自然回復（負值代表衰減） */
  regen: number;
  /** 起始值占最大值比例 */
  startFrac: number;
  /** 脫戰後才衰減（劍意） */
  decaysOutOfCombat?: boolean;
  /** 靜止時額外回復倍率（儒修誦讀養氣） */
  stillBonus?: number;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  nameEn: string;
  /** 掛軸上的朱紅流派印 */
  seal: string;
  title: string;
  /** 世界觀內的師承／門庭稱號（掛軸副標，不得出現書名或人名） */
  lineage: string;
  desc: string;
  resource: ResourceDef;
  /** 普攻 + 四個神通欄位 + 守勢（右鍵／C） */
  basic: string;
  slots: [string, string, string, string];
  guard: string;
  base: { hp: number; atk: number; def: number; speed: number; crit: number };
  growth: { hp: number; atk: number; def: number };
  /** 主修功法分支 */
  affinity: string[];
  /** 固定滿級、全神通解鎖 */
  sandbox?: boolean;
  /** 道袍主色（渲染用 0–1 RGB） */
  robe: [number, number, number];
}

export const CLASSES: Record<ClassId, ClassDef> = {
  sword: {
    id: 'sword', name: '本命劍修', nameEn: 'Natal Sword Cultivator', seal: '劍', title: '劍氣長城一脈', lineage: '孤城劍脈',
    desc: '內建養劍葫與本命飛劍。普攻與格擋累積劍意，脫戰時劍意收入養劍葫溫養；以劍意施展飛劍穿雲、劍氣縱橫、一劍開天與大招萬劍齊鳴。',
    resource: { kind: 'intent', name: '劍意', nameEn: 'Sword Intent', max: 100, regen: -4, startFrac: 0, decaysOutOfCombat: true },
    basic: 'sword_slash', slots: ['flying_sword', 'sword_qi_storm', 'heaven_split', 'wall_myriad'], guard: 'sword_parry',
    base: { hp: 140, atk: 14, def: 10, speed: 7.2, crit: 0.08 },
    growth: { hp: 22, atk: 2.6, def: 1.8 },
    affinity: ['sword', 'body', 'movement'],
    robe: [0.32, 0.33, 0.36],
  },
  talisman: {
    id: 'talisman', name: '符陣雙修', nameEn: 'Talisman & Formation Adept', seal: '符', title: '藏鋒謹慎流', lineage: '青竹符陣',
    desc: '結合掌天瓶與陣旗佈陣。預先佈設顛倒五行陣困敵，以青竹蜂雲劍陣與辟邪神雷遠距風箏控場；打不過就跑，煉丹佈陣再戰。',
    resource: { kind: 'qi', name: '靈力', nameEn: 'Spiritual Power', max: 100, regen: 9, startFrac: 1 },
    basic: 'bee_swords', slots: ['evil_thunder', 'five_element_array', 'bee_cloud_array', 'flag_seal'], guard: 'golden_ward',
    base: { hp: 110, atk: 14, def: 7, speed: 7.4, crit: 0.07 },
    growth: { hp: 17, atk: 2.8, def: 1.3 },
    affinity: ['formation', 'thunder', 'movement'],
    robe: [0.62, 0.74, 0.66],
  },
  scholar: {
    id: 'scholar', name: '文聖儒修', nameEn: 'Confucian Sage', seal: '儒', title: '文聖一脈・言出法隨', lineage: '書院浩然',
    desc: '書寫水墨篆字「定」「鎮」「誅」，字跡落地化為墨跡法陣鎮壓、淨化妖邪。浩然正氣隨時間與擊殺積蓄，靜立誦讀時回得更快。',
    resource: { kind: 'righteous', name: '浩然正氣', nameEn: 'Righteous Qi', max: 100, regen: 5, startFrac: 0.5, stillBonus: 2.4 },
    basic: 'ink_dot', slots: ['glyph_ding', 'glyph_zhen', 'glyph_zhu', 'righteous_song'], guard: 'scroll_ward',
    base: { hp: 120, atk: 15, def: 8, speed: 6.9, crit: 0.06 },
    growth: { hp: 19, atk: 2.9, def: 1.5 },
    affinity: ['formation', 'body', 'ice'],
    robe: [0.9, 0.88, 0.8],
  },
  ascendant: {
    id: 'ascendant', name: '十四境散仙', nameEn: 'Fourteenth-Realm Immortal', seal: '仙', title: '大乘巔峰・滿級沙盒', lineage: '十四境逍遙',
    desc: '沙盒流派：開局即為十四境巔峰、99 層全神通解鎖，消耗仙元施展袖裡乾坤、元磁神山、九天雷劫與萬劍歸宗。',
    resource: { kind: 'essence', name: '仙元', nameEn: 'Immortal Essence', max: 240, regen: 26, startFrac: 1 },
    basic: 'palm_wave', slots: ['sleeve_universe', 'magnetic_mountain', 'nine_tribulation', 'myriad_swords'], guard: 'immortal_body',
    base: { hp: 160, atk: 16, def: 11, speed: 8.2, crit: 0.12 },
    growth: { hp: 24, atk: 3.1, def: 2 },
    affinity: ['sword', 'thunder', 'formation', 'body'],
    sandbox: true,
    robe: [0.96, 0.95, 0.92],
  },
};

export const CLASS_IDS: readonly ClassId[] = ['sword', 'talisman', 'scholar', 'ascendant'];

/** 本命飛劍：劍修在儲物袋中擇一溫養，改變「飛劍穿雲」的特性。 */
export interface NatalSwordDef {
  id: string;
  name: string;
  desc: string;
  /** 需要的境界層數 */
  unlock: number;
  /** 飛劍數量 */
  count: number;
  /** 威力倍率 */
  power: number;
  /** 冷卻倍率 */
  cooldown: number;
  /** 飛行速度倍率 */
  speed: number;
  /** 破甲（加算） */
  armorPen: number;
  /** 命中時困住妖獸（減速比例、秒數） */
  cage?: { magnitude: number; duration: number };
  /** 渲染用刃光色 */
  glow: [number, number, number];
}

export const NATAL_SWORDS: readonly NatalSwordDef[] = [
  { id: 'chuyi', name: '初一', desc: '快若新月初升：飛劍冷卻 -40%，飛行速度 +50%。', unlock: 1, count: 1, power: 1, cooldown: 0.6, speed: 1.5, armorPen: 0, glow: [0.75, 0.85, 0.95] },
  { id: 'shiwu', name: '十五', desc: '重若滿月當空：飛劍威力 +45%，破甲 +15%。', unlock: 1, count: 1, power: 1.45, cooldown: 1, speed: 1, armorPen: 0.15, glow: [0.95, 0.88, 0.6] },
  { id: 'jingzhongyue', name: '井中月', desc: '一劍化三，如井中映月：三道飛劍扇形齊出，每道 60% 威力。', unlock: 16, count: 3, power: 0.6, cooldown: 1.1, speed: 1, armorPen: 0, glow: [0.6, 0.75, 0.9] },
  { id: 'longzhongque', name: '籠中雀', desc: '劍氣成籠：命中時以劍氣囚籠困住妖獸（減速 65%，2.5 秒）。', unlock: 31, count: 1, power: 1.1, cooldown: 1, speed: 1, armorPen: 0, cage: { magnitude: 0.65, duration: 2.5 }, glow: [0.78, 0.24, 0.14] },
];

export const NATAL_SWORD_MAP: Record<string, NatalSwordDef> = Object.fromEntries(NATAL_SWORDS.map((n) => [n.id, n]));
