// 修真地貌：由五維靈氣場、高度與劍氣長城的距離決定。V2 融合《凡人修仙傳》與《劍來》的經典地域。
import type { SpiritSample } from './spirit';
import { SWORD_WALL, WATER_LEVEL } from './constants';

export const Biome = {
  BambooSea: 0, // 青雲竹海
  FrostValley: 1, // 寒潭冰谷
  BloodForbidden: 2, // 血色禁地
  GhostMarsh: 3, // 幽冥鬼沼
  LizhuTown: 4, // 驪珠洞天
  SwordTomb: 5, // 上古劍塚
  CloudGorge: 6, // 雲海峽谷
  InkPeaks: 7, // 墨石奇峰
  PeachVale: 8, // 桃源靈谷
  SwordWall: 9, // 劍氣長城
  DemonAbyss: 10, // 墜魔谷・虛天殿（秘境專用）
} as const;
export type BiomeId = (typeof Biome)[keyof typeof Biome];
export const BIOME_COUNT = 11;

export type PropKind =
  | 'bamboo'
  | 'pine'
  | 'peach'
  | 'deadtree'
  | 'rock'
  | 'pavilion'
  | 'lantern'
  | 'stele'
  | 'sword'
  | 'ice'
  | 'reed'
  | 'gate'
  | 'bridge'
  | 'locust'
  | 'rift'
  | 'banner';

/** 靈草種類（content 層的丹方會用到這些 id）。 */
export type HerbKind = 'jade_marrow' | 'purple_monkey' | 'spring_grass' | 'yellow_dragon';

export interface BiomeDef {
  id: BiomeId;
  name: string;
  nameEn: string;
  /** 淡彩（0–1 RGB），在渲染時與宣紙色混合。 */
  wash: [number, number, number];
  /** 墨色濃度係數 */
  ink: number;
  /** 霧氣濃度（0–1，血色禁地的濃霧） */
  mist: number;
  /** 每格擺放道具的機率 */
  propDensity: number;
  props: readonly { kind: PropKind; weight: number }[];
  /** 此地出現的妖獸（content 層的 id） */
  monsters: readonly string[];
  /** 危險度（影響妖獸等級） */
  danger: number;
  /** 每格長出靈草的機率與種類 */
  herbs?: { density: number; kinds: readonly HerbKind[] };
  /** 每格埋下隱蔽禁制的機率 */
  hazardDensity?: number;
}

