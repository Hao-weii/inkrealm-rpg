// 傷害計算：攻擊 × 係數 × 元素增傷 → 防禦／抗性減免 → 會心 → 弱點 → 浮動。
import type { Element, StatusEffect, Stats } from './types';
import { statusMagnitude } from './status';

export interface Combatant {
  level: number;
  stats: Stats;
  statuses?: readonly StatusEffect[];
}

export interface HitSpec {
  power: number;
  element: Element;
  /** 命中妖丹弱點 */
  weakpoint?: boolean;
  canCrit?: boolean;
  /** 額外加算增傷（功法） */
  bonusPct?: number;
  /** 弱點額外增傷 */
  weakpointBonus?: number;
  /** 必定會心（例如格擋反擊） */
  forceCrit?: boolean;
  /** 不浮動（測試或 DoT） */
  noVariance?: boolean;
}

export interface DamageResult {
  amount: number;
  crit: boolean;
  weakpoint: boolean;
  element: Element;
  /** 減免比例 0–1 */
  mitigation: number;
}

export const WEAKPOINT_MULT = 1.5;
export const WEAKPOINT_CRIT_BONUS = 0.25;

/** 防禦減免：def / (def + 40 + 12 × 攻方等級)，上限 80%。 */
export function armorReduction(def: number, attackerLevel: number, armorPen = 0): number {
  const d = Math.max(0, def * (1 - armorPen));
  return Math.min(0.8, d / (d + 40 + 12 * attackerLevel));
}

export function mitigationFor(att: Combatant, def: Combatant, element: Element): number {
  const armor = armorReduction(def.stats.def, att.level, att.stats.armorPen);
  if (element === 'physical' || element === 'sword') {
    return Math.min(0.85, armor + def.stats.resist[element] * 0.5);
  }
  return Math.min(0.85, def.stats.resist[element] + armor * 0.3);
}

export function computeDamage(att: Combatant, def: Combatant, hit: HitSpec, rand: () => number): DamageResult {
  const s = att.stats;
  let dmg = s.atk * hit.power * (1 + s.dmgBonus[hit.element] + (hit.bonusPct ?? 0));

  // 狂暴（子時妖獸）與易傷
  dmg *= 1 + statusMagnitude(att.statuses ?? [], 'enrage');
  dmg *= 1 + statusMagnitude(def.statuses ?? [], 'vulnerable');

  const mitigation = mitigationFor(att, def, hit.element);
  dmg *= 1 - mitigation;

  const weak = !!hit.weakpoint;
  const critChance = Math.min(1, s.crit + (weak ? WEAKPOINT_CRIT_BONUS : 0));
  const crit = hit.canCrit !== false && (hit.forceCrit || rand() < critChance);
  if (crit) dmg *= s.critDmg;
  if (weak) dmg *= WEAKPOINT_MULT + (hit.weakpointBonus ?? 0);

  if (!hit.noVariance) dmg *= 0.92 + 0.16 * rand();

  return { amount: Math.max(1, Math.round(dmg)), crit, weakpoint: weak, element: hit.element, mitigation };
}
