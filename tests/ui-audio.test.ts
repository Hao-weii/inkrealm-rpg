import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PENTATONIC, karplusStrong, pentatonicFreq } from '../src/audio/synth';
import { readUrlFlags, SETTINGS_KEY } from '../src/ui/config';
import { intersectGround } from '../src/ui/input';
import { SAVE_KEY } from '../src/game/rules';

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('五聲音階合成', () => {
  it('宮商角徵羽為 0,2,4,7,9 半音，跨八度正確', () => {
    expect(PENTATONIC).toEqual([0, 2, 4, 7, 9]);
    expect(pentatonicFreq(5, 100)).toBeCloseTo(200);
    expect(pentatonicFreq(3, 100)).toBeCloseTo(100 * Math.pow(2, 7 / 12));
    expect(pentatonicFreq(-1, 100)).toBeCloseTo(50 * Math.pow(2, 9 / 12));
  });

  it('Karplus-Strong 撥弦：有聲、會衰減、音高正確', () => {
    const sr = 44100;
    const f = 220;
    const s = karplusStrong(f, sr, 1.5);
    const rms = (a: number, b: number): number => {
      let t = 0;
      for (let i = a; i < b; i++) t += s[i] * s[i];
      return Math.sqrt(t / (b - a));
    };
    const early = rms(0, 4410);
    const late = rms(s.length - 4410, s.length);
    expect(early).toBeGreaterThan(0.01);
    expect(late).toBeLessThan(early * 0.5);
    // 自相關估計基頻（撥弦波形每週期會多次過零，故不用零交越）
    let bestLag = 0;
    let best = -Infinity;
    for (let lag = Math.floor(sr / 600); lag < Math.floor(sr / 80); lag++) {
      let acc = 0;
      for (let i = 2000; i < 2000 + 8192; i++) acc += s[i] * s[i + lag];
      if (acc > best) {
        best = acc;
        bestLag = lag;
      }
    }
    const est = sr / bestLag;
    expect(est).toBeGreaterThan(f * 0.95);
    expect(est).toBeLessThan(f * 1.05);
    for (const v of s) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('WCAG 2.2 AA 對比度', () => {
  const css = readFileSync(resolve(__dirname, '../src/ui/styles.css'), 'utf8');
  const v = (name: string): string => {
    const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
    if (!m) throw new Error(name);
    return m[1];
  };

  it('主要文字 #2b2623 on #f4efe4 ≥ 4.5', () => {
    expect(v('ink')).toBe('#2b2623');
    expect(v('paper')).toBe('#f4efe4');
    expect(contrast(v('ink'), v('paper'))).toBeGreaterThan(4.5);
  });

  it('次要文字與紅字在宣紙與二級紙色上皆 ≥ 4.5', () => {
    for (const fg of ['ink-soft', 'ink-faint', 'seal-text', 'stone-blue', 'stone-green']) {
      for (const bg of ['paper', 'paper-2']) expect(contrast(v(fg), v(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('朱紅 #c83c23 作為非文字元素 ≥ 3', () => {
    expect(contrast(v('seal'), v('paper'))).toBeGreaterThanOrEqual(3);
  });

  it('焦點框顏色對宣紙 ≥ 3', () => {
    expect(contrast(v('focus'), v('paper'))).toBeGreaterThanOrEqual(3);
  });
});

describe('子路徑部署', () => {
  it('URL 參數 ?new、?touch、?seed', () => {
    const f = readUrlFlags('?new&touch&seed=42&class=talisman');
    expect(f).toMatchObject({ fresh: true, touch: true, seed: 42, classId: 'talisman' });
    expect(readUrlFlags('').fresh).toBe(false);
    expect(readUrlFlags('?seed=abc').seed).toBeNull();
  });

  it('儲存鍵名都有 inkrealm_ 前綴', () => {
    expect(SAVE_KEY.startsWith('inkrealm_')).toBe(true);
    expect(SETTINGS_KEY.startsWith('inkrealm_')).toBe(true);
  });

  it('vite base 為相對路徑', () => {
    const cfg = readFileSync(resolve(__dirname, '../vite.config.ts'), 'utf8');
    expect(cfg).toMatch(/base:\s*'\.\/'/);
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    expect(html).not.toMatch(/src="\/(?!\/)/);
    expect(html).toContain('href="../"');
  });
});

describe('滑鼠瞄準', () => {
  it('射線與起伏地面求交', () => {
    const ground = (x: number): number => (x > 10 ? 5 : 0);
    const hit = intersectGround([0, 20, 0], [0.6, -0.8, 0], 0, ground)!;
    // 射線在 x≈11.25 時 y=5 → 落在高台邊緣
    expect(hit[0]).toBeGreaterThan(10);
    expect(hit[0]).toBeLessThan(15.1);
  });
});
