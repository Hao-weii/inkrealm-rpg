// 組合根：把音效實作注入介面層（ui 與 audio 互不相依）。
import { mountApp } from './ui/mount';
import { AudioDirector } from './audio/director';

const root = document.getElementById('app');
if (root) mountApp(root, new AudioDirector());
