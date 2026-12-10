import { skyForTime } from '../gfx/renderer';

/** 夜色程度 0–1。 */
export function skyNight(tod: number): number {
  return skyForTime(tod).night;
}
