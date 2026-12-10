// 數值與詞綴的文字格式。
import { AFFIX_MAP, BASE_MAP, SLOT_NAMES, TIERS } from '../../game/content/items';
import type { Item, RolledAffix } from '../../game/rules/loot';

const STAT_NAMES: Record<string, string> = {
  atk: '攻擊',
  def: '防禦',
  crit: '會心率',
  maxHp: '氣血',
  resMax: '資源上限',
};

export function affixText(a: RolledAffix): string {
  const def = AFFIX_MAP[a.id];
  if (a.id === 'implicit') {
    const name = STAT_NAMES[a.key] ?? a.key;
    return a.key === 'crit' ? `${name} +${(a.value * 100).toFixed(1)}%` : `${name} +${Math.round(a.value)}`;
  }
  if (!def) return `${a.key} +${a.value}`;
  return def.pct ? `${def.desc} +${(a.value * 100).toFixed(1)}%` : `${def.desc} +${Math.round(a.value * 10) / 10}`;
}

export function itemSummary(it: Item): string {
  return `${TIERS[it.tier].name}・${SLOT_NAMES[it.slot]}・${it.level} 層`;
}

export function baseName(it: Item): string {
  return BASE_MAP[it.baseId]?.name ?? it.baseId;
}

export const pct = (v: number): string => `${(v * 100).toFixed(1)}%`;
