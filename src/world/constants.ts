// 世界尺度常數（單位：公尺）。

/** 每個區塊的格數（邊長）。 */
export const CHUNK_SIZE = 32;
/** 每格的邊長（公尺）。 */
export const CELL = 2;
/** 區塊邊長（公尺）。 */
export const CHUNK_WORLD = CHUNK_SIZE * CELL;
/** 水面高度。 */
export const WATER_LEVEL = 4;
/** 驪珠洞天（新手出生點與坊市小鎮）中心。 */
export const SECT_POS: readonly [number, number] = [0, 0];
/** 秘境牆高。 */
export const DUNGEON_WALL = 7;

/** 格子地形類型。 */
export const Tile = {
  Open: 0,
  Water: 1,
  Path: 2,
  Cliff: 3,
  Wall: 4,
  Floor: 5,
  Door: 6,
} as const;
export type TileId = (typeof Tile)[keyof typeof Tile];

/** 不可通行的格子。 */
export function isBlocking(t: number): boolean {
  return t === Tile.Wall || t === Tile.Cliff;
}

/**
 * 劍氣長城：橫亙雲海的蒼茫古牆。牆的中心線是 x 的解析函數 z = f(x)，
 * 世界邏輯（碰撞、地貌）與 World Pass Shader（SDF 牆體）共用同一組參數。
 */
export const SWORD_WALL = {
  baseZ: -560,
  amp: 70,
  freq: 1 / 420,
  amp2: 18,
  freq2: 1 / 97,
  /** 牆體半厚 */
  halfThick: 3,
  /** 牆頂高出地面 */
  height: 11,
  /** 牆頂（雉堞底）的絕對高度 */
  topY: 31,
  /** 城門間距與半寬 */
  gateEvery: 140,
  gateHalf: 5,
  /** 牆南側戰場（劍氣長城地貌）寬度 */
  zone: 130,
  /** 南側戰場平台高度 */
  plateau: 20,
} as const;

/** 劍氣長城中心線的 z。 */
export function swordWallZ(x: number): number {
  const w = SWORD_WALL;
  return w.baseZ + w.amp * Math.sin(x * w.freq) + w.amp2 * Math.sin(x * w.freq2 + 1.3);
}

/** 到長城中心線的帶號距離（正值 = 南側，驪珠洞天那一側）。牆線斜率很小，以垂直差近似。 */
export function swordWallDist(x: number, z: number): number {
  return z - swordWallZ(x);
}

/** 此 x 是否落在城門缺口內。 */
export function isWallGate(x: number): boolean {
  const G = SWORD_WALL.gateEvery;
  const m = ((x % G) + G) % G;
  return Math.abs(m - G / 2) < SWORD_WALL.gateHalf;
}

/** 牆體佔據的格子（不可通行）。 */
export function isSwordWallCell(x: number, z: number): boolean {
  return Math.abs(swordWallDist(x, z)) < SWORD_WALL.halfThick && !isWallGate(x);
}
