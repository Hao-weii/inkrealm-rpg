// 手機觸控：左下虛擬搖桿、右下普攻／神通／閃避／守勢按鈕（觸控模式不顯示鍵盤提示）。
import { useRef, useState } from 'preact/hooks';
import type { InputManager } from '../input';
import { drawAbilityIcon } from '../art';
import { InkCanvas } from '../components/InkCanvas';

interface Props {
  input: InputManager;
  slots: string[];
  guardName: string;
}

export function TouchControls({ input, slots, guardName }: Props) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const pid = useRef<number | null>(null);

  const moveTo = (e: PointerEvent): void => {
    const el = base.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const R = r.width / 2;
    let dx = (e.clientX - (r.left + R)) / R;
    let dy = (e.clientY - (r.top + R)) / R;
    const l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    setKnob([dx * R * 0.6, dy * R * 0.6]);
    input.touch.move = [dx, -dy];
  };
  const end = (): void => {
    pid.current = null;
    setKnob([0, 0]);
    input.touch.move = [0, 0];
  };

  const hold = (on: boolean) => (e: PointerEvent) => {
    e.preventDefault();
    input.touch.attack = on;
  };
  const tap = (fn: () => void) => (e: PointerEvent) => {
    e.preventDefault();
    fn();
  };

  return (
    <div class="touch-layer">
      <div
        class="joystick"
        ref={base}
        role="application"
        aria-label="移動搖桿"
        onPointerDown={(e) => {
          pid.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          moveTo(e);
        }}
        onPointerMove={(e) => pid.current === e.pointerId && moveTo(e)}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div class="knob" style={{ transform: `translate(${knob[0]}px, ${knob[1]}px)` }} />
      </div>
      <div class="touch-buttons">
        {slots.slice(0, 2).map((id, i) => (
          <button key={id} class="tbtn" aria-label={`神通 ${i + 1}`} onPointerDown={tap(() => (input.touch.abilities[i] = true))}>
            <InkCanvas width={58} draw={(c, w) => drawAbilityIcon(c, id, w)} />
          </button>
        ))}
        <button class="tbtn" aria-label="服用回春丹" onPointerDown={tap(() => (input.touch.potion = true))}>
          丹
        </button>
        {slots.slice(2, 4).map((id, i) => (
          <button key={id} class="tbtn" aria-label={`神通 ${i + 3}`} onPointerDown={tap(() => (input.touch.abilities[i + 2] = true))}>
            <InkCanvas width={58} draw={(c, w) => drawAbilityIcon(c, id, w)} />
          </button>
        ))}
        <button class="tbtn" aria-label="互動" onPointerDown={tap(() => (input.touch.interact = true))}>
          互
        </button>
        <button class="tbtn" aria-label="閃避" onPointerDown={tap(() => (input.touch.dodge = true))}>
          閃
        </button>
        <button class="tbtn" aria-label={`守勢：${guardName}`} onPointerDown={tap(() => (input.touch.guard = true))}>
          守
        </button>
        <button class="tbtn big" aria-label="普攻" onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)}>
          攻
        </button>
      </div>
    </div>
  );
}
