// 輸入：鍵盤（WASD + 1–4 + Space + C 守勢）、滑鼠（左鍵普攻、右鍵守勢）、手把、觸控虛擬搖桿。
import type { Camera } from '../gfx/camera';
import { emptyInput, type InputState } from '../game/input';

export interface TouchState {
  move: [number, number];
  attack: boolean;
  abilities: [boolean, boolean, boolean, boolean];
  dodge: boolean;
  guard: boolean;
  interact: boolean;
  potion: boolean;
}

export type UiCommand = 'inventory' | 'skills' | 'pause' | 'map' | 'help';

const ABILITY_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

export class InputManager {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private mouse = { x: 0, y: 0, left: false, right: false, rightPressed: false, inside: false, moved: false };
  private wheel = 0;
  private padPrev: boolean[] = [];
  private padAim: [number, number] | null = null;
  touch: TouchState = { move: [0, 0], attack: false, abilities: [false, false, false, false], dodge: false, guard: false, interact: false, potion: false };
  onCommand: ((c: UiCommand) => void) | null = null;
  /** 有面板開啟時停止遊戲輸入 */
  blocked = false;
  usingGamepad = false;
  private disposers: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    const on = <K extends keyof WindowEventMap>(t: K, f: (e: WindowEventMap[K]) => void, target: Window | HTMLElement = window): void => {
      target.addEventListener(t, f as EventListener, { passive: false });
      this.disposers.push(() => target.removeEventListener(t, f as EventListener));
    };
    on('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const cmd = this.commandFor(e.code);
      if (cmd) {
        e.preventDefault();
        this.onCommand?.(cmd);
        return;
      }
      if (this.blocked) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      this.usingGamepad = false;
    });
    on('keyup', (e) => this.keys.delete(e.code));
    on('blur', () => {
      this.keys.clear();
      this.mouse.left = false;
      this.mouse.right = false;
    });
    const c = canvas as unknown as HTMLElement;
    c.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.inside = true;
      this.mouse.moved = true;
      this.usingGamepad = false;
    });
    c.addEventListener('mouseleave', () => (this.mouse.inside = false));
    c.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.left = true;
      if (e.button === 2) {
        this.mouse.right = true;
        this.mouse.rightPressed = true;
      }
      canvas.focus();
    });
    on('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
  }

  private commandFor(code: string): UiCommand | null {
    switch (code) {
      case 'KeyI':
      case 'KeyB':
        return 'inventory';
      case 'KeyK':
        return 'skills';
      case 'Escape':
        return 'pause';
      case 'KeyH':
      case 'F1':
        return 'help';
      default:
        return null;
    }
  }

  dispose(): void {
    this.disposers.forEach((d) => d());
  }

  private once(code: string): boolean {
    return this.pressed.has(code);
  }

  /** 讀取本幀輸入。 */
  sample(camera: Camera, player: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): InputState {
    const s = emptyInput();
    if (this.blocked) {
      this.pressed.clear();
      this.mouse.rightPressed = false;
      return s;
    }
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let attack = this.mouse.left || k.has('KeyJ');
    const abilities: [boolean, boolean, boolean, boolean] = [
      this.once(ABILITY_KEYS[0]),
      this.once(ABILITY_KEYS[1]),
      this.once(ABILITY_KEYS[2]),
      this.once(ABILITY_KEYS[3]),
    ];
    let dodge = this.once('Space') || this.once('ShiftLeft');
    let guard = this.mouse.rightPressed || this.once('KeyC') || this.once('Digit5');
    let interact = this.once('KeyF') || this.once('Enter');
    let potion = this.once('KeyR');
    let camYaw = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    let camZoom = this.wheel;
    this.wheel = 0;

    // 手把
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = Array.from(pads ?? []).find((p) => p && p.connected);
    if (pad) {
      const dz = (v: number): number => (Math.abs(v) < 0.18 ? 0 : v);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      const btn = (i: number): boolean => !!pad.buttons[i]?.pressed;
      const edge = (i: number): boolean => btn(i) && !this.padPrev[i];
      if (lx || ly || rx || ry || pad.buttons.some((b) => b.pressed)) this.usingGamepad = true;
      if (lx || ly) {
        mx = lx;
        my = -ly;
      }
      if (rx || ry) {
        const { fwd, right } = camera.planarBasis();
        const wx = right[0] * rx + fwd[0] * -ry;
        const wz = right[1] * rx + fwd[1] * -ry;
        this.padAim = [wx, wz];
      } else if (lx || ly) this.padAim = null;
      attack = attack || btn(7) || btn(2);
      abilities[0] = abilities[0] || edge(5);
      abilities[1] = abilities[1] || edge(4);
      abilities[2] = abilities[2] || edge(3);
      abilities[3] = abilities[3] || edge(1);
      dodge = dodge || edge(0);
      interact = interact || edge(12);
      potion = potion || edge(6);
      camYaw += (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0);
      camZoom += btn(13) ? 0.2 : 0;
      if (edge(9)) this.onCommand?.('pause');
      if (edge(8)) this.onCommand?.('inventory');
      this.padPrev = pad.buttons.map((b) => b.pressed);
    }

    // 觸控
    const t = this.touch;
    if (Math.hypot(t.move[0], t.move[1]) > 0.05) {
      mx = t.move[0];
      my = t.move[1];
    }
    attack = attack || t.attack;
    t.abilities.forEach((v, i) => (abilities[i] = abilities[i] || v));
    dodge = dodge || t.dodge;
    guard = guard || t.guard;
    interact = interact || t.interact;
    potion = potion || t.potion;
    t.abilities = [false, false, false, false];
    t.dodge = false;
    t.guard = false;
    t.interact = false;
    t.potion = false;

    // 相機相對 → 世界方向
    const { fwd, right } = camera.planarBasis();
    const len = Math.hypot(mx, my);
    if (len > 0) {
      const sc = Math.min(1, len) / len;
      s.move = [(right[0] * mx + fwd[0] * my) * sc, (right[1] * mx + fwd[1] * my) * sc];
    }

    // 瞄準：滑鼠射線與地面求交；手把用右搖桿方向；觸控朝最近妖獸（由遊戲層自動）
    if (this.usingGamepad) {
      if (this.padAim) s.aim = [player.x + this.padAim[0] * 10, player.z + this.padAim[1] * 10];
    } else if (this.mouse.inside && this.mouse.moved) {
      const r = this.canvas.getBoundingClientRect();
      const ray = camera.ray(this.mouse.x, this.mouse.y, r.width, r.height);
      s.aim = intersectGround(ray.origin, ray.dir, player.y, groundAt);
    }

    s.attack = attack;
    s.abilities = abilities;
    s.dodge = dodge;
    s.guard = guard;
    s.interact = interact;
    s.potion = potion;
    s.camYaw = camYaw;
    s.camZoom = camZoom;
    this.pressed.clear();
    this.mouse.rightPressed = false;
    return s;
  }
}

/** 射線與地形求交：先對玩家高度平面求交，再沿射線步進修正。 */
export function intersectGround(o: readonly number[], d: readonly number[], planeY: number, groundAt: (x: number, z: number) => number): [number, number] | null {
  if (d[1] > -1e-4) {
    return [o[0] + d[0] * 60, o[2] + d[2] * 60];
  }
  let t = (planeY - o[1]) / d[1];
  // 往前後微調，找最接近地表的點
  let lo = Math.max(0, t - 40);
  let hi = t + 40;
  let prevAbove = true;
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const tt = lo + ((hi - lo) * i) / steps;
    const y = o[1] + d[1] * tt;
    const above = y > groundAt(o[0] + d[0] * tt, o[2] + d[2] * tt);
    if (!above && prevAbove && i > 0) {
      hi = tt;
      lo = tt - (hi - lo) / steps;
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) / 2;
        const ym = o[1] + d[1] * mid;
        if (ym > groundAt(o[0] + d[0] * mid, o[2] + d[2] * mid)) lo = mid;
        else hi = mid;
      }
      t = (lo + hi) / 2;
      break;
    }
    prevAbove = above;
  }
  return [o[0] + d[0] * t, o[2] + d[2] * t];
}
