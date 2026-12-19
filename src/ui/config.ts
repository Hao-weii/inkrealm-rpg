// 網址參數、設定與儲存空間（所有鍵名都帶 inkrealm_ 前綴，可安全掛在作品集子路徑下）。
import type { StorageLike } from '../game/rules/save';
import type { Volumes } from '../game/ports';

export const SETTINGS_KEY = 'inkrealm_xianxia_settings_v1';
export const PORTFOLIO_URL = '../';

export interface UrlFlags {
  /** ?new：開啟新道途（忽略存檔） */
  fresh: boolean;
  /** ?touch：強制手機觸控介面 */
  touch: boolean;
  /** ?seed=123：指定世界種子 */
  seed: number | null;
  /** ?class=sword：直接以某流派開始（搭配 ?new） */
  classId: string | null;
  /** ?debug：顯示效能資訊 */
  debug: boolean;
  /** ?test=1：啟用自動化試玩掛鉤（render_game_to_text / __RPG_DEBUG__） */
  test: boolean;
}

export function readUrlFlags(search = window.location.search): UrlFlags {
  const q = new URLSearchParams(search);
  const seed = q.get('seed');
  return {
    fresh: q.has('new'),
    touch: q.has('touch'),
    seed: seed !== null && /^\d+$/.test(seed) ? Number(seed) >>> 0 : null,
    classId: q.get('class'),
    debug: q.has('debug'),
    test: q.get('test') === '1',
  };
}

export interface Settings {
  volumes: Volumes;
  reduceMotion: boolean;
  showFps: boolean;
  /** 0.4–1：手動上限的渲染比例 */
  quality: 'auto' | 'low' | 'high';
}

export const DEFAULT_SETTINGS: Settings = {
  volumes: { master: 0.8, music: 0.6, sfx: 0.8 },
  reduceMotion: false,
  showFps: false,
  quality: 'auto',
};

/** localStorage 可能被封鎖（隱私模式、iframe）：退回記憶體。 */
export function safeStorage(): StorageLike {
  try {
    const k = 'inkrealm_probe';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  }
}

export function loadSettings(storage: StorageLike): Settings {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) {
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      return { ...DEFAULT_SETTINGS, reduceMotion: reduce };
    }
    const s = JSON.parse(raw) as Partial<Settings>;
    const v = s.volumes ?? DEFAULT_SETTINGS.volumes;
    const c = (x: unknown, d: number): number => (typeof x === 'number' && x >= 0 && x <= 1 ? x : d);
    return {
      volumes: { master: c(v.master, 0.8), music: c(v.music, 0.6), sfx: c(v.sfx, 0.8) },
      reduceMotion: !!s.reduceMotion,
      showFps: !!s.showFps,
      quality: s.quality === 'low' || s.quality === 'high' ? s.quality : 'auto',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(storage: StorageLike, s: Settings): void {
  storage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function isTouchDevice(flags: UrlFlags): boolean {
  if (flags.touch) return true;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
}
