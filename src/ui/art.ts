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

// ───────────────────────── 兼工帶寫水墨向量引擎（立繪與精繪圖示） ─────────────────────────

interface InkMat {
  base: string;
  deep: string;
  hi?: string;
}

const SKIN_MAT: InkMat = { base: '#f5e7d2', deep: '#d6b896', hi: '#fbf2e4' };
const HAIR_MAT: InkMat = { base: '#2c2724', deep: '#161311', hi: '#4a433e' };
const ROBE_IVORY: InkMat = { base: '#efe9dc', deep: '#b8ae9a', hi: '#faf7f0' };
const ROBE_SLATE: InkMat = { base: '#d9dfe2', deep: '#8a98a4', hi: '#f1f4f5' };
const ROBE_JADE: InkMat = { base: '#d5e4d8', deep: '#82a38d', hi: '#edf4ee' };
const ROBE_GOLD: InkMat = { base: '#f5efe0', deep: '#c8b489', hi: '#fffcf4' };
const DARK_CLOTH: InkMat = { base: '#3d3936', deep: '#1f1c1a', hi: '#5a5550' };
const SASH_BLUE: InkMat = { base: '#456880', deep: '#243c4d', hi: '#6a8ea6' };
const SASH_JADE: InkMat = { base: '#4a7a60', deep: '#274736', hi: '#6fa084' };
const GOURD_MAT: InkMat = { base: '#c9974c', deep: '#7a5220', hi: '#e6be78' };
const WOOD_MAT: InkMat = { base: '#8c6239', deep: '#4d3219', hi: '#b58454' };
const STEEL_MAT: InkMat = { base: '#cfd8df', deep: '#6a7d8c', hi: '#f2f7fa' };
const VIAL_MAT: InkMat = { base: '#5aa07d', deep: '#275940', hi: '#a8e2c4' };
const SCROLL_MAT: InkMat = { base: '#f5edd9', deep: '#c9b894', hi: '#fffaf0' };
const TALISMAN_MAT: InkMat = { base: '#edd07b', deep: '#b58c34', hi: '#faeaad' };

