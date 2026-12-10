// 渲染層的資料介面：遊戲層把畫面描述成這些結構交給渲染器。
import type { Camera } from './camera';

export const EntityKind = {
  Cultivator: 0,
  Beast: 1,
  Ape: 2,
  Bird: 3,
  Serpent: 4,
  Wisp: 5,
  Golem: 6,
  Toad: 7,
  Deer: 8,
  Blade: 9,
  FlyingSword: 10,
  Talisman: 11,
  Needle: 12,
  FireOrb: 13,
  IceShard: 14,
  YinOrb: 15,
  Lightning: 16,
  PalmWave: 17,
  Slash: 18,
  Shield: 19,
  SpiritStone: 20,
  Loot: 21,
  Corpse: 22,
  InkBurst: 23,
  NovaRing: 24,
  Particle: 26,
  /** 靈草（玉髓芝、紫猴花、回春草、黃龍草；extra = 種類） */
  Herb: 27,
  /** 直立的言出法隨墨字（extra = 字索引） */
  Glyph: 28,
  /** 元磁神山（自天而降） */
  Mountain: 29,
  /** 陣旗 */
  Flag: 30,
} as const;
export type EntityKindId = (typeof EntityKind)[keyof typeof EntityKind];

export const EntityMode = { Upright: 0, Ground: 1, Facing: 2 } as const;

/**
 * 角色／妖獸動作（EntityInstance.action）。進度見 actionT（0–1，已正規化）。
 * 揮劍的命中發生在 actionT = 0（傷害當幀結算），渲染端應把 0–0.35 畫成快速揮出的刀光、0.35–1 為收勢。
 */
export const EntityAction = {
  None: 0,
  /** 揮劍／掌擊（近身與扇形）；actionSide 決定由哪一側揮出 */
  Swing: 1,
  /** 御劍指訣：劍指前推放出飛劍或彈幕 */
  Thrust: 2,
  /** 掐訣施法：天雷、陣法、篆字、護體 */
  Cast: 3,
  /** 守勢格擋 */
  Guard: 4,
  /** 身法閃避 */
  Dodge: 5,
  /** 妖獸蓄勢（攻擊預警中） */
  Windup: 6,
  /** 妖獸撲擊衝刺 */
  Lunge: 7,
} as const;
export type EntityActionId = (typeof EntityAction)[keyof typeof EntityAction];

/** 拖尾點：世界座標，新 → 舊。 */
export type TrailPoint = [number, number, number];

export interface EntityInstance {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  kind: number;
  color: [number, number, number];
  /** 直立：朝向（-1 左 / 1 右）；貼地與全向：旋轉角 */
  angle: number;
  phase: number;
  flash: number;
  extra: number;
  /** 妖丹高度（以高度正規化） */
  coreH: number;
  alpha: number;
  mode: number;
  // ── 以下為選填欄位（V2.1），舊渲染器可忽略 ──
  /** 動作代碼（EntityAction） */
  action?: number;
  /** 動作進度 0–1 */
  actionT?: number;
  /** 揮劍方向：1 由右往左、-1 由左往右（連段交替） */
  actionSide?: number;
  /** 世界朝向（弧度，atan2(dz, dx)）；比 angle 的左右翻轉更精確，可供多方向角色與 3D 投射物使用 */
  yaw?: number;
  /** 投射物：3D 飛行方向（單位向量） */
  dir?: [number, number, number];
  /** 投射物：最近的拖尾點（世界座標，新 → 舊，最多 8 點，第一點約為目前位置後方） */
  trail?: TrailPoint[];
}

export const DecalKind = {
  Telegraph: 1,
  TelegraphCone: 2,
  Bagua: 3,
  Trap: 4,
  Corpse: 5,
  Seal: 6,
  StrikeTarget: 7,
  Range: 8,
  /** 地面墨跡篆字法陣（arc = 字索引） */
  Glyph: 9,
  /** 顛倒五行陣 */
  FiveElements: 10,
  /** 血色禁地的隱蔽禁制（progress < 0 表示僅隱約可見） */
  Hazard: 11,
  /** 空間裂縫外洩的魔氣 */
  Rift: 12,
} as const;

export interface Decal {
  x: number;
  z: number;
  radius: number;
  kind: number;
  progress: number;
  angle: number;
  arc: number;
  alpha: number;
}

export interface PointLight {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface RenderFrame {
  camera: Camera;
  time: number;
  /** 0–24 */
  timeOfDay: number;
  entities: EntityInstance[];
  decals: Decal[];
  lights: PointLight[];
  /** 子時妖氣 0–1 */
  danger: number;
  /** 受傷暈染 0–1 */
  hurt: number;
}

export interface RenderStats {
  gpuMs: number;
  cpuMs: number;
  scale: number;
  width: number;
  height: number;
  timerSupported: boolean;
}
