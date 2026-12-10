// 五維靈氣場：靈氣濃度、寒暑、陰陽、煞氣、離山門距離，皆正規化到 [0, 1]。
import { SimplexNoise } from '../core/noise';
import { hashString } from '../core/prng';
import { clamp, smoothstep } from '../core/math';
import { SECT_POS, swordWallDist } from './constants';

export interface SpiritSample {
  /** 靈氣濃度 */
  qi: number;
  /** 寒暑：0 極寒，1 極熱 */
  temp: number;
  /** 陰陽：0 純陽，1 純陰 */
  yin: number;
  /** 煞氣 */
  sha: number;
  /** 離驪珠洞天距離（2400m 為 1） */
  sectDist: number;
}

export const SECT_DIST_SCALE = 2400;

export class SpiritField {
  private qiN: SimplexNoise;
  private tempN: SimplexNoise;
  private yinN: SimplexNoise;
  private shaN: SimplexNoise;

  constructor(seed: number) {
    this.qiN = new SimplexNoise(seed ^ hashString('qi'));
    this.tempN = new SimplexNoise(seed ^ hashString('temp'));
    this.yinN = new SimplexNoise(seed ^ hashString('yin'));
    this.shaN = new SimplexNoise(seed ^ hashString('sha'));
  }

  sample(x: number, z: number, h: number, out?: SpiritSample): SpiritSample {
    const d = Math.hypot(x - SECT_POS[0], z - SECT_POS[1]);
    const sectDist = clamp(d / SECT_DIST_SCALE, 0, 1);
    const nearSect = 1 - smoothstep(0, 400, d);
    // 劍氣長城一帶劍意沖霄，靈氣濃度極高
    const nearWall = 1 - smoothstep(0, 320, Math.abs(swordWallDist(x, z)));
    const qi = clamp(0.5 + 0.6 * this.qiN.fbm2(x / 700, z / 700, 3) + nearSect * 0.2 + nearWall * 0.35 + Math.max(0, h - 40) / 200, 0, 1);
    const temp = clamp(0.5 + 0.75 * this.tempN.fbm2(x / 1100, z / 1100, 3) - (h - 12) / 170, 0, 1);
    const yin = clamp(0.5 + 0.7 * this.yinN.fbm2(x / 800, z / 800, 3), 0, 1);
    const sha = clamp(0.4 + 0.7 * this.shaN.fbm2(x / 650, z / 650, 3) + sectDist * 0.25 - nearSect * 0.5, 0, 1);
    const o = out ?? { qi: 0, temp: 0, yin: 0, sha: 0, sectDist: 0 };
    o.qi = qi;
    o.temp = temp;
    o.yin = yin;
    o.sha = sha;
    o.sectDist = sectDist;
    return o;
  }
}
