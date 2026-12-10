// 七大功法分支神通樹：每個分支五排（第 1–5 階），越高階需要在同分支投入越多點數。
import type { Mods } from '../rules/types';

export interface BranchDef {
  id: string;
  name: string;
  nameEn: string;
  /** 墨色印章色（UI 用） */
  color: string;
}

export interface SkillNodeDef {
  id: string;
  branch: string;
  name: string;
  desc: string;
  tier: number;
  maxRank: number;
  requires?: string;
  /** 每一級提供的修改值 */
  perRank: Mods;
}

export const BRANCHES: readonly BranchDef[] = [
  { id: 'sword', name: '劍道', nameEn: 'Way of the Sword', color: '#3a4a5c' },
  { id: 'thunder', name: '雷法', nameEn: 'Thunder Law', color: '#4b3f72' },
  { id: 'fire', name: '離火', nameEn: 'Li-Fire Law', color: '#8c2f1e' },
  { id: 'ice', name: '玄冰', nameEn: 'Mystic Ice', color: '#2c5a6e' },
  { id: 'formation', name: '陣道', nameEn: 'Formation Dao', color: '#4f5a2c' },
  { id: 'movement', name: '身法', nameEn: 'Movement Arts', color: '#5b4a33' },
  { id: 'body', name: '護體', nameEn: 'Body Tempering', color: '#6b2c2c' },
];

/** 分支階數（排數） */
export const BRANCH_TIERS = 5;

const N = (
  branch: string,
  tier: number,
  id: string,
  name: string,
  desc: string,
  maxRank: number,
  perRank: Mods,
  requires?: string,
): SkillNodeDef => ({ id: `${branch}.${id}`, branch, tier, name, desc, maxRank, perRank, requires: requires && `${branch}.${requires}` });

