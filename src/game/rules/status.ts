// 狀態效果：灼燒、減速、冰封、暈眩、護盾、易傷、狂暴、疾行。
import type { StatusEffect, StatusKind } from './types';

/** 加上狀態；同類狀態取較長時間與較高強度，護盾則疊加。 */
export function addStatus(list: StatusEffect[], eff: StatusEffect): StatusEffect[] {
  const existing = list.find((s) => s.kind === eff.kind);
  if (!existing) {
    list.push({ ...eff });
    return list;
  }
  if (eff.kind === 'shield') {
    existing.magnitude += eff.magnitude;
    existing.remaining = Math.max(existing.remaining, eff.remaining);
  } else {
    existing.remaining = Math.max(existing.remaining, eff.remaining);
    existing.magnitude = Math.max(existing.magnitude, eff.magnitude);
  }
  return list;
}

export function hasStatus(list: readonly StatusEffect[], kind: StatusKind): boolean {
  return list.some((s) => s.kind === kind && s.remaining > 0);
}

export function statusMagnitude(list: readonly StatusEffect[], kind: StatusKind): number {
  let m = 0;
  for (const s of list) if (s.kind === kind && s.remaining > 0) m = Math.max(m, s.magnitude);
  return m;
}

/** 無法行動（暈眩或冰封）。 */
export function isDisabled(list: readonly StatusEffect[]): boolean {
  return hasStatus(list, 'stun') || hasStatus(list, 'freeze');
}

/** 移動速度倍率。 */
export function moveFactor(list: readonly StatusEffect[]): number {
  if (isDisabled(list)) return 0;
  const slow = Math.min(0.8, statusMagnitude(list, 'slow'));
  const haste = statusMagnitude(list, 'haste');
  return (1 - slow) * (1 + haste);
}

/** 經過 dt 秒：回傳本幀灼燒傷害，並移除到期效果。 */
export function tickStatuses(list: StatusEffect[], dt: number): { burn: number } {
  let burn = 0;
  for (const s of list) {
    const step = Math.min(dt, Math.max(0, s.remaining));
    if (s.kind === 'burn') burn += s.magnitude * step;
    s.remaining -= dt;
  }
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].remaining <= 0 || (list[i].kind === 'shield' && list[i].magnitude <= 0)) list.splice(i, 1);
  }
  return { burn };
}

/** 護盾吸收傷害，回傳穿透護盾的剩餘傷害。 */
export function absorbWithShield(list: StatusEffect[], amount: number): { remaining: number; absorbed: number } {
  const sh = list.find((s) => s.kind === 'shield' && s.remaining > 0);
  if (!sh || amount <= 0) return { remaining: amount, absorbed: 0 };
  const absorbed = Math.min(sh.magnitude, amount);
  sh.magnitude -= absorbed;
  if (sh.magnitude <= 0) list.splice(list.indexOf(sh), 1);
  return { remaining: amount - absorbed, absorbed };
}
