// 神通定義：純資料，由戰鬥模擬解讀。V2：本命劍修、符陣雙修、文聖儒修、十四境散仙。
import type { Element, StatusKind } from '../rules/types';

export type AbilityShape =
  | 'melee' // 近身扇形
  | 'projectile' // 飛行彈道
  | 'barrage' // 多發扇形彈幕
  | 'strike' // 指定落點延遲打擊（天雷、字訣、神山、劍雨）
  | 'nova' // 以自身為中心爆發
  | 'cone' // 錐形噴發
  | 'trap' // 佈設陷阱
  | 'zone' // 持續陣法區域（可預先佈設、可隨身環繞）
  | 'shield' // 護體
  | 'blink' // 瞬移身法
  | 'stance'; // 格擋架式

export interface StatusApply {
  kind: StatusKind;
  duration: number;
  magnitude: number;
  chance: number;
}

/** 文聖儒修的言出法隨篆字 */
export type GlyphChar = '定' | '鎮' | '誅' | '浩';
export const GLYPHS: readonly GlyphChar[] = ['定', '鎮', '誅', '浩'];

export interface AbilityDef {
  id: string;
  name: string;
  nameEn: string;
  /** 技能列下方的兩字短名 */
  short: string;
  desc: string;
  shape: AbilityShape;
  element: Element;
  /** 傷害係數（乘以攻擊） */
  power: number;
  cost: number;
  cooldown: number;
  range: number;
  radius: number;
  /** 扇形角度（弧度） */
  arc?: number;
  speed?: number;
  count?: number;
  /** 打擊次數（雷劫、劍雨） */
  hits?: number;
  /** 多段打擊散佈半徑（預設 radius × 1.2） */
  spread?: number;
  /** 延遲 / 持續秒數 */
  delay?: number;
  duration?: number;
  status?: StatusApply;
  /** 命中時獲得的資源（劍意、靈力、浩然正氣） */
  gain?: number;
  /** 施放瞬間獲得的資源（格擋架式） */
  castGain?: number;
  /** 對應的功法分支，用來吃功法加成 */
  branch: string;
  /** 穿透 */
  pierce?: boolean;
  /** 吸附（袖裡乾坤） */
  pull?: number;
  /** 護盾量（攻擊的倍數） */
  shieldPower?: number;
  heal?: number;
  /** 對陰邪妖物（幽冥抗性 > 0）的額外增傷 */
  bonusVsYin?: number;
  /** 陣法跟隨施法者（青竹蜂雲劍陣） */
  follow?: boolean;
  /** 預先佈設的陣法（可同時存在的數量上限） */
  preplace?: number;
  /** 陣法每次結算的間隔秒數 */
  tick?: number;
  /** 言出法隨篆字 */
  glyph?: GlyphChar;
  /** 特殊視覺 */
  visual?: 'swordrain' | 'mountain' | 'array' | 'bees';
}

const A = (d: AbilityDef): AbilityDef => d;

