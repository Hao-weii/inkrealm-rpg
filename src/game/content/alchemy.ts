// 《凡人修仙傳》養成：靈草、丹藥與丹方。掌天瓶凝聚的「參天造化露」可催熟靈草或作為築基丹的藥引。
import type { HerbKind } from '../../world';

export interface HerbDef {
  id: HerbKind;
  name: string;
  desc: string;
  /** 渲染淡彩 0–1 RGB */
  tint: [number, number, number];
}

export const HERBS: Record<HerbKind, HerbDef> = {
  jade_marrow: { id: 'jade_marrow', name: '玉髓芝', desc: '築基丹主藥，只生於血色禁地的丹霞石縫間。', tint: [0.86, 0.9, 0.82] },
  purple_monkey: { id: 'purple_monkey', name: '紫猴花', desc: '築基丹主藥，花開如猴面，血色禁地特產。', tint: [0.62, 0.42, 0.72] },
  spring_grass: { id: 'spring_grass', name: '回春草', desc: '回春丹藥材，青雲竹海與桃源靈谷常見。', tint: [0.42, 0.66, 0.46] },
  yellow_dragon: { id: 'yellow_dragon', name: '黃龍草', desc: '黃龍丹藥材，桃源靈谷的溪畔偶見。', tint: [0.86, 0.72, 0.32] },
};
export const HERB_IDS = Object.keys(HERBS) as HerbKind[];

export type PillId = 'foundation' | 'yellow_dragon_pill' | 'spring_pill';

export interface PillDef {
  id: PillId;
  name: string;
  desc: string;
  /** 印泥色 */
  color: string;
}

export const PILLS: Record<PillId, PillDef> = {
  foundation: { id: 'foundation', name: '築基丹', desc: '固本培元，助煉氣圓滿突破築基：服用得大量修為，正逢大境界瓶頸時效力三倍。', color: '#c83c23' },
  yellow_dragon_pill: { id: 'yellow_dragon_pill', name: '黃龍丹', desc: '精進修為的常用丹藥，服用即得修為。', color: '#b08a3e' },
  spring_pill: { id: 'spring_pill', name: '回春丹', desc: '立即回復 45% 氣血（R 鍵服用）。', color: '#2f6b4c' },
};
export const PILL_IDS = Object.keys(PILLS) as PillId[];

export interface Recipe {
  pill: PillId;
  herbs: Partial<Record<HerbKind, number>>;
  /** 需要的參天造化露滴數 */
  dew: number;
  /** 成丹數 */
  yield: number;
}

export const RECIPES: readonly Recipe[] = [
  { pill: 'foundation', herbs: { jade_marrow: 1, purple_monkey: 1 }, dew: 1, yield: 1 },
  { pill: 'yellow_dragon_pill', herbs: { yellow_dragon: 2 }, dew: 0, yield: 1 },
  { pill: 'spring_pill', herbs: { spring_grass: 2 }, dew: 0, yield: 2 },
];

/** 掌天瓶最多儲存的造化露 */
export const VIAL_MAX_DEW = 9;
/** 以一滴造化露催熟靈草所得數量 */
export const RIPEN_YIELD = 3;
/** 本命法寶靈性上限與每點攻擊加成 */
export const SPIRIT_MAX = 9;
export const SPIRIT_ATK_PER_POINT = 0.05;
