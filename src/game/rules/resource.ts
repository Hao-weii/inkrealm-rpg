// 各流派真元循環：劍意（含養劍葫與劍氣長城加成）、靈力、浩然正氣、仙元。
import type { ResourceDef } from '../content/classes';

export interface ResourceTickContext {
  dt: number;
  max: number;
  regen: number;
  inCombat: boolean;
  /** 靜止不動 */
  still: boolean;
  /** 位於劍氣長城：劍意回復加倍 */
  inSwordWall?: boolean;
}

/** 劍氣長城中劍意回復速度倍率 */
export const SWORD_WALL_INTENT_MUL = 2;
/** 劍氣長城中劍修每秒自然生出的劍意（未加倍前） */
export const SWORD_WALL_INTENT_REGEN = 2;

export function tickResource(def: ResourceDef, cur: number, ctx: ResourceTickContext): number {
  let rate = ctx.regen;
  if (def.decaysOutOfCombat) {
    // 劍意：戰鬥中保持，脫戰後才流失；劍氣長城的劍氣反哺劍意
    rate = ctx.inCombat ? 0 : ctx.regen;
    if (ctx.inSwordWall) rate = SWORD_WALL_INTENT_REGEN * SWORD_WALL_INTENT_MUL;
  }
  if (def.stillBonus && ctx.still) rate *= def.stillBonus;
  return Math.max(0, Math.min(ctx.max, cur + rate * ctx.dt));
}

/** 命中時獲得資源（劍意、靈力、浩然正氣）；劍氣長城中劍意加倍。 */
export function gainOnHit(cur: number, max: number, gain: number, gainPct = 0, mul = 1): number {
  return Math.min(max, cur + gain * (1 + gainPct) * mul);
}

/** 劍意獲取倍率。 */
export function intentMultiplier(kind: ResourceDef['kind'], inSwordWall: boolean): number {
  return kind === 'intent' && inSwordWall ? SWORD_WALL_INTENT_MUL : 1;
}

export function canAfford(cur: number, cost: number): boolean {
  return cur + 1e-6 >= cost;
}

// ── 養劍葫：脫戰時劍意不散，收入葫中溫養；再次出手時葫中劍意回流 ──

export const GOURD_BASE_CAP = 50;

export interface GourdTick {
  intent: number;
  gourd: number;
}

/**
 * 脫戰：本會流失的劍意改為收入葫中（直到葫滿）。
 * 戰鬥中：葫中劍意以每秒 flow 的速度回流（不超過劍意上限）。
 */
export function tickGourd(intent: number, gourd: number, o: { dt: number; max: number; cap: number; inCombat: boolean; decay: number; flow: number }): GourdTick {
  if (!o.inCombat) {
    const leak = Math.min(intent, Math.abs(o.decay) * o.dt);
    const stored = Math.min(leak, Math.max(0, o.cap - gourd));
    return { intent, gourd: gourd + stored };
  }
  const back = Math.min(gourd, o.flow * o.dt, Math.max(0, o.max - intent));
  return { intent: intent + back, gourd: gourd - back };
}
