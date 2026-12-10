// 暫停、設定與操作說明。
import { useState } from 'preact/hooks';
import { PORTFOLIO_URL, type Settings } from '../config';
import { Modal } from './Modal';

interface PauseProps {
  settings: Settings;
  onSettings: (s: Settings) => void;
  onResume: () => void;
  onSave: () => void;
  onQuit: () => void;
  onHelp: () => void;
  savedAt: string;
}

export function PausePanel({ settings, onSettings, onResume, onSave, onQuit, onHelp, savedAt }: PauseProps) {
  const [tab, setTab] = useState<'main' | 'settings'>('main');
  return (
    <Modal title="靜坐調息（暫停）" onClose={onResume}>
      {tab === 'main' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 320 }}>
          <button class="btn primary" onClick={onResume}>
            繼續修行
          </button>
          <button class="btn" onClick={onSave}>
            刻錄道途（存檔）
          </button>
          {savedAt && <span style={{ fontSize: '.85rem', color: 'var(--ink-soft)' }}>上次存檔：{savedAt}</span>}
          <button class="btn" onClick={() => setTab('settings')}>
            設定
          </button>
          <button class="btn" onClick={onHelp}>
            操作說明
          </button>
          <button class="btn seal" onClick={onQuit}>
            存檔並返回主選單
          </button>
          <a class="btn" href={PORTFOLIO_URL} style={{ textAlign: 'center', textDecoration: 'none' }}>
            返回作品集
          </a>
        </div>
      ) : (
        <SettingsForm settings={settings} onSettings={onSettings} onBack={() => setTab('main')} />
      )}
    </Modal>
  );
}

export function SettingsForm({ settings, onSettings, onBack }: { settings: Settings; onSettings: (s: Settings) => void; onBack: () => void }) {
  const vol = (key: keyof Settings['volumes'], label: string) => (
    <label>
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={settings.volumes[key]}
        onInput={(e) => onSettings({ ...settings, volumes: { ...settings.volumes, [key]: Number((e.target as HTMLInputElement).value) } })}
      />
      <span aria-hidden="true">{Math.round(settings.volumes[key] * 100)}</span>
    </label>
  );
  return (
    <div class="settings">
      {vol('master', '總音量')}
      {vol('music', '古琴配樂')}
      {vol('sfx', '法術音效')}
      <label>
        <span>畫質</span>
        <select value={settings.quality} onChange={(e) => onSettings({ ...settings, quality: (e.target as HTMLSelectElement).value as Settings['quality'] })}>
          <option value="auto">自動（動態解析度）</option>
          <option value="low">流暢</option>
          <option value="high">精緻</option>
        </select>
        <span />
      </label>
      <label>
        <span>減少動態</span>
        <input type="checkbox" checked={settings.reduceMotion} onChange={(e) => onSettings({ ...settings, reduceMotion: (e.target as HTMLInputElement).checked })} />
        <span />
      </label>
      <label>
        <span>顯示效能</span>
        <input type="checkbox" checked={settings.showFps} onChange={(e) => onSettings({ ...settings, showFps: (e.target as HTMLInputElement).checked })} />
        <span />
      </label>
      <button class="btn small" onClick={onBack}>
        返回
      </button>
    </div>
  );
}

export function HelpPanel({ onClose, touch }: { onClose: () => void; touch: boolean }) {
  return (
    <Modal title="操作說明" onClose={onClose}>
      <div class="help">
        <h3>鍵盤與滑鼠</h3>
        <ul>
          <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵：移動</li>
          <li><kbd>滑鼠左鍵</kbd>（或 <kbd>J</kbd>）：御劍／普攻，朝游標方向</li>
          <li><kbd>1</kbd>–<kbd>4</kbd>：神通　<kbd>滑鼠右鍵</kbd> 或 <kbd>C</kbd>：守勢（劍修格擋、其餘護體）</li>
          <li><kbd>Space</kbd>：身法閃避（短暫無敵）</li>
          <li><kbd>F</kbd>：互動（坊市掌櫃、採藥、古槐求機緣、秘境月門）　<kbd>R</kbd>：服用回春丹</li>
          <li><kbd>Q</kbd>/<kbd>E</kbd>：旋轉視角　滑鼠滾輪：遠近</li>
          <li><kbd>I</kbd> 儲物袋　<kbd>K</kbd> 功法　<kbd>Esc</kbd> 暫停　<kbd>H</kbd> 說明</li>
        </ul>
        <h3>手把</h3>
        <ul>
          <li>左搖桿移動、右搖桿瞄準；<kbd>RT</kbd>/<kbd>X</kbd> 普攻；<kbd>RB</kbd>/<kbd>LB</kbd>/<kbd>Y</kbd>/<kbd>B</kbd> 神通 1–4</li>
          <li><kbd>A</kbd> 閃避、<kbd>LT</kbd> 回春丹、十字鍵上 互動、左右 旋轉視角、<kbd>Start</kbd> 暫停</li>
        </ul>
        {touch && (
          <>
            <h3>觸控</h3>
            <ul>
              <li>左下虛擬搖桿移動；右下按鈕普攻、神通、閃避、守勢；普攻與神通會自動瞄準最近的妖獸</li>
            </ul>
          </>
        )}
        <h3>修行要訣</h3>
        <ul>
          <li>妖獸出手前，地面會浮現<strong style={{ color: 'var(--seal-text)' }}>朱紅陣紋</strong>：看到就閃。</li>
          <li>命中妖獸身上的<strong style={{ color: 'var(--seal-text)' }}>朱紅妖丹</strong>弱點，傷害加成且更易會心。</li>
          <li>子時（23–1 時）妖獸狂暴：更快、更狠、仇恨範圍更大。</li>
          <li>陣亡會遺落一半靈石於「兵解處」，回到原地即可尋回。</li>
          <li>石碑旁的月門是秘境入口（墜魔谷、虛天殿），鎮守妖王必掉「通天靈寶」；小心空間裂縫。</li>
          <li>劍氣長城一帶劍意回復加倍；每逢子時，蠻荒妖族翻牆攻城。</li>
          <li>子時月圓，掌天瓶凝聚一滴參天造化露：可催熟靈草、溫養本命法寶，或作築基丹藥引。</li>
          <li>血色禁地盛產玉髓芝與紫猴花，但地面藏有禁制：隱約的暗紅陣紋踩上去會爆發。</li>
          <li>謹慎為上：氣血低於兩成時，神行百變符會自行催動，趁機脫身。</li>
        </ul>
      </div>
    </Modal>
  );
}
