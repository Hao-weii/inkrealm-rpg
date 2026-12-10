// 驪珠洞天：新手出生點的坊市小鎮。青石板老街、廊橋跨溪、古槐樹與坊市樓閣，位置固定（不隨種子改變）。
import { smoothstep } from '../core/math';
import { SECT_POS } from './constants';

/** 小鎮半徑（之外回到一般山水）。 */
export const TOWN_RADIUS = 170;
/** 老街沿 x 軸，寬度一半。 */
export const STREET_HALF = 3;
export const STREET_LEN = 92;
/** 溪流沿 z 軸，位於 x = STREAM_X。 */
export const STREAM_X = 34;
export const STREAM_HALF = 4.5;
/** 古槐樹（機緣處）。 */
export const LOCUST_POS: readonly [number, number] = [-11, -12];

const local = (x: number, z: number): [number, number] => [x - SECT_POS[0], z - SECT_POS[1]];

/** 青石板老街遮罩（1 = 街心）。 */
export function townStreetMask(x: number, z: number): number {
  const [lx, lz] = local(x, z);
  return (1 - smoothstep(STREET_HALF - 0.5, STREET_HALF + 0.5, Math.abs(lz))) * (1 - smoothstep(STREET_LEN - 6, STREET_LEN, Math.abs(lx)));
}

/** 穿鎮小溪遮罩：老街經過處由廊橋相接，不挖開。 */
export function townStreamMask(x: number, z: number): number {
  const [lx, lz] = local(x, z);
  const across = 1 - smoothstep(STREAM_HALF - 2, STREAM_HALF, Math.abs(lx - STREAM_X - Math.sin(lz / 23) * 3));
  const along = 1 - smoothstep(TOWN_RADIUS - 50, TOWN_RADIUS - 20, Math.abs(lz));
  const bridge = 1 - smoothstep(STREET_HALF + 0.5, STREET_HALF + 2.5, Math.abs(lz));
  return across * along * (1 - bridge);
}

export interface TownFeature {
  kind: 'pavilion' | 'bridge' | 'locust' | 'lantern' | 'stele';
  x: number;
  z: number;
  rot: number;
  scale: number;
}

/** 小鎮固定建物（世界座標）。 */
export function townFeatures(): TownFeature[] {
  const [ox, oz] = SECT_POS;
  const f: TownFeature[] = [
    { kind: 'bridge', x: ox + STREAM_X, z: oz, rot: 0, scale: 1 },
    { kind: 'locust', x: ox + LOCUST_POS[0], z: oz + LOCUST_POS[1], rot: 0.4, scale: 1 },
    { kind: 'stele', x: ox + LOCUST_POS[0] + 6, z: oz + LOCUST_POS[1] - 3, rot: 0.2, scale: 0.9 },
    { kind: 'pavilion', x: ox + 14, z: oz - 15, rot: 0.15, scale: 0.85 },
    { kind: 'pavilion', x: ox + 16, z: oz + 16, rot: 0.4, scale: 0.8 },
    { kind: 'pavilion', x: ox - 34, z: oz - 12, rot: -0.3, scale: 0.8 },
    { kind: 'pavilion', x: ox + 58, z: oz - 13, rot: 0.6, scale: 0.8 },
  ];
  for (let k = -5; k <= 5; k++) {
    if (k === 0 || Math.abs(k * 12 - STREAM_X) < 8) continue;
    f.push({ kind: 'lantern', x: ox + k * 12, z: oz + (k % 2 === 0 ? 4.6 : -4.6), rot: 0, scale: 1 });
  }
  return f;
}

/** 是否位於小鎮範圍（不生成隨機道具與妖獸）。 */
export function inTown(x: number, z: number): boolean {
  const [lx, lz] = local(x, z);
  return Math.hypot(lx, lz) < TOWN_RADIUS * 0.75;
}
