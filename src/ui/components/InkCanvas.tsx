// 以 Canvas 2D 即時繪製的水墨圖示元件。
import { useEffect, useRef } from 'preact/hooks';

interface Props {
  width: number;
  height?: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  /** 變更時重繪 */
  deps?: unknown[];
  label?: string;
  class?: string;
}

export function InkCanvas({ width, height, draw, deps = [], label, class: cls }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const h = height ?? width;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, width, h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, h, ...deps]);
  return (
    <canvas
      ref={ref}
      class={cls}
      style={{ width: `${width}px`, height: `${h}px` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
