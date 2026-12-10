// 言出法隨篆字圖集：在執行期以 Canvas 2D 書寫（不載入任何字型或圖檔），供地面法陣與懸空墨字取樣。
// 紅色通道 = 墨跡覆蓋率。

/** 圖集順序：定、鎮、誅、浩（與 game 層的 glyph 索引一致） */
export const GLYPH_CHARS = ['定', '鎮', '誅', '浩'] as const;

const FONT_STACK = '"KaiTi", "STKaiti", "Kaiti TC", "BiauKai", "DFKai-SB", "標楷體", "Noto Serif CJK TC", "Noto Serif TC", "Songti TC", "PMingLiU", "Microsoft JhengHei", serif';

export function drawGlyphAtlas(ctx: CanvasRenderingContext2D, cell: number): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cell * GLYPH_CHARS.length, cell);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  GLYPH_CHARS.forEach((ch, i) => {
    const cx = cell * (i + 0.5);
    const cy = cell * 0.52;
    // 濃墨主筆
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(cell * 0.8)}px ${FONT_STACK}`;
    ctx.fillText(ch, cx, cy);
    // 側鋒飛白：略偏移的淡筆，讓字口不那麼工整
    ctx.globalAlpha = 0.35;
    ctx.fillText(ch, cx + cell * 0.015, cy - cell * 0.012);
    ctx.globalAlpha = 1;
  });
}
