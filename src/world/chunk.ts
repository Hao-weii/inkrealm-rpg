// 統一的區塊資料結構：開放世界與秘境洞府共用。
import { hashInts, hashToUnit } from '../core/prng';
import { CELL, CHUNK_SIZE, CHUNK_WORLD, Tile, WATER_LEVEL, isBlocking, isSwordWallCell, swordWallDist } from './constants';
import { BIOMES, Biome, classifyBiome, type BiomeId, type HerbKind, type PropKind } from './biomes';
import { inTown, townFeatures, townStreetMask } from './town';
import type { Terrain } from './terrain';
import type { SpiritField, SpiritSample } from './spirit';

export type Realm = 'overworld' | 'dungeon';

export interface Prop {
  kind: PropKind;
  x: number;
  z: number;
  y: number;
  scale: number;
  rot: number;
  seed: number;
}

export interface SpawnPoint {
  x: number;
  z: number;
  biome: BiomeId;
  level: number;
  seed: number;
  /** 秘境首領 */
  boss?: boolean;
}

/** 可採的靈草。 */
export interface HerbNode {
  kind: HerbKind;
  x: number;
  z: number;
  seed: number;
}

/** 血色禁地的隱蔽禁制（踏入後延遲爆發）。 */
export interface Hazard {
  x: number;
  z: number;
  radius: number;
  seed: number;
}

export interface Chunk {
  realm: Realm;
  cx: number;
  cz: number;
  key: string;
  size: number;
  cell: number;
  originX: number;
  originZ: number;
  /** (size+1)^2 個頂點高度，邊緣與鄰區塊共用相同取樣點 */
  heights: Float32Array;
  /** size^2 格地貌 */
  biomes: Uint8Array;
  /** size^2 格地形類型 */
  tiles: Uint8Array;
  props: Prop[];
  spawns: SpawnPoint[];
  herbs: HerbNode[];
  hazards: Hazard[];
}

export const chunkKey = (cx: number, cz: number): string => `${cx},${cz}`;

export function createEmptyChunk(realm: Realm, cx: number, cz: number): Chunk {
  return {
    realm,
    cx,
    cz,
    key: chunkKey(cx, cz),
    size: CHUNK_SIZE,
    cell: CELL,
    originX: cx * CHUNK_WORLD,
    originZ: cz * CHUNK_WORLD,
    heights: new Float32Array((CHUNK_SIZE + 1) * (CHUNK_SIZE + 1)),
    biomes: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE),
    tiles: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE),
    props: [],
    spawns: [],
    herbs: [],
    hazards: [],
  };
}

/** 區塊內頂點高度。 */
export function vertexHeight(c: Chunk, i: number, j: number): number {
  return c.heights[j * (c.size + 1) + i];
}

