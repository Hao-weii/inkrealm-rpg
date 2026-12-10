// 遊戲事件：音效與介面層訂閱，遊戲層不需要知道它們存在。
import type { Element } from './rules/types';
import type { Item } from './rules/loot';

export interface GameEvents {
  hit: { x: number; y: number; z: number; amount: number; crit: boolean; weakpoint: boolean; element: Element; toPlayer: boolean; blocked?: boolean };
  miss: { x: number; y: number; z: number; text: string };
  cast: { ability: string; element: Element; shape: string };
  kill: { x: number; z: number; name: string; boss: boolean; level: number; xp: number };
  levelUp: { level: number; realm: string; realmChanged: boolean };
  loot: { item: Item };
  stones: { amount: number; total: number };
  playerDeath: { stonesLost: number };
  corpseRecovered: { stones: number };
  telegraph: { x: number; z: number; kind: string; boss: boolean };
  dodge: Record<string, never>;
  parry: Record<string, never>;
  footstep: { biome: number };
  realmChange: { realm: 'overworld' | 'dungeon'; depth: number; name: string };
  dungeonCleared: { depth: number };
  midnight: { active: boolean };
  biomeEnter: { biome: number; name: string };
  toast: { text: string; tone?: 'info' | 'good' | 'warn' };
  potion: { remaining: number };
  saved: Record<string, never>;
  heal: { amount: number };
  shop: Record<string, never>;
  /** 掌天瓶凝聚造化露 */
  vial: { dew: number };
  /** 劍氣長城蠻荒妖族攻城 */
  siege: { wave: number; active: boolean };
  /** 謹慎流：神行百變符自動催動 */
  cautious: Record<string, never>;
  herb: { kind: string; name: string; amount: number };
  brew: { pill: string; name: string; made: number };
  /** 言出法隨：篆字落地 */
  glyph: { char: string; x: number; z: number };
  /** 血色禁地禁制爆發 */
  hazard: { x: number; z: number };
  fortune: { text: string };
}