export const ABILITIES: Record<string, AbilityDef> = {
  // ── 本命劍修（《劍來》一脈）──
  sword_slash: A({
    id: 'sword_slash', name: '御劍斬', nameEn: 'Sword Slash', short: '御劍', desc: '揮劍成弧，命中累積劍意。',
    shape: 'melee', element: 'sword', power: 1.0, cost: 0, cooldown: 0.45, range: 3.2, radius: 3.2, arc: 2.2, gain: 8, branch: 'sword',
  }),
  flying_sword: A({
    id: 'flying_sword', name: '飛劍穿雲', nameEn: 'Flying Sword', short: '飛劍', desc: '祭出本命飛劍直刺遠敵，穿透並累積劍意。飛劍特性依所選本命飛劍而定。',
    shape: 'projectile', element: 'sword', power: 1.3, cost: 0, cooldown: 2.5, range: 26, radius: 0.8, speed: 30, pierce: true, gain: 6, branch: 'sword',
  }),
  sword_qi_storm: A({
    id: 'sword_qi_storm', name: '劍氣縱橫', nameEn: 'Sword Qi Storm', short: '劍氣', desc: '消耗劍意，劍氣四射斬向周身，並使妖獸易傷。',
    shape: 'nova', element: 'sword', power: 2.4, cost: 35, cooldown: 4, range: 0, radius: 7, branch: 'sword',
    status: { kind: 'vulnerable', duration: 4, magnitude: 0.15, chance: 1 },
  }),
  heaven_split: A({
    id: 'heaven_split', name: '一劍開天', nameEn: 'Heaven-Splitting Sword', short: '開天', desc: '凝聚劍意化作巨劍，劈開前方一線，暈眩所有妖獸。',
    shape: 'cone', element: 'sword', power: 6, cost: 60, cooldown: 12, range: 16, radius: 16, arc: 0.5, branch: 'sword',
    status: { kind: 'stun', duration: 1, magnitude: 1, chance: 1 },
  }),
  wall_myriad: A({
    id: 'wall_myriad', name: '劍氣長城萬劍齊鳴', nameEn: 'Myriad Swords of the Great Wall', short: '萬劍', desc: '大招。耗盡百點劍意，召來劍氣長城萬劍自天而落，覆蓋前方戰場。',
    shape: 'strike', element: 'sword', power: 2.2, cost: 100, cooldown: 20, range: 14, radius: 3.2, hits: 16, spread: 9, delay: 0.45, branch: 'sword', visual: 'swordrain',
    status: { kind: 'vulnerable', duration: 5, magnitude: 0.2, chance: 1 },
  }),
  sword_parry: A({
    id: 'sword_parry', name: '以劍護身', nameEn: 'Sword Parry', short: '格擋', desc: '架劍格擋，期間受擊大減；起手與每次擋下攻擊都累積劍意。',
    shape: 'stance', element: 'sword', power: 0, cost: 0, cooldown: 5, range: 0, radius: 0, duration: 1.2, castGain: 6, gain: 18, branch: 'body',
  }),

  // ── 符陣雙修（《凡人》韓立謹慎流）──
  bee_swords: A({
    id: 'bee_swords', name: '青竹蜂雲劍', nameEn: 'Azure Bamboo Bee-Cloud Swords', short: '蜂劍', desc: '三柄青竹小劍扇形飛出，命中回復少許靈力。',
    shape: 'barrage', element: 'sword', power: 0.55, cost: 0, cooldown: 0.45, range: 22, radius: 0.6, speed: 32, count: 3, arc: 0.32, gain: 2, branch: 'formation',
  }),
  evil_thunder: A({
    id: 'evil_thunder', name: '辟邪神雷', nameEn: 'Evil-Warding Divine Thunder', short: '神雷', desc: '金色神雷落於指定處，對陰邪妖物傷害大增並機率麻痺。',
    shape: 'strike', element: 'thunder', power: 2.6, cost: 20, cooldown: 2.2, range: 20, radius: 3.5, delay: 0.5, bonusVsYin: 0.6, branch: 'thunder',
    status: { kind: 'stun', duration: 0.6, magnitude: 1, chance: 0.4 },
  }),
  five_element_array: A({
    id: 'five_element_array', name: '顛倒五行陣', nameEn: 'Inverted Five-Element Array', short: '五行', desc: '預先佈設陣旗，陣中五行顛倒：妖獸踏入即被困、持續受創。最多同時兩座。',
    shape: 'zone', element: 'yin', power: 0.4, cost: 25, cooldown: 4, range: 16, radius: 5.5, duration: 24, tick: 0.5, preplace: 2, branch: 'formation', visual: 'array',
    status: { kind: 'slow', duration: 0.8, magnitude: 0.7, chance: 1 },
  }),
  bee_cloud_array: A({
    id: 'bee_cloud_array', name: '青竹蜂雲劍陣', nameEn: 'Bee-Cloud Sword Array', short: '劍陣', desc: '七十二柄青竹蜂雲劍環身飛旋，絞殺靠近的妖獸，適合邊退邊打。',
    shape: 'zone', element: 'sword', power: 0.55, cost: 30, cooldown: 12, range: 0, radius: 5, duration: 7, tick: 0.35, follow: true, branch: 'formation', visual: 'bees',
  }),
  flag_seal: A({
    id: 'flag_seal', name: '陣旗・封靈鎖陣', nameEn: 'Formation Flags: Spirit Lock', short: '陣旗', desc: '擲出五面陣旗圍住落點，鎖陣落下時暈眩範圍內所有妖獸。',
    shape: 'strike', element: 'yin', power: 1.4, cost: 35, cooldown: 12, range: 16, radius: 5.5, delay: 0.8, branch: 'formation',
    status: { kind: 'stun', duration: 2.2, magnitude: 1, chance: 1 },
  }),
  golden_ward: A({
    id: 'golden_ward', name: '金光護身符', nameEn: 'Golden Light Ward', short: '護符', desc: '金光護體，吸收傷害。',
    shape: 'shield', element: 'physical', power: 0, cost: 25, cooldown: 12, range: 0, radius: 0, duration: 8, shieldPower: 4, branch: 'body',
  }),

  // ── 文聖儒修（《劍來》文脈）──
  ink_dot: A({
    id: 'ink_dot', name: '點墨', nameEn: 'Ink Dot', short: '點墨', desc: '筆尖彈出一點濃墨，命中積蓄浩然正氣。',
    shape: 'projectile', element: 'holy', power: 1.0, cost: 0, cooldown: 0.42, range: 22, radius: 0.7, speed: 24, gain: 4, branch: 'body',
  }),
  glyph_ding: A({
    id: 'glyph_ding', name: '「定」字訣', nameEn: 'Glyph: Halt', short: '定字', desc: '言出法隨，一個「定」字落地成陣，範圍內妖獸動彈不得。',
    shape: 'strike', element: 'holy', power: 1.2, cost: 25, cooldown: 7, range: 18, radius: 5, delay: 0.35, glyph: '定', branch: 'formation',
    status: { kind: 'stun', duration: 2, magnitude: 1, chance: 1 },
  }),
  glyph_zhen: A({
    id: 'glyph_zhen', name: '「鎮」字訣', nameEn: 'Glyph: Suppress', short: '鎮字', desc: '寫下「鎮」字化作墨跡法陣，持續鎮壓陣中妖邪、使其遲緩並受創。',
    shape: 'zone', element: 'holy', power: 0.5, cost: 30, cooldown: 10, range: 16, radius: 6, duration: 6, tick: 0.5, glyph: '鎮', bonusVsYin: 0.4, branch: 'formation',
    status: { kind: 'slow', duration: 0.8, magnitude: 0.5, chance: 1 },
  }),
  glyph_zhu: A({
    id: 'glyph_zhu', name: '「誅」字訣', nameEn: 'Glyph: Execute', short: '誅字', desc: '「誅」字自天而降，延遲片刻後重創範圍內妖邪，陰邪之物更甚。',
    shape: 'strike', element: 'holy', power: 5.5, cost: 45, cooldown: 9, range: 18, radius: 4, delay: 0.8, glyph: '誅', bonusVsYin: 0.5, branch: 'formation',
  }),
  righteous_song: A({
    id: 'righteous_song', name: '浩然天地', nameEn: 'Heaven and Earth of Righteousness', short: '浩然', desc: '大招。浩然正氣沛然而出，淨化周身妖邪並回復氣血。',
    shape: 'nova', element: 'holy', power: 3.5, cost: 80, cooldown: 16, range: 0, radius: 12, heal: 0.2, glyph: '浩', branch: 'body',
    status: { kind: 'vulnerable', duration: 4, magnitude: 0.2, chance: 1 },
  }),
  scroll_ward: A({
    id: 'scroll_ward', name: '書山護體', nameEn: 'Mountain of Books', short: '書山', desc: '書卷層層展開護住周身，吸收傷害。',
    shape: 'shield', element: 'holy', power: 0, cost: 25, cooldown: 12, range: 0, radius: 0, duration: 8, shieldPower: 3.5, branch: 'body',
  }),

  // ── 十四境散仙（滿級沙盒）──
  palm_wave: A({
    id: 'palm_wave', name: '大羅掌', nameEn: 'Great Luo Palm', short: '羅掌', desc: '掌風化浪，穿透前方。',
    shape: 'projectile', element: 'physical', power: 1.4, cost: 0, cooldown: 0.35, range: 24, radius: 1.6, speed: 28, pierce: true, branch: 'body',
  }),
  sleeve_universe: A({
    id: 'sleeve_universe', name: '袖裡乾坤', nameEn: 'Universe in the Sleeve', short: '乾坤', desc: '大袖一揮，將周遭妖獸攝入袖中碾碎並暈眩。',
    shape: 'nova', element: 'yin', power: 4, cost: 70, cooldown: 8, range: 0, radius: 14, pull: 9, branch: 'formation',
    status: { kind: 'stun', duration: 1.2, magnitude: 1, chance: 1 },
  }),
  magnetic_mountain: A({
    id: 'magnetic_mountain', name: '元磁神山', nameEn: 'Primal Magnetic Mountain', short: '神山', desc: '祭起元磁神山鎮壓落點，延遲後重創並暈眩範圍內妖獸。',
    shape: 'strike', element: 'physical', power: 7, cost: 60, cooldown: 8, range: 22, radius: 6, delay: 0.9, branch: 'body', visual: 'mountain',
    status: { kind: 'stun', duration: 1.5, magnitude: 1, chance: 1 },
  }),
  nine_tribulation: A({
    id: 'nine_tribulation', name: '九天雷劫', nameEn: 'Ninefold Heavenly Tribulation', short: '雷劫', desc: '引九道天劫雷霆連環轟落。',
    shape: 'strike', element: 'thunder', power: 2.2, cost: 60, cooldown: 6, range: 24, radius: 5, delay: 0.35, hits: 9, branch: 'thunder',
    status: { kind: 'stun', duration: 0.4, magnitude: 1, chance: 0.5 },
  }),
  myriad_swords: A({
    id: 'myriad_swords', name: '萬劍歸宗', nameEn: 'Myriad Swords Return', short: '歸宗', desc: '萬劍齊發，覆蓋前方天地。',
    shape: 'barrage', element: 'sword', power: 1.1, cost: 40, cooldown: 3, range: 30, radius: 0.9, speed: 32, count: 15, arc: 1.4, pierce: true, branch: 'sword',
  }),
  immortal_body: A({
    id: 'immortal_body', name: '不滅仙體', nameEn: 'Undying Immortal Body', short: '仙體', desc: '仙光護體並回復氣血。',
    shape: 'shield', element: 'physical', power: 0, cost: 50, cooldown: 10, range: 0, radius: 0, duration: 10, shieldPower: 6, heal: 0.3, branch: 'body',
  }),
};

export function getAbility(id: string): AbilityDef {
  const a = ABILITIES[id];
  if (!a) throw new Error(`未知神通：${id}`);
  return a;
}
