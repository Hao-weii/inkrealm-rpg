// 區塊來源：開放世界（無限、LRU 快取）與秘境（有限）實作同一介面。
import { hashString } from '../core/prng';
import { CHUNK_SIZE, CHUNK_WORLD, DUNGEON_WALL, Tile } from './constants';
import { chunkHeightLocal, chunkKey, createEmptyChunk, generateOverworldChunk, type Chunk, type Realm } from './chunk';
import { Terrain } from './terrain';
import { SpiritField, type SpiritSample } from './spirit';
import type { Dungeon } from './dungeon';
import { BIOMES, type BiomeDef } from './biomes';

export interface ChunkSource {
  readonly realm: Realm;
  readonly seed: number;
  getChunk(cx: number, cz: number): Chunk;
}

export class OverworldSource implements ChunkSource {
  readonly realm = 'overworld' as const;
  readonly terrain: Terrain;
  readonly spirit: SpiritField;
  private cache = new Map<string, Chunk>();

  constructor(readonly seed: number, private maxCache = 512) {
    this.terrain = new Terrain(seed);
    this.spirit = new SpiritField(seed ^ hashString('spirit'));
  }

  getChunk(cx: number, cz: number): Chunk {
    const key = chunkKey(cx, cz);
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const c = generateOverworldChunk(this, cx, cz);
    this.cache.set(key, c);
    if (this.cache.size > this.maxCache) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return c;
  }

  spiritAt(x: number, z: number): SpiritSample {
    return this.spirit.sample(x, z, heightAt(this, x, z));
  }
}

export class DungeonSource implements ChunkSource {
  readonly realm = 'dungeon' as const;
  readonly seed: number;
  private solid = new Map<string, Chunk>();

  constructor(readonly dungeon: Dungeon) {
    this.seed = dungeon.seed;
  }

  getChunk(cx: number, cz: number): Chunk {
    const d = this.dungeon;
    if (cx >= 0 && cz >= 0 && cx < d.chunksX && cz < d.chunksZ) return d.chunks[cz * d.chunksX + cx];
    const key = chunkKey(cx, cz);
    let c = this.solid.get(key);
    if (!c) {
      c = createEmptyChunk('dungeon', cx, cz);
      c.heights.fill(DUNGEON_WALL);
      c.tiles.fill(Tile.Wall);
      c.biomes.fill(d.biome);
      this.solid.set(key, c);
    }
    return c;
  }
}

export function chunkAt(src: ChunkSource, x: number, z: number): Chunk {
  return src.getChunk(Math.floor(x / CHUNK_WORLD), Math.floor(z / CHUNK_WORLD));
}

export function heightAt(src: ChunkSource, x: number, z: number): number {
  const c = chunkAt(src, x, z);
  return chunkHeightLocal(c, x - c.originX, z - c.originZ);
}

function cellIndex(c: Chunk, x: number, z: number): number {
  const i = Math.min(CHUNK_SIZE - 1, Math.max(0, Math.floor((x - c.originX) / c.cell)));
  const j = Math.min(CHUNK_SIZE - 1, Math.max(0, Math.floor((z - c.originZ) / c.cell)));
  return j * CHUNK_SIZE + i;
}

export function tileAt(src: ChunkSource, x: number, z: number): number {
  const c = chunkAt(src, x, z);
  return c.tiles[cellIndex(c, x, z)];
}

export function biomeAt(src: ChunkSource, x: number, z: number): BiomeDef {
  const c = chunkAt(src, x, z);
  return BIOMES[c.biomes[cellIndex(c, x, z)]];
}
