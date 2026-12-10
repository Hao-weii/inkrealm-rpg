// 架構守門：嚴格單向依賴 core ← world ← gfx ← game ← ui & audio。
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';

const ROOT = resolve(__dirname, '..', 'src');
const LAYER_ORDER = ['core', 'world', 'gfx', 'game', 'ui', 'audio'];
/** 各層允許 import 的層 */
const ALLOWED: Record<string, string[]> = {
  core: ['core'],
  world: ['core', 'world'],
  gfx: ['core', 'world', 'gfx'],
  game: ['core', 'world', 'gfx', 'game'],
  ui: ['core', 'world', 'gfx', 'game', 'ui'],
  audio: ['core', 'world', 'gfx', 'game', 'audio'],
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(f)) out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const importsOf = (file: string): string[] => {
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]/g), ...src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
};
const layerOf = (file: string): string => relative(ROOT, file).split(/[\\/]/)[0];

describe('單向依賴', () => {
  it('沒有反向 import', () => {
    const violations: string[] = [];
    for (const f of files) {
      const layer = layerOf(f);
      if (!LAYER_ORDER.includes(layer)) continue;
      for (const imp of importsOf(f)) {
        if (!imp.startsWith('.')) continue;
        const target = resolve(dirname(f), imp);
        const tl = layerOf(target);
        if (!ALLOWED[layer].includes(tl)) violations.push(`${relative(ROOT, f)} → ${imp}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('world 與 game/rules 不碰 DOM 與 WebGL', () => {
    const banned = /\b(document|window|WebGL2RenderingContext|HTMLCanvasElement|localStorage|requestAnimationFrame|AudioContext)\b/;
    const offenders = files
      .filter((f) => /[\\/](world|core)[\\/]|[\\/]game[\\/]rules[\\/]/.test(f))
      .filter((f) => banned.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
    expect(offenders.map((f) => relative(ROOT, f))).toEqual([]);
  });

  it('不載入任何外部美術或音訊資產', () => {
    const banned = /['"`][^'"`]*\.(png|jpe?g|glb|gltf|mp3|wav|ogg)['"`]/i;
    const offenders = files.filter((f) => banned.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => relative(ROOT, f))).toEqual([]);
  });
});
