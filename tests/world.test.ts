import { describe, expect, it } from 'vitest';
import {
  BIOMES,
  Biome,
  CELL,
  CHUNK_SIZE,
  CHUNK_WORLD,
  DungeonSource,
  OverworldSource,
  Tile,
  bfs,
  classifyBiome,
  generateDungeon,
  heightAt,
  type Chunk,
} from '../src/world';

const N1 = CHUNK_SIZE + 1;
const col = (c: Chunk, i: number): number[] => Array.from({ length: N1 }, (_, j) => c.heights[j * N1 + i]);
const row = (c: Chunk, j: number): number[] => Array.from(c.heights.subarray(j * N1, j * N1 + N1));

describe('開放世界區塊', () => {
  const world = new OverworldSource(12345);

  it('相同種子生成完全相同的區塊', () => {
    const a = new OverworldSource(99).getChunk(3, -2);
    const b = new OverworldSource(99).getChunk(3, -2);
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(Array.from(a.tiles)).toEqual(Array.from(b.tiles));
    expect(a.props).toEqual(b.props);
    expect(a.spawns).toEqual(b.spawns);
  });

  it('左右相鄰區塊邊緣高度無縫銜接', () => {
    for (let cx = -3; cx < 3; cx++) {
      for (let cz = -2; cz < 2; cz++) {
        const a = world.getChunk(cx, cz);
        const b = world.getChunk(cx + 1, cz);
        expect(col(a, CHUNK_SIZE)).toEqual(col(b, 0));
      }
    }
  });

  it('上下相鄰區塊邊緣高度無縫銜接', () => {
    for (let cx = -2; cx < 2; cx++) {
      for (let cz = -3; cz < 3; cz++) {
        const a = world.getChunk(cx, cz);
        const b = world.getChunk(cx, cz + 1);
        expect(row(a, CHUNK_SIZE)).toEqual(row(b, 0));
      }
    }
  });

  it('跨越區塊邊界的高度取樣連續（沒有斷層）', () => {
    const z = 17.3;
    for (let k = -4; k <= 4; k++) {
      const x = k * CHUNK_WORLD;
      const l = heightAt(world, x - 0.01, z);
      const r = heightAt(world, x + 0.01, z);
      expect(Math.abs(l - r)).toBeLessThan(0.1);
    }
  });

  it('區塊生成順序不影響結果', () => {
    const w1 = new OverworldSource(5);
    const w2 = new OverworldSource(5);
    w1.getChunk(0, 0);
    w1.getChunk(1, 0);
    w2.getChunk(1, 0);
    const a = w1.getChunk(1, 0);
    const b = w2.getChunk(1, 0);
    expect(a.props).toEqual(b.props);
  });

  it('道具位於所屬區塊內，且沒有放在古道或懸崖上', () => {
    for (let cx = -2; cx <= 2; cx++) {
      const c = world.getChunk(cx, 1);
      for (const p of c.props) {
        expect(p.x).toBeGreaterThanOrEqual(c.originX);
        expect(p.x).toBeLessThan(c.originX + CHUNK_WORLD);
        const i = Math.floor((p.x - c.originX) / CELL);
        const j = Math.floor((p.z - c.originZ) / CELL);
        const t = c.tiles[j * CHUNK_SIZE + i];
        expect(t === Tile.Path || t === Tile.Cliff).toBe(false);
      }
    }
  });

  it('出生點為驪珠洞天小鎮且地勢平坦、沒有妖獸', () => {
    const c = world.getChunk(0, 0);
    expect(c.biomes[0]).toBe(Biome.LizhuTown);
    expect(c.spawns.length).toBe(0);
    expect(Math.abs(heightAt(world, 2, 2) - 14)).toBeLessThan(2);
  });

  it('地形有足夠起伏：峻嶺、河谷與水面都存在', () => {
    let minH = Infinity;
    let maxH = -Infinity;
    let water = 0;
    for (let x = -3000; x <= 3000; x += 24) {
      for (let z = -3000; z <= 3000; z += 24) {
        const h = world.terrain.height(x, z);
        minH = Math.min(minH, h);
        maxH = Math.max(maxH, h);
        if (h < 4) water++;
      }
    }
    expect(maxH).toBeGreaterThan(60);
    expect(minH).toBeLessThan(4);
    expect(water).toBeGreaterThan(50);
  });

  it('至少出現 8 種修真地貌', () => {
    const found = new Set<number>();
    for (let x = -6000; x <= 6000; x += 60) {
      for (let z = -6000; z <= 6000; z += 60) {
        const h = world.terrain.height(x, z);
        found.add(classifyBiome(world.spirit.sample(x, z, h), h));
      }
    }
    expect(found.size).toBeGreaterThanOrEqual(8);
    expect(BIOMES.length).toBeGreaterThanOrEqual(8);
  });

  it('多個種子都能生成 8 種以上地貌', () => {
    for (const seed of [1, 2, 3]) {
      const w = new OverworldSource(seed);
      const found = new Set<number>();
      for (let x = -6000; x <= 6000; x += 100) {
        for (let z = -6000; z <= 6000; z += 100) {
          const h = w.terrain.height(x, z);
          found.add(classifyBiome(w.spirit.sample(x, z, h), h));
        }
      }
      expect(found.size).toBeGreaterThanOrEqual(8);
    }
  });

  it('效能：單區塊生成平均 < 5ms', () => {
    const w = new OverworldSource(777);
    for (let i = 0; i < 8; i++) w.getChunk(100 + i, 100); // 暖機
    // 取五批最佳平均：全套測試平行跑時 CPU 爭搶會灌水單批測量，門檻本身不放寬
    const n = 64;
    let best = Infinity;
    for (let batch = 0; batch < 5; batch++) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) w.getChunk(i % 8, Math.floor(i / 8) + 20 + batch * 8);
      best = Math.min(best, (performance.now() - t0) / n);
    }
    expect(best).toBeLessThan(5);
  });
});

