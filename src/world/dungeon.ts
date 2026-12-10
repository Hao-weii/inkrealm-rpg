// 秘境洞府（墜魔谷／虛天殿）：網格殿堂＋迴廊，空間裂縫與上古魔氣並存，切成與開放世界相同的 Chunk 結構。
import { Rng, hashInts } from '../core/prng';
import { CELL, CHUNK_SIZE, CHUNK_WORLD, DUNGEON_WALL, Tile } from './constants';
import { Biome, type BiomeId } from './biomes';
import { createEmptyChunk, type Chunk, type Prop } from './chunk';

export type RoomKind = 'entrance' | 'hall' | 'treasure' | 'boss';

export interface DungeonRoom {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: RoomKind;
}

/** 空間裂縫：魔氣外洩，站在附近會被侵蝕氣血。 */
export interface Rift {
  x: number;
  z: number;
  radius: number;
}

export interface Dungeon {
  seed: number;
  depth: number;
  level: number;
  /** 渲染用地貌（墜魔谷） */
  biome: BiomeId;
  /** 入口所在的開放世界地貌（決定妖獸與鎮守妖王） */
  originBiome: BiomeId;
  /** 秘境名稱：淺層為墜魔谷，深層為虛天殿 */
  name: string;
  chunksX: number;
  chunksZ: number;
  /** 格數 */
  width: number;
  height: number;
  tiles: Uint8Array;
  rooms: DungeonRoom[];
  chunks: Chunk[];
  rifts: Rift[];
  /** 入口世界座標 */
  entrance: [number, number];
  /** 首領殿世界座標 */
  bossPos: [number, number];
}

export interface DungeonOptions {
  chunksX?: number;
  chunksZ?: number;
  level?: number;
  biome?: BiomeId;
}

const roomCenter = (r: DungeonRoom): [number, number] => [Math.floor(r.x + r.w / 2), Math.floor(r.y + r.h / 2)];

