// Canvas 2D 水墨圖示：毛筆濃淡暈染外框＋朱紅篆刻印章品級標記。全部即時演算繪製，零外部圖檔。
// V2：依設計稿重繪養劍葫、掌天瓶、本命飛劍、陣旗、丹藥、靈草與四大流派立繪。
import { Rng } from '../core/prng';
import { TIERS, type TierId } from '../game/content/items';
import type { Item } from '../game/rules/loot';
import type { ClassId } from '../game/rules/types';

export const INK = '#1d1a17';
export const PAPER = '#f4efe4';
export const SEAL = '#c83c23';

type Pt = [number, number];

/** 依物品種子變化的刃光／器物色 */
const GLOWS = ['#3c6b8c', '#4f8a6b', '#c83c23', '#b08a3e', '#6a4a8c', '#2f6f78'];

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Catmull-Rom 平滑取樣 */
function sampleCurve(pts: Pt[], step: number): Pt[] {
  if (pts.length < 2) return pts;
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export interface BrushOpts {
  w0: number;
  w1: number;
  color?: string;
  alpha?: number;
  /** 飛白程度 0–1 */
  dry?: number;
  /** 起筆頓筆 */
  press?: number;
}

/** 毛筆筆觸：沿路徑壓下大量墨點，寬度隨筆壓變化，乾筆時留白。 */
export function brush(ctx: CanvasRenderingContext2D, pts: Pt[], o: BrushOpts, rng: Rng): void {
  const path = sampleCurve(pts, 0.6);
  const color = o.color ?? INK;
  const alpha = o.alpha ?? 0.9;
  const dry = o.dry ?? 0.15;
  const press = o.press ?? 0.3;
  const bristles = 5;
  const offs = Array.from({ length: bristles }, () => (rng.next() - 0.5) * 1.6);
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < path.length; i++) {
    const t = i / (path.length - 1);
    const startPress = 1 + press * Math.max(0, 1 - t * 6);
    const w = (o.w0 + (o.w1 - o.w0) * t) * startPress;
    const [x, y] = path[i];
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    const nx = -(next[1] - prev[1]);
    const ny = next[0] - prev[0];
    const nl = Math.hypot(nx, ny) || 1;
    for (let b = 0; b < bristles; b++) {
      // 飛白：筆尾的部分刷毛斷墨
      if (rng.next() < dry * t * 1.4) continue;
      const off = offs[b] * w * 0.35;
      ctx.globalAlpha = alpha * (0.35 + 0.4 * rng.next()) * (1 - t * 0.25);
      ctx.beginPath();
      ctx.arc(x + (nx / nl) * off, y + (ny / nl) * off, Math.max(0.3, w * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 濕潤暈染：不規則的淡彩墨團。 */
export function wash(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, rng: Rng, blobs = 6): void {
  ctx.save();
  for (let i = 0; i < blobs; i++) {
    const bx = x + (rng.next() - 0.5) * r * 0.8;
    const by = y + (rng.next() - 0.5) * r * 0.8;
    const br = r * (0.5 + rng.next() * 0.6);
    const g = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
    g.addColorStop(0, rgba(color, alpha));
    g.addColorStop(0.7, rgba(color, alpha * 0.55));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 宣紙底：米色加纖維。 */
export function paper(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, tint = PAPER): void {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.globalAlpha = 0.04 + rng.next() * 0.05;
    ctx.fillStyle = rng.next() < 0.5 ? '#d9cfbb' : '#fffaf0';
    const x = rng.next() * w;
    const y = rng.next() * h;
    ctx.fillRect(x, y, 1 + rng.next() * 3, 0.6);
  }
  ctx.restore();
}

/** 朱紅篆刻印章（白文）：邊緣斑駁。 */
export function seal(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = SEAL, rng = new Rng(text)): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;
  const r = size * 0.12;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + size, y, x + size, y + size, r);
  ctx.arcTo(x + size, y + size, x, y + size, r);
  ctx.arcTo(x, y + size, x, y, r);
  ctx.arcTo(x, y, x + size, y, r);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER;
  const chars = [...text];
  const fs = chars.length > 1 ? size * 0.42 : size * 0.72;
  ctx.font = `700 ${fs}px "Noto Serif TC", "Source Han Serif TC", "PMingLiU", "Songti TC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (chars.length <= 1) ctx.fillText(text, x + size / 2, y + size / 2 + size * 0.03);
  else if (chars.length === 2) {
    ctx.fillText(chars[0], x + size / 2, y + size * 0.3);
    ctx.fillText(chars[1], x + size / 2, y + size * 0.72);
  } else {
    // 四字印：右上起直書
    const pos: Pt[] = [[0.72, 0.3], [0.72, 0.72], [0.28, 0.3], [0.28, 0.72]];
    chars.slice(0, 4).forEach((c, i) => ctx.fillText(c, x + size * pos[i][0], y + size * pos[i][1]));
  }
  // 斑駁
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < size * 1.2; i++) {
    ctx.globalAlpha = 0.5 + rng.next() * 0.5;
    ctx.beginPath();
    ctx.arc(x + rng.next() * size, y + rng.next() * size, rng.next() * size * 0.025 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const TIER_CHAR = ['凡', '靈', '寶', '仙', '至'];

// ───────────────────────── 法寶圖示 ─────────────────────────

function drawSword(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string, item: Item): void {
  const tip: Pt = [s * 0.86, s * 0.14];
  const guard: Pt = [s * 0.32, s * 0.68];
  // 刀光暈染
  wash(ctx, s * 0.6, s * 0.4, s * 0.28, glow, 0.28, rng, 5);
  // 劍身：雙刃
  ctx.save();
  ctx.fillStyle = rgba(glow, 0.25);
  ctx.beginPath();
  ctx.moveTo(tip[0], tip[1]);
  ctx.lineTo(guard[0] + s * 0.03, guard[1] - s * 0.06);
  ctx.lineTo(guard[0] + s * 0.06, guard[1] - s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  brush(ctx, [tip, [s * 0.6, s * 0.4], [guard[0] + s * 0.04, guard[1] - s * 0.04]], { w0: 0.8, w1: 2.4, dry: 0.1 }, rng);
  brush(ctx, [[tip[0] - 1, tip[1] + 2], [guard[0] + s * 0.07, guard[1] - s * 0.01]], { w0: 0.5, w1: 1.4, alpha: 0.6 }, rng);
  // 劍格
  brush(ctx, [[s * 0.22, s * 0.6], [s * 0.4, s * 0.78]], { w0: 3.2, w1: 2.6, press: 0.5 }, rng);
  // 劍柄纏繩紋：依種子變化
  const pattern = item.seed % 3;
  const hs: Pt = [s * 0.3, s * 0.7];
  const he: Pt = [s * 0.14, s * 0.86];
  brush(ctx, [hs, he], { w0: 2.6, w1: 2.6, alpha: 0.85 }, rng);
  const wraps = 3 + (item.seed % 3);
  for (let i = 1; i <= wraps; i++) {
    const t = i / (wraps + 1);
    const x = hs[0] + (he[0] - hs[0]) * t;
    const y = hs[1] + (he[1] - hs[1]) * t;
    ctx.save();
    ctx.strokeStyle = pattern === 0 ? PAPER : pattern === 1 ? glow : SEAL;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 2, y - 2);
    ctx.lineTo(x + 2, y + 2);
    if (pattern === 2) {
      ctx.moveTo(x - 2, y + 2);
      ctx.lineTo(x + 2, y - 2);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 劍穗
  const tassel = [SEAL, glow, '#b08a3e'][item.seed % 3];
  brush(ctx, [he, [s * 0.12, s * 0.94], [s * 0.16, s * 0.99]], { w0: 1.6, w1: 0.6, color: tassel, alpha: 0.85, dry: 0.4 }, rng);
}

function drawBrushPen(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.5, s * 0.3, glow, 0.2, rng, 4);
  brush(ctx, [[s * 0.82, s * 0.12], [s * 0.45, s * 0.55]], { w0: 2.5, w1: 3, alpha: 0.85 }, rng);
  ctx.save();
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(s * 0.46, s * 0.52);
  ctx.quadraticCurveTo(s * 0.34, s * 0.62, s * 0.2, s * 0.82);
  ctx.quadraticCurveTo(s * 0.38, s * 0.72, s * 0.52, s * 0.58);
  ctx.fill();
  ctx.fillStyle = SEAL;
  ctx.beginPath();
  ctx.arc(s * 0.21, s * 0.8, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDisk(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  const c = s / 2;
  wash(ctx, c, c, s * 0.38, glow, 0.25, rng, 5);
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([c + Math.cos(a) * s * 0.36, c + Math.sin(a) * s * 0.36]);
  }
  brush(ctx, pts, { w0: 2.4, w1: 1.6, dry: 0.3 }, rng);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const r = s * 0.27;
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    for (let l = 0; l < 3; l++) {
      const broken = ((k >> l) & 1) === 1;
      const off = (l - 1) * 3;
      const tx = -Math.sin(a) * 4;
      const ty = Math.cos(a) * 4;
      const ox = Math.cos(a) * off;
      const oy = Math.sin(a) * off;
      if (broken) {
        brush(ctx, [[x + ox - tx, y + oy - ty], [x + ox - tx * 0.25, y + oy - ty * 0.25]], { w0: 1.2, w1: 1.2 }, rng);
        brush(ctx, [[x + ox + tx * 0.25, y + oy + ty * 0.25], [x + ox + tx, y + oy + ty]], { w0: 1.2, w1: 1.2 }, rng);
      } else brush(ctx, [[x + ox - tx, y + oy - ty], [x + ox + tx, y + oy + ty]], { w0: 1.2, w1: 1.2 }, rng);
    }
  }
  // 陰陽
  ctx.save();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(c, c, s * 0.1, -Math.PI / 2, Math.PI / 2);
  ctx.arc(c, c + s * 0.05, s * 0.05, Math.PI / 2, -Math.PI / 2, true);
  ctx.arc(c, c - s * 0.05, s * 0.05, Math.PI / 2, -Math.PI / 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(c, c, s * 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawWhisk(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  brush(ctx, [[s * 0.8, s * 0.15], [s * 0.5, s * 0.45]], { w0: 2.4, w1: 2.8, color: '#6b4a2b' }, rng);
  for (let i = 0; i < 14; i++) {
    const sp = (i - 7) * 0.025;
    brush(ctx, [[s * 0.5, s * 0.45], [s * (0.35 + sp), s * 0.65], [s * (0.22 + sp * 2), s * 0.9]], { w0: 0.9, w1: 0.3, alpha: 0.5, dry: 0.5 }, rng);
  }
  wash(ctx, s * 0.32, s * 0.72, s * 0.18, glow, 0.15, rng, 3);
}

function drawRobe(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.58, s * 0.3, glow, 0.35, rng, 6);
  brush(ctx, [[s * 0.42, s * 0.18], [s * 0.3, s * 0.4], [s * 0.26, s * 0.88]], { w0: 2.2, w1: 1.4 }, rng);
  brush(ctx, [[s * 0.58, s * 0.18], [s * 0.7, s * 0.4], [s * 0.74, s * 0.88]], { w0: 2.2, w1: 1.4 }, rng);
  brush(ctx, [[s * 0.3, s * 0.3], [s * 0.12, s * 0.55], [s * 0.2, s * 0.66]], { w0: 2, w1: 1.2, dry: 0.3 }, rng);
  brush(ctx, [[s * 0.7, s * 0.3], [s * 0.88, s * 0.55], [s * 0.8, s * 0.66]], { w0: 2, w1: 1.2, dry: 0.3 }, rng);
  brush(ctx, [[s * 0.26, s * 0.88], [s * 0.74, s * 0.88]], { w0: 1.6, w1: 1.6 }, rng);
  brush(ctx, [[s * 0.42, s * 0.18], [s * 0.5, s * 0.34], [s * 0.58, s * 0.18]], { w0: 1.6, w1: 1.2 }, rng);
  brush(ctx, [[s * 0.3, s * 0.5], [s * 0.7, s * 0.5]], { w0: 2.4, w1: 2.4, color: SEAL, alpha: 0.75 }, rng);
}

function drawRing(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  const pts: Pt[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    pts.push([s * 0.5 + Math.cos(a) * s * 0.26, s * 0.6 + Math.sin(a) * s * 0.18]);
  }
  brush(ctx, pts, { w0: 3, w1: 2, dry: 0.25 }, rng);
  wash(ctx, s * 0.5, s * 0.36, s * 0.14, glow, 0.7, rng, 4);
  brush(ctx, [[s * 0.42, s * 0.36], [s * 0.5, s * 0.26], [s * 0.58, s * 0.36], [s * 0.5, s * 0.46], [s * 0.42, s * 0.36]], { w0: 1.4, w1: 1.4 }, rng);
}

function drawPendant(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.45, s * 0.26, glow, 0.5, rng, 5);
  const ring = (r: number, w: number): void => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      pts.push([s * 0.5 + Math.cos(a) * r, s * 0.45 + Math.sin(a) * r]);
    }
    brush(ctx, pts, { w0: w, w1: w * 0.8, dry: 0.2 }, rng);
  };
  ring(s * 0.26, 2.2);
  ring(s * 0.08, 1.4);
  brush(ctx, [[s * 0.5, s * 0.71], [s * 0.5, s * 0.82]], { w0: 1.4, w1: 1.4 }, rng);
  brush(ctx, [[s * 0.5, s * 0.82], [s * 0.46, s * 0.95]], { w0: 1.8, w1: 0.5, color: SEAL, dry: 0.4 }, rng);
  brush(ctx, [[s * 0.5, s * 0.82], [s * 0.54, s * 0.95]], { w0: 1.8, w1: 0.5, color: SEAL, dry: 0.4 }, rng);
}

function drawGourd(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.65, s * 0.25, glow, 0.45, rng, 4);
  wash(ctx, s * 0.5, s * 0.35, s * 0.15, glow, 0.45, rng, 3);
  const outline = (cx: number, cy: number, r: number): void => {
    const pts: Pt[] = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    brush(ctx, pts, { w0: 2, w1: 1.6, dry: 0.25 }, rng);
  };
  outline(s * 0.5, s * 0.66, s * 0.22);
  outline(s * 0.5, s * 0.36, s * 0.13);
  brush(ctx, [[s * 0.5, s * 0.23], [s * 0.52, s * 0.12]], { w0: 2.4, w1: 2, color: '#6b4a2b' }, rng);
  brush(ctx, [[s * 0.38, s * 0.48], [s * 0.62, s * 0.48]], { w0: 2, w1: 2, color: SEAL, alpha: 0.8 }, rng);
}

function drawBell(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.55, s * 0.28, glow, 0.4, rng, 5);
  brush(ctx, [[s * 0.3, s * 0.8], [s * 0.32, s * 0.45], [s * 0.5, s * 0.25], [s * 0.68, s * 0.45], [s * 0.7, s * 0.8]], { w0: 2.4, w1: 2 }, rng);
  brush(ctx, [[s * 0.24, s * 0.82], [s * 0.76, s * 0.82]], { w0: 2.6, w1: 2.6 }, rng);
  brush(ctx, [[s * 0.45, s * 0.25], [s * 0.5, s * 0.14], [s * 0.55, s * 0.25]], { w0: 1.6, w1: 1.6 }, rng);
  for (let i = 0; i < 3; i++) brush(ctx, [[s * (0.38 + i * 0.12), s * 0.55], [s * (0.38 + i * 0.12), s * 0.62]], { w0: 1.6, w1: 1.6, alpha: 0.6 }, rng);
}

function drawMirror(ctx: CanvasRenderingContext2D, s: number, rng: Rng, glow: string): void {
  wash(ctx, s * 0.5, s * 0.45, s * 0.3, glow, 0.35, rng, 5);
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([s * 0.5 + Math.cos(a) * s * 0.3, s * 0.45 + Math.sin(a) * s * 0.3]);
  }
  brush(ctx, pts, { w0: 2.6, w1: 2, dry: 0.2 }, rng);
  ctx.save();
  ctx.fillStyle = rgba('#ffffff', 0.55);
  ctx.beginPath();
  ctx.ellipse(s * 0.42, s * 0.36, s * 0.08, s * 0.03, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  brush(ctx, [[s * 0.5, s * 0.75], [s * 0.5, s * 0.93]], { w0: 3, w1: 2.4, color: '#6b4a2b' }, rng);
}

/** 繪製法寶圖示（含品級印章）。 */
export function drawItemIcon(ctx: CanvasRenderingContext2D, item: Item, size: number): void {
  const rng = new Rng(item.seed ^ 0x51ed);
  const glow = GLOWS[item.seed % GLOWS.length];
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng);
  // 品級外框暈染
  const tierCol = TIERS[item.tier].color;
  wash(ctx, size / 2, size / 2, size * 0.55, tierCol, 0.08 + item.tier * 0.04, rng, 4);
  switch (item.baseId) {
    case 'qingfeng':
      drawSword(ctx, size, rng, glow, item);
      break;
    case 'brush':
      drawBrushPen(ctx, size, rng, glow);
      break;
    case 'disk':
      drawDisk(ctx, size, rng, glow);
      break;
    case 'whisk':
      drawWhisk(ctx, size, rng, glow);
      break;
    case 'cloud_robe':
    case 'crane_robe':
      drawRobe(ctx, size, rng, item.baseId === 'crane_robe' ? '#d8d4cc' : glow);
      break;
    case 'jade_ring':
    case 'bone_ring':
      drawRing(ctx, size, rng, item.baseId === 'bone_ring' ? '#cfc6b0' : '#4f8a6b');
      break;
    case 'jade_pendant':
      drawPendant(ctx, size, rng, '#8fb89a');
      break;
    case 'gourd':
      drawGourd(ctx, size, rng, '#b08a3e');
      break;
    case 'bell':
      drawBell(ctx, size, rng, '#b08a3e');
      break;
    default:
      drawMirror(ctx, size, rng, glow);
  }
  // 毛筆外框
  const m = size * 0.05;
  brush(ctx, [[m, m], [size - m, m], [size - m, size - m], [m, size - m], [m, m + 1]], { w0: 1.6, w1: 1.1, alpha: 0.55, dry: 0.5 }, rng);
  seal(ctx, TIER_CHAR[item.tier], size * 0.66, size * 0.66, size * 0.28, tierCol);
}

/** 丹藥圖示 */
export function drawPotionIcon(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = new Rng(808);
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng);
  wash(ctx, size * 0.5, size * 0.55, size * 0.3, '#c83c23', 0.35, rng, 5);
  for (const [x, y, r] of [[0.4, 0.58, 0.13], [0.62, 0.62, 0.11], [0.52, 0.42, 0.1]] as const) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      pts.push([size * x + Math.cos(a) * size * r, size * y + Math.sin(a) * size * r]);
    }
    brush(ctx, pts, { w0: 1.6, w1: 1.2 }, rng);
  }
}

// ───────────────────────── 神通圖示 ─────────────────────────

/** 圓弧筆觸 */
function arcStroke(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, a0: number, a1: number, o: BrushOpts, rng: Rng, ry = r): void {
  const pts: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = a0 + ((a1 - a0) * i) / 14;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]);
  }
  brush(ctx, pts, o, rng);
}

/** 寫意長劍：劍身淡彩、焦墨劍脊、護手與劍穗 */
function swordStroke(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number, rng: Rng, glow?: string): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  if (glow) {
    ctx.save();
    ctx.strokeStyle = rgba(glow, 0.35);
    ctx.lineWidth = w * 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dx * 0.78, y0 + dy * 0.78);
    ctx.stroke();
    ctx.restore();
  }
  brush(ctx, [[x0, y0], [x0 + dx * 0.78, y0 + dy * 0.78]], { w0: w * 0.3, w1: w, press: 0 }, rng);
  const gx = x0 + dx * 0.8;
  const gy = y0 + dy * 0.8;
  const gw = l * 0.12;
  brush(ctx, [[gx - nx * gw, gy - ny * gw], [gx + nx * gw, gy + ny * gw]], { w0: w * 1.1, w1: w * 1.1 }, rng);
  brush(ctx, [[gx, gy], [x1, y1]], { w0: w * 1.4, w1: w * 1.2, color: '#4a3a2a' }, rng);
  brush(ctx, [[x1, y1], [x1 + nx * l * 0.06 + dx * 0.05, y1 + ny * l * 0.06 + dy * 0.08]], { w0: w * 0.8, w1: w * 0.3, color: SEAL, dry: 0.4 }, rng);
}

function boltStroke(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, w: number, s: number, rng: Rng, color = '#4b3f72'): void {
  const pts: Pt[] = [[x, y0]];
  const n = 4;
  for (let i = 1; i <= n; i++) pts.push([x + (i % 2 ? 1 : -1) * s * 0.08, y0 + ((y1 - y0) * i) / n]);
  brush(ctx, pts, { w0: w, w1: w * 0.4, color }, rng);
}

/** 陣旗：旗桿與迎風三角旗，旗面以朱砂寫符 */
function flagStroke(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, rng: Rng, cloth = '#e9d8a6', mark = SEAL): void {
  brush(ctx, [[x, y + h], [x + h * 0.02, y]], { w0: h * 0.045, w1: h * 0.035, color: '#4a3a2a' }, rng);
  ctx.save();
  ctx.fillStyle = rgba(cloth, 0.92);
  ctx.beginPath();
  ctx.moveTo(x + h * 0.02, y + h * 0.02);
  ctx.quadraticCurveTo(x + h * 0.3, y - h * 0.04, x + h * 0.55, y + h * 0.08);
  ctx.quadraticCurveTo(x + h * 0.36, y + h * 0.2, x + h * 0.5, y + h * 0.36);
  ctx.quadraticCurveTo(x + h * 0.26, y + h * 0.3, x + h * 0.02, y + h * 0.36);
  ctx.fill();
  ctx.restore();
  brush(ctx, [[x + h * 0.02, y + h * 0.02], [x + h * 0.3, y - h * 0.02], [x + h * 0.55, y + h * 0.08]], { w0: 1.4, w1: 0.8, alpha: 0.7 }, rng);
  brush(ctx, [[x + h * 0.55, y + h * 0.08], [x + h * 0.38, y + h * 0.22], [x + h * 0.5, y + h * 0.36]], { w0: 1.2, w1: 0.8, alpha: 0.7 }, rng);
  brush(ctx, [[x + h * 0.2, y + h * 0.08], [x + h * 0.22, y + h * 0.28]], { w0: 1.6, w1: 0.8, color: mark }, rng);
  brush(ctx, [[x + h * 0.13, y + h * 0.15], [x + h * 0.32, y + h * 0.14]], { w0: 1.4, w1: 0.8, color: mark }, rng);
}

/** 掌天瓶：綠玉小瓶，瓶中一滴造化露 */
function vialStroke(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rng: Rng, dew = true): void {
  wash(ctx, cx, cy + r * 0.3, r * 1.1, '#4f8a6b', 0.55, rng, 5);
  const body: Pt[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.62 + (i / 20) * Math.PI * 1.76;
    body.push([cx + Math.cos(a) * r, cy + r * 0.35 + Math.sin(a) * r * 0.95]);
  }
  brush(ctx, body, { w0: 2, w1: 1.6, dry: 0.2 }, rng);
  brush(ctx, [[cx - r * 0.3, cy - r * 0.5], [cx - r * 0.28, cy - r * 1.0]], { w0: 1.8, w1: 1.6 }, rng);
  brush(ctx, [[cx + r * 0.3, cy - r * 0.5], [cx + r * 0.28, cy - r * 1.0]], { w0: 1.8, w1: 1.6 }, rng);
  brush(ctx, [[cx - r * 0.42, cy - r * 1.05], [cx + r * 0.42, cy - r * 1.05]], { w0: 3, w1: 3, color: '#6b4a2b' }, rng);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.4, cy + r * 0.1, r * 0.12, r * 0.3, 0.3, 0, Math.PI * 2);
  ctx.fill();
  if (dew) {
    ctx.fillStyle = 'rgba(200,232,214,0.95)';
    ctx.beginPath();
    ctx.arc(cx + r * 0.1, cy + r * 0.55, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 養劍葫：雙肚葫蘆，腰繫朱紅繩 */
function gourdStroke(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rng: Rng): void {
  wash(ctx, cx, cy + r * 0.5, r * 1.0, '#b08a3e', 0.5, rng, 4);
  wash(ctx, cx, cy - r * 0.55, r * 0.6, '#b08a3e', 0.45, rng, 3);
  arcStroke(ctx, cx, cy + r * 0.5, r * 0.82, 0, Math.PI * 2, { w0: 2, w1: 1.6, dry: 0.25 }, rng);
  arcStroke(ctx, cx, cy - r * 0.55, r * 0.5, 0, Math.PI * 2, { w0: 2, w1: 1.6, dry: 0.25 }, rng);
  brush(ctx, [[cx, cy - r * 1.05], [cx + r * 0.08, cy - r * 1.4]], { w0: 2.4, w1: 2, color: '#6b4a2b' }, rng);
  brush(ctx, [[cx - r * 0.45, cy - r * 0.08], [cx + r * 0.45, cy - r * 0.08]], { w0: 2.2, w1: 2.2, color: SEAL, alpha: 0.85 }, rng);
  brush(ctx, [[cx + r * 0.3, cy - r * 0.05], [cx + r * 0.5, cy + r * 0.45]], { w0: 1.4, w1: 0.6, color: SEAL, alpha: 0.75, dry: 0.4 }, rng);
}

/** 丹藥：丹丸置於宣紙方箋上 */
function pillStroke(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, rng: Rng): void {
  ctx.save();
  ctx.fillStyle = 'rgba(236,226,206,0.95)';
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.5, cy + r * 0.7);
  ctx.lineTo(cx, cy + r * 0.05);
  ctx.lineTo(cx + r * 1.5, cy + r * 0.7);
  ctx.lineTo(cx, cy + r * 1.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  brush(ctx, [[cx - r * 1.5, cy + r * 0.7], [cx, cy + r * 0.05], [cx + r * 1.5, cy + r * 0.7], [cx, cy + r * 1.35], [cx - r * 1.5, cy + r * 0.7]], { w0: 1.1, w1: 0.8, alpha: 0.6 }, rng);
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#fff6ea');
  g.addColorStop(0.35, color);
  g.addColorStop(1, rgba(INK, 0.85));
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  arcStroke(ctx, cx, cy, r, 0, Math.PI * 2, { w0: 1.2, w1: 1, alpha: 0.6 }, rng);
}

/** 靈草：依種類畫芝、花、草 */
function herbStroke(ctx: CanvasRenderingContext2D, kind: string, s: number, rng: Rng): void {
  const cx = s * 0.5;
  const base = s * 0.85;
  brush(ctx, [[cx, base], [cx - s * 0.02, s * 0.55], [cx + s * 0.04, s * 0.3]], { w0: 2, w1: 1, color: '#2f5a3e' }, rng);
  if (kind === 'jade_marrow') {
    wash(ctx, cx, s * 0.32, s * 0.2, '#dfe6d8', 0.85, rng, 4);
    arcStroke(ctx, cx + s * 0.02, s * 0.36, s * 0.22, Math.PI, Math.PI * 2, { w0: 2.4, w1: 1.4 }, rng, s * 0.12);
    arcStroke(ctx, cx - s * 0.12, s * 0.55, s * 0.12, Math.PI, Math.PI * 2, { w0: 1.8, w1: 1 }, rng, s * 0.07);
  } else if (kind === 'purple_monkey') {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      wash(ctx, cx + s * 0.04 + Math.cos(a) * s * 0.1, s * 0.3 + Math.sin(a) * s * 0.1, s * 0.08, '#7a4a8c', 0.7, rng, 2);
    }
    wash(ctx, cx + s * 0.04, s * 0.3, s * 0.04, '#d9b24a', 0.9, rng, 2);
  } else if (kind === 'yellow_dragon') {
    for (let k = 0; k < 4; k++) {
      const y = s * (0.62 - k * 0.1);
      brush(ctx, [[cx, y], [cx + (k % 2 ? 1 : -1) * s * 0.2, y - s * 0.06]], { w0: 2.4, w1: 0.6, color: '#b08a3e' }, rng);
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI * (1.15 + k * 0.14);
      brush(ctx, [[cx, base], [cx + Math.cos(a) * s * 0.38, base + Math.sin(a) * s * 0.5]], { w0: 2.4, w1: 0.4, color: '#3f7a52' }, rng);
    }
  }
}

/** 本命飛劍圖示（初一、十五、井中月、籠中雀） */
export function drawNatalSwordIcon(ctx: CanvasRenderingContext2D, id: string, size: number): void {
  const s = size;
  const rng = new Rng(`natal-${id}`);
  ctx.clearRect(0, 0, s, s);
  paper(ctx, s, s, rng, '#efe7d6');
  const glow = id === 'longzhongque' ? '#c83c23' : id === 'shiwu' ? '#b08a3e' : '#3c6b8c';
  if (id === 'jingzhongyue') {
    arcStroke(ctx, s * 0.5, s * 0.55, s * 0.3, 0, Math.PI * 2, { w0: 1.2, w1: 1, alpha: 0.45, dry: 0.4 }, rng);
    for (let i = 0; i < 3; i++) swordStroke(ctx, s * (0.78 + i * 0.03), s * (0.12 + i * 0.08), s * (0.25 + i * 0.05), s * (0.72 + i * 0.04), 1.6, rng, glow);
  } else if (id === 'longzhongque') {
    swordStroke(ctx, s * 0.84, s * 0.16, s * 0.24, s * 0.78, 2.2, rng, glow);
    for (let k = 0; k < 5; k++) brush(ctx, [[s * (0.25 + k * 0.12), s * 0.18], [s * (0.22 + k * 0.12), s * 0.86]], { w0: 1, w1: 0.8, alpha: 0.45 }, rng);
    arcStroke(ctx, s * 0.5, s * 0.2, s * 0.32, Math.PI, Math.PI * 2, { w0: 1.4, w1: 1, alpha: 0.6 }, rng, s * 0.12);
  } else if (id === 'shiwu') {
    wash(ctx, s * 0.7, s * 0.28, s * 0.2, '#e9d8a6', 0.7, rng, 4);
    arcStroke(ctx, s * 0.7, s * 0.28, s * 0.16, 0, Math.PI * 2, { w0: 1.4, w1: 1.2, alpha: 0.6 }, rng);
    swordStroke(ctx, s * 0.84, s * 0.16, s * 0.24, s * 0.78, 2.8, rng, glow);
  } else {
    arcStroke(ctx, s * 0.72, s * 0.26, s * 0.14, -1.2, 1.9, { w0: 2, w1: 0.6, alpha: 0.7 }, rng);
    swordStroke(ctx, s * 0.84, s * 0.16, s * 0.24, s * 0.78, 2, rng, glow);
    brush(ctx, [[s * 0.1, s * 0.86], [s * 0.3, s * 0.74]], { w0: 0.4, w1: 2, alpha: 0.4, dry: 0.6 }, rng);
  }
}

/** 掌天瓶圖示 */
export function drawVialIcon(ctx: CanvasRenderingContext2D, size: number, dew = 1): void {
  const rng = new Rng('vial');
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  vialStroke(ctx, size * 0.5, size * 0.52, size * 0.25, rng, dew > 0);
}

/** 養劍葫圖示 */
export function drawGourdIcon(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = new Rng('gourd-icon');
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  gourdStroke(ctx, size * 0.5, size * 0.5, size * 0.24, rng);
}

/** 丹藥圖示（築基丹、黃龍丹、回春丹） */
export function drawPillIcon(ctx: CanvasRenderingContext2D, color: string, size: number, seed = 'pill'): void {
  const rng = new Rng(seed);
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  pillStroke(ctx, size * 0.5, size * 0.46, size * 0.2, color, rng);
}

/** 靈草圖示 */
export function drawHerbIcon(ctx: CanvasRenderingContext2D, kind: string, size: number): void {
  const rng = new Rng(`herb-${kind}`);
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  herbStroke(ctx, kind, size, rng);
}

/** 功法分支朱印圖示 */
export function drawBranchIcon(ctx: CanvasRenderingContext2D, ch: string, color: string, size: number): void {
  const rng = new Rng(`branch-${ch}`);
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  wash(ctx, size * 0.5, size * 0.5, size * 0.3, color, 0.25, rng, 3);
  seal(ctx, ch, size * 0.22, size * 0.22, size * 0.56, color);
}

/** 陣旗圖示 */
export function drawFlagIcon(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = new Rng('flag-icon');
  ctx.clearRect(0, 0, size, size);
  paper(ctx, size, size, rng, '#efe7d6');
  flagStroke(ctx, size * 0.3, size * 0.18, size * 0.68, rng);
}

/** 篆字圖示（文聖儒修的字訣） */
function glyphStroke(ctx: CanvasRenderingContext2D, ch: string, s: number, rng: Rng, color = INK): void {
  wash(ctx, s * 0.5, s * 0.52, s * 0.32, color === SEAL ? '#c83c23' : '#8a8076', 0.2, rng, 4);
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(s * 0.62)}px "KaiTi", "STKaiti", "Kaiti TC", "BiauKai", "DFKai-SB", "Noto Serif TC", serif`;
  ctx.globalAlpha = 0.92;
  ctx.fillText(ch, s * 0.5, s * 0.54);
  ctx.globalAlpha = 0.3;
  ctx.fillText(ch, s * 0.515, s * 0.53);
  ctx.restore();
}

export function drawAbilityIcon(ctx: CanvasRenderingContext2D, id: string, size: number, cooldownFrac = 0): void {
  const s = size;
  const rng = new Rng(id);
  ctx.clearRect(0, 0, s, s);
  paper(ctx, s, s, rng, '#efe7d6');
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, o: BrushOpts): void => arcStroke(ctx, cx, cy, r, a0, a1, o, rng);
  const sword = (x0: number, y0: number, x1: number, y1: number, w = 2, glow?: string): void => swordStroke(ctx, x1, y1, x0, y0, w, rng, glow);
  switch (id) {
    case 'sword_slash':
      arc(s * 0.5, s * 0.6, s * 0.32, Math.PI * 1.1, Math.PI * 1.9, { w0: 4, w1: 1, dry: 0.5 });
      sword(s * 0.3, s * 0.78, s * 0.82, s * 0.18, 1.8);
      break;
    case 'flying_sword':
      wash(ctx, s * 0.3, s * 0.68, s * 0.22, '#9fb8c8', 0.45, rng);
      sword(s * 0.22, s * 0.8, s * 0.86, s * 0.16, 2.2, '#3c6b8c');
      brush(ctx, [[s * 0.08, s * 0.9], [s * 0.3, s * 0.74]], { w0: 0.5, w1: 2, alpha: 0.4, dry: 0.6 }, rng);
      break;
    case 'sword_qi_storm':
      arc(s * 0.5, s * 0.5, s * 0.34, 0.2, Math.PI * 1.7, { w0: 3.4, w1: 0.6, dry: 0.5, color: '#3c6b8c', alpha: 0.6 });
      arc(s * 0.5, s * 0.5, s * 0.24, 2.4, Math.PI * 2.6, { w0: 2.6, w1: 0.5, dry: 0.5 });
      sword(s * 0.24, s * 0.74, s * 0.8, s * 0.26, 1.6);
      break;
    case 'sword_parry':
      arc(s * 0.5, s * 0.5, s * 0.32, Math.PI * 0.8, Math.PI * 2.2, { w0: 3, w1: 1.5 });
      sword(s * 0.5, s * 0.86, s * 0.5, s * 0.14, 2.2);
      break;
    case 'heaven_split':
      wash(ctx, s * 0.5, s * 0.5, s * 0.35, '#c83c23', 0.25, rng);
      brush(ctx, [[s * 0.08, s * 0.9], [s * 0.3, s * 0.55], [s * 0.42, s * 0.72], [s * 0.55, s * 0.5], [s * 0.7, s * 0.9]], { w0: 2.2, w1: 1, alpha: 0.7 }, rng);
      sword(s * 0.3, s * 0.86, s * 0.82, s * 0.08, 3);
      break;
    case 'wall_myriad':
      wash(ctx, s * 0.5, s * 0.82, s * 0.3, '#8a8076', 0.3, rng);
      for (let k = 0; k < 5; k++) brush(ctx, [[s * (0.1 + k * 0.17), s * 0.84], [s * (0.1 + k * 0.17), s * 0.76], [s * (0.18 + k * 0.17), s * 0.76], [s * (0.18 + k * 0.17), s * 0.84]], { w0: 1.4, w1: 1.2, alpha: 0.6 }, rng);
      for (let i = 0; i < 6; i++) {
        const x = s * (0.18 + (i % 3) * 0.28 + (i > 2 ? 0.12 : 0));
        const y = s * (i > 2 ? 0.36 : 0.1);
        sword(x, y, x - s * 0.06, y + s * 0.32, 1.2);
      }
      break;
    case 'bee_swords':
      for (let i = 0; i < 3; i++) {
        const y = s * (0.3 + i * 0.2);
        brush(ctx, [[s * 0.15, y + s * 0.06], [s * 0.85, y - s * 0.06]], { w0: 0.6, w1: 2.2, color: '#2f6b4c' }, rng);
        for (let k = 0; k < 3; k++) brush(ctx, [[s * (0.3 + k * 0.18), y + s * 0.04 - k * s * 0.02], [s * (0.3 + k * 0.18), y - s * 0.0 - k * s * 0.02]], { w0: 1.6, w1: 1.6, color: '#2f6b4c', alpha: 0.6 }, rng);
      }
      break;
    case 'evil_thunder':
      wash(ctx, s * 0.5, s * 0.28, s * 0.32, '#d4a640', 0.4, rng);
      boltStroke(ctx, s * 0.45, s * 0.06, s * 0.9, 3, s, rng, '#8a6a20');
      boltStroke(ctx, s * 0.7, s * 0.14, s * 0.66, 1.8, s, rng, '#4b3f72');
      break;
    case 'five_element_array': {
      arc(s * 0.5, s * 0.52, s * 0.36, 0, Math.PI * 2, { w0: 1.8, w1: 1.6 });
      const cols = ['#b08a3e', '#2f6b4c', '#2a5580', '#c83c23', '#6b4a2b'];
      const pts: Pt[] = [];
      for (let k = 0; k < 6; k++) {
        const a = ((k * 2) % 5) * 1.2566 - Math.PI / 2;
        pts.push([s * 0.5 + Math.cos(a) * s * 0.33, s * 0.52 + Math.sin(a) * s * 0.33]);
      }
      brush(ctx, pts, { w0: 1.4, w1: 1.2, alpha: 0.8 }, rng);
      cols.forEach((c, k) => {
        const a = k * 1.2566 - Math.PI / 2;
        wash(ctx, s * 0.5 + Math.cos(a) * s * 0.33, s * 0.52 + Math.sin(a) * s * 0.33, s * 0.07, c, 0.9, rng, 2);
      });
      break;
    }
    case 'bee_cloud_array':
      arc(s * 0.5, s * 0.5, s * 0.34, 0, Math.PI * 2, { w0: 1.2, w1: 1, alpha: 0.5, dry: 0.4 });
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const x = s * 0.5 + Math.cos(a) * s * 0.3;
        const y = s * 0.5 + Math.sin(a) * s * 0.3;
        brush(ctx, [[x - Math.sin(a) * s * 0.1, y + Math.cos(a) * s * 0.1], [x + Math.sin(a) * s * 0.06, y - Math.cos(a) * s * 0.06]], { w0: 0.6, w1: 2.2, color: '#2f6b4c' }, rng);
      }
      seal(ctx, '蜂', s * 0.38, s * 0.38, s * 0.24, '#2f6b4c');
      break;
    case 'flag_seal':
      for (let r = 0.14; r < 0.42; r += 0.12) arc(s * 0.5, s * 0.6, s * r, 0, Math.PI * 2, { w0: 1.2, w1: 1.2, dry: 0.3, alpha: 0.5 });
      flagStroke(ctx, s * 0.3, s * 0.12, s * 0.64, rng);
      break;
    case 'golden_ward':
    case 'scroll_ward':
      wash(ctx, s * 0.5, s * 0.5, s * 0.38, '#d4a640', 0.4, rng);
      if (id === 'golden_ward') {
        ctx.save();
        ctx.fillStyle = '#e9cf7a';
        ctx.translate(s * 0.5, s * 0.5);
        ctx.rotate(-0.15);
        ctx.fillRect(-s * 0.15, -s * 0.3, s * 0.3, s * 0.6);
        ctx.restore();
        brush(ctx, [[s * 0.52, s * 0.25], [s * 0.48, s * 0.48], [s * 0.55, s * 0.72]], { w0: 2.2, w1: 1, color: SEAL }, rng);
      } else {
        for (let k = 0; k < 3; k++) brush(ctx, [[s * 0.2, s * (0.75 - k * 0.15)], [s * 0.8, s * (0.72 - k * 0.15)]], { w0: 4, w1: 3.4, color: '#8a6a40', alpha: 0.7 }, rng);
      }
      arc(s * 0.5, s * 0.5, s * 0.4, Math.PI * 0.9, Math.PI * 2.1, { w0: 2.4, w1: 1 });
      break;
    case 'ink_dot':
      wash(ctx, s * 0.6, s * 0.6, s * 0.16, INK, 0.9, rng, 4);
      brush(ctx, [[s * 0.18, s * 0.2], [s * 0.4, s * 0.36], [s * 0.5, s * 0.5]], { w0: 1, w1: 3.4 }, rng);
      break;
    case 'glyph_ding':
      glyphStroke(ctx, '定', s, rng);
      break;
    case 'glyph_zhen':
      arc(s * 0.5, s * 0.54, s * 0.4, 0, Math.PI * 2, { w0: 1.2, w1: 1, alpha: 0.45 });
      glyphStroke(ctx, '鎮', s, rng);
      break;
    case 'glyph_zhu':
      glyphStroke(ctx, '誅', s, rng, SEAL);
      break;
    case 'righteous_song':
      wash(ctx, s * 0.5, s * 0.5, s * 0.4, '#d4a640', 0.35, rng);
      glyphStroke(ctx, '浩', s, rng);
      break;
    case 'palm_wave':
      wash(ctx, s * 0.5, s * 0.5, s * 0.3, '#b08a3e', 0.35, rng);
      arc(s * 0.35, s * 0.5, s * 0.3, -1, 1, { w0: 4, w1: 1.5, dry: 0.3 });
      arc(s * 0.2, s * 0.5, s * 0.3, -0.8, 0.8, { w0: 2, w1: 1, alpha: 0.5 });
      break;
    case 'sleeve_universe':
      wash(ctx, s * 0.5, s * 0.5, s * 0.25, '#2f6f78', 0.35, rng);
      brush(ctx, [[s * 0.15, s * 0.3], [s * 0.4, s * 0.25], [s * 0.7, s * 0.45], [s * 0.85, s * 0.8]], { w0: 5, w1: 1.4, dry: 0.4, alpha: 0.7 }, rng);
      arc(s * 0.5, s * 0.55, s * 0.18, 0.5, Math.PI * 2.2, { w0: 1.8, w1: 0.6 });
      break;
    case 'magnetic_mountain':
      wash(ctx, s * 0.5, s * 0.6, s * 0.34, '#5f6a72', 0.45, rng);
      brush(ctx, [[s * 0.1, s * 0.82], [s * 0.38, s * 0.22], [s * 0.55, s * 0.5], [s * 0.68, s * 0.34], [s * 0.9, s * 0.82]], { w0: 3, w1: 1.4 }, rng);
      for (let k = 0; k < 3; k++) arc(s * 0.5, s * 0.15, s * (0.08 + k * 0.06), 0.3, Math.PI - 0.3, { w0: 1, w1: 0.6, alpha: 0.5, color: '#2a5580' });
      break;
    case 'myriad_swords':
      for (let i = 0; i < 9; i++) {
        const x = s * (0.12 + (i % 3) * 0.3 + rng.next() * 0.08);
        const y = s * (0.1 + Math.floor(i / 3) * 0.25);
        sword(x, y + s * 0.22, x + s * 0.12, y, 1.1);
      }
      break;
    case 'nine_tribulation':
      wash(ctx, s * 0.5, s * 0.25, s * 0.3, '#4b3f72', 0.35, rng);
      boltStroke(ctx, s * 0.3, s * 0.05, s * 0.9, 2.6, s, rng);
      boltStroke(ctx, s * 0.55, s * 0.1, s * 0.85, 2.2, s, rng);
      boltStroke(ctx, s * 0.78, s * 0.05, s * 0.7, 1.8, s, rng);
      break;
    case 'immortal_body':
      wash(ctx, s * 0.5, s * 0.55, s * 0.36, '#d4a640', 0.4, rng);
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.1 + i * 0.2);
        brush(ctx, [[s * 0.5, s * 0.75], [s * 0.5 + Math.cos(a) * s * 0.3, s * 0.75 + Math.sin(a) * s * 0.4]], { w0: 2.6, w1: 0.8 }, rng);
      }
      break;
    default:
      arc(s * 0.5, s * 0.5, s * 0.3, 0, Math.PI * 2, { w0: 2, w1: 2 });
  }
  if (cooldownFrac > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(29,26,23,0.55)';
    ctx.beginPath();
    ctx.moveTo(s / 2, s / 2);
    ctx.arc(s / 2, s / 2, s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cooldownFrac);
    ctx.fill();
    ctx.restore();
  }
}

