// 小地圖：以區塊資料繪製淡彩地貌、古道、水域，標記妖獸、秘境月門、坊市與兵解處。
import { BIOMES, CHUNK_SIZE, Tile, chunkAt } from '../../world';
import { MERCHANT_POS, type Game } from '../../game/game';

export const MINIMAP_RANGE = 110;

let image: ImageData | null = null;

export function drawMinimap(ctx: CanvasRenderingContext2D, game: Game, size: number, camYaw: number): void {
  const p = game.player;
  const scale = (MINIMAP_RANGE * 2) / size;
  if (!image || image.width !== size) image = ctx.createImageData(size, size);
  const d = image.data;
  const src = game.src;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const wx = p.x + (i - size / 2) * scale;
      const wz = p.z + (j - size / 2) * scale;
      const c = chunkAt(src, wx, wz);
      const ci = Math.min(CHUNK_SIZE - 1, Math.max(0, Math.floor((wx - c.originX) / c.cell)));
      const cj = Math.min(CHUNK_SIZE - 1, Math.max(0, Math.floor((wz - c.originZ) / c.cell)));
      const idx = cj * CHUNK_SIZE + ci;
      const t = c.tiles[idx];
      let r: number;
      let g: number;
      let b: number;
      if (src.realm === 'dungeon') {
        if (t === Tile.Wall) [r, g, b] = [70, 64, 58];
        else [r, g, b] = [232, 224, 206];
      } else {
        const w = BIOMES[c.biomes[idx]].wash;
        const h = c.heights[cj * (CHUNK_SIZE + 1) + ci];
        const shade = Math.max(0.55, Math.min(1.05, 0.75 + h / 160));
        r = (0.957 * 0.45 + w[0] * 0.55) * 255 * shade;
        g = (0.937 * 0.45 + w[1] * 0.55) * 255 * shade;
        b = (0.894 * 0.45 + w[2] * 0.55) * 255 * shade;
        if (t === Tile.Water) [r, g, b] = [150, 182, 192];
        else if (t === Tile.Path) [r, g, b] = [205, 186, 150];
        else if (t === Tile.Cliff) [r, g, b] = [r * 0.6, g * 0.6, b * 0.6];
      }
      const o = (j * size + i) * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const toMap = (x: number, z: number): [number, number] => [(x - p.x) / scale + size / 2, (z - p.z) / scale + size / 2];
  const inside = ([x, y]: [number, number]): boolean => x >= 2 && y >= 2 && x <= size - 2 && y <= size - 2;

  // 秘境月門與石碑
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      const c = chunkAt(src, p.x + dx * 64, p.z + dz * 64);
      for (const pr of c.props) {
        if (pr.kind !== 'gate') continue;
        const m = toMap(pr.x, pr.z);
        if (!inside(m)) continue;
        ctx.strokeStyle = '#2b2623';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m[0], m[1], 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  if (src.realm === 'overworld') {
    const m = toMap(MERCHANT_POS[0], MERCHANT_POS[1]);
    if (inside(m)) {
      ctx.fillStyle = '#2a5580';
      ctx.fillRect(m[0] - 3, m[1] - 3, 6, 6);
    }
  }
  // 妖獸
  for (const mo of game.monsters) {
    if (!mo.alive) continue;
    const m = toMap(mo.x, mo.z);
    if (!inside(m)) continue;
    ctx.fillStyle = mo.boss ? '#c83c23' : '#7c2416';
    ctx.beginPath();
    ctx.arc(m[0], m[1], mo.boss ? 4 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // 兵解處（超出範圍時貼邊顯示方向）
  if (game.corpse && src.realm === 'overworld') {
    let m = toMap(game.corpse.x, game.corpse.z);
    if (!inside(m)) {
      const vx = m[0] - size / 2;
      const vy = m[1] - size / 2;
      const k = (size / 2 - 8) / Math.max(Math.abs(vx), Math.abs(vy));
      m = [size / 2 + vx * k, size / 2 + vy * k];
    }
    ctx.fillStyle = '#c83c23';
    ctx.fillRect(m[0] - 6, m[1] - 6, 12, 12);
    ctx.fillStyle = '#f4efe4';
    ctx.font = '700 9px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('兵', m[0], m[1] + 0.5);
  }
  // 玩家與視角
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = 'rgba(43,38,35,0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 40, camYaw - 0.5, camYaw + 0.5);
  ctx.fill();
  ctx.rotate(p.facing);
  ctx.fillStyle = '#2b2623';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-4, -4.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 墨框
  ctx.strokeStyle = '#2b2623';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}