/** 區塊內任一點的雙線性內插高度（lx, lz 為區塊內局部公尺座標）。 */
export function chunkHeightLocal(c: Chunk, lx: number, lz: number): number {
  const fx = Math.min(Math.max(lx / c.cell, 0), c.size - 1e-6);
  const fz = Math.min(Math.max(lz / c.cell, 0), c.size - 1e-6);
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const tx = fx - i;
  const tz = fz - j;
  const n = c.size + 1;
  const h00 = c.heights[j * n + i];
  const h10 = c.heights[j * n + i + 1];
  const h01 = c.heights[(j + 1) * n + i];
  const h11 = c.heights[(j + 1) * n + i + 1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

export interface OverworldGenContext {
  seed: number;
  terrain: Terrain;
  spirit: SpiritField;
}

/** 生成開放世界區塊：純邏輯、可在 Node 執行。 */
export function generateOverworldChunk(ctx: OverworldGenContext, cx: number, cz: number): Chunk {
  const c = createEmptyChunk('overworld', cx, cz);
  const N = CHUNK_SIZE;
  const n1 = N + 1;
  const ox = c.originX;
  const oz = c.originZ;
  const { terrain, spirit, seed } = ctx;

  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      c.heights[j * n1 + i] = terrain.height(ox + i * CELL, oz + j * CELL);
    }
  }

  const s: SpiritSample = { qi: 0, temp: 0, yin: 0, sha: 0, sectDist: 0 };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const h00 = c.heights[j * n1 + i];
      const h10 = c.heights[j * n1 + i + 1];
      const h01 = c.heights[(j + 1) * n1 + i];
      const h11 = c.heights[(j + 1) * n1 + i + 1];
      const avg = (h00 + h10 + h01 + h11) * 0.25;
      const lo = Math.min(h00, h10, h01, h11);
      const hi = Math.max(h00, h10, h01, h11);
      const wx = ox + (i + 0.5) * CELL;
      const wz = oz + (j + 0.5) * CELL;
      spirit.sample(wx, wz, avg, s);
      const b = classifyBiome(s, avg, swordWallDist(wx, wz));
      const idx = j * N + i;
      c.biomes[idx] = b;
      let t: number = Tile.Open;
      if (isSwordWallCell(wx, wz)) t = Tile.Wall;
      else if (avg < WATER_LEVEL - 0.3) t = Tile.Water;
      else if (hi - lo > CELL * 2.4) t = Tile.Cliff;
      else if (townStreetMask(wx, wz) > 0.5 || terrain.pathMask(wx, wz) > 0.5) t = Tile.Path;
      c.tiles[idx] = t;

      // 道具：全域格座標雜湊，與區塊切割無關
      const gx = cx * N + i;
      const gz = cz * N + j;
      const h = hashInts(seed, gx, gz, 101);
      const def = BIOMES[b];
      const r = hashToUnit(h);
      if (t === Tile.Path || t === Tile.Cliff || t === Tile.Wall) continue;
      const open = t === Tile.Open;
      // 靈草與禁制：與道具用不同的雜湊通道，互不影響
      if (open && def.herbs && hashToUnit(hashInts(h, 31)) < def.herbs.density) {
        const kinds = def.herbs.kinds;
        c.herbs.push({
          kind: kinds[Math.floor(hashToUnit(hashInts(h, 32)) * kinds.length)],
          x: ox + (i + 0.5) * CELL,
          z: oz + (j + 0.5) * CELL,
          seed: hashInts(h, 33),
        });
        continue;
      }
      if (open && def.hazardDensity && hashToUnit(hashInts(h, 41)) < def.hazardDensity) {
        c.hazards.push({ x: ox + (i + 0.5) * CELL, z: oz + (j + 0.5) * CELL, radius: 3.2, seed: hashInts(h, 42) });
        continue;
      }
      if (b === Biome.LizhuTown && inTown(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL)) continue;
      if (r < def.propDensity) {
        const pick = hashToUnit(hashInts(h, 2));
        let total = 0;
        for (const p of def.props) total += p.weight;
        let acc = pick * total;
        let kind: PropKind = def.props[0].kind;
        for (const p of def.props) {
          acc -= p.weight;
          if (acc < 0) {
            kind = p.kind;
            break;
          }
        }
        if (t === Tile.Water && kind !== 'reed') continue;
        const jx = hashToUnit(hashInts(h, 3));
        const jz = hashToUnit(hashInts(h, 4));
        const px = ox + (i + 0.15 + 0.7 * jx) * CELL;
        const pz = oz + (j + 0.15 + 0.7 * jz) * CELL;
        c.props.push({
          kind,
          x: px,
          z: pz,
          y: chunkHeightLocal(c, px - ox, pz - oz),
          scale: 0.75 + 0.5 * hashToUnit(hashInts(h, 5)),
          rot: hashToUnit(hashInts(h, 6)) * Math.PI * 2,
          seed: hashInts(h, 7),
        });
      }
    }
  }

  // 驪珠洞天的固定建物
  for (const f of townFeatures()) {
    if (f.x < ox || f.z < oz || f.x >= ox + CHUNK_WORLD || f.z >= oz + CHUNK_WORLD) continue;
    c.props.push({ kind: f.kind, x: f.x, z: f.z, y: chunkHeightLocal(c, f.x - ox, f.z - oz), scale: f.scale, rot: f.rot, seed: hashInts(seed, Math.round(f.x), Math.round(f.z), 303) });
  }

  // 妖獸出沒點
  const sh = hashInts(seed, cx, cz, 202);
  const centerIdx = (N / 2) * N + N / 2;
  const centerBiome = c.biomes[centerIdx] as BiomeId;
  const def = BIOMES[centerBiome];
  if (centerBiome !== Biome.LizhuTown && def.monsters.length > 0) {
    const count = 1 + Math.floor(hashToUnit(sh) * (1 + def.danger * 0.4));
    for (let k = 0; k < count; k++) {
      const hk = hashInts(sh, k, 9);
      const i = Math.floor(hashToUnit(hk) * N);
      const j = Math.floor(hashToUnit(hashInts(hk, 1)) * N);
      const t = c.tiles[j * N + i];
      if (t === Tile.Water || isBlocking(t)) continue;
      const x = ox + (i + 0.5) * CELL;
      const z = oz + (j + 0.5) * CELL;
      spirit.sample(x, z, 0, s);
      const level = Math.max(1, Math.min(99, Math.round(1 + s.sectDist * 85 + def.danger * 1.5 + hashToUnit(hashInts(hk, 2)) * 3)));
      c.spawns.push({ x, z, biome: c.biomes[j * N + i] as BiomeId, level, seed: hashInts(hk, 3) });
    }
  }
  return c;
}