export function generateDungeon(seed: number, depth: number, opts: DungeonOptions = {}): Dungeon {
  const chunksX = opts.chunksX ?? 2;
  const chunksZ = opts.chunksZ ?? 2;
  const W = chunksX * CHUNK_SIZE;
  const H = chunksZ * CHUNK_SIZE;
  const rng = new Rng(hashInts(seed, depth, 777));
  const tiles = new Uint8Array(W * H).fill(Tile.Wall);
  const rooms: DungeonRoom[] = [];

  const overlaps = (a: DungeonRoom, b: DungeonRoom): boolean =>
    a.x - 2 < b.x + b.w && a.x + a.w + 2 > b.x && a.y - 2 < b.y + b.h && a.y + a.h + 2 > b.y;

  const target = 6 + Math.min(6, depth);
  for (let attempt = 0; attempt < 300 && rooms.length < target; attempt++) {
    const w = rng.int(6, 12);
    const h = rng.int(6, 12);
    const r: DungeonRoom = { x: rng.int(1, W - w - 2), y: rng.int(1, H - h - 2), w, h, kind: 'hall' };
    if (rooms.some((o) => overlaps(o, r))) continue;
    rooms.push(r);
  }

  const carve = (x: number, y: number, t: number): void => {
    if (x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1) return;
    tiles[y * W + x] = t;
  };
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) carve(x, y, Tile.Floor);
  }

  // Prim 最小生成樹連接殿堂，另加少量迴圈
  const connected = new Set<number>([0]);
  const edges: [number, number][] = [];
  while (connected.size < rooms.length) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (const a of connected) {
      for (let b = 0; b < rooms.length; b++) {
        if (connected.has(b)) continue;
        const [ax, ay] = roomCenter(rooms[a]);
        const [bx, by] = roomCenter(rooms[b]);
        const d = Math.abs(ax - bx) + Math.abs(ay - by);
        if (d < bestD) {
          bestD = d;
          best = [a, b];
        }
      }
    }
    if (!best) break;
    connected.add(best[1]);
    edges.push(best);
  }
  for (let k = 0; k < 2 && rooms.length > 3; k++) edges.push([rng.int(0, rooms.length - 1), rng.int(0, rooms.length - 1)]);

  for (const [a, b] of edges) {
    if (a === b) continue;
    const [ax, ay] = roomCenter(rooms[a]);
    const [bx, by] = roomCenter(rooms[b]);
    const horizFirst = rng.chance(0.5);
    const cx = horizFirst ? bx : ax;
    const cy = horizFirst ? ay : by;
    const line = (x0: number, y0: number, x1: number, y1: number): void => {
      const dx = Math.sign(x1 - x0);
      const dy = Math.sign(y1 - y0);
      let x = x0;
      let y = y0;
      for (;;) {
        for (let o = 0; o < 2; o++) {
          const tx = dy !== 0 ? x + o : x;
          const ty = dx !== 0 ? y + o : y;
          if (tiles[ty * W + tx] === Tile.Wall) carve(tx, ty, Tile.Door);
        }
        if (x === x1 && y === y1) break;
        x += dx;
        y += dy;
      }
    };
    line(ax, ay, cx, cy);
    line(cx, cy, bx, by);
  }

  // 入口與首領殿：首領殿取與入口 BFS 距離最遠者
  rooms[0].kind = 'entrance';
  const dist = bfs(tiles, W, H, ...roomCenter(rooms[0]));
  let bossIdx = rooms.length - 1;
  let far = -1;
  rooms.forEach((r, i) => {
    const [x, y] = roomCenter(r);
    const d = dist[y * W + x];
    if (i > 0 && d > far) {
      far = d;
      bossIdx = i;
    }
  });
  rooms[bossIdx].kind = 'boss';
  for (let i = 1; i < rooms.length; i++) if (rooms[i].kind === 'hall' && rng.chance(0.25)) rooms[i].kind = 'treasure';

  const originBiome = opts.biome ?? Biome.SwordTomb;
  const biome = Biome.DemonAbyss;
  const name = `${depth >= 3 ? '虛天殿' : '墜魔谷'}・第 ${depth} 重`;
  const rifts: Rift[] = [];
  const level = opts.level ?? 5 + depth * 4;
  const chunks: Chunk[] = [];
  const n1 = CHUNK_SIZE + 1;
  const tileAt = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? Tile.Wall : tiles[y * W + x]);

  for (let cz = 0; cz < chunksZ; cz++) {
    for (let cx = 0; cx < chunksX; cx++) {
      const c = createEmptyChunk('dungeon', cx, cz);
      for (let j = 0; j <= CHUNK_SIZE; j++) {
        for (let i = 0; i <= CHUNK_SIZE; i++) {
          // 頂點高度 = 周圍四格牆高平均：以全域格座標計算，鄰區塊邊緣完全一致
          const gx = cx * CHUNK_SIZE + i;
          const gy = cz * CHUNK_SIZE + j;
          let s = 0;
          for (const [ddx, ddy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
            s += tileAt(gx + ddx, gy + ddy) === Tile.Wall ? DUNGEON_WALL : 0;
          }
          c.heights[j * n1 + i] = s / 4;
        }
      }
      for (let j = 0; j < CHUNK_SIZE; j++) {
        for (let i = 0; i < CHUNK_SIZE; i++) {
          c.tiles[j * CHUNK_SIZE + i] = tileAt(cx * CHUNK_SIZE + i, cz * CHUNK_SIZE + j);
          c.biomes[j * CHUNK_SIZE + i] = biome;
        }
      }
      chunks.push(c);
    }
  }

  const chunkOf = (wx: number, wz: number): Chunk =>
    chunks[Math.floor(wz / CHUNK_WORLD) * chunksX + Math.floor(wx / CHUNK_WORLD)];
  const toWorld = (x: number, y: number): [number, number] => [(x + 0.5) * CELL, (y + 0.5) * CELL];

  for (const r of rooms) {
    // 殿堂四角的燈籠與石碑
    const corners: [number, number][] = [
      [r.x, r.y],
      [r.x + r.w - 1, r.y],
      [r.x, r.y + r.h - 1],
      [r.x + r.w - 1, r.y + r.h - 1],
    ];
    for (const [x, y] of corners) {
      const [wx, wz] = toWorld(x, y);
      const p: Prop = { kind: 'lantern', x: wx, z: wz, y: 0, scale: 1, rot: 0, seed: hashInts(seed, x, y) };
      chunkOf(wx, wz).props.push(p);
    }
    const [mx, my] = roomCenter(r);
    const [wx, wz] = toWorld(mx, my);
    if (r.kind === 'treasure' || r.kind === 'boss') {
      chunkOf(wx, wz).props.push({ kind: 'stele', x: wx, z: wz - CELL * 2, y: 0, scale: 1.2, rot: 0, seed: hashInts(seed, mx, my, 1) });
    }
    if (r.kind === 'entrance') {
      chunkOf(wx, wz).props.push({ kind: 'gate', x: wx, z: wz, y: 0, scale: 1, rot: 0, seed: hashInts(seed, 5) });
      continue;
    }
    // 空間裂縫：一般殿堂有機率出現，靠牆擺放避免堵住通道
    if (r.kind === 'hall' && r.w >= 7 && rng.chance(0.55)) {
      const [rx, rz] = toWorld(r.x + 1, r.y + 1 + rng.int(0, r.h - 3));
      rifts.push({ x: rx, z: rz, radius: 1.8 });
      chunkOf(rx, rz).props.push({ kind: 'rift', x: rx, z: rz, y: 0, scale: 1, rot: rng.next() * Math.PI, seed: hashInts(seed, rx | 0, rz | 0, 9) });
    }
    const n = r.kind === 'boss' ? 1 : rng.int(1, 3);
    for (let k = 0; k < n; k++) {
      const sx = rng.int(r.x + 1, r.x + r.w - 2);
      const sy = rng.int(r.y + 1, r.y + r.h - 2);
      const [px, pz] = r.kind === 'boss' ? [wx, wz] : toWorld(sx, sy);
      chunkOf(px, pz).spawns.push({
        x: px,
        z: pz,
        biome: originBiome,
        level: Math.min(99, level + (r.kind === 'boss' ? 3 : 0)),
        seed: hashInts(seed, depth, sx, sy, k),
        boss: r.kind === 'boss' || undefined,
      });
    }
  }

  return {
    seed,
    depth,
    level,
    biome,
    originBiome,
    name,
    chunksX,
    chunksZ,
    width: W,
    height: H,
    tiles,
    rooms,
    chunks,
    rifts,
    entrance: toWorld(...roomCenter(rooms[0])),
    bossPos: toWorld(...roomCenter(rooms[bossIdx])),
  };
}

/** 4 向 BFS 可走距離；不可達為 -1。 */
export function bfs(tiles: Uint8Array, W: number, H: number, sx: number, sy: number): Int32Array {
  const dist = new Int32Array(W * H).fill(-1);
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  dist[sy * W + sx] = 0;
  q[tail++] = sy * W + sx;
  while (head < tail) {
    const cur = q[head++];
    const x = cur % W;
    const y = (cur - x) / W;
    const nb = [cur - 1, cur + 1, cur - W, cur + W];
    const ok = [x > 0, x < W - 1, y > 0, y < H - 1];
    for (let k = 0; k < 4; k++) {
      if (!ok[k]) continue;
      const n = nb[k];
      if (dist[n] >= 0 || tiles[n] === Tile.Wall) continue;
      dist[n] = dist[cur] + 1;
      q[tail++] = n;
    }
  }
  return dist;
}