// ───────────────────────── 流派水墨立繪 ─────────────────────────

export const CLASS_SEAL_CHAR: Record<ClassId, string> = { sword: '劍', talisman: '符', scholar: '儒', ascendant: '仙' };
const CLASS_GLOW: Record<ClassId, string> = { sword: '#3c6b8c', talisman: '#4f8a6b', scholar: '#8a8076', ascendant: '#b08a3e' };

/** 填色的袍身輪廓 */
function robeShape(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string, rng: Rng, w = 2.6): void {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  brush(ctx, [...pts, pts[0]], { w0: w, w1: w * 0.6, dry: 0.3 }, rng);
}

function headAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rng: Rng, hat: 'bun' | 'scholar' = 'bun'): void {
  ctx.save();
  ctx.fillStyle = '#f6efe2';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  arcStroke(ctx, x, y, r, 0, Math.PI * 2, { w0: 1.6, w1: 1.2 }, rng, r * 1.15);
  // 髮
  wash(ctx, x, y - r * 0.7, r * 0.8, INK, 0.85, rng, 3);
  if (hat === 'scholar') {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.fillRect(x - r * 0.55, y - r * 2.0, r * 1.1, r * 0.8);
    ctx.restore();
    brush(ctx, [[x - r * 0.9, y - r * 1.2], [x + r * 0.9, y - r * 1.2]], { w0: 2, w1: 2 }, rng);
    brush(ctx, [[x, y + r * 0.9], [x - r * 0.1, y + r * 2.0]], { w0: 2.4, w1: 0.4, dry: 0.3 }, rng);
  } else {
    wash(ctx, x, y - r * 1.4, r * 0.4, INK, 0.95, rng, 2);
    brush(ctx, [[x - r * 0.2, y - r * 1.5], [x - r * 1.6, y - r * 0.6], [x - r * 2.1, y + r * 0.6]], { w0: 2.6, w1: 0.4, dry: 0.5 }, rng);
  }
}

