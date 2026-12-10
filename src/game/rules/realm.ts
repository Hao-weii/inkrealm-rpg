// 修仙境界：1–99 層，對應煉氣至大乘渡劫。

export const MAX_LEVEL = 99;

export interface RealmTier {
  name: string;
  nameEn: string;
  from: number;
  to: number;
}

export const REALMS: readonly RealmTier[] = [
  { name: '煉氣', nameEn: 'Qi Refining', from: 1, to: 15 },
  { name: '築基', nameEn: 'Foundation', from: 16, to: 30 },
  { name: '金丹', nameEn: 'Golden Core', from: 31, to: 45 },
  { name: '元嬰', nameEn: 'Nascent Soul', from: 46, to: 60 },
  { name: '化神', nameEn: 'Spirit Severing', from: 61, to: 75 },
  { name: '合體', nameEn: 'Unity', from: 76, to: 87 },
  { name: '大乘', nameEn: 'Mahayana', from: 88, to: 98 },
  { name: '渡劫', nameEn: 'Tribulation', from: 99, to: 99 },
];

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];

export function clampLevel(level: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
}

export function realmOf(level: number): RealmTier {
  const l = clampLevel(level);
  return REALMS.find((r) => l >= r.from && l <= r.to) ?? REALMS[REALMS.length - 1];
}

/** 例：「金丹 三層」、「渡劫」。 */
export function realmLabel(level: number): string {
  const r = realmOf(level);
  if (r.from === r.to) return r.name;
  const layer = clampLevel(level) - r.from + 1;
  return `${r.name} ${DIGITS[layer] ?? layer}層`;
}

/** 《凡人》式小境界：初期、中期、後期、圓滿。例：「築基中期」、「渡劫」。 */
export function realmStage(level: number): string {
  const r = realmOf(level);
  if (r.from === r.to) return r.name;
  const span = r.to - r.from + 1;
  const layer = clampLevel(level) - r.from;
  if (layer === span - 1) return `${r.name}圓滿`;
  const k = layer / (span - 1);
  return `${r.name}${k < 1 / 3 ? '初期' : k < 2 / 3 ? '中期' : '後期'}`;
}

/** 是否處於大境界的最後一層（突破瓶頸）。 */
export function atBottleneck(level: number): boolean {
  const l = clampLevel(level);
  return l < MAX_LEVEL && realmOf(l + 1) !== realmOf(l);
}

/** 升到 level+1 所需修為。 */
export function xpToNext(level: number): number {
  const l = clampLevel(level);
  if (l >= MAX_LEVEL) return Infinity;
  // 每跨一個大境界陡增（瓶頸）
  const tierIdx = REALMS.indexOf(realmOf(l));
  const bottleneck = realmOf(l + 1) !== realmOf(l) ? 2 : 1;
  return Math.round((40 + 18 * l + 1.6 * l * l) * (1 + tierIdx * 0.25) * bottleneck);
}

/** 加入修為，回傳新等級與剩餘修為。 */
export function addXp(level: number, xp: number, gained: number): { level: number; xp: number; levelsGained: number } {
  let l = clampLevel(level);
  let x = xp + Math.max(0, gained);
  let gainedLevels = 0;
  while (l < MAX_LEVEL && x >= xpToNext(l)) {
    x -= xpToNext(l);
    l++;
    gainedLevels++;
  }
  if (l >= MAX_LEVEL) x = 0;
  return { level: l, xp: x, levelsGained: gainedLevels };
}

/** 擊殺妖獸獲得修為。 */
export function xpForKill(monsterLevel: number, playerLevel: number, boss = false): number {
  const base = 12 + monsterLevel * 6;
  const diff = monsterLevel - playerLevel;
  const factor = diff >= 0 ? 1 + Math.min(diff, 10) * 0.08 : Math.max(0.1, 1 + diff * 0.1);
  return Math.round(base * factor * (boss ? 8 : 1));
}

/** 功法點數：每層一點。 */
export function skillPointsForLevel(level: number): number {
  return clampLevel(level) - 1;
}
