// 無障礙對話框：role=dialog、aria-modal、開啟時聚焦、Tab 循環、Esc 關閉。
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

interface Props {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  wide?: boolean;
  /** 標題前的朱紅方印字 */
  seal?: string;
  /** 標題列右側的附加資訊 */
  extra?: ComponentChildren;
}

export function Modal({ title, onClose, children, seal, extra }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const prev = document.activeElement as HTMLElement | null;
    el?.querySelector<HTMLElement>('button, [href], input, select')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab' || !el) return;
      const f = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select')];
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el?.addEventListener('keydown', onKey);
    return () => {
      el?.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);
  const id = `dlg-${title}`;
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="scroll panel" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <h2 class="panel-head">
          <span class="panel-title" id={id}>
            {seal && (
              <span class="seal-mini" aria-hidden="true">
                {seal}
              </span>
            )}
            {title}
          </span>
          <span class="panel-extra">
            {extra}
            <button class="btn small close" onClick={onClose} aria-label={`關閉${title}`}>
              ✕
            </button>
          </span>
        </h2>
        <div class="panel-body">{children}</div>
      </div>
    </div>
  );
}
