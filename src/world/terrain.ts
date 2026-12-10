// 青綠山水高度場：大陸起伏 + 山脊奇峰 + 喀斯特石柱 + 溪流河谷 + 驪珠洞天平台 + 劍氣長城戰場與雲海。
import { SimplexNoise } from '../core/noise';
import { hashString } from '../core/prng';
import { smoothstep, lerp } from '../core/math';
import { SECT_POS, SWORD_WALL, WATER_LEVEL, swordWallDist } from './constants';
import { townStreamMask } from './town';

export class Terrain {
  private warp: SimplexNoise;
  private base: SimplexNoise;
  private ridge: SimplexNoise;
  private pillar: SimplexNoise;
  private river: SimplexNoise;
  private path: SimplexNoise;

  constructor(readonly seed: number) {
    this.warp = new SimplexNoise(seed ^ hashString('warp'));
    this.base = new SimplexNoise(seed ^ hashString('base'));
    this.ridge = new SimplexNoise(seed ^ hashString('ridge'));
    this.pillar = new SimplexNoise(seed ^ hashString('pillar'));
    this.river = new SimplexNoise(seed ^ hashString('river'));
    this.path = new SimplexNoise(seed ^ hashString('path'));
  }

  /** 河道遮罩：1 = 河心，0 = 遠離河道。 */
  riverMask(x: number, z: number): number {
    const wx = x + 120 * this.warp.noise2(x / 500 + 11.1, z / 500 - 3.7);
    const wz = z + 120 * this.warp.noise2(x / 500 - 8.3, z / 500 + 5.9);
    const r = Math.abs(this.river.fbm2(wx / 900, wz / 900, 3));
    return 1 - smoothstep(0.012, 0.05, r);
  }

  /** 古道遮罩：低頻噪點的零等值線。 */
  pathMask(x: number, z: number): number {
    const p = Math.abs(this.path.fbm2(x / 380, z / 380, 2));
    return 1 - smoothstep(0.006, 0.02, p);
  }

  height(x: number, z: number): number {
    const wx = x + 80 * this.warp.fbm2(x / 600 + 3.1, z / 600 - 7.4, 3);
    const wz = z + 80 * this.warp.fbm2(x / 600 - 5.2, z / 600 + 1.3, 3);

    const cont = this.base.fbm2(wx / 1400, wz / 1400, 4);
    const mountainMask = smoothstep(-0.1, 0.35, cont);
    const ridge = this.ridge.ridged2(wx / 320, wz / 320, 5);
    const peaks = Math.pow(ridge, 2.2) * 95 * mountainMask;

    // 水墨奇峰：喀斯特石柱
    const pillarRegion = smoothstep(0.15, 0.45, this.pillar.noise2(x / 900 + 50, z / 900 - 20));
    const kn = this.pillar.noise2(x / 55, z / 55);
    const pillar = smoothstep(0.45, 0.8, kn) * 48 * pillarRegion;

    const hills = this.base.fbm2(x / 130, z / 130, 4) * 6;

    let h = 12 + cont * 18 + peaks + hills + pillar;

    // 溪流河谷：先壓低成河谷，再挖出河道
    const rv = this.riverMask(x, z);
    const valley = 1 - smoothstep(0, 1, 1 - rv * 1.0);
    h = lerp(h, Math.min(h, WATER_LEVEL + 2.5), smoothstep(0, 0.6, valley) * 0.7);
    h = lerp(h, Math.min(h, WATER_LEVEL - 1.8), smoothstep(0.55, 1, rv));

    // 驪珠洞天平台與穿鎮小溪
    const d = Math.hypot(x - SECT_POS[0], z - SECT_POS[1]);
    const sect = 1 - smoothstep(90, 200, d);
    h = lerp(h, 14 + hills * 0.15, sect);
    if (d < 200) h = lerp(h, WATER_LEVEL - 1.6, townStreamMask(x, z) * sect);

    // 劍氣長城：南側壓平成戰場平台，北側沉入雲海
    const wd = swordWallDist(x, z);
    if (wd > -300 && wd < 260) {
      if (wd >= 0) {
        const m = 1 - smoothstep(SWORD_WALL.zone - 10, SWORD_WALL.zone + 100, wd);
        h = lerp(h, SWORD_WALL.plateau + hills * 0.25, m);
      } else {
        const fall = smoothstep(8, 110, -wd);
        const target = lerp(SWORD_WALL.plateau, WATER_LEVEL + 2.2, fall);
        const m = 1 - smoothstep(170, 290, -wd);
        h = lerp(h, target + hills * lerp(0.25, 0.1, fall), m);
      }
    }

    return h;
  }
}
