import { render } from 'preact';
import type { AudioPort } from '../game/ports';
import { App } from './App';
import { SEAL, renderToDataUrl, seal } from './art';
import './styles.css';

export function mountApp(root: HTMLElement, audio: AudioPort): void {
  // 程序化 favicon：朱紅「墨」字印章
  const icon = renderToDataUrl(64, 64, (ctx) => seal(ctx, '墨', 2, 2, 60, SEAL));
  if (icon) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = icon;
    document.head.appendChild(link);
  }
  render(<App audio={audio} />, root);
}
