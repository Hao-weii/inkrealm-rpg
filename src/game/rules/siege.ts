// 劍氣長城：每逢子時，蠻荒妖族翻牆攻城，一波接一波。
export const SIEGE_INTERVAL = 16;
export const SIEGE_MAX_ALIVE = 14;

export function siegeActive(midnight: boolean, inSwordWall: boolean): boolean {
  return midnight && inSwordWall;
}

/** 第 wave 波（從 1 起算）的妖族數量。 */
export function siegeWaveSize(wave: number): number {
  return Math.min(7, 3 + Math.floor(Math.max(0, wave - 1) / 2));
}

/** 攻城妖族等級：依玩家等級與波次。 */
export function siegeLevel(playerLevel: number, wave: number): number {
  return Math.max(1, Math.min(99, Math.round(playerLevel + 1 + wave * 0.5)));
}
