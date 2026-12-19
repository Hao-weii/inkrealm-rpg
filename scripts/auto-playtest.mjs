// 自動化試玩：以 puppeteer-core 驅動本機 Chrome/Edge 實際遊玩 dist/，
// 收集 Console 錯誤、截圖與 render_game_to_text() 狀態變化。
// 前置：npm run build；本機需有 Chrome/Edge（或以 CHROME_PATH 指定）。
// 執行：npm run playtest   （產出在 test-results/，已列入 .gitignore）
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'test-results');
const CANDIDATES = [
  process.env.CHROME_PATH ?? '',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = CANDIDATES.find((p) => existsSync(p));
if (!executablePath) {
  console.error('找不到 Chrome/Edge，請安裝後以 CHROME_PATH 指定路徑再跑 npm run playtest');
  process.exit(2);
}
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/ 不存在，請先 npm run build');
  process.exit(2);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://x');
  let rel = u.pathname.replace(/^\//, '') || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = resolve(DIST, rel);
  if (!file.startsWith(DIST) || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/?new&class=sword&seed=42&test=1`;

mkdirSync(OUT, { recursive: true });
const errors = [];
const states = {};
let browser;
try {
  browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const state = async (name) => {
    states[name] = JSON.parse(await page.evaluate(() => window.render_game_to_text()));
    await page.screenshot({ path: join(OUT, `${name}.playtest.png`) });
    return states[name];
  };
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await new Promise((r) => setTimeout(r, ms));
    await page.keyboard.up(key);
  };

  await page.goto(url, { waitUntil: 'networkidle0', timeout: 30_000 });
  await page.waitForFunction(() => typeof window.render_game_to_text === 'function', { timeout: 10_000 });
  await state('01-start');

  // 四方向移動（每方向 1.2 秒）
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) await hold(key, 1200);
  await state('02-moved');

  // NPC 互動：傳送到坊市掌櫃旁按 F
  await page.evaluate(() => window.__RPG_DEBUG__.teleport(8, 5));
  await page.keyboard.press('KeyF');
  await new Promise((r) => setTimeout(r, 800));
  await state('03-shop');
  await page.keyboard.press('Escape');

  // 戰鬥：生成妖獸後普攻數秒
  await page.evaluate(() => { window.__RPG_DEBUG__.teleport(0, 3); window.__RPG_DEBUG__.spawnCombat(); });
  await hold('KeyJ', 4000);
  await state('04-combat');

  // 數值變化：喝回春丹（先用 debug 扣血）
  await page.evaluate(() => window.__RPG_DEBUG__.setHp(10));
  await page.keyboard.press('KeyR');
  await new Promise((r) => setTimeout(r, 800));
  await state('05-potion');
} finally {
  await browser?.close().catch(() => {});
  server.close();
}

const moved = Math.hypot(
  states['02-moved'].player.x - states['01-start'].player.x,
  states['02-moved'].player.z - states['01-start'].player.z,
);
const report = { url, errors, movedDistance: moved, states };
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(`試玩完成：移動距離 ${moved.toFixed(2)}，Console 錯誤 ${errors.length} 個，報告 test-results/report.json`);
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