export const SKILL_NODES: readonly SkillNodeDef[] = [
  N('sword', 0, 'cloud', '飛劍穿雲', '劍氣傷害 +6%', 5, { 'dmg.sword': 0.06 }),
  N('sword', 1, 'vertical', '劍氣縱橫', '劍意獲取 +8%', 5, { intentGain: 0.08 }, 'cloud'),
  N('sword', 1, 'edge', '劍走偏鋒', '會心率 +3%', 3, { crit: 0.03 }),
  N('sword', 2, 'gourd', '養劍蓄勢', '養劍葫容量 +15、回流速度 +20%', 3, { gourdCap: 15, gourdFlow: 0.2 }, 'vertical'),
  N('sword', 3, 'heaven', '一劍開天', '會心傷害 +20%、破甲 +5%', 3, { critDmg: 0.2, armorPen: 0.05 }, 'gourd'),
  N('sword', 4, 'myriad', '萬劍齊鳴', '本命飛劍每次多祭出一柄', 1, { extraSword: 1 }, 'heaven'),

  N('thunder', 0, 'summon', '引雷訣', '雷法傷害 +6%', 5, { 'dmg.thunder': 0.06 }),
  N('thunder', 1, 'chain', '雷霆連鎖', '雷擊額外連鎖 1 名妖獸', 2, { chain: 1 }, 'summon'),
  N('thunder', 1, 'temper', '天雷淬體', '雷法抗性 +8%', 3, { 'res.thunder': 0.08 }),
  N('thunder', 2, 'evil', '辟邪真雷', '對陰邪妖物傷害 +10%', 3, { vsYin: 0.1 }, 'chain'),
  N('thunder', 3, 'ninefold', '雷動九天', '冷卻縮減 +3%', 3, { cdr: 0.03 }, 'evil'),
  N('thunder', 4, 'purple', '紫霄神雷', '暈眩時間 +20%', 3, { stunDuration: 0.2 }, 'ninefold'),

  N('fire', 0, 'li', '離火真訣', '離火傷害 +6%', 5, { 'dmg.fire': 0.06 }),
  N('fire', 1, 'karma', '業火焚身', '灼燒傷害 +25%', 3, { burnPct: 0.25 }, 'li'),
  N('fire', 1, 'crow', '火鴉護體', '離火抗性 +8%', 3, { 'res.fire': 0.08 }),
  N('fire', 2, 'samadhi', '三昧真火', '會心傷害 +10%', 3, { critDmg: 0.1 }, 'karma'),
  N('fire', 3, 'elixir', '丹火煉神', '資源回復 +8%', 3, { resRegenPct: 0.08 }, 'samadhi'),
  N('fire', 4, 'ninth', '丹成九轉', '煉丹時額外成丹機率 +20%', 2, { alchemyBonus: 0.2 }, 'elixir'),

  N('ice', 0, 'mystic', '玄冰訣', '玄冰傷害 +6%', 5, { 'dmg.ice': 0.06 }),
  N('ice', 1, 'seal', '冰封千里', '凍結機率 +8%', 3, { freezeChance: 0.08 }, 'mystic'),
  N('ice', 1, 'armor', '寒冰護體', '防禦 +5%', 3, { defPct: 0.05 }),
  N('ice', 2, 'heart', '冰心訣', '資源上限 +10', 3, { resMax: 10 }, 'seal'),
  N('ice', 3, 'tundra', '雪域無垠', '玄冰抗性 +10%、移速 +2%', 3, { 'res.ice': 0.1, speedPct: 0.02 }, 'heart'),
  N('ice', 4, 'soul', '玄天冰魄', '浩然與玄冰傷害 +8%', 2, { 'dmg.ice': 0.08, 'dmg.holy': 0.08 }, 'tundra'),

  N('formation', 0, 'mastery', '陣法精通', '幽冥、浩然與拳腳傷害 +5%', 5, { 'dmg.yin': 0.05, 'dmg.holy': 0.05, 'dmg.physical': 0.05 }),
  N('formation', 1, 'net', '天羅地網', '陷阱與預佈陣法上限 +1', 2, { trapCount: 1 }, 'mastery'),
  N('formation', 1, 'eye', '陣眼歸一', '陣法持續時間 +20%', 3, { zoneDuration: 0.2 }),
  N('formation', 2, 'insight', '洞察弱點', '命中妖丹弱點傷害 +15%', 3, { weakpointDmg: 0.15 }, 'net'),
  N('formation', 3, 'sea', '神識如海', '資源上限 +15', 3, { resMax: 15 }, 'insight'),
  N('formation', 4, 'inverse', '顛倒五行', '陣法與字訣法陣傷害 +20%', 2, { zonePct: 0.2 }, 'sea'),

  N('movement', 0, 'snow', '踏雪無痕', '移動速度 +4%', 4, { speedPct: 0.04 }),
  N('movement', 1, 'wave', '凌波微步', '閃避冷卻 -10%', 3, { dodgeCdr: 0.1 }, 'snow'),
  N('movement', 1, 'swift', '疾風訣', '冷卻縮減 +2%', 3, { cdr: 0.02 }),
  N('movement', 2, 'ghost', '鬼影迷蹤', '閃避無敵時間 +0.1 秒', 2, { dodgeInvuln: 0.1 }, 'wave'),
  N('movement', 3, 'light', '身輕如燕', '會心率 +2%', 3, { crit: 0.02 }, 'ghost'),
  N('movement', 4, 'hundred', '神行百變', '神行百變符冷卻 -25%、加速 +15%', 2, { cautiousCdr: 0.25, cautiousHaste: 0.15 }, 'light'),

  N('body', 0, 'vajra', '金剛不壞', '氣血上限 +6%', 5, { hpPct: 0.06 }),
  N('body', 1, 'bone', '鐵骨銅皮', '防禦 +6%', 3, { defPct: 0.06 }, 'vajra'),
  N('body', 1, 'spring', '枯木回春', '每秒回復 0.3% 氣血', 3, { hpRegenPct: 0.003 }),
  N('body', 2, 'blood', '血煉之術', '吸血 +2%', 3, { lifesteal: 0.02 }, 'bone'),
  N('body', 3, 'golden', '金光不滅', '護盾效果 +15%', 3, { shieldPct: 0.15 }, 'blood'),
  N('body', 4, 'righteous', '浩然護體', '浩然抗性 +10%、幽冥抗性 +10%', 3, { 'res.holy': 0.1, 'res.yin': 0.1 }, 'golden'),
];

export const SKILL_NODE_MAP: Record<string, SkillNodeDef> = Object.fromEntries(SKILL_NODES.map((n) => [n.id, n]));

/** 每一階需要的同分支點數 */
export const TIER_REQUIREMENT = 3;
