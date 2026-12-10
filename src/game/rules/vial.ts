// 掌天瓶（《凡人修仙傳》）：與日夜循環連動。每逢子時月圓，儲物袋內的神秘小瓶凝聚一滴「參天造化露」。
import { RIPEN_YIELD, SPIRIT_MAX, VIAL_MAX_DEW } from '../content/alchemy';
import type { HerbKind } from '../../world';

/** 月相週期（遊戲日）：每兩日一次月圓。 */
export const LUNAR_CYCLE = 2;

export function isFullMoon(day: number): boolean {
  const d = Math.floor(day);
  return ((d % LUNAR_CYCLE) + LUNAR_CYCLE) % LUNAR_CYCLE === 0;
}

/** 月相 0–1（0.5 = 滿月），供天空渲染與介面顯示。 */
export function moonPhase(day: number, tod: number): number {
  const t = (day + tod / 24) / LUNAR_CYCLE + 0.5 - 23 / 24 / LUNAR_CYCLE;
  return ((t % 1) + 1) % 1;
}

export interface CondenseResult {
  dew: number;
  condensed: boolean;
}

/** 子時開始時呼叫：月圓之夜凝聚一滴造化露（瓶滿則不再凝聚）。 */
export function condenseDew(dew: number, day: number): CondenseResult {
  if (!isFullMoon(day) || dew >= VIAL_MAX_DEW) return { dew, condensed: false };
  return { dew: dew + 1, condensed: true };
}

export type HerbBag = Partial<Record<HerbKind, number>>;

export type VialUse<T> = { ok: true; value: T; dew: number } | { ok: false; reason: string };

/** 以一滴造化露催熟靈草：該靈草數量 +3。 */
export function ripenHerb(herbs: HerbBag, kind: HerbKind, dew: number): VialUse<HerbBag> {
  if (dew < 1) return { ok: false, reason: '掌天瓶中尚無造化露' };
  return { ok: true, value: { ...herbs, [kind]: (herbs[kind] ?? 0) + RIPEN_YIELD }, dew: dew - 1 };
}

/** 以一滴造化露溫養本命法寶：靈性 +1（上限 9）。 */
export function nurtureSpirit(spirit: number, dew: number): VialUse<number> {
  if (dew < 1) return { ok: false, reason: '掌天瓶中尚無造化露' };
  if (spirit >= SPIRIT_MAX) return { ok: false, reason: '法寶靈性已臻圓滿' };
  return { ok: true, value: spirit + 1, dew: dew - 1 };
}