export const BIOMES: readonly BiomeDef[] = [
  {
    id: Biome.BambooSea, name: '青雲竹海', nameEn: 'Azure Bamboo Sea', wash: [0.6, 0.73, 0.62], ink: 0.8, mist: 0.2, propDensity: 0.16,
    props: [{ kind: 'bamboo', weight: 8 }, { kind: 'rock', weight: 1 }, { kind: 'stele', weight: 0.1 }],
    monsters: ['bamboo_wolf', 'mist_fox'], danger: 1,
    herbs: { density: 0.004, kinds: ['spring_grass'] },
  },
  {
    id: Biome.FrostValley, name: '寒潭冰谷', nameEn: 'Frost Pool Valley', wash: [0.68, 0.79, 0.86], ink: 0.7, mist: 0.3, propDensity: 0.06,
    props: [{ kind: 'ice', weight: 4 }, { kind: 'pine', weight: 3 }, { kind: 'rock', weight: 2 }],
    monsters: ['frost_ape', 'snow_crane'], danger: 3,
  },
  {
    id: Biome.BloodForbidden, name: '血色禁地', nameEn: 'Blood-Hued Forbidden Ground', wash: [0.86, 0.5, 0.42], ink: 0.9, mist: 0.75, propDensity: 0.06,
    props: [{ kind: 'rock', weight: 5 }, { kind: 'deadtree', weight: 1.5 }, { kind: 'gate', weight: 0.03 }],
    monsters: ['flame_salamander', 'cinder_boar', 'blood_ape'], danger: 7,
    herbs: { density: 0.012, kinds: ['jade_marrow', 'purple_monkey'] },
    hazardDensity: 0.006,
  },
  {
    id: Biome.GhostMarsh, name: '幽冥鬼沼', nameEn: 'Netherghost Marsh', wash: [0.5, 0.52, 0.55], ink: 1.0, mist: 0.5, propDensity: 0.09,
    props: [{ kind: 'reed', weight: 5 }, { kind: 'deadtree', weight: 2 }, { kind: 'lantern', weight: 0.5 }, { kind: 'gate', weight: 0.03 }],
    monsters: ['wraith', 'bog_toad'], danger: 5,
  },
  {
    id: Biome.LizhuTown, name: '驪珠洞天', nameEn: 'Lizhu Grotto-Heaven', wash: [0.8, 0.76, 0.66], ink: 0.6, mist: 0.1, propDensity: 0.04,
    props: [{ kind: 'pine', weight: 2 }, { kind: 'lantern', weight: 1 }, { kind: 'stele', weight: 0.3 }],
    monsters: [], danger: 0,
  },
  {
    id: Biome.SwordTomb, name: '上古劍塚', nameEn: 'Ancient Sword Tomb', wash: [0.64, 0.62, 0.57], ink: 0.95, mist: 0.25, propDensity: 0.08,
    props: [{ kind: 'sword', weight: 6 }, { kind: 'stele', weight: 1 }, { kind: 'rock', weight: 2 }, { kind: 'gate', weight: 0.04 }],
    monsters: ['sword_spirit', 'iron_golem'], danger: 6,
  },
  {
    id: Biome.CloudGorge, name: '雲海峽谷', nameEn: 'Cloudsea Gorge', wash: [0.7, 0.8, 0.78], ink: 0.65, mist: 0.4, propDensity: 0.05,
    props: [{ kind: 'reed', weight: 3 }, { kind: 'rock', weight: 2 }, { kind: 'pine', weight: 1 }],
    monsters: ['river_serpent', 'mist_fox'], danger: 2,
  },
  {
    id: Biome.InkPeaks, name: '墨石奇峰', nameEn: 'Inkstone Peaks', wash: [0.62, 0.68, 0.64], ink: 1.0, mist: 0.3, propDensity: 0.04,
    props: [{ kind: 'pine', weight: 4 }, { kind: 'rock', weight: 2 }, { kind: 'pavilion', weight: 0.15 }, { kind: 'gate', weight: 0.02 }],
    monsters: ['rock_eagle', 'frost_ape'], danger: 4,
  },
  {
    id: Biome.PeachVale, name: '桃源靈谷', nameEn: 'Peach Spirit Vale', wash: [0.9, 0.76, 0.75], ink: 0.6, mist: 0.2, propDensity: 0.07,
    props: [{ kind: 'peach', weight: 5 }, { kind: 'rock', weight: 1 }, { kind: 'stele', weight: 0.2 }],
    monsters: ['mist_fox', 'spirit_deer'], danger: 1,
    herbs: { density: 0.005, kinds: ['yellow_dragon', 'spring_grass'] },
  },
  {
    id: Biome.SwordWall, name: '劍氣長城', nameEn: 'Great Wall of Sword Qi', wash: [0.74, 0.74, 0.69], ink: 1.0, mist: 0.15, propDensity: 0.035,
    props: [{ kind: 'sword', weight: 4 }, { kind: 'banner', weight: 1.2 }, { kind: 'rock', weight: 2 }],
    monsters: ['barbarian_wolf', 'barbarian_general'], danger: 6,
  },
  {
    id: Biome.DemonAbyss, name: '墜魔谷', nameEn: 'Demon-Fall Abyss', wash: [0.5, 0.44, 0.58], ink: 1.0, mist: 0.6, propDensity: 0,
    props: [{ kind: 'rift', weight: 1 }],
    monsters: ['wraith', 'sword_spirit'], danger: 8,
  },
];

/**
 * 依靈氣場、高度與到劍氣長城的帶號距離判定地貌。
 * wallDist 省略時不考慮長城（例如只想看靈氣場本身的分佈）。
 */
export function classifyBiome(s: SpiritSample, h: number, wallDist = Infinity): BiomeId {
  if (s.sectDist < 0.07) return Biome.LizhuTown;
  if (wallDist > -SWORD_WALL.halfThick * 4 && wallDist < SWORD_WALL.zone) return Biome.SwordWall;
  if (s.temp < 0.22) return Biome.FrostValley;
  if (s.temp > 0.72 && s.yin < 0.55) return Biome.BloodForbidden;
  if (s.sha > 0.66 && s.yin > 0.5) return Biome.GhostMarsh;
  if (s.sha > 0.62 && s.qi > 0.45) return Biome.SwordTomb;
  if (h > 42) return Biome.InkPeaks;
  if (h < WATER_LEVEL + 3) return Biome.CloudGorge;
  if (s.qi > 0.64) return Biome.PeachVale;
  return Biome.BambooSea;
}
