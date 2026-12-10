// 規則層共用型別（不依賴 DOM 與 WebGL）。

export type Element = 'physical' | 'sword' | 'thunder' | 'fire' | 'ice' | 'yin' | 'holy';
export const ELEMENTS: readonly Element[] = ['physical', 'sword', 'thunder', 'fire', 'ice', 'yin', 'holy'];

export const ELEMENT_NAMES: Record<Element, string> = {
  physical: '拳腳',
  sword: '劍氣',
  thunder: '雷法',
  fire: '離火',
  ice: '玄冰',
  yin: '幽冥',
  holy: '浩然',
};

export type ElementMap = Record<Element, number>;
export const zeroElements = (): ElementMap => ({ physical: 0, sword: 0, thunder: 0, fire: 0, ice: 0, yin: 0, holy: 0 });

export interface Stats {
  maxHp: number;
  maxRes: number;
  atk: number;
  def: number;
  /** 會心率 0–1 */
  crit: number;
  /** 會心傷害倍率（例：1.5） */
  critDmg: number;
  /** 移動速度 m/s */
  speed: number;
  /** 冷卻縮減 0–0.6 */
  cdr: number;
  hpRegen: number;
  resRegen: number;
  /** 吸血 0–1 */
  lifesteal: number;
  /** 破甲 0–1 */
  armorPen: number;
  /** 抗性 0–0.75 */
  resist: ElementMap;
  /** 元素增傷（加算） */
  dmgBonus: ElementMap;
  /** 掉寶加成 */
  magicFind: number;
}

/** 劍意（劍修）、靈力（符陣）、浩然正氣（儒修）、仙元（散仙） */
export type ResourceKind = 'intent' | 'qi' | 'righteous' | 'essence';

export type ClassId = 'sword' | 'talisman' | 'scholar' | 'ascendant';

export type StatusKind = 'burn' | 'slow' | 'freeze' | 'stun' | 'shield' | 'vulnerable' | 'enrage' | 'haste';

export interface StatusEffect {
  kind: StatusKind;
  /** 剩餘秒數 */
  remaining: number;
  /** 強度：burn 為每秒傷害，slow 為減速比例，shield 為護盾值，vulnerable 為增傷比例 */
  magnitude: number;
  source?: string;
}

/** 修改器字典：功法樹、詞綴都輸出這個，再統一套用。 */
export type Mods = Record<string, number>;
