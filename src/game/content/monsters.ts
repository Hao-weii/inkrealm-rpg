// 妖獸圖鑑。
import { Biome } from '../../world';
import type { Element } from '../rules/types';

export type MonsterBody = 'beast' | 'ape' | 'bird' | 'serpent' | 'wisp' | 'golem' | 'toad' | 'deer' | 'blade';

export type AttackKind = 'melee' | 'slam' | 'ranged' | 'charge';

export interface MonsterAttack {
  kind: AttackKind;
  /** 發動距離 */
  range: number;
  /** 判定半徑（slam / melee 圓形，ranged 為彈道半徑） */
  radius: number;
  /** 朱紅陣紋預警時間 */
  telegraph: number;
  recover: number;
  cooldown: number;
  power: number;
  element: Element;
  projectileSpeed?: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  nameEn: string;
  body: MonsterBody;
  /** 碰撞半徑 m */
  size: number;
  /** 渲染淡彩 0–1 RGB */
  tint: [number, number, number];
  hpMul: number;
  atkMul: number;
  defMul: number;
  speed: number;
  aggro: number;
  leash: number;
  attacks: MonsterAttack[];
  resist?: Partial<Record<Element, number>>;
  /** 妖丹弱點相對高度（size 倍） */
  coreHeight: number;
  xpMul: number;
  boss?: boolean;
  /** 蠻荒妖族攻城兵 */
  siege?: boolean;
}

const melee = (power: number, range = 2.4, element: Element = 'physical'): MonsterAttack => ({
  kind: 'melee', range, radius: range, telegraph: 0.55, recover: 0.5, cooldown: 1.6, power, element,
});
const slam = (power: number, radius: number, element: Element = 'physical', telegraph = 1.0): MonsterAttack => ({
  kind: 'slam', range: radius * 0.8, radius, telegraph, recover: 0.9, cooldown: 3.5, power, element,
});
const ranged = (power: number, element: Element, range = 16, speed = 14): MonsterAttack => ({
  kind: 'ranged', range, radius: 0.7, telegraph: 0.7, recover: 0.4, cooldown: 2.4, power, element, projectileSpeed: speed,
});
const charge = (power: number, range = 12): MonsterAttack => ({
  kind: 'charge', range, radius: 1.6, telegraph: 0.8, recover: 0.8, cooldown: 4, power, element: 'physical',
});

