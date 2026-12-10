// Stage 5 驗收：檢查 dist/ 只用相對路徑，並把 dist 掛在 /rpg/ 子路徑下以 headless Chrome 實際遊玩。
// 執行：npm run build && npm run check:dist
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const DIST = resolve(__dirname, '../dist');
const SHOTS = resolve(__dirname, '../.screenshots');
const CANDIDATES = [
  process.env.CHROME_PATH ?? '',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = CANDIDATES.find((p) => existsSync(p));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

/** 只在 /rpg/ 底下提供 dist，其它路徑一律 404：任何絕對路徑資源都會載入失敗而被抓到。 */
function serveSubpath(): Promise<{ server: Server; url: string; misses: string[] }> {
  const misses: string[] = [];
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    if (!u.pathname.startsWith('/rpg/')) {
      if (u.pathname !== '/favicon.ico') misses.push(u.pathname);
      res.writeHead(404).end();
      return;
    }
    let rel = u.pathname.slice('/rpg/'.length) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const file = resolve(DIST, rel);
    if (!file.startsWith(DIST) || !existsSync(file)) {
      misses.push(u.pathname);
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    ok({ server, url: `http://127.0.0.1:${port}/rpg/`, misses });
  }));
}

describe('dist 靜態檢查', () => {
  it('dist 已建置', () => {
    expect(existsSync(join(DIST, 'index.html')), '請先執行 npm run build').toBe(true);
  });

  it('沒有任何外部美術或音訊檔', () => {
    const banned = /\.(png|jpe?g|gif|webp|glb|gltf|mp3|wav|ogg)$/i;
    expect(walk(DIST).filter((f) => banned.test(f))).toEqual([]);
  });

  it('index.html 的資源全是相對路徑', () => {
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(1);
    for (const r of refs) {
      expect(r.startsWith('/'), `絕對路徑：${r}`).toBe(false);
      expect(/^https?:/.test(r), `外部網址：${r}`).toBe(false);
    }
    expect(refs.some((r) => r.startsWith('./assets/'))).toBe(true);
    expect(html).toContain('href="../"');
  });

  it('JS／CSS 內沒有根目錄絕對路徑資源', () => {
    for (const f of walk(join(DIST, 'assets'))) {
      const txt = readFileSync(f, 'utf8');
      expect(txt.match(/["'(]\/assets\//g), f).toBeNull();
      expect(txt.match(/url\(\s*["']?\/(?!\/)/g), f).toBeNull();
    }
  });
});

describe.skipIf(!executablePath)('子路徑 /rpg/ 實機遊玩', () => {
  it('載入、開新局、移動戰鬥、存檔、截圖', { timeout: 150_000 }, async () => {
    mkdirSync(SHOTS, { recursive: true });
    const { server, url, misses } = await serveSubpath();
    const browser = await puppeteer.launch({
      executablePath: executablePath!,
      headless: true,
      args: [`--use-angle=${process.platform === 'win32' ? 'd3d11' : 'swiftshader'}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
    });
    const errors: string[] = [];
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 720 });
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

      // 1) 標題畫面
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForSelector('.title-menu');
      const portfolio = await page.$eval('.portfolio-link', (a) => (a as HTMLAnchorElement).href);
      expect(portfolio).toMatch(/\/$/);
      expect(new URL(portfolio).pathname).toBe('/');
      await page.screenshot({ path: join(SHOTS, '1-title.png') });
      // 「墨境」朱紅印章與右上角「← 返回作品集」不可重疊，且保有間距
      const gap = await page.evaluate(() => {
        const a = document.querySelector('.title-sub .seal-stamp')!.getBoundingClientRect();
        const b = document.querySelector('.portfolio-link')!.getBoundingClientRect();
        const dx = Math.max(b.left - a.right, a.left - b.right);
        const dy = Math.max(b.top - a.bottom, a.top - b.bottom);
        return Math.max(dx, dy);
      });
      expect(gap, '印章與返回作品集按鈕重疊').toBeGreaterThan(24);

      // 2) 流派選擇
      await page.click('.title-menu .btn');
      await page.waitForSelector('.class-grid');
      await page.screenshot({ path: join(SHOTS, '2-classes.png') });
      expect(await page.$$eval('.class-card', (els) => els.length)).toBe(4);

      // 3) 進入遊戲（劍修）
      await page.click('.class-grid + .row .btn.primary');
      await page.waitForSelector('.status', { timeout: 30_000 });
      await new Promise((r) => setTimeout(r, 1500));
      await page.screenshot({ path: join(SHOTS, '3-lizhu-town.png') });

      // 4) 走動、普攻、神通、閃避
      await page.focus('.game-canvas');
      await page.keyboard.down('KeyW');
      await new Promise((r) => setTimeout(r, 1200));
      await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyD');
      await new Promise((r) => setTimeout(r, 600));
      await page.keyboard.up('KeyD');
      await page.mouse.move(800, 380);
      await page.mouse.down();
      await new Promise((r) => setTimeout(r, 400));
      await page.mouse.up();
      await page.keyboard.press('Digit2');
      await page.keyboard.press('Space');
      await new Promise((r) => setTimeout(r, 800));

      const state = await page.evaluate(() => {
        const w = window as unknown as { __inkrealm: { game: { player: { x: number; z: number; alive: boolean }; time: number }; renderer: { stats(): Record<string, number> } } };
        const g = w.__inkrealm.game;
        return { x: g.player.x, z: g.player.z, alive: g.player.alive, time: g.time, stats: w.__inkrealm.renderer.stats() };
      });
      console.log('[play]', JSON.stringify(state));
      expect(state.time).toBeGreaterThan(0.5);
      expect(Math.hypot(state.x, state.z - 3)).toBeGreaterThan(1);
      expect(state.stats.width).toBeGreaterThan(0);
      expect(state.stats.cpuMs).toBeGreaterThan(0);

      // 5) 傳送到野外妖獸附近並截圖（觀察預警陣紋、弱點）
      await page.evaluate(() => {
        const w = window as unknown as { __inkrealm: { game: { player: { x: number; z: number; y: number }; groundY(x: number, z: number): number; timeOfDay: number } } };
        const g = w.__inkrealm.game;
        g.player.x = 240;
        g.player.z = 180;
        g.player.y = g.groundY(240, 180);
        g.timeOfDay = 10;
      });
      await new Promise((r) => setTimeout(r, 3000));
      // 走到最近的妖獸旁，等牠出手前的朱紅預警陣紋
      await page.evaluate(() => {
        type M = { x: number; z: number; alive: boolean };
        const g = (window as unknown as { __inkrealm: { game: { player: { x: number; z: number; y: number }; monsters: M[]; groundY(x: number, z: number): number } } }).__inkrealm.game;
        const p = g.player;
        const m = g.monsters.filter((q) => q.alive).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
        if (m) {
          p.x = m.x + 3;
          p.z = m.z + 3;
          p.y = g.groundY(p.x, p.z);
        }
      });
      await new Promise((r) => setTimeout(r, 1200));
      await page.screenshot({ path: join(SHOTS, '4-wild.png') });

      // 6) 血色禁地：在區塊中找到丹霞地貌並傳送過去
      const found = await page.evaluate(() => {
        type C = { biomes: Uint8Array; originX: number; originZ: number };
        const g = (window as unknown as { __inkrealm: { game: { src: { getChunk(x: number, z: number): C }; player: { x: number; z: number; y: number }; groundY(x: number, z: number): number; monsters: unknown[]; timeOfDay: number } } }).__inkrealm.game;
        for (let r = 2; r < 40; r += 2) {
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            const cx = Math.round(Math.cos(a) * r);
            const cz = Math.round(Math.sin(a) * r);
            const c = g.src.getChunk(cx, cz);
            let n = 0;
            for (const b of c.biomes) if (b === 2) n++;
            if (n > c.biomes.length * 0.8) {
              const x = c.originX + 32;
              const z = c.originZ + 32;
              g.player.x = x;
              g.player.z = z;
              g.player.y = g.groundY(x, z);
              g.timeOfDay = 15;
              return true;
            }
          }
        }
        return false;
      });
      expect(found, '找不到血色禁地').toBe(true);
      await new Promise((r) => setTimeout(r, 2500));
      await page.screenshot({ path: join(SHOTS, '5-blood-forbidden.png') });

      // 7) 劍氣長城：白晝城牆與子時蠻荒攻城
      await page.evaluate(() => {
        const g = (window as unknown as { __inkrealm: { game: { player: { x: number; z: number; y: number; hp: number; stats: { maxHp: number } }; groundY(x: number, z: number): number; timeOfDay: number; monsters: unknown[] } } }).__inkrealm.game;
        const x = 20;
        const wz = -560 + 70 * Math.sin(x / 420) + 18 * Math.sin(x / 97 + 1.3);
        g.player.x = x;
        g.player.z = wz + 15;
        g.player.y = g.groundY(g.player.x, g.player.z);
        g.timeOfDay = 9;
      });
      await new Promise((r) => setTimeout(r, 2500));
      expect(await page.evaluate(() => (window as unknown as { __inkrealm: { game: { inSwordWall(): boolean } } }).__inkrealm.game.inSwordWall())).toBe(true);
      await page.screenshot({ path: join(SHOTS, '6-sword-wall.png') });
      await page.evaluate(() => {
        const g = (window as unknown as { __inkrealm: { game: { timeOfDay: number; player: { iframes: number } } } }).__inkrealm.game;
        g.timeOfDay = 22.995;
        g.player.iframes = 999;
      });
      await new Promise((r) => setTimeout(r, 3500));
      const siege = await page.evaluate(() => {
        const g = (window as unknown as { __inkrealm: { game: { siegeWave: number; midnight: boolean; monsters: { siege: boolean; alive: boolean }[] } } }).__inkrealm.game;
        return { wave: g.siegeWave, midnight: g.midnight, n: g.monsters.filter((m) => m.siege && m.alive).length };
      });
      console.log('[siege]', JSON.stringify(siege));
      expect(siege.midnight).toBe(true);
      expect(siege.wave).toBeGreaterThan(0);
      await page.screenshot({ path: join(SHOTS, '7-siege-midnight.png') });

      // 8) 面板：儲物袋空格保持空白、道行欄不被裁切
      await page.keyboard.press('KeyI');
      await page.waitForSelector('[role=dialog] .bag');
      await new Promise((r) => setTimeout(r, 300));
      const inv = await page.evaluate(() => {
        const dlg = document.querySelector('[role=dialog]')!.getBoundingClientRect();
        const dao = document.querySelector('.dao')!.getBoundingClientRect();
        const last = [...document.querySelectorAll('.dao .treasure')].pop()!.getBoundingClientRect();
        return {
          empty: document.querySelectorAll('.bag-cell.empty').length,
          emptyIcons: document.querySelectorAll('.bag-cell.empty canvas, .bag-cell.empty svg, .bag-cell.empty img').length,
          daoBottom: dao.bottom,
          lastBottom: last.bottom,
          dlgBottom: dlg.bottom,
          vh: window.innerHeight,
        };
      });
      console.log('[inventory]', JSON.stringify(inv));
      expect(inv.empty).toBeGreaterThan(0);
      expect(inv.emptyIcons, '空格子不可填入預設圖示').toBe(0);
      expect(inv.lastBottom, '道行欄底部被裁切').toBeLessThanOrEqual(inv.dlgBottom);
      expect(inv.dlgBottom).toBeLessThanOrEqual(inv.vh);
      await page.screenshot({ path: join(SHOTS, '8-inventory.png') });
      await page.keyboard.press('Escape');

      // 9) 功法神通：第 5 排完整顯示或可於內部捲動到
      await page.keyboard.press('KeyK');
      await page.waitForSelector('.tree');
      await new Promise((r) => setTimeout(r, 300));
      await page.screenshot({ path: join(SHOTS, '9-skills.png') });
      const tree = await page.evaluate(() => {
        const t = document.querySelector('.tree') as HTMLElement;
        const row = document.querySelector('.tier-row[data-tier="4"]') as HTMLElement;
        const cs = getComputedStyle(t);
        row.scrollIntoView({ block: 'end' });
        const tr = t.getBoundingClientRect();
        const rr = row.getBoundingClientRect();
        return { overflow: cs.overflowY, rows: document.querySelectorAll('.tree .tier-row').length, rowBottom: rr.bottom, treeBottom: tr.bottom, vh: window.innerHeight };
      });
      console.log('[skills]', JSON.stringify(tree));
      expect(tree.rows).toBe(5);
      expect(['auto', 'scroll']).toContain(tree.overflow);
      expect(tree.rowBottom, '第 5 排被切斷').toBeLessThanOrEqual(tree.treeBottom + 1);
      expect(tree.treeBottom).toBeLessThanOrEqual(tree.vh);
      await page.screenshot({ path: join(SHOTS, '10-skills-tier5.png') });
      await page.keyboard.press('Escape');

      // 8) 存檔鍵名
      await page.keyboard.press('Escape');
      await page.waitForSelector('[role=dialog]');
      await page.evaluate(() => {
        const b = [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] .btn')].find((x) => x.textContent?.includes('刻錄道途'));
        b?.click();
      });
      await new Promise((r) => setTimeout(r, 300));
      const toastText = await page.$$eval('.toast', (els) => els.map((e) => e.textContent).join('|'));
      expect(toastText).not.toContain('存檔失敗');
      const keys = await page.evaluate(() => Object.keys(localStorage));
      expect(keys).toContain('inkrealm_xianxia_save_v2');
      for (const k of keys) expect(k.startsWith('inkrealm_')).toBe(true);

      // 10) 文聖儒修：言出法隨「鎮」字墨陣
      await page.goto(`${url}?new&class=scholar&seed=5`, { waitUntil: 'load' });
      await page.waitForSelector('.status', { timeout: 30_000 });
      await new Promise((r) => setTimeout(r, 1200));
      await page.evaluate(() => {
        const g = (window as unknown as { __inkrealm: { game: { player: { x: number; z: number; y: number; res: number }; groundY(x: number, z: number): number; timeOfDay: number } } }).__inkrealm.game;
        g.player.x = 240;
        g.player.z = 180;
        g.player.y = g.groundY(240, 180);
        g.player.res = 999;
        g.timeOfDay = 11;
      });
      await new Promise((r) => setTimeout(r, 1500));
      await page.focus('.game-canvas');
      await page.mouse.move(760, 330);
      await page.keyboard.press('Digit2');
      await new Promise((r) => setTimeout(r, 700));
      await page.screenshot({ path: join(SHOTS, '11-scholar-glyph.png') });

      // 11) ?touch 模式：隱藏桌面技能列、無 I/K 鍵盤提示
      await page.goto(`${url}?touch&new&class=talisman&seed=5`, { waitUntil: 'load' });
      await page.waitForSelector('.joystick', { timeout: 30_000 });
      await new Promise((r) => setTimeout(r, 1500));
      const touchUi = await page.evaluate(() => {
        const visible = (el: Element | null): boolean => !!el && (el as HTMLElement).offsetParent !== null;
        const btns = [...document.querySelectorAll('.hud-buttons .btn')].map((b) => b.textContent ?? '');
        return { skillbar: visible(document.querySelector('.skillbar')), hints: document.querySelectorAll('.key-hint, .hud kbd').length, btns };
      });
      console.log('[touch]', JSON.stringify(touchUi));
      expect(touchUi.skillbar, '觸控模式仍顯示桌面技能列').toBe(false);
      expect(touchUi.hints).toBe(0);
      for (const b of touchUi.btns) expect(b).not.toMatch(/[IK]$/);
      await page.screenshot({ path: join(SHOTS, '12-touch.png') });

      expect(errors, errors.join('\n')).toEqual([]);
      expect(misses, `子路徑外的請求：${misses.join(', ')}`).toEqual([]);
    } finally {
      await browser.close();
      server.close();
    }
  });
});