function sampleCatmull(pts: Pt[], closed: boolean, step = 1.8): Pt[] {
  const n = pts.length;
  if (n < 2) return pts;
  const out: Pt[] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const kMax = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < kMax; k++) {
      const t = k / kMax;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

function makeNoise1D(rng: Rng): (t: number) => number {
  const tab = Array.from({ length: 48 }, () => rng.next() * 2 - 1);
  return (t: number): number => {
    const i = Math.floor(t);
    const f = t - i;
    const s = f * f * (3 - 2 * f);
    const a = tab[((i % 48) + 48) % 48];
    const b = tab[(((i + 1) % 48) + 48) % 48];
    return a + (b - a) * s;
  };
}

/** 兼工帶寫毛筆勾線：自然微顫＋筆壓粗細變化＋俐落收鋒。 */
function inkPen(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  width: number,
  rng: Rng,
  opts: { color?: string; alpha?: number; closed?: boolean; wob?: number; smooth?: boolean; taper?: boolean } = {},
): void {
  const closed = opts.closed ?? false;
  const raw = opts.smooth === false ? pts : sampleCatmull(pts, closed, 1.8);
  if (raw.length < 2) return;
  const color = opts.color ?? INK;
  const alpha = opts.alpha ?? 0.94;
  const wob = opts.wob ?? 0.42;
  const taper = opts.taper ?? !closed;
  const bend = makeNoise1D(rng);
  const press = makeNoise1D(rng);
  const n = raw.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = raw[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = raw[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    const off = wob * bend(i * 0.12);
    out.push([raw[i][0] - (ty / l) * off, raw[i][1] + (tx / l) * off]);
  }
  if (closed) out.push(out[0], out[1]);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const seg = 3;
  for (let i = 0; i < out.length - 1; i += seg) {
    const frac = i / Math.max(1, out.length - 1);
    const tip = taper ? Math.sin(Math.min(1, Math.max(0.06, frac)) * Math.PI) * 0.55 + 0.45 : 1;
    ctx.globalAlpha = alpha * (0.86 + 0.14 * press(i * 0.07 + 4));
    ctx.lineWidth = Math.max(0.45, width * tip * (0.78 + 0.36 * (press(i * 0.06) * 0.5 + 0.5)));
    ctx.beginPath();
    ctx.moveTo(out[i][0], out[i][1]);
    const end = Math.min(out.length - 1, i + seg);
    for (let j = i + 1; j <= end; j++) ctx.lineTo(out[j][0], out[j][1]);
    ctx.stroke();
  }
  ctx.restore();
}

/** 方向性皴筆排線陰影：沿統一斜角在背光面疊加細筆觸，賦予立體感與紙面肌理。 */
function hatchBox(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  amount: number,
  rng: Rng,
  gap = 3.2,
  angle = -1.06,
): void {
  if (amount <= 0.02) return;
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const R = Math.hypot(x1 - x0, y1 - y0) * 0.55 + gap;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;
  const lx = 0.65;
  const ly = 0.72;
  const ext = ((x1 - x0) * lx + (y1 - y0) * ly) * 0.5 || 1;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const step = gap * 2.2;
  for (let s = -R; s <= R; s += gap) {
    const o = s + (rng.next() - 0.5) * gap * 0.5;
    const bx = cx + nx * o;
    const by = cy + ny * o;
    ctx.globalAlpha = 0.22 + rng.next() * 0.24;
    ctx.lineWidth = 0.7 + rng.next() * 0.55;
    ctx.beginPath();
    let drawing = false;
    for (let t = -R; t < R; t += step) {
      const t2 = t + step * (0.75 + rng.next() * 0.4);
      const mx = bx + dx * ((t + t2) * 0.5);
      const my = by + dy * ((t + t2) * 0.5);
      const side = ((mx - cx) * lx + (my - cy) * ly) / ext;
      const keep = Math.max(0, Math.min(1, (side + 0.25) / 0.85)) * amount;
      if (keep > rng.next()) {
        if (!drawing) ctx.moveTo(bx + dx * t, by + dy * t);
        ctx.lineTo(bx + dx * t2, by + dy * t2);
        drawing = true;
      } else {
        drawing = false;
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 封閉水墨形體：淡彩漸層底＋背光皴筆排線＋自然筆壓勾線。 */
function inkShape(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  mat: InkMat,
  rng: Rng,
  opts: { pen?: number; shade?: number; smooth?: boolean; inkColor?: string; alpha?: number; hatchGap?: number } = {},
): void {
  const sampled = opts.smooth === false ? pts : sampleCatmull(pts, true, 1.8);
  if (sampled.length < 3) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of sampled) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  const path = new Path2D();
  path.moveTo(sampled[0][0], sampled[0][1]);
  for (let i = 1; i < sampled.length; i++) path.lineTo(sampled[i][0], sampled[i][1]);
  path.closePath();

  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 0.97;
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, mat.hi ?? mat.base);
  g.addColorStop(0.58, mat.base);
  g.addColorStop(1, mat.deep);
  ctx.fillStyle = g;
  ctx.fill(path);
  ctx.clip(path);
  hatchBox(ctx, x0, y0, x1, y1, mat.deep, opts.shade ?? 0.55, rng, opts.hatchGap ?? 3.1);
  ctx.restore();

  const pen = opts.pen ?? 1.5;
  if (pen > 0) {
    inkPen(ctx, sampled, pen, rng, { closed: true, smooth: false, color: opts.inkColor ?? INK, wob: 0.38 });
  }
}

/** 精繪長劍（立繪與圖示共用）：雙刃脊線、高光刃面、護手、纏柄與朱紅劍穗。 */
function drawDetailedSword(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  pommelX: number,
  pommelY: number,
  halfW: number,
  rng: Rng,
  glow?: string,
  tassel = true,
): void {
  const dx = pommelX - tipX;
  const dy = pommelY - tipY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const guardT = 0.78;
  const gx = tipX + dx * guardT;
  const gy = tipY + dy * guardT;
  const shX = tipX + dx * 0.1;
  const shY = tipY + dy * 0.1;

  if (glow) {
    ctx.save();
    ctx.strokeStyle = rgba(glow, 0.28);
    ctx.lineWidth = halfW * 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.restore();
  }

  // 劍身雙刃
  const bladePts: Pt[] = [
    [tipX, tipY],
    [shX + nx * halfW * 0.78, shY + ny * halfW * 0.78],
    [gx + nx * halfW, gy + ny * halfW],
    [gx - nx * halfW, gy - ny * halfW],
    [shX - nx * halfW * 0.78, shY - ny * halfW * 0.78],
  ];
  inkShape(ctx, bladePts, STEEL_MAT, rng, { pen: Math.max(0.95, halfW * 0.34), shade: 0.4, smooth: false, hatchGap: 4 });
  // 劍脊中線與高光
  inkPen(ctx, [[tipX + dx * 0.08, tipY + dy * 0.08], [gx, gy]], Math.max(0.65, halfW * 0.18), rng, { color: '#4d5d6b', alpha: 0.7, wob: 0.15, smooth: false, taper: false });
  inkPen(
    ctx,
    [[shX - nx * halfW * 0.42, shY - ny * halfW * 0.42], [gx - nx * halfW * 0.45, gy - ny * halfW * 0.45]],
    Math.max(0.7, halfW * 0.22),
    rng,
    { color: '#ffffff', alpha: 0.75, wob: 0.1, smooth: false, taper: false },
  );

  // 護手劍格
  const gw = halfW * 2.5;
  const gh = Math.max(1.8, halfW * 0.6);
  const guardPts: Pt[] = [
    [gx - nx * gw - ux * gh, gy - ny * gw - uy * gh],
    [gx + nx * gw - ux * gh, gy + ny * gw - uy * gh],
    [gx + nx * gw * 0.85 + ux * gh, gy + ny * gw * 0.85 + uy * gh],
    [gx - nx * gw * 0.85 + ux * gh, gy - ny * gw * 0.85 + uy * gh],
  ];
  inkShape(ctx, guardPts, GOURD_MAT, rng, { pen: Math.max(0.9, halfW * 0.3), shade: 0.5, smooth: false });

  // 劍柄與首
  const hw = halfW * 0.65;
  const hiltPts: Pt[] = [
    [gx + nx * hw, gy + ny * hw],
    [pommelX + nx * hw * 0.85, pommelY + ny * hw * 0.85],
    [pommelX - nx * hw * 0.85, pommelY - ny * hw * 0.85],
    [gx - nx * hw, gy - ny * hw],
  ];
  inkShape(ctx, hiltPts, DARK_CLOTH, rng, { pen: Math.max(0.85, halfW * 0.28), shade: 0.45, smooth: false });
  if (tassel) {
    inkPen(
      ctx,
      [
        [pommelX, pommelY],
        [pommelX + ux * len * 0.08 + nx * len * 0.04, pommelY + uy * len * 0.08 + ny * len * 0.04],
        [pommelX + ux * len * 0.14 - nx * len * 0.02, pommelY + uy * len * 0.14 - ny * len * 0.02],
      ],
      Math.max(1.0, halfW * 0.45),
      rng,
      { color: SEAL, alpha: 0.88, wob: 0.3 },
    );
  }
}

export function drawAbilityIcon(ctx: CanvasRenderingContext2D, id: string, size: number, cooldownFrac = 0): void {
  const s = size;
  const rng = new Rng(`icon-v3-${id}`);
  ctx.clearRect(0, 0, s, s);
  paper(ctx, s, s, rng, '#f3ecdc');
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, o: BrushOpts): void => arcStroke(ctx, cx, cy, r, a0, a1, o, rng);
  switch (id) {
    case 'sword_slash':
      wash(ctx, s * 0.52, s * 0.5, s * 0.34, '#3c6b8c', 0.22, rng, 4);
      inkPen(ctx, [[s * 0.16, s * 0.52], [s * 0.34, s * 0.2], [s * 0.68, s * 0.18], [s * 0.86, s * 0.42]], s * 0.085, rng, { color: '#2b4f6b', alpha: 0.85 });
      inkPen(ctx, [[s * 0.2, s * 0.48], [s * 0.4, s * 0.24], [s * 0.72, s * 0.24]], s * 0.035, rng, { color: '#ffffff', alpha: 0.7 });
      drawDetailedSword(ctx, s * 0.84, s * 0.16, s * 0.22, s * 0.82, s * 0.045, rng, '#3c6b8c', true);
      break;
    case 'flying_sword':
      wash(ctx, s * 0.45, s * 0.55, s * 0.32, '#3c6b8c', 0.26, rng, 4);
      inkPen(ctx, [[s * 0.08, s * 0.88], [s * 0.32, s * 0.72], [s * 0.56, s * 0.52]], s * 0.06, rng, { color: '#3c6b8c', alpha: 0.45 });
      inkPen(ctx, [[s * 0.14, s * 0.76], [s * 0.38, s * 0.58]], s * 0.03, rng, { color: '#3c6b8c', alpha: 0.35 });
      drawDetailedSword(ctx, s * 0.88, s * 0.14, s * 0.28, s * 0.76, s * 0.048, rng, '#3c6b8c', true);
      break;
    case 'sword_qi_storm':
      wash(ctx, s * 0.5, s * 0.5, s * 0.36, '#3c6b8c', 0.25, rng, 4);
      arc(s * 0.5, s * 0.5, s * 0.35, 0.3, Math.PI * 1.75, { w0: s * 0.065, w1: s * 0.015, dry: 0.35, color: '#3c6b8c', alpha: 0.8 });
      arc(s * 0.5, s * 0.5, s * 0.24, 2.2, Math.PI * 2.55, { w0: s * 0.048, w1: s * 0.012, dry: 0.3, color: INK, alpha: 0.85 });
      drawDetailedSword(ctx, s * 0.8, s * 0.22, s * 0.24, s * 0.78, s * 0.04, rng, '#3c6b8c', false);
      break;
    case 'sword_parry':
      wash(ctx, s * 0.5, s * 0.5, s * 0.36, '#b08a3e', 0.2, rng, 4);
      arc(s * 0.5, s * 0.52, s * 0.34, Math.PI * 0.82, Math.PI * 2.18, { w0: s * 0.06, w1: s * 0.025, color: INK, alpha: 0.88 });
      arc(s * 0.5, s * 0.52, s * 0.26, Math.PI * 0.9, Math.PI * 2.1, { w0: s * 0.025, w1: s * 0.012, color: '#3c6b8c', alpha: 0.65 });
      drawDetailedSword(ctx, s * 0.5, s * 0.12, s * 0.5, s * 0.88, s * 0.045, rng, undefined, true);
      break;
    case 'heaven_split':
      wash(ctx, s * 0.5, s * 0.45, s * 0.36, '#c83c23', 0.28, rng, 4);
      inkShape(ctx, [[s * 0.08, s * 0.88], [s * 0.26, s * 0.48], [s * 0.42, s * 0.68], [s * 0.36, s * 0.88]], ROBE_SLATE, rng, { pen: 1.2, shade: 0.6, smooth: false });
      inkShape(ctx, [[s * 0.56, s * 0.88], [s * 0.68, s * 0.46], [s * 0.9, s * 0.88]], ROBE_SLATE, rng, { pen: 1.2, shade: 0.6, smooth: false });
      drawDetailedSword(ctx, s * 0.72, s * 0.08, s * 0.34, s * 0.88, s * 0.055, rng, '#c83c23', true);
      break;
    case 'wall_myriad':
      wash(ctx, s * 0.5, s * 0.5, s * 0.38, '#3c6b8c', 0.2, rng, 4);
      inkShape(ctx, [[s * 0.08, s * 0.88], [s * 0.08, s * 0.74], [s * 0.92, s * 0.74], [s * 0.92, s * 0.88]], ROBE_IVORY, rng, { pen: 1.2, shade: 0.5, smooth: false });
      for (let k = 0; k < 5; k++) {
        inkShape(ctx, [[s * (0.12 + k * 0.17), s * 0.74], [s * (0.12 + k * 0.17), s * 0.66], [s * (0.21 + k * 0.17), s * 0.66], [s * (0.21 + k * 0.17), s * 0.74]], ROBE_IVORY, rng, { pen: 1, shade: 0.4, smooth: false });
      }
      for (let i = 0; i < 5; i++) {
        const x = s * (0.18 + i * 0.16);
        const y = s * (0.1 + (i % 2) * 0.12);
        drawDetailedSword(ctx, x, y, x - s * 0.04, y + s * 0.42, s * 0.028, rng, '#3c6b8c', false);
      }
      break;
    case 'bee_swords':
      wash(ctx, s * 0.5, s * 0.5, s * 0.34, '#4f8a6b', 0.24, rng, 4);
      for (let i = 0; i < 3; i++) {
        const y = s * (0.28 + i * 0.22);
        drawDetailedSword(ctx, s * 0.86, y - s * 0.06, s * 0.16, y + s * 0.08, s * 0.032, rng, '#4f8a6b', false);
      }
      break;
    case 'evil_thunder':
      wash(ctx, s * 0.5, s * 0.35, s * 0.36, '#d4a640', 0.38, rng, 4);
      boltStroke(ctx, s * 0.46, s * 0.06, s * 0.9, 3.2, s, rng, '#8a6214');
      boltStroke(ctx, s * 0.68, s * 0.14, s * 0.68, 1.8, s, rng, '#4b3f72');
      break;
    case 'five_element_array': {
      wash(ctx, s * 0.5, s * 0.52, s * 0.38, '#b08a3e', 0.18, rng, 4);
      arc(s * 0.5, s * 0.52, s * 0.36, 0, Math.PI * 2, { w0: 1.8, w1: 1.6 });
      const cols = ['#b08a3e', '#2f6b4c', '#2a5580', '#c83c23', '#6b4a2b'];
      const pts: Pt[] = [];
      for (let k = 0; k < 6; k++) {
        const a = ((k * 2) % 5) * 1.2566 - Math.PI / 2;
        pts.push([s * 0.5 + Math.cos(a) * s * 0.33, s * 0.52 + Math.sin(a) * s * 0.33]);
      }
      inkPen(ctx, pts, 1.4, rng, { alpha: 0.85, smooth: false, taper: false });
      cols.forEach((c, k) => {
        const a = k * 1.2566 - Math.PI / 2;
        wash(ctx, s * 0.5 + Math.cos(a) * s * 0.33, s * 0.52 + Math.sin(a) * s * 0.33, s * 0.075, c, 0.9, rng, 2);
      });
      break;
    }
    case 'bee_cloud_array':
      wash(ctx, s * 0.5, s * 0.5, s * 0.36, '#4f8a6b', 0.22, rng, 4);
      arc(s * 0.5, s * 0.5, s * 0.35, 0, Math.PI * 2, { w0: 1.4, w1: 1.2, alpha: 0.65 });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const x = s * 0.5 + Math.cos(a) * s * 0.3;
        const y = s * 0.5 + Math.sin(a) * s * 0.3;
        drawDetailedSword(ctx, x - Math.sin(a) * s * 0.14, y + Math.cos(a) * s * 0.14, x + Math.sin(a) * s * 0.1, y - Math.cos(a) * s * 0.1, s * 0.022, rng, '#4f8a6b', false);
      }
      seal(ctx, '陣', s * 0.37, s * 0.37, s * 0.26, '#2f6b4c');
      break;
    case 'flag_seal':
      for (let r = 0.14; r < 0.42; r += 0.12) arc(s * 0.5, s * 0.6, s * r, 0, Math.PI * 2, { w0: 1.2, w1: 1.2, dry: 0.3, alpha: 0.5 });
      flagStroke(ctx, s * 0.3, s * 0.12, s * 0.64, rng);
      break;
    case 'golden_ward':
    case 'scroll_ward':
      wash(ctx, s * 0.5, s * 0.5, s * 0.38, '#d4a640', 0.35, rng, 4);
      if (id === 'golden_ward') {
        inkShape(ctx, [[s * 0.36, s * 0.2], [s * 0.64, s * 0.18], [s * 0.62, s * 0.8], [s * 0.34, s * 0.82]], TALISMAN_MAT, rng, { pen: 1.2, shade: 0.35, smooth: false });
        inkPen(ctx, [[s * 0.5, s * 0.28], [s * 0.46, s * 0.5], [s * 0.54, s * 0.72]], 2.2, rng, { color: SEAL });
      } else {
        inkShape(ctx, [[s * 0.18, s * 0.28], [s * 0.82, s * 0.24], [s * 0.82, s * 0.74], [s * 0.18, s * 0.78]], SCROLL_MAT, rng, { pen: 1.3, shade: 0.4, smooth: false });
        for (let k = 0; k < 3; k++) inkPen(ctx, [[s * (0.32 + k * 0.18), s * 0.34], [s * (0.32 + k * 0.18), s * 0.66]], 1.4, rng, { alpha: 0.7 });
      }
      arc(s * 0.5, s * 0.5, s * 0.41, Math.PI * 0.85, Math.PI * 2.15, { w0: 2.2, w1: 1.2 });
      break;
    case 'ink_dot':
      wash(ctx, s * 0.6, s * 0.6, s * 0.18, INK, 0.85, rng, 4);
      inkPen(ctx, [[s * 0.16, s * 0.18], [s * 0.42, s * 0.38], [s * 0.56, s * 0.56]], 3.2, rng);
      break;
    case 'glyph_ding':
      glyphStroke(ctx, '定', s, rng);
      break;
    case 'glyph_zhen':
      arc(s * 0.5, s * 0.54, s * 0.4, 0, Math.PI * 2, { w0: 1.4, w1: 1.1, alpha: 0.5 });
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
      wash(ctx, s * 0.5, s * 0.5, s * 0.34, '#b08a3e', 0.32, rng);
      arc(s * 0.35, s * 0.5, s * 0.3, -1, 1, { w0: 4, w1: 1.5, dry: 0.3 });
      arc(s * 0.2, s * 0.5, s * 0.3, -0.8, 0.8, { w0: 2, w1: 1, alpha: 0.5 });
      break;
    case 'sleeve_universe':
      wash(ctx, s * 0.5, s * 0.5, s * 0.3, '#2f6f78', 0.32, rng);
      inkPen(ctx, [[s * 0.14, s * 0.3], [s * 0.4, s * 0.24], [s * 0.72, s * 0.44], [s * 0.86, s * 0.8]], 4.2, rng, { alpha: 0.78 });
      arc(s * 0.5, s * 0.55, s * 0.18, 0.5, Math.PI * 2.2, { w0: 1.8, w1: 0.6 });
      break;
    case 'magnetic_mountain':
      inkShape(ctx, [[s * 0.1, s * 0.84], [s * 0.38, s * 0.2], [s * 0.56, s * 0.48], [s * 0.7, s * 0.32], [s * 0.9, s * 0.84]], ROBE_SLATE, rng, { pen: 1.5, shade: 0.65, smooth: false });
      for (let k = 0; k < 3; k++) arc(s * 0.5, s * 0.15, s * (0.08 + k * 0.06), 0.3, Math.PI - 0.3, { w0: 1.1, w1: 0.6, alpha: 0.55, color: '#2a5580' });
      break;
    case 'myriad_swords':
      wash(ctx, s * 0.5, s * 0.5, s * 0.38, '#b08a3e', 0.24, rng, 4);
      for (let i = 0; i < 6; i++) {
        const x = s * (0.18 + (i % 3) * 0.28 + (i > 2 ? 0.08 : 0));
        const y = s * (0.14 + Math.floor(i / 3) * 0.34);
        drawDetailedSword(ctx, x + s * 0.14, y, x - s * 0.04, y + s * 0.32, s * 0.026, rng, '#b08a3e', false);
      }
      break;
    case 'nine_tribulation':
      wash(ctx, s * 0.5, s * 0.25, s * 0.34, '#4b3f72', 0.38, rng);
      boltStroke(ctx, s * 0.3, s * 0.05, s * 0.9, 2.8, s, rng);
      boltStroke(ctx, s * 0.55, s * 0.1, s * 0.85, 2.2, s, rng);
      boltStroke(ctx, s * 0.78, s * 0.05, s * 0.7, 1.8, s, rng);
      break;
    case 'immortal_body':
      wash(ctx, s * 0.5, s * 0.55, s * 0.38, '#d4a640', 0.4, rng);
      arc(s * 0.5, s * 0.5, s * 0.34, 0, Math.PI * 2, { w0: 1.6, w1: 1.2, color: '#b08a3e', alpha: 0.8 });
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (1.1 + i * 0.2);
        inkPen(ctx, [[s * 0.5, s * 0.75], [s * 0.5 + Math.cos(a) * s * 0.3, s * 0.75 + Math.sin(a) * s * 0.4]], 2.2, rng);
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

// ───────────────────────── 流派水墨立繪（V3 兼工帶寫重繪） ─────────────────────────

export const CLASS_SEAL_CHAR: Record<ClassId, string> = { sword: '劍', talisman: '符', scholar: '儒', ascendant: '仙' };
const CLASS_GLOW: Record<ClassId, string> = { sword: '#3c6b8c', talisman: '#4f8a6b', scholar: '#7c6e5d', ascendant: '#b08a3e' };

/** 仙俠人物頭肩：鵝蛋臉型與下頷、脖頸、分層墨髮、髮冠／儒巾與寫意眉眼。 */
function drawXianxiaHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rng: Rng,
  style: 'sword' | 'talisman' | 'scholar' | 'ascendant',
): void {
  // 後腦長髮與飄逸髮帶（底層）
  if (style === 'sword') {
    inkShape(
      ctx,
      [
        [cx - 4, cy - 17],
        [cx + 12, cy - 22],
        [cx + 28, cy - 15],
        [cx + 36, cy - 22],
        [cx + 24, cy - 7],
        [cx + 10, cy - 9],
      ],
      HAIR_MAT,
      rng,
      { pen: 1.2, shade: 0.4 },
    );
    inkPen(ctx, [[cx + 12, cy - 18], [cx + 28, cy - 12], [cx + 40, cy - 15]], 1.4, rng, { color: SASH_BLUE.deep });
    inkPen(ctx, [[cx + 10, cy - 15], [cx + 24, cy - 5], [cx + 34, cy - 3]], 1.1, rng, { color: SASH_BLUE.base });
  } else if (style === 'talisman') {
    inkShape(
      ctx,
      [
        [cx - 12, cy - 8],
        [cx - 19, cy + 8],
        [cx - 24, cy + 28],
        [cx - 12, cy + 22],
        [cx - 6, cy + 6],
      ],
      HAIR_MAT,
      rng,
      { pen: 1.1, shade: 0.4 },
    );
    inkShape(
      ctx,
      [
        [cx + 12, cy - 8],
        [cx + 18, cy + 10],
        [cx + 21, cy + 26],
        [cx + 11, cy + 20],
        [cx + 6, cy + 6],
      ],
      HAIR_MAT,
      rng,
      { pen: 1.1, shade: 0.4 },
    );
  } else if (style === 'scholar') {
    inkPen(ctx, [[cx - 7, cy - 14], [cx - 22, cy - 6], [cx - 32, cy + 6]], 2.1, rng, { color: DARK_CLOTH.deep });
    inkPen(ctx, [[cx - 6, cy - 12], [cx - 18, cy + 2], [cx - 26, cy + 14]], 1.4, rng, { color: DARK_CLOTH.base });
  } else {
    // 散仙垂肩墨髮
    inkShape(
      ctx,
      [
        [cx - 11, cy - 10],
        [cx - 16, cy + 8],
        [cx - 14, cy + 22],
        [cx + 14, cy + 22],
        [cx + 16, cy + 8],
        [cx + 11, cy - 10],
      ],
      HAIR_MAT,
      rng,
      { pen: 1.1, shade: 0.35 },
    );
  }

  // 脖頸
  inkShape(
    ctx,
    [
      [cx - 5.5, cy + 11],
      [cx + 5.5, cy + 11],
      [cx + 7.5, cy + 25],
      [cx - 7.5, cy + 25],
    ],
    SKIN_MAT,
    rng,
    { pen: 1.2, shade: 0.6, smooth: false },
  );

  // 臉型（有額頭、雙頰與收尖下頷，而非正圓）
  const facePts: Pt[] = [
    [cx, cy - 15],
    [cx + 11.5, cy - 11],
    [cx + 12.2, cy + 1],
    [cx + 8.5, cy + 11.5],
    [cx, cy + 16.5],
    [cx - 8.5, cy + 11.5],
    [cx - 12.2, cy + 1],
    [cx - 11.5, cy - 11],
  ];
  inkShape(ctx, facePts, SKIN_MAT, rng, { pen: 1.45, shade: 0.42, hatchGap: 4 });

  // 寫意五官（眉、目、鼻韻與儒修短鬚）
  if (style === 'ascendant') {
    // 垂眸入定
    inkPen(ctx, [[cx - 8.5, cy - 3.5], [cx - 4.5, cy - 4.6], [cx - 2, cy - 3.5]], 1.1, rng, { alpha: 0.85 });
    inkPen(ctx, [[cx + 2, cy - 3.5], [cx + 4.5, cy - 4.6], [cx + 8.5, cy - 3.5]], 1.1, rng, { alpha: 0.85 });
    inkPen(ctx, [[cx - 7.5, cy + 0.5], [cx - 4.8, cy + 2.1], [cx - 2.2, cy + 0.6]], 1.2, rng, { alpha: 0.9 });
    inkPen(ctx, [[cx + 2.2, cy + 0.6], [cx + 4.8, cy + 2.1], [cx + 7.5, cy + 0.5]], 1.2, rng, { alpha: 0.9 });
    inkPen(ctx, [[cx - 2.6, cy + 9.2], [cx, cy + 10.2], [cx + 2.6, cy + 9.2]], 0.9, rng, { alpha: 0.7 });
  } else {
    // 劍眉朗目
    const browTilt = style === 'sword' ? -1.4 : -0.6;
    inkPen(ctx, [[cx - 9, cy - 3 + browTilt * 0.3], [cx - 5.2, cy - 4.8], [cx - 1.8, cy - 3.2 - browTilt * 0.5]], 1.35, rng, { alpha: 0.9 });
    inkPen(ctx, [[cx + 1.8, cy - 3.2 - browTilt * 0.5], [cx + 5.2, cy - 4.8], [cx + 9, cy - 3 + browTilt * 0.3]], 1.35, rng, { alpha: 0.9 });
    // 上眼瞼與墨瞳
    inkPen(ctx, [[cx - 8.2, cy + 0.4], [cx - 5.2, cy - 0.8], [cx - 2.4, cy + 0.5]], 1.3, rng, { alpha: 0.92 });
    inkPen(ctx, [[cx + 2.4, cy + 0.5], [cx + 5.2, cy - 0.8], [cx + 8.2, cy + 0.4]], 1.3, rng, { alpha: 0.92 });
    ctx.save();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx - 5.2, cy + 0.7, 1.45, 0, Math.PI * 2);
    ctx.arc(cx + 5.2, cy + 0.7, 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(cx - 5.6, cy + 0.2, 0.5, 0, Math.PI * 2);
    ctx.arc(cx + 4.8, cy + 0.2, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 鼻影與淡唇
    inkPen(ctx, [[cx + 0.3, cy + 2.4], [cx - 0.4, cy + 5.6], [cx + 0.9, cy + 6.1]], 0.75, rng, { alpha: 0.48 });
    inkPen(ctx, [[cx - 3.2, cy + 9.8], [cx, cy + 10.4], [cx + 3.2, cy + 9.6]], 0.95, rng, { color: '#7a483c', alpha: 0.72 });
    if (style === 'scholar') {
      // 文聖儒修清雅短鬚
      inkPen(ctx, [[cx - 4.5, cy + 8.5], [cx - 1.5, cy + 7.8], [cx + 1.5, cy + 7.8], [cx + 4.5, cy + 8.5]], 1.2, rng, { alpha: 0.8 });
      inkShape(
        ctx,
        [
          [cx - 3.2, cy + 12.5],
          [cx + 3.2, cy + 12.5],
          [cx + 1.6, cy + 23],
          [cx - 0.5, cy + 26.5],
          [cx - 2.4, cy + 22],
        ],
        HAIR_MAT,
        rng,
        { pen: 0.9, shade: 0.35 },
      );
    }
  }

  // 前額髮際線、分層瀏海與側鬢
  inkShape(
    ctx,
    [
      [cx - 13.5, cy - 1],
      [cx - 13.5, cy - 13],
      [cx - 5, cy - 19.5],
      [cx + 6, cy - 19.5],
      [cx + 13.5, cy - 12],
      [cx + 13.5, cy - 1],
      [cx + 10, cy - 8],
      [cx + 3, cy - 12.5],
      [cx - 2, cy - 9.5],
      [cx - 9, cy - 11.5],
    ],
    HAIR_MAT,
    rng,
    { pen: 1.25, shade: 0.3 },
  );
  // 飄拂鬢髮
  if (style === 'sword' || style === 'talisman') {
    inkPen(ctx, [[cx - 11, cy - 6], [cx - 14, cy + 6], [cx - 12, cy + 16]], 1.7, rng, { color: HAIR_MAT.base });
    inkPen(ctx, [[cx + 11, cy - 6], [cx + 13.5, cy + 5], [cx + 11.5, cy + 14]], 1.5, rng, { color: HAIR_MAT.base });
  }

  // 髮髻與冠飾
  if (style === 'scholar') {
    // 儒冠／巾幘
    inkShape(
      ctx,
      [
        [cx - 8, cy - 16],
        [cx - 9, cy - 26],
        [cx, cy - 29],
        [cx + 9, cy - 26],
        [cx + 8, cy - 16],
      ],
      DARK_CLOTH,
      rng,
      { pen: 1.3, shade: 0.5 },
    );
    inkPen(ctx, [[cx - 10, cy - 17], [cx + 10, cy - 17]], 1.8, rng, { color: GOURD_MAT.deep });
  } else if (style === 'talisman') {
    // 高髻道冠與玉簪
    inkShape(ctx, [[cx - 6, cy - 17], [cx - 5, cy - 28], [cx + 5, cy - 28], [cx + 6, cy - 17]], HAIR_MAT, rng, { pen: 1.1, shade: 0.4 });
    inkShape(ctx, [[cx - 4.5, cy - 24], [cx - 3.5, cy - 33], [cx + 3.5, cy - 33], [cx + 4.5, cy - 24]], GOURD_MAT, rng, { pen: 1.1, shade: 0.45, smooth: false });
    inkPen(ctx, [[cx - 11, cy - 25], [cx + 11, cy - 27]], 1.6, rng, { color: VIAL_MAT.base });
  } else if (style === 'ascendant') {
    // 仙髻玉環冠
    inkShape(ctx, [[cx - 6, cy - 17], [cx - 4.5, cy - 27], [cx + 4.5, cy - 27], [cx + 6, cy - 17]], HAIR_MAT, rng, { pen: 1.1, shade: 0.35 });
    inkShape(ctx, [[cx - 6.5, cy - 19], [cx + 6.5, cy - 19], [cx + 5.5, cy - 23], [cx - 5.5, cy - 23]], GOURD_MAT, rng, { pen: 1, shade: 0.4, smooth: false });
    inkPen(ctx, [[cx - 11, cy - 22], [cx + 11, cy - 22]], 1.5, rng, { color: GOURD_MAT.hi });
  } else {
    // 劍修高馬尾髮髻＋束帶
    inkShape(ctx, [[cx - 5.5, cy - 17], [cx - 4, cy - 26], [cx + 4, cy - 26], [cx + 5.5, cy - 17]], HAIR_MAT, rng, { pen: 1.1, shade: 0.35 });
    inkPen(ctx, [[cx - 6, cy - 20], [cx + 6, cy - 20]], 2.1, rng, { color: SASH_BLUE.base });
  }
}

/** 掛軸內頁底景：淡青遠山與流動雲海。 */
function drawPortraitBackdrop(ctx: CanvasRenderingContext2D, rng: Rng, glow: string): void {
  paper(ctx, 220, 250, rng, '#f6f1e5');
  // 遠山輪廓
  ctx.save();
  ctx.fillStyle = rgba('#5f7870', 0.11);
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.lineTo(0, 198);
  ctx.quadraticCurveTo(38, 166, 78, 188);
  ctx.quadraticCurveTo(124, 162, 168, 186);
  ctx.quadraticCurveTo(196, 174, 220, 192);
  ctx.lineTo(220, 250);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 流派靈氣暈染
  wash(ctx, 110, 134, 72, glow, 0.14, rng, 5);
  // 底部淡雲留白
  wash(ctx, 56, 232, 52, '#faf7ee', 0.85, rng, 3);
  wash(ctx, 164, 234, 54, '#faf7ee', 0.85, rng, 3);
}

/** 寫意祥雲渦紋 */
function drawCloudScroll(ctx: CanvasRenderingContext2D, x: number, y: number, flip: number, rng: Rng): void {
  const f = flip;
  inkPen(
    ctx,
    [
      [x, y],
      [x + 12 * f, y - 8],
      [x + 24 * f, y - 4],
      [x + 20 * f, y + 5],
      [x + 10 * f, y + 4],
      [x + 28 * f, y + 10],
      [x + 42 * f, y + 5],
    ],
    1.35,
    rng,
    { color: '#6b655c', alpha: 0.55 },
  );
}

/** 依設計稿姿態重繪的四大流派兼工帶寫水墨立繪（掛軸內頁）。 */
export function drawClassPortrait(ctx: CanvasRenderingContext2D, cls: ClassId, w: number, h: number): void {
  const rng = new Rng(`portrait-v3-${cls}`);
  ctx.save();
  ctx.scale(w / 220, h / 250);
  const glow = CLASS_GLOW[cls];
  drawPortraitBackdrop(ctx, rng, glow);

  if (cls === 'sword') {
    // ── 本命劍修：背負養劍葫、執長劍、四柄本命飛劍環身 ──
    // 背景四柄本命飛劍（立體透視角度）
    drawDetailedSword(ctx, 20, 114, 52, 82, 2.8, rng, glow, false);
    drawDetailedSword(ctx, 186, 86, 166, 132, 2.8, rng, glow, false);
    drawDetailedSword(ctx, 198, 126, 174, 176, 2.7, rng, glow, false);
    drawDetailedSword(ctx, 26, 162, 56, 138, 2.5, rng, glow, false);
    // 環身石青劍氣流線
    inkPen(ctx, [[18, 152], [60, 132], [116, 150], [174, 136], [202, 118]], 1.9, rng, { color: glow, alpha: 0.45 });
    inkPen(ctx, [[32, 188], [86, 176], [148, 196], [194, 182]], 1.4, rng, { color: glow, alpha: 0.35 });

    // 身後大養劍葫（斜掛右肩後）
    inkShape(ctx, [[132, 74], [146, 72], [150, 88], [134, 92], [126, 82]], GOURD_MAT, rng, { pen: 1.35, shade: 0.55 });
    inkShape(ctx, [[134, 90], [156, 94], [160, 118], [144, 128], [126, 116], [128, 98]], GOURD_MAT, rng, { pen: 1.45, shade: 0.62 });
    inkPen(ctx, [[132, 91], [150, 95]], 2.2, rng, { color: SEAL, alpha: 0.9 });
    inkPen(ctx, [[146, 94], [158, 108], [164, 118]], 1.3, rng, { color: SEAL, alpha: 0.8 });

    // 深色內襯下裳與跨步下擺
    inkShape(ctx, [[86, 146], [134, 146], [142, 224], [76, 224]], DARK_CLOTH, rng, { pen: 1.4, shade: 0.55 });
    // 外袍前擺（開衩飄揚）
    inkShape(ctx, [[88, 142], [108, 144], [96, 222], [68, 214], [78, 174]], ROBE_SLATE, rng, { pen: 1.5, shade: 0.52 });
    inkShape(ctx, [[110, 144], [132, 142], [152, 216], [126, 224], [116, 178]], ROBE_SLATE, rng, { pen: 1.5, shade: 0.58 });
    // 上身交領勁裝
    inkShape(ctx, [[84, 86], [110, 82], [136, 86], [132, 138], [88, 138]], ROBE_SLATE, rng, { pen: 1.55, shade: 0.52 });
    // 交領深色滾邊
    inkPen(ctx, [[99, 83], [118, 114], [104, 136]], 2.6, rng, { color: DARK_CLOTH.deep });
    inkPen(ctx, [[121, 83], [106, 108]], 2.2, rng, { color: DARK_CLOTH.deep });

    // 左袖與左手（扶腰／劍訣）
    inkShape(ctx, [[132, 87], [150, 112], [156, 146], [136, 148], [130, 118]], ROBE_SLATE, rng, { pen: 1.45, shade: 0.58 });
    inkShape(ctx, [[140, 132], [154, 132], [156, 152], [142, 152]], DARK_CLOTH, rng, { pen: 1.25, shade: 0.5, smooth: false });
    inkShape(ctx, [[144, 151], [154, 152], [155, 164], [146, 165]], SKIN_MAT, rng, { pen: 1.2, shade: 0.45 });

    // 右袖與右手握劍
    inkShape(ctx, [[86, 88], [66, 114], [60, 144], [78, 148], [88, 120]], ROBE_SLATE, rng, { pen: 1.45, shade: 0.5 });
    inkShape(ctx, [[62, 132], [77, 134], [74, 154], [58, 150]], DARK_CLOTH, rng, { pen: 1.25, shade: 0.5, smooth: false });
    // 手持主長劍（斜指向左下前方）
    drawDetailedSword(ctx, 22, 212, 74, 148, 3.6, rng, glow, true);
    inkShape(ctx, [[58, 148], [71, 150], [70, 162], [58, 160]], SKIN_MAT, rng, { pen: 1.2, shade: 0.45 });

    // 束腰革帶與飄帶
    inkShape(ctx, [[86, 134], [134, 134], [135, 145], [85, 145]], DARK_CLOTH, rng, { pen: 1.4, shade: 0.5, smooth: false });
    inkShape(ctx, [[104, 135], [116, 135], [116, 144], [104, 144]], GOURD_MAT, rng, { pen: 1.1, shade: 0.35, smooth: false });
    inkPen(ctx, [[102, 144], [94, 174], [84, 198]], 2.2, rng, { color: SASH_BLUE.deep });
    inkPen(ctx, [[118, 144], [128, 176], [140, 200]], 2.0, rng, { color: SASH_BLUE.base });

    // 頭像
    drawXianxiaHead(ctx, 110, 60, rng, 'sword');
  } else if (cls === 'talisman') {
    // ── 符陣雙修：右手執陣旗、左手托掌天瓶、身旁黃符 ──
    // 左側木質陣旗桿與迎風三角旗面
    inkShape(ctx, [[56, 74], [60, 74], [52, 224], [48, 224]], WOOD_MAT, rng, { pen: 1.2, shade: 0.5, smooth: false });
    inkShape(
      ctx,
      [
        [56, 76],
        [34, 88],
        [14, 102],
        [24, 118],
        [18, 134],
        [38, 128],
        [54, 124],
      ],
      TALISMAN_MAT,
      rng,
      { pen: 1.4, shade: 0.42 },
    );
    // 旗面墨書「符」字
    ctx.save();
    ctx.fillStyle = INK;
    ctx.font = '700 18px "KaiTi", "STKaiti", "BiauKai", "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('符', 36, 108);
    ctx.restore();

    // 身旁飄浮靈符兩道
    for (const [tx, ty, ang] of [[160, 74, 0.18], [184, 92, -0.14]] as const) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(ang);
      inkShape(ctx, [[-8, -16], [8, -16], [8, 16], [-8, 16]], TALISMAN_MAT, rng, { pen: 1.15, shade: 0.35, smooth: false });
      inkPen(ctx, [[0, -11], [-3, -3], [3, 4], [-1, 11]], 1.4, rng, { color: SEAL, alpha: 0.9 });
      inkPen(ctx, [[-4, -6], [4, -6]], 1.1, rng, { color: SEAL, alpha: 0.85 });
      ctx.restore();
    }

    // 寬袍下擺（淡石綠道袍）
    inkShape(ctx, [[86, 138], [134, 138], [156, 224], [64, 224]], ROBE_JADE, rng, { pen: 1.55, shade: 0.56 });
    inkPen(ctx, [[96, 148], [84, 220]], 1.1, rng, { color: ROBE_JADE.deep, alpha: 0.7 });
    inkPen(ctx, [[122, 148], [134, 220]], 1.1, rng, { color: ROBE_JADE.deep, alpha: 0.7 });
    // 上身寬交領道袍
    inkShape(ctx, [[84, 86], [110, 82], [136, 86], [132, 138], [88, 138]], ROBE_JADE, rng, { pen: 1.55, shade: 0.5 });
    inkPen(ctx, [[99, 83], [118, 116], [104, 137]], 2.4, rng, { color: SASH_JADE.deep });
    inkPen(ctx, [[121, 83], [106, 106]], 2.0, rng, { color: SASH_JADE.deep });

    // 右寬袖與執旗手
    inkShape(ctx, [[86, 88], [62, 114], [52, 148], [68, 164], [84, 146], [88, 120]], ROBE_JADE, rng, { pen: 1.45, shade: 0.52 });
    inkShape(ctx, [[49, 134], [61, 134], [61, 147], [49, 147]], SKIN_MAT, rng, { pen: 1.2, shade: 0.42 });

    // 左寬袖與托瓶手
    inkShape(ctx, [[134, 88], [158, 112], [174, 126], [166, 152], [142, 142], [132, 118]], ROBE_JADE, rng, { pen: 1.45, shade: 0.56 });
    inkShape(ctx, [[164, 122], [180, 124], [178, 134], [163, 133]], SKIN_MAT, rng, { pen: 1.2, shade: 0.42 });

    // 掌天瓶（發散碧綠靈霧）
    wash(ctx, 174, 108, 22, '#4f8a6b', 0.35, rng, 4);
    inkShape(
      ctx,
      [
        [169, 98],
        [179, 98],
        [182, 110],
        [181, 122],
        [167, 122],
        [166, 110],
      ],
      VIAL_MAT,
      rng,
      { pen: 1.3, shade: 0.52 },
    );
    inkShape(ctx, [[171, 90], [177, 90], [178, 99], [170, 99]], VIAL_MAT, rng, { pen: 1.15, shade: 0.4, smooth: false });
    inkPen(ctx, [[170, 90], [178, 90]], 2.2, rng, { color: WOOD_MAT.deep });
    // 靈霧上升
    inkPen(ctx, [[174, 88], [169, 76], [177, 66], [173, 56]], 1.4, rng, { color: '#4f8a6b', alpha: 0.65 });

    // 腰帶與長飄帶
    inkShape(ctx, [[86, 134], [134, 134], [135, 145], [85, 145]], SASH_JADE, rng, { pen: 1.35, shade: 0.48, smooth: false });
    inkPen(ctx, [[105, 145], [96, 186], [84, 214]], 2.4, rng, { color: SASH_JADE.deep });
    inkPen(ctx, [[115, 145], [126, 188], [142, 212]], 2.0, rng, { color: SASH_JADE.base });

    drawXianxiaHead(ctx, 110, 60, rng, 'talisman');
  } else if (cls === 'scholar') {
    // ── 文聖儒修：寬袍大袖、雙手展水墨書卷、身旁正氣墨韻 ──
    // 背景淡墨書法氣韻
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = INK;
    ctx.font = '700 26px "KaiTi", "STKaiti", "BiauKai", "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('浩', 36, 90);
    ctx.fillText('然', 36, 122);
    ctx.restore();
    inkPen(ctx, [[168, 128], [176, 104], [166, 82], [174, 62]], 1.4, rng, { color: '#8a7a62', alpha: 0.42 });

    // 儒袍下擺（溫潤米白寬袍＋深墨領緣）
    inkShape(ctx, [[80, 136], [136, 136], [156, 224], [62, 224]], ROBE_IVORY, rng, { pen: 1.55, shade: 0.56 });
    inkPen(ctx, [[98, 146], [90, 220]], 1.2, rng, { color: ROBE_IVORY.deep, alpha: 0.72 });
    inkPen(ctx, [[122, 146], [130, 220]], 1.2, rng, { color: ROBE_IVORY.deep, alpha: 0.72 });
    // 上身寬大儒衫
    inkShape(ctx, [[82, 86], [108, 82], [134, 86], [132, 138], [84, 138]], ROBE_IVORY, rng, { pen: 1.55, shade: 0.5 });
    inkPen(ctx, [[96, 83], [116, 118], [102, 138]], 2.5, rng, { color: DARK_CLOTH.deep });
    inkPen(ctx, [[120, 83], [104, 108]], 2.0, rng, { color: DARK_CLOTH.deep });

    // 寬大垂袖
    inkShape(ctx, [[82, 88], [58, 118], [54, 162], [78, 174], [90, 146], [86, 118]], ROBE_IVORY, rng, { pen: 1.5, shade: 0.55 });
    inkShape(ctx, [[132, 88], [154, 114], [162, 152], [140, 166], [126, 142], [128, 116]], ROBE_IVORY, rng, { pen: 1.5, shade: 0.58 });
    // 腰帶
    inkShape(ctx, [[84, 134], [132, 134], [133, 144], [83, 144]], DARK_CLOTH, rng, { pen: 1.3, shade: 0.45, smooth: false });

    // 雙手展開水墨長卷（從胸前向右前斜展）
    inkShape(
      ctx,
      [
        [82, 142],
        [124, 136],
        [176, 120],
        [182, 148],
        [130, 162],
        [84, 166],
      ],
      SCROLL_MAT,
      rng,
      { pen: 1.45, shade: 0.44 },
    );
    // 左右木質卷軸
    inkShape(ctx, [[78, 138], [86, 138], [88, 170], [80, 170]], WOOD_MAT, rng, { pen: 1.2, shade: 0.5, smooth: false });
    inkShape(ctx, [[173, 116], [181, 115], [186, 150], [178, 151]], WOOD_MAT, rng, { pen: 1.2, shade: 0.5, smooth: false });
    // 書卷直書墨跡
    for (let k = 0; k < 6; k++) {
      const sx = 100 + k * 12;
      const sy = 144 - k * 3.2;
      inkPen(ctx, [[sx, sy], [sx + 2, sy + 18]], 1.25, rng, { alpha: 0.65 });
    }
    // 扶卷雙手
    inkShape(ctx, [[76, 146], [90, 146], [90, 158], [76, 158]], SKIN_MAT, rng, { pen: 1.2, shade: 0.42 });
    inkShape(ctx, [[132, 138], [146, 136], [146, 148], [132, 150]], SKIN_MAT, rng, { pen: 1.2, shade: 0.42 });

    drawXianxiaHead(ctx, 108, 60, rng, 'scholar');
  } else {
    // ── 十四境散仙：盤膝入定、腦後仙光圓輪、祥雲繚繞 ──
    // 腦後仙光
    wash(ctx, 110, 82, 56, '#e3c77e', 0.34, rng, 5);
    inkPen(
      ctx,
      Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        return [110 + Math.cos(a) * 44, 82 + Math.sin(a) * 44] as Pt;
      }),
      1.7,
      rng,
      { closed: true, color: '#9c7c3e', alpha: 0.7 },
    );
    inkPen(
      ctx,
      Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return [110 + Math.cos(a) * 37, 82 + Math.sin(a) * 37] as Pt;
      }),
      0.9,
      rng,
      { closed: true, color: '#b5944e', alpha: 0.45 },
    );

    // 兩側祥雲
    drawCloudScroll(ctx, 18, 128, 1, rng);
    drawCloudScroll(ctx, 202, 124, -1, rng);
    drawCloudScroll(ctx, 26, 212, 1, rng);
    drawCloudScroll(ctx, 194, 214, -1, rng);

    // 盤膝寬袍大座（寬廣三角對稱剪影＋層疊衣褶）
    inkShape(
      ctx,
      [
        [82, 106],
        [110, 101],
        [138, 106],
        [156, 146],
        [182, 182],
        [176, 206],
        [110, 214],
        [44, 206],
        [38, 182],
        [64, 146],
      ],
      ROBE_GOLD,
      rng,
      { pen: 1.6, shade: 0.55 },
    );
    // 交領仙衣線條
    inkPen(ctx, [[96, 102], [110, 134], [124, 102]], 2.1, rng, { color: '#7a6338' });
    inkPen(ctx, [[100, 104], [118, 138]], 1.4, rng, { color: '#9c804c', alpha: 0.75 });
    // 盤膝雙腿衣褶弧線
    inkPen(ctx, [[48, 196], [84, 180], [110, 188], [136, 180], [172, 196]], 1.5, rng, { color: '#6b5c45', alpha: 0.8 });
    inkPen(ctx, [[64, 204], [110, 198], [156, 204]], 1.3, rng, { color: '#6b5c45', alpha: 0.65 });
    // 寬袖收於膝前
    inkShape(ctx, [[76, 114], [58, 152], [74, 178], [102, 174], [94, 146]], ROBE_GOLD, rng, { pen: 1.4, shade: 0.52 });
    inkShape(ctx, [[144, 114], [162, 152], [146, 178], [118, 174], [126, 146]], ROBE_GOLD, rng, { pen: 1.4, shade: 0.56 });
    // 雙手結太極定印於丹田前
    inkShape(ctx, [[96, 168], [110, 164], [124, 168], [122, 180], [110, 183], [98, 180]], SKIN_MAT, rng, { pen: 1.25, shade: 0.45 });
    inkPen(ctx, [[103, 172], [110, 170], [117, 172]], 1.0, rng, { alpha: 0.75 });

    drawXianxiaHead(ctx, 110, 78, rng, 'ascendant');
  }

  // 細緻宣紙紙紋顆粒覆蓋
  ctx.save();
  ctx.fillStyle = INK;
  for (let i = 0; i < 180; i++) {
    ctx.globalAlpha = 0.02 + rng.next() * 0.03;
    const sz = 0.4 + rng.next() * 0.7;
    ctx.fillRect(rng.next() * 220, rng.next() * 250, sz, sz);
  }
  ctx.restore();
  ctx.restore();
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
