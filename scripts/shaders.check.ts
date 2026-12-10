// Stage 3 驗收：在真實瀏覽器（headless Chrome / Edge）中編譯全部 GLSL，任何警告或錯誤都視為失敗。
// 執行：npm run check:shaders
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { SHADERS } from '../src/gfx/shaders';

const CANDIDATES = [
  process.env.CHROME_PATH ?? '',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const executablePath = CANDIDATES.find((p) => existsSync(p));

interface Report {
  name: string;
  ok: boolean;
  vertexLog: string;
  fragmentLog: string;
  linkLog: string;
}

async function compileIn(angle: string): Promise<{ renderer: string; reports: Report[] }> {
  const browser = await puppeteer.launch({
    executablePath: executablePath!,
    headless: true,
    args: [`--use-angle=${angle}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    const sources = Object.values(SHADERS);
    return await page.evaluate((srcs) => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      if (!gl) throw new Error('no webgl2');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      const reports = srcs.map((s) => {
        const mk = (type: number, src: string) => {
          const sh = gl.createShader(type)!;
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          return { sh, ok: !!gl.getShaderParameter(sh, gl.COMPILE_STATUS), log: (gl.getShaderInfoLog(sh) ?? '').trim() };
        };
        const v = mk(gl.VERTEX_SHADER, s.vs);
        const f = mk(gl.FRAGMENT_SHADER, s.fs);
        const p = gl.createProgram()!;
        gl.attachShader(p, v.sh);
        gl.attachShader(p, f.sh);
        gl.linkProgram(p);
        const linked = !!gl.getProgramParameter(p, gl.LINK_STATUS);
        return { name: s.name, ok: v.ok && f.ok && linked, vertexLog: v.log, fragmentLog: f.log, linkLog: (gl.getProgramInfoLog(p) ?? '').trim() };
      });
      return { renderer, reports };
    }, sources);
  } finally {
    await browser.close();
  }
}

describe.skipIf(!executablePath)('GLSL 編譯驗證', () => {
  const backends = process.platform === 'win32' ? ['swiftshader', 'd3d11'] : ['swiftshader', 'default'];
  for (const backend of backends) {
    it(`ANGLE ${backend}：所有 Shader 編譯連結成功且零警告`, { timeout: 120_000 }, async () => {
      const { renderer, reports } = await compileIn(backend);
      console.log(`[${backend}] ${renderer}`);
      for (const r of reports) {
        const logs = [r.vertexLog, r.fragmentLog, r.linkLog].filter(Boolean).join('\n');
        console.log(`  ${r.ok && !logs ? '✓' : '✗'} ${r.name}${logs ? '\n' + logs : ''}`);
      }
      expect(reports.length).toBe(4);
      for (const r of reports) {
        expect(r.ok, `${r.name} 編譯失敗`).toBe(true);
        expect(r.vertexLog, `${r.name} vertex 有警告`).toBe('');
        expect(r.fragmentLog, `${r.name} fragment 有警告`).toBe('');
        expect(r.linkLog, `${r.name} link 有警告`).toBe('');
      }
    });
  }
});
