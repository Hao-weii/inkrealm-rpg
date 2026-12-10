// 謹慎流保命機制（《凡人修仙傳》）：氣血低於兩成時自動催動「神行百變符」，短暫加速，鼓勵打不過就跑。
export const CAUTIOUS_HP_FRAC = 0.2;
export const CAUTIOUS_COOLDOWN = 30;
export const CAUTIOUS_DURATION = 3.5;
export const CAUTIOUS_HASTE = 0.5;

export function shouldTriggerCautious(hpFrac: number, cooldown: number, alive: boolean): boolean {
  return alive && hpFrac > 0 && hpFrac < CAUTIOUS_HP_FRAC && cooldown <= 0;
}

/** 依功法（神行百變）調整後的冷卻與加速。 */
export function cautiousParams(cdrMod = 0, hasteMod = 0): { cooldown: number; haste: number; duration: number } {
  return { cooldown: CAUTIOUS_COOLDOWN * (1 - Math.min(0.6, cdrMod)), haste: CAUTIOUS_HASTE + hasteMod, duration: CAUTIOUS_DURATION };
}