/** 依設計稿姿態重繪的四大流派水墨立繪（掛軸內頁）。 */
export function drawClassPortrait(ctx: CanvasRenderingContext2D, cls: ClassId, w: number, h: number): void {
  const rng = new Rng(`portrait-v2-${cls}`);
  paper(ctx, w, h, rng);
  // 背景淡山與雲氣
  ctx.save();
  ctx.fillStyle = rgba('#5f7a72', 0.12);
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.78);
  let x = 0;
  while (x < w) {
    const nx = x + w * (0.16 + rng.next() * 0.18);
    ctx.quadraticCurveTo((x + nx) / 2, h * (0.62 + rng.next() * 0.1), nx, h * (0.76 + rng.next() * 0.05));
    x = nx;
  }
  ctx.lineTo(w, h);
  ctx.fill();
  ctx.restore();
  const glow = CLASS_GLOW[cls];
  const cx = w * 0.5;
  const fh = h * 0.72;
  const top = h * 0.16;
  const fy = top + fh;
  const u = fh / 10;
  wash(ctx, cx, top + fh * 0.5, w * 0.32, glow, 0.16, rng, 6);
  const robeCol = cls === 'talisman' ? 'rgba(214,230,218,0.9)' : cls === 'scholar' ? 'rgba(240,236,226,0.92)' : 'rgba(246,243,236,0.92)';

  if (cls === 'ascendant') {
    // 十四境散仙：盤膝而坐、腦後仙光、雲氣繚繞
    arcStroke(ctx, cx, top + u * 2.2, u * 2.4, 0, Math.PI * 2, { w0: 1.6, w1: 1.2, alpha: 0.4, dry: 0.4 }, rng);
    wash(ctx, cx, top + u * 2.2, u * 2.2, '#e9d8a6', 0.35, rng, 4);
    robeShape(ctx, [[cx - u * 1.1, top + u * 3.2], [cx - u * 2.2, top + u * 6.6], [cx - u * 4.4, top + u * 8.4], [cx + u * 4.4, top + u * 8.4], [cx + u * 2.2, top + u * 6.6], [cx + u * 1.1, top + u * 3.2]], robeCol, rng);
    brush(ctx, [[cx - u * 3.6, top + u * 7.6], [cx, top + u * 7.0], [cx + u * 3.6, top + u * 7.6]], { w0: 2, w1: 1.2, alpha: 0.7 }, rng);
    brush(ctx, [[cx - u * 1.6, top + u * 4.4], [cx - u * 0.4, top + u * 6.2], [cx + u * 0.4, top + u * 6.2], [cx + u * 1.6, top + u * 4.4]], { w0: 1.8, w1: 1, alpha: 0.7 }, rng);
    wash(ctx, cx, top + u * 6.2, u * 0.4, '#f6efe2', 0.9, rng, 2);
    headAt(ctx, cx, top + u * 2.2, u * 0.75, rng);
    for (let i = 0; i < 3; i++) brush(ctx, [[w * (0.1 + i * 0.3), top + u * (8.6 - i * 0.3)], [w * (0.3 + i * 0.3), top + u * (8.2 - i * 0.2)], [w * (0.45 + i * 0.25), top + u * 8.6]], { w0: 1.6, w1: 0.4, alpha: 0.35, dry: 0.5 }, rng);
  } else {
    // 立姿：上身、袍擺、飄袖
    const lean = cls === 'sword' ? u * 0.4 : 0;
    robeShape(ctx, [[cx - u * 0.9 + lean, top + u * 2.6], [cx - u * 1.5, top + u * 5.2], [cx - u * 2.4, fy], [cx + u * 2.2, fy], [cx + u * 1.5, top + u * 5.2], [cx + u * 0.9 + lean, top + u * 2.6]], robeCol, rng);
    brush(ctx, [[cx - u * 0.1 + lean, top + u * 2.8], [cx + u * 0.4, top + u * 4.4]], { w0: 1.6, w1: 1, alpha: 0.7 }, rng);
    brush(ctx, [[cx + u * 0.5 + lean, top + u * 2.8], [cx - u * 0.3, top + u * 4.4]], { w0: 1.6, w1: 1, alpha: 0.7 }, rng);
    brush(ctx, [[cx - u * 1.3, top + u * 4.6], [cx + u * 1.3, top + u * 4.6]], { w0: 3.4, w1: 3.4, color: INK, alpha: 0.85 }, rng);
    brush(ctx, [[cx - u * 0.6, fy - u * 2], [cx - u * 0.9, fy]], { w0: 1.4, w1: 0.8, alpha: 0.5 }, rng);
    brush(ctx, [[cx + u * 0.5, fy - u * 2.4], [cx + u * 0.8, fy]], { w0: 1.4, w1: 0.8, alpha: 0.5 }, rng);
    headAt(ctx, cx + lean, top + u * 1.7, u * 0.7, rng, cls === 'scholar' ? 'scholar' : 'bun');
    // 袖
    brush(ctx, [[cx - u * 0.9, top + u * 2.9], [cx - u * 2.2, top + u * 4.2], [cx - u * 2.6, top + u * 5.6]], { w0: 3, w1: 1, dry: 0.4 }, rng);
    brush(ctx, [[cx + u * 0.9, top + u * 2.9], [cx + u * 2.0, top + u * 3.8], [cx + u * 2.6, top + u * 4.0]], { w0: 3, w1: 1, dry: 0.4 }, rng);

    if (cls === 'sword') {
      // 本命劍修：背負長劍、腰懸養劍葫、四柄本命飛劍環身
      swordStroke(ctx, cx + u * 2.4, top + u * 0.2, cx - u * 1.0, top + u * 3.4, 1.6, rng);
      gourdStroke(ctx, cx + u * 1.7, top + u * 3.4, u * 0.5, rng);
      swordStroke(ctx, cx - u * 2.6, top + u * 5.8, cx - u * 4.2, top + u * 8.6, 2, rng, glow);
      const flyers: [number, number, number][] = [[-3.9, 2.4, -0.4], [3.6, 2.4, 0.4], [3.9, 5.2, 0.2], [-4.1, 5.0, -0.2]];
      flyers.forEach(([fx, fy2, tilt]) => {
        const x0 = cx + fx * u;
        const y0 = top + fy2 * u;
        swordStroke(ctx, x0 + tilt * u, y0 - u * 1.1, x0 - tilt * u, y0 + u * 1.1, 1.2, rng, glow);
      });
      brush(ctx, [[cx - u * 4.6, top + u * 6.8], [cx - u * 2.2, top + u * 6.0], [cx + u * 1.6, top + u * 7.2], [cx + u * 4.4, top + u * 6.4]], { w0: 1.4, w1: 0.4, alpha: 0.4, color: '#3c6b8c', dry: 0.5 }, rng);
    } else if (cls === 'talisman') {
      // 符陣雙修：左手陣旗、右手掌天瓶、身旁黃符
      flagStroke(ctx, cx - u * 3.2, top + u * 0.6, u * 7.4, rng, '#e9d8a6', INK);
      vialStroke(ctx, cx + u * 3.0, top + u * 3.9, u * 0.75, rng);
      for (let i = 0; i < 2; i++) {
        const tx = cx + u * (2.6 + i * 1.3);
        const ty = top + u * (0.8 + i * 0.6);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(0.2 + i * 0.3);
        ctx.fillStyle = 'rgba(233,207,122,0.9)';
        ctx.fillRect(-u * 0.35, -u * 0.7, u * 0.7, u * 1.4);
        ctx.restore();
        brush(ctx, [[tx, ty - u * 0.5], [tx + 1, ty + u * 0.5]], { w0: 1.4, w1: 0.8, color: SEAL }, rng);
      }
      for (let i = 0; i < 3; i++) brush(ctx, [[cx + u * 3.0, top + u * (2.8 - i * 0.7)], [cx + u * (3.3 + (i % 2) * 0.4), top + u * (2.4 - i * 0.7)]], { w0: 1, w1: 0.4, alpha: 0.4, color: '#4f8a6b', dry: 0.5 }, rng);
    } else {
      // 文聖儒修：手展書卷、長鬚、身後墨字
      ctx.save();
      ctx.fillStyle = 'rgba(244,239,228,0.98)';
      ctx.translate(cx + u * 1.9, top + u * 4.6);
      ctx.rotate(-0.25);
      ctx.fillRect(-u * 1.6, -u * 0.9, u * 3.2, u * 1.8);
      ctx.restore();
      brush(ctx, [[cx + u * 0.3, top + u * 5.2], [cx + u * 3.4, top + u * 4.2]], { w0: 3, w1: 3, color: '#6b4a2b' }, rng);
      brush(ctx, [[cx + u * 0.4, top + u * 3.6], [cx + u * 3.3, top + u * 2.9]], { w0: 2.4, w1: 2.4, color: '#6b4a2b' }, rng);
      for (let k = 0; k < 4; k++) brush(ctx, [[cx + u * (0.9 + k * 0.6), top + u * (3.6 - k * 0.12)], [cx + u * (1.0 + k * 0.6), top + u * (4.8 - k * 0.12)]], { w0: 1.2, w1: 0.6, alpha: 0.6 }, rng);
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = INK;
      ctx.font = `700 ${Math.round(u * 1.6)}px "KaiTi", "STKaiti", "Kaiti TC", "BiauKai", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.fillText('正', cx - u * 3.4, top + u * 2.2);
      ctx.fillText('氣', cx - u * 3.4, top + u * 4.0);
      ctx.restore();
      for (let i = 0; i < 3; i++) brush(ctx, [[cx - u * (2.6 - i * 0.4), top + u * 1.0], [cx - u * (2.2 - i * 0.4), top - u * 0.2]], { w0: 1, w1: 0.3, alpha: 0.3, dry: 0.6 }, rng);
    }
  }
}

/** 標題畫面的水墨長卷：遠山、雲海、蜿蜒的劍氣長城、左上松枝。
 *  （右上角留給「返回作品集」按鈕，不再落印。） */
export function drawLandscape(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 7): void {
  const rng = new Rng(seed);
  paper(ctx, w, h, rng);
  // 遠山（越遠越淡）
  for (let layer = 0; layer < 3; layer++) {
    const baseY = h * (0.6 + layer * 0.1);
    const alpha = 0.08 + layer * 0.1;
    ctx.save();
    ctx.fillStyle = rgba(layer < 2 ? '#4a5d58' : '#3a4642', alpha);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, baseY);
    let x = 0;
    while (x < w) {
      const peakH = (0.05 + rng.next() * 0.12) * h;
      const nx = x + w * (0.06 + rng.next() * 0.1);
      ctx.bezierCurveTo(x + (nx - x) * 0.3, baseY - peakH, x + (nx - x) * 0.6, baseY - peakH * (0.8 + rng.next() * 0.3), nx, baseY - rng.next() * h * 0.03);
      x = nx;
    }
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 8; i++) wash(ctx, rng.next() * w, baseY + h * 0.02, w * 0.12, '#f8f4ea', 0.7, rng, 3);
  }
  // 劍氣長城：沿兩側山脊蜿蜒，中央留白給卷軸選單
  const wallY = (t: number): number => h * (0.66 - 0.1 * Math.sin(t * Math.PI * 1.2) + 0.04 * Math.sin(t * 9));
  const drawWall = (x0: number, x1: number): void => {
    const pts: Pt[] = [];
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      pts.push([x, wallY(x / w)]);
    }
    const th = h * 0.022;
    ctx.save();
    ctx.fillStyle = 'rgba(214,204,186,0.95)';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] + th);
    ctx.fill();
    ctx.restore();
    brush(ctx, pts, { w0: 1.8, w1: 1.4, alpha: 0.8, dry: 0.2 }, rng);
    brush(ctx, pts.map(([x, y]) => [x, y + th] as Pt), { w0: 1.2, w1: 1, alpha: 0.5, dry: 0.4 }, rng);
    // 垛口
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      ctx.save();
      ctx.fillStyle = rgba(INK, 0.6);
      ctx.fillRect(x - th * 0.25, y - th * 0.55, th * 0.45, th * 0.55);
      ctx.restore();
    }
    // 敵樓
    for (const t of [0.15, 0.85]) {
      const tx = x0 + (x1 - x0) * t;
      const ty = wallY(tx / w);
      ctx.save();
      ctx.fillStyle = 'rgba(214,204,186,0.98)';
      ctx.fillRect(tx - th * 1.4, ty - th * 2.6, th * 2.8, th * 2.8);
      ctx.restore();
      brush(ctx, [[tx - th * 1.4, ty + th * 0.2], [tx - th * 1.4, ty - th * 2.6], [tx + th * 1.4, ty - th * 2.6], [tx + th * 1.4, ty + th * 0.2]], { w0: 1.6, w1: 1.2, alpha: 0.8 }, rng);
      ctx.save();
      ctx.fillStyle = rgba(INK, 0.75);
      ctx.fillRect(tx - th * 0.3, ty - th * 1.4, th * 0.6, th * 0.9);
      ctx.restore();
      // 牆上朱紅劍意符
      ctx.save();
      ctx.fillStyle = rgba(SEAL, 0.8);
      ctx.fillRect(tx - th * 1.0, ty - th * 2.1, th * 0.18, th * 0.6);
      ctx.restore();
    }
  };
  drawWall(w * 0.02, w * 0.36);
  drawWall(w * 0.64, w * 0.99);
  // 前景山石與青綠點染
  for (const [px, flip] of [[0.12, 1], [0.86, -1]] as const) {
    ctx.save();
    ctx.fillStyle = rgba('#3f5a50', 0.35);
    ctx.beginPath();
    ctx.moveTo(w * (px - 0.16), h);
    ctx.quadraticCurveTo(w * (px - 0.04 * flip), h * 0.7, w * (px + 0.1 * flip), h * 0.78);
    ctx.quadraticCurveTo(w * (px + 0.18 * flip), h * 0.84, w * (px + 0.22 * flip), h);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 6; i++) wash(ctx, w * (px + (rng.next() - 0.5) * 0.2), h * (0.78 + rng.next() * 0.15), w * 0.03, '#4f8a6b', 0.3, rng, 3);
  }
  for (let i = 0; i < 10; i++) wash(ctx, rng.next() * w, h * (0.85 + rng.next() * 0.12), w * 0.1, '#fbf8f0', 0.6, rng, 3);
  // 左上松枝
  const bx = -w * 0.01;
  const by = h * 0.04;
  brush(ctx, [[bx, by], [bx + w * 0.08, by + h * 0.08], [bx + w * 0.16, by + h * 0.12], [bx + w * 0.27, by + h * 0.24]], { w0: Math.max(6, w * 0.008), w1: 2, dry: 0.5 }, rng);
  brush(ctx, [[bx + w * 0.1, by + h * 0.09], [bx + w * 0.14, by + h * 0.22], [bx + w * 0.12, by + h * 0.32]], { w0: 4, w1: 1.4, dry: 0.5 }, rng);
  const clusters: Pt[] = [[0.05, 0.08], [0.12, 0.05], [0.17, 0.15], [0.23, 0.22], [0.11, 0.26], [0.27, 0.3]];
  for (const [cxr, cyr] of clusters) {
    const px = bx + w * cxr;
    const py = by + h * cyr;
    wash(ctx, px, py + 8, Math.max(22, w * 0.025), '#2f5a4a', 0.3, rng, 4);
    for (let k = 0; k < 13; k++) {
      const a = Math.PI * (k / 12) * 2;
      const r = Math.max(18, w * 0.022);
      brush(ctx, [[px, py], [px + Math.cos(a) * r, py + Math.sin(a) * r * 0.55]], { w0: 1.4, w1: 0.4, alpha: 0.75 }, rng);
    }
  }
}

/** 把繪圖函式轉成 dataURL（讓 <img> 也能用，例如 favicon）。 */
export function renderToDataUrl(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  draw(ctx);
  return c.toDataURL();
}

export { TIER_CHAR };
export type { TierId };
