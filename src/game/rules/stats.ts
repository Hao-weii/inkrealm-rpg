// 由流派、境界與修改器計算最終屬性。
import type { ClassDef } from '../content/classes';
import { ELEMENTS, zeroElements, type Mods, type Stats } from './types';
import { clampLevel } from './realm';

const m = (mods: Mods, k: string): number => mods[k] ?? 0;

export function computeStats(cls: ClassDef, level: number, mods: Mods = {}): Stats {
  const L = clampLevel(level) - 1;
  const maxHp = Math.round((cls.base.hp + cls.growth.hp * L + m(mods, 'maxHp')) * (1 + m(mods, 'hpPct')));
  const atk = (cls.base.atk + cls.growth.atk * L + m(mods, 'atk')) * (1 + m(mods, 'atkPct'));
  const def = (cls.base.def + cls.growth.def * L + m(mods, 'def')) * (1 + m(mods, 'defPct'));
  const resist = zeroElements();
  const dmgBonus = zeroElements();
  for (const e of ELEMENTS) {
    resist[e] = Math.min(0.75, m(mods, `res.${e}`));
    dmgBonus[e] = m(mods, `dmg.${e}`);
  }
  const regenBase = cls.resource.regen;
  return {
    maxHp,
    maxRes: cls.resource.max + m(mods, 'resMax'),
    atk,
    def,
    crit: Math.min(0.75, cls.base.crit + m(mods, 'crit')),
    critDmg: 1.5 + m(mods, 'critDmg'),
    speed: cls.base.speed * (1 + Math.min(0.5, m(mods, 'speedPct'))),
    cdr: Math.min(0.6, m(mods, 'cdr')),
    hpRegen: maxHp * (0.002 + m(mods, 'hpRegenPct')),
    resRegen: regenBase > 0 ? regenBase * (1 + m(mods, 'resRegenPct')) : regenBase,
    lifesteal: Math.min(0.3, m(mods, 'lifesteal')),
    armorPen: Math.min(0.6, m(mods, 'armorPen')),
    resist,
    dmgBonus,
    magicFind: m(mods, 'magicFind'),
  };
}
