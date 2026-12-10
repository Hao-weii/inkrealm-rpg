// 煉丹：依丹方消耗靈草與造化露，成丹數可受功法加成（丹成九轉）。
import { RECIPES, type PillId, type Recipe } from '../content/alchemy';
import type { HerbKind } from '../../world';
import type { HerbBag } from './vial';

export type PillBag = Partial<Record<PillId, number>>;

export function recipeFor(pill: PillId): Recipe {
  const r = RECIPES.find((x) => x.pill === pill);
  if (!r) throw new Error(`沒有丹方：${pill}`);
  return r;
}

export type BrewCheck = { ok: true } | { ok: false; reason: string };

export function canBrew(recipe: Recipe, herbs: HerbBag, dew: number): BrewCheck {
  for (const [k, n] of Object.entries(recipe.herbs) as [HerbKind, number][]) {
    if ((herbs[k] ?? 0) < n) return { ok: false, reason: '靈草不足' };
  }
  if (dew < recipe.dew) return { ok: false, reason: '缺少參天造化露作藥引' };
  return { ok: true };
}

export interface BrewResult {
  herbs: HerbBag;
  dew: number;
  made: number;
}

/** 煉製一爐；bonus 為額外成丹機率。 */
export function brew(recipe: Recipe, herbs: HerbBag, dew: number, rand: () => number, bonus = 0): BrewResult {
  const chk = canBrew(recipe, herbs, dew);
  if (!chk.ok) throw new Error(chk.reason);
  const next: HerbBag = { ...herbs };
  for (const [k, n] of Object.entries(recipe.herbs) as [HerbKind, number][]) next[k] = (next[k] ?? 0) - n;
  const made = recipe.yield + (bonus > 0 && rand() < bonus ? 1 : 0);
  return { herbs: next, dew: dew - recipe.dew, made };
}
