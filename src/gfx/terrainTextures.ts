// 把玩家周圍的區塊資料打包成 GPU 貼圖（高度、地貌、道具）。純 CPU 邏輯，可在 Node 測試。
import { CELL, CHUNK_SIZE, CHUNK_WORLD, type ChunkSource, type PropKind, type Prop } from '../world';

export const HM_SIZE = 256;

/** 在 World Pass 中以格子查表繪製的小型道具 */
export const PROP_CODES: Partial<Record<PropKind, number>> = {
  bamboo: 1,
  pine: 2,
  peach: 3,
  deadtree: 4,
  rock: 5,
  reed: 6,
  ice: 7,
  sword: 8,
  lantern: 9,
  rift: 10,
  banner: 11,
};
/** 以地標 uniform 繪製的大型建物 */
export const LANDMARK_CODES: Partial<Record<PropKind, number>> = { pavilion: 1, gate: 2, stele: 3, bridge: 4, locust: 5 };

export class TerrainTextures {
  readonly size: number;
  /** RG：頂點高度、道具基座高度 */
  readonly height: Float32Array;
  /** RGBA：地貌、地形、道具種類、偏移 */
  readonly info: Uint8Array;
  originX = 0;
  originZ = 0;
  landmarks: Prop[] = [];
  lanterns: Prop[] = [];
  version = 0;
  private src: ChunkSource | null = null;

  constructor(size = HM_SIZE) {
    this.size = size;
    this.height = new Float32Array(size * size * 2);
    this.info = new Uint8Array(size * size * 4);
  }

  /** 若中心點偏離超過一個區塊或來源改變就重建，回傳是否重建。 */
  update(src: ChunkSource, x: number, z: number, force = false): boolean {
    const span = (this.size - 1) * CELL;
    const half = Math.floor(span / CHUNK_WORLD / 2);
    const ocx = Math.floor(x / CHUNK_WORLD) - half;
    const ocz = Math.floor(z / CHUNK_WORLD) - half;
    const ox = ocx * CHUNK_WORLD;
    const oz = ocz * CHUNK_WORLD;
    if (!force && src === this.src && ox === this.originX && oz === this.originZ) return false;
    this.src = src;
    this.originX = ox;
    this.originZ = oz;
    this.rebuild(src, ocx, ocz);
    this.version++;
    return true;
  }

  /** 在不重建的情況下，判斷中心點是否需要重建（用於預先載入）。 */
  needsRebuild(src: ChunkSource, x: number, z: number): boolean {
    const span = (this.size - 1) * CELL;
    const half = Math.floor(span / CHUNK_WORLD / 2);
    return src !== this.src || (Math.floor(x / CHUNK_WORLD) - half) * CHUNK_WORLD !== this.originX || (Math.floor(z / CHUNK_WORLD) - half) * CHUNK_WORLD !== this.originZ;
  }

  private rebuild(src: ChunkSource, ocx: number, ocz: number): void {
    const S = this.size;
    const n1 = CHUNK_SIZE + 1;
    const chunksAcross = Math.ceil(S / CHUNK_SIZE);
    this.info.fill(0);
    this.landmarks = [];
    this.lanterns = [];
    for (let cj = 0; cj < chunksAcross; cj++) {
      for (let ci = 0; ci < chunksAcross; ci++) {
        const c = src.getChunk(ocx + ci, ocz + cj);
        const baseI = ci * CHUNK_SIZE;
        const baseJ = cj * CHUNK_SIZE;
        for (let j = 0; j <= CHUNK_SIZE; j++) {
          const tj = baseJ + j;
          if (tj >= S) break;
          for (let i = 0; i <= CHUNK_SIZE; i++) {
            const ti = baseI + i;
            if (ti >= S) break;
            this.height[(tj * S + ti) * 2] = c.heights[j * n1 + i];
          }
        }
        for (let j = 0; j < CHUNK_SIZE; j++) {
          const tj = baseJ + j;
          if (tj >= S) break;
          for (let i = 0; i < CHUNK_SIZE; i++) {
            const ti = baseI + i;
            if (ti >= S) break;
            const k = (tj * S + ti) * 4;
            this.info[k] = c.biomes[j * CHUNK_SIZE + i];
            this.info[k + 1] = c.tiles[j * CHUNK_SIZE + i];
          }
        }
        for (const p of c.props) {
          const lm = LANDMARK_CODES[p.kind];
          if (lm) {
            this.landmarks.push(p);
            continue;
          }
          const code = PROP_CODES[p.kind];
          if (!code) continue;
          if (p.kind === 'lantern') this.lanterns.push(p);
          const ti = Math.floor((p.x - this.originX) / CELL);
          const tj = Math.floor((p.z - this.originZ) / CELL);
          if (ti < 0 || tj < 0 || ti >= S - 1 || tj >= S - 1) continue;
          const fx = (p.x - this.originX) / CELL - ti;
          const fz = (p.z - this.originZ) / CELL - tj;
          const jx = Math.max(0, Math.min(15, Math.round(((fx - 0.15) / 0.7) * 15)));
          const jz = Math.max(0, Math.min(15, Math.round(((fz - 0.15) / 0.7) * 15)));
          const k = (tj * S + ti) * 4;
          this.info[k + 2] = code;
          this.info[k + 3] = (jx << 4) | jz;
          this.height[(tj * S + ti) * 2 + 1] = p.y;
        }
      }
    }
  }
}
