// 遊戲執行期狀態型別。
import type { ClassDef } from './content/classes';
import type { AbilityDef } from './content/abilities';
import type { MonsterAttack, MonsterDef } from './content/monsters';
import type { Slot } from './content/items';
import type { Brain, ClassId, Element, Item, Mods, SkillRanks, Stats, StatusEffect, StatusApply } from './rules-types';
import type { HerbBag } from './rules/vial';
import type { PillBag } from './rules/alchemy';

/** 玩家動作狀態（渲染用的姿勢；不寫入存檔） */
export type PlayerAction = 'idle' | 'swing' | 'thrust' | 'cast' | 'guard' | 'dodge';

export interface PlayerState {
  classId: ClassId;
  cls: ClassDef;
  level: number;
  xp: number;
  hp: number;
  res: number;
  stats: Stats;
  mods: Mods;
  x: number;
  z: number;
  y: number;
  facing: number;
  moving: boolean;
  animPhase: number;
  cooldowns: Record<string, number>;
  statuses: StatusEffect[];
  dodgeCd: number;
  dodgeT: number;
  dodgeDir: [number, number];
  iframes: number;
  parryT: number;
  castLock: number;
  /** 目前動作與其已進行秒數、總長、揮劍側（連段交替）、朝向 */
  action: PlayerAction;
  actionT: number;
  actionDur: number;
  actionSide: 1 | -1;
  actionDir: number;
  combatT: number;
  flash: number;
  hurtT: number;
  stones: number;
  potions: number;
  potionCd: number;
  inventory: Item[];
  equipped: Partial<Record<Slot, Item>>;
  skills: SkillRanks;
  /** 掌天瓶中的參天造化露 */
  dew: number;
  herbs: HerbBag;
  pills: PillBag;
  /** 本命飛劍 id（劍修） */
  natalSword: string;
  /** 養劍葫中的劍意 */
  gourd: number;
  /** 神行百變符冷卻 */
  cautiousCd: number;
  /** 神行百變符生效中剩餘秒數 */
  cautiousT: number;
  fortuneDay: number;
  alive: boolean;
  deathT: number;
  kills: number;
  deepestDungeon: number;
  playtime: number;
}

export interface MonsterState {
  uid: number;
  def: MonsterDef;
  level: number;
  x: number;
  z: number;
  y: number;
  hp: number;
  stats: Stats;
  statuses: StatusEffect[];
  brain: Brain;
  flash: number;
  alive: boolean;
  deathT: number;
  boss: boolean;
  spawnKey: string;
  /** 攻城妖族 */
  siege: boolean;
  telegraph: { attack: MonsterAttack; at: [number, number]; t: number; dur: number; dir: number } | null;
  dash: { dx: number; dz: number; t: number; hit: boolean; attack: MonsterAttack } | null;
  animPhase: number;
}

export interface Projectile {
  owner: 'player' | 'monster';
  x: number;
  z: number;
  y: number;
  dx: number;
  dz: number;
  speed: number;
  maxDist: number;
  traveled: number;
  radius: number;
  /** 爆炸半徑（0 表示單體） */
  explode: number;
  renderKind: number;
  color: [number, number, number];
  element: Element;
  power: number;
  pierce: boolean;
  hits: Set<number>;
  status?: StatusApply;
  gain?: number;
  /** 來源神通（陰邪增傷等） */
  source?: AbilityDef;
  /** 額外破甲（本命飛劍十五） */
  armorPen?: number;
  attack?: MonsterAttack;
  sourceLevel?: number;
  sourceUid?: number;
  /** 御劍弧線（飛劍類）：起點、直線方向上的弧段長度、側向弧幅、起手抬升與巡航高度 */
  arc?: { ox: number; oz: number; oy: number; len: number; side: number; lift: number; cruise: number };
  /** 3D 飛行方向（單位向量，由實際位移求得） */
  dir3?: [number, number, number];
  /** 拖尾點（新 → 舊） */
  trail?: [number, number, number][];
}

export interface Strike {
  x: number;
  z: number;
  radius: number;
  t: number;
  total: number;
  ability: AbilityDef;
  power: number;
  /** 多段打擊中的第一擊（只在第一擊畫字、落山） */
  lead: boolean;
}

export interface Zone {
  x: number;
  z: number;
  radius: number;
  t: number;
  /** 總持續時間 */
  total: number;
  tick: number;
  ability: AbilityDef;
  /** 環繞施法者 */
  follow: boolean;
}

export interface ActiveHazard {
  key: string;
  x: number;
  z: number;
  radius: number;
  /** 爆發倒數 */
  t: number;
  dur: number;
}

export interface Trap {
  x: number;
  z: number;
  radius: number;
  t: number;
  ability: AbilityDef;
}

export interface Fx {
  kind: number;
  x: number;
  y: number;
  z: number;
  t: number;
  dur: number;
  angle: number;
  w: number;
  h: number;
  color: [number, number, number];
  mode: number;
  extra: number;
}

export interface Drop {
  id: number;
  kind: 'stones' | 'item';
  x: number;
  z: number;
  y: number;
  amount: number;
  item?: Item;
  t: number;
}
