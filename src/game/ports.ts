// 介面層與音效層彼此不直接相依，由組合根（src/main.ts）把音效實作注入介面。
import type { Game } from './game';

export interface Volumes {
  master: number;
  music: number;
  sfx: number;
}

export interface AudioPort {
  /** 第一次使用者互動時解鎖 AudioContext */
  unlock(): void;
  /** 開始聆聽遊戲事件，回傳解除函式 */
  attach(game: Game): () => void;
  setVolumes(v: Volumes): void;
  uiClick(): void;
  uiOpen(): void;
  /** 選單背景音樂 */
  setMenuMusic(on: boolean): void;
  suspend(): void;
  resume(): void;
}

export const silentAudio: AudioPort = {
  unlock() {},
  attach: () => () => {},
  setVolumes() {},
  uiClick() {},
  uiOpen() {},
  setMenuMusic() {},
  suspend() {},
  resume() {},
};