export const MONSTERS: Record<string, MonsterDef> = {
  bamboo_wolf: { id: 'bamboo_wolf', name: '竹影狼', nameEn: 'Bamboo Shadow Wolf', body: 'beast', size: 0.8, tint: [0.35, 0.45, 0.38], hpMul: 0.9, atkMul: 1, defMul: 0.8, speed: 6.2, aggro: 16, leash: 40, attacks: [melee(1)], coreHeight: 0.8, xpMul: 1 },
  mist_fox: { id: 'mist_fox', name: '霧隱靈狐', nameEn: 'Mist Fox', body: 'beast', size: 0.6, tint: [0.75, 0.7, 0.62], hpMul: 0.7, atkMul: 0.9, defMul: 0.6, speed: 7, aggro: 14, leash: 40, attacks: [ranged(0.9, 'yin', 14, 12)], coreHeight: 0.8, xpMul: 0.9 },
  frost_ape: { id: 'frost_ape', name: '寒霜巨猿', nameEn: 'Frost Ape', body: 'ape', size: 1.3, tint: [0.7, 0.78, 0.85], hpMul: 1.6, atkMul: 1.3, defMul: 1.2, speed: 4.8, aggro: 16, leash: 40, attacks: [slam(1.6, 4, 'ice'), melee(1.1, 2.8)], resist: { ice: 0.5, fire: -0.25 }, coreHeight: 1.1, xpMul: 1.4 },
  snow_crane: { id: 'snow_crane', name: '雪羽仙鶴', nameEn: 'Snow Crane', body: 'bird', size: 0.8, tint: [0.92, 0.92, 0.9], hpMul: 0.8, atkMul: 1.1, defMul: 0.7, speed: 7.5, aggro: 18, leash: 45, attacks: [ranged(1, 'ice', 18, 16)], resist: { ice: 0.4 }, coreHeight: 1.4, xpMul: 1.1 },
  flame_salamander: { id: 'flame_salamander', name: '赤焰蠑螈', nameEn: 'Flame Salamander', body: 'serpent', size: 0.9, tint: [0.78, 0.36, 0.22], hpMul: 1, atkMul: 1.2, defMul: 0.9, speed: 5.2, aggro: 15, leash: 40, attacks: [ranged(1.1, 'fire', 14, 12), melee(1, 2.2, 'fire')], resist: { fire: 0.5, ice: -0.25 }, coreHeight: 0.5, xpMul: 1.2 },
  cinder_boar: { id: 'cinder_boar', name: '燼牙野豬', nameEn: 'Cinder Boar', body: 'beast', size: 1.1, tint: [0.55, 0.3, 0.22], hpMul: 1.4, atkMul: 1.3, defMul: 1.3, speed: 5.5, aggro: 14, leash: 40, attacks: [charge(1.5)], resist: { fire: 0.3 }, coreHeight: 0.8, xpMul: 1.3 },
  wraith: { id: 'wraith', name: '幽冥怨靈', nameEn: 'Nether Wraith', body: 'wisp', size: 0.8, tint: [0.35, 0.38, 0.45], hpMul: 0.9, atkMul: 1.3, defMul: 0.5, speed: 5.5, aggro: 18, leash: 45, attacks: [ranged(1.2, 'yin', 16, 11), melee(1.1, 2.2, 'yin')], resist: { yin: 0.6, physical: 0.3, thunder: -0.3, holy: -0.4 }, coreHeight: 1.2, xpMul: 1.3 },
  bog_toad: { id: 'bog_toad', name: '毒沼蟾王', nameEn: 'Bog Toad', body: 'toad', size: 1.2, tint: [0.32, 0.4, 0.3], hpMul: 1.7, atkMul: 1.1, defMul: 1.1, speed: 3.8, aggro: 12, leash: 35, attacks: [slam(1.4, 4.5, 'yin', 1.1)], resist: { yin: 0.3 }, coreHeight: 0.6, xpMul: 1.4 },
  sword_spirit: { id: 'sword_spirit', name: '劍塚劍靈', nameEn: 'Sword Wraith', body: 'blade', size: 0.7, tint: [0.62, 0.64, 0.68], hpMul: 0.9, atkMul: 1.5, defMul: 1, speed: 6.5, aggro: 18, leash: 45, attacks: [charge(1.4, 14), melee(1.2, 2.6, 'sword')], resist: { sword: 0.5 }, coreHeight: 1.0, xpMul: 1.4 },
  iron_golem: { id: 'iron_golem', name: '玄鐵傀儡', nameEn: 'Black-Iron Golem', body: 'golem', size: 1.5, tint: [0.4, 0.4, 0.42], hpMul: 2.4, atkMul: 1.4, defMul: 2, speed: 3.6, aggro: 12, leash: 35, attacks: [slam(1.8, 5)], resist: { physical: 0.4, sword: 0.3, thunder: -0.3 }, coreHeight: 1.0, xpMul: 1.8 },
  river_serpent: { id: 'river_serpent', name: '雲澗蛟', nameEn: 'Cloud River Serpent', body: 'serpent', size: 1.1, tint: [0.4, 0.55, 0.58], hpMul: 1.3, atkMul: 1.1, defMul: 1, speed: 5.5, aggro: 15, leash: 40, attacks: [ranged(1, 'ice', 15, 13), melee(1.2, 2.8)], coreHeight: 0.5, xpMul: 1.2 },
  rock_eagle: { id: 'rock_eagle', name: '裂石鵰', nameEn: 'Rock-Splitter Eagle', body: 'bird', size: 1, tint: [0.4, 0.36, 0.32], hpMul: 1, atkMul: 1.4, defMul: 0.9, speed: 8, aggro: 20, leash: 50, attacks: [charge(1.3, 16)], coreHeight: 1.4, xpMul: 1.3 },
  spirit_deer: { id: 'spirit_deer', name: '桃林靈鹿', nameEn: 'Peach Spirit Deer', body: 'deer', size: 0.9, tint: [0.85, 0.66, 0.6], hpMul: 0.9, atkMul: 0.8, defMul: 0.8, speed: 7, aggro: 10, leash: 30, attacks: [charge(1, 10)], coreHeight: 1.1, xpMul: 0.9 },

  blood_ape: { id: 'blood_ape', name: '血紋魔猿', nameEn: 'Blood-Veined Demon Ape', body: 'ape', size: 1.4, tint: [0.62, 0.28, 0.24], hpMul: 1.8, atkMul: 1.5, defMul: 1.3, speed: 5.2, aggro: 17, leash: 45, attacks: [slam(1.7, 4.2, 'fire'), charge(1.4, 12)], resist: { fire: 0.4 }, coreHeight: 1.1, xpMul: 1.7 },

  // 蠻荒妖族（劍氣長城子時攻城）
  barbarian_wolf: { id: 'barbarian_wolf', name: '蠻荒妖狼', nameEn: 'Wildland Demon Wolf', body: 'beast', size: 1.0, tint: [0.42, 0.4, 0.4], hpMul: 1.1, atkMul: 1.2, defMul: 0.9, speed: 6.8, aggro: 30, leash: 90, attacks: [melee(1.1, 2.6), charge(1.2, 11)], coreHeight: 0.8, xpMul: 1.2, siege: true },
  barbarian_general: { id: 'barbarian_general', name: '蠻荒攻城妖將', nameEn: 'Wildland Siege General', body: 'ape', size: 1.5, tint: [0.36, 0.33, 0.33], hpMul: 2.4, atkMul: 1.5, defMul: 1.5, speed: 4.8, aggro: 30, leash: 90, attacks: [slam(1.8, 5, 'physical', 1.1), ranged(1.3, 'yin', 18, 14)], resist: { physical: 0.2 }, coreHeight: 1.1, xpMul: 2, siege: true },

  // 秘境首領
  tomb_lord: { id: 'tomb_lord', name: '劍塚守墓人', nameEn: 'Warden of the Sword Tomb', body: 'blade', size: 2.2, tint: [0.3, 0.3, 0.34], hpMul: 9, atkMul: 1.8, defMul: 1.6, speed: 5, aggro: 30, leash: 80, attacks: [slam(2.2, 7, 'sword', 1.2), charge(1.8, 18), ranged(1.4, 'sword', 22, 18)], resist: { sword: 0.3 }, coreHeight: 1.0, xpMul: 1, boss: true },
  ghost_king: { id: 'ghost_king', name: '幽冥鬼王', nameEn: 'Nether Ghost King', body: 'wisp', size: 2.4, tint: [0.22, 0.22, 0.3], hpMul: 8, atkMul: 1.9, defMul: 1.2, speed: 5.2, aggro: 30, leash: 80, attacks: [slam(2.0, 8, 'yin', 1.2), ranged(1.5, 'yin', 24, 14), melee(1.6, 3.4, 'yin')], resist: { yin: 0.6, thunder: -0.2, holy: -0.3 }, coreHeight: 1.2, xpMul: 1, boss: true },
  peak_dragon: { id: 'peak_dragon', name: '墨峰蛟龍', nameEn: 'Inkpeak Flood Dragon', body: 'serpent', size: 2.6, tint: [0.2, 0.26, 0.28], hpMul: 10, atkMul: 1.8, defMul: 1.5, speed: 5.5, aggro: 30, leash: 80, attacks: [ranged(1.5, 'thunder', 24, 18), slam(2.2, 7.5, 'thunder', 1.1), charge(1.8, 18)], resist: { thunder: 0.5 }, coreHeight: 0.6, xpMul: 1, boss: true },
  xutian_king: { id: 'xutian_king', name: '虛天殿鎮守妖王', nameEn: 'Demon King of the Void-Heaven Hall', body: 'ape', size: 2.5, tint: [0.3, 0.24, 0.36], hpMul: 10, atkMul: 1.9, defMul: 1.6, speed: 5, aggro: 30, leash: 80, attacks: [slam(2.3, 7.5, 'yin', 1.2), charge(1.9, 18), ranged(1.5, 'yin', 24, 15)], resist: { yin: 0.5 }, coreHeight: 1.1, xpMul: 1, boss: true },
};

/** 依秘境入口所在的地貌挑鎮守妖王 */
export function bossForBiome(biomeId: number): string {
  if (biomeId === Biome.GhostMarsh) return 'ghost_king';
  if (biomeId === Biome.InkPeaks) return 'peak_dragon';
  if (biomeId === Biome.SwordTomb) return 'tomb_lord';
  return 'xutian_king';
}

/** 劍氣長城攻城波次的妖族 */
export const SIEGE_MONSTERS: readonly string[] = ['barbarian_wolf', 'barbarian_wolf', 'barbarian_general'];