describe('秘境洞府', () => {
  it('決定性', () => {
    const a = generateDungeon(42, 1);
    const b = generateDungeon(42, 1);
    expect(Array.from(a.tiles)).toEqual(Array.from(b.tiles));
    expect(a.rooms).toEqual(b.rooms);
  });

  it('所有殿堂皆可由入口抵達，且有入口與首領殿', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = generateDungeon(seed, seed % 5);
      expect(d.rooms.length).toBeGreaterThanOrEqual(4);
      expect(d.rooms.filter((r) => r.kind === 'entrance').length).toBe(1);
      expect(d.rooms.filter((r) => r.kind === 'boss').length).toBe(1);
      const e = d.rooms[0];
      const dist = bfs(d.tiles, d.width, d.height, Math.floor(e.x + e.w / 2), Math.floor(e.y + e.h / 2));
      for (const r of d.rooms) {
        expect(dist[Math.floor(r.y + r.h / 2) * d.width + Math.floor(r.x + r.w / 2)]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('外框為牆，與開放世界共用 Chunk 結構，且區塊邊緣無縫', () => {
    const d = generateDungeon(7, 2);
    for (let x = 0; x < d.width; x++) {
      expect(d.tiles[x]).toBe(Tile.Wall);
      expect(d.tiles[(d.height - 1) * d.width + x]).toBe(Tile.Wall);
    }
    const src = new DungeonSource(d);
    const a = src.getChunk(0, 0);
    const b = src.getChunk(1, 0);
    const c = src.getChunk(0, 1);
    expect(a.realm).toBe('dungeon');
    expect(a.heights.length).toBe(N1 * N1);
    expect(a.tiles.length).toBe(CHUNK_SIZE * CHUNK_SIZE);
    expect(col(a, CHUNK_SIZE)).toEqual(col(b, 0));
    expect(row(a, CHUNK_SIZE)).toEqual(row(c, 0));
    // 界外視為實心牆
    expect(src.getChunk(-1, 0).tiles[0]).toBe(Tile.Wall);
  });

  it('首領出沒點位於首領殿', () => {
    const d = generateDungeon(11, 3);
    const bossSpawns = d.chunks.flatMap((c) => c.spawns).filter((s) => s.boss);
    expect(bossSpawns.length).toBe(1);
    expect(bossSpawns[0].x).toBeCloseTo(d.bossPos[0]);
  });

  it('效能：秘境生成 < 5ms', () => {
    generateDungeon(1, 1);
    // 同上：取五批最佳平均，避免平行測試的 CPU 爭搶灌水
    let best = Infinity;
    for (let batch = 0; batch < 5; batch++) {
      const t0 = performance.now();
      for (let i = 0; i < 20; i++) generateDungeon(batch * 20 + i, 2);
      best = Math.min(best, (performance.now() - t0) / 20);
    }
    expect(best).toBeLessThan(5);
  });
});
