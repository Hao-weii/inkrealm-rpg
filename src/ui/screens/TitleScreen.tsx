// 標題畫面（V2 設計稿）：水墨長卷背景（劍氣長城、松枝）、「墨境」大字、副標題旁朱紅印章、
// 中央卷軸選單；擇道入世：四幅掛軸流派立繪。
import { useEffect, useState } from 'preact/hooks';
import { CLASSES, CLASS_IDS } from '../../game/content/classes';
import { ABILITIES } from '../../game/content/abilities';
import { realmStage, type SaveData } from '../../game/rules';
import type { ClassId } from '../../game/rules/types';
import { CLASS_SEAL_CHAR, drawClassPortrait, drawLandscape } from '../art';
import { InkCanvas } from '../components/InkCanvas';
import { PORTFOLIO_URL, type Settings } from '../config';
import { HelpPanel, SettingsForm } from '../panels/Pause';
import { Modal } from '../panels/Modal';

interface Props {
  save: SaveData | null;
  saveError: string | null;
  fresh: boolean;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onContinue: () => void;
  onNew: (cls: ClassId) => void;
  onClick: () => void;
}

export function TitleScreen({ save, saveError, fresh, settings, onSettings, onContinue, onNew, onClick }: Props) {
  const [view, setView] = useState<'menu' | 'classes'>(fresh ? 'classes' : 'menu');
  const [pick, setPick] = useState<ClassId>('sword');
  const [modal, setModal] = useState<'none' | 'settings' | 'help'>('none');
  const [size, setSize] = useState<[number, number]>([window.innerWidth, window.innerHeight]);
  useEffect(() => {
    const r = (): void => setSize([window.innerWidth, window.innerHeight]);
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  const cls = CLASSES[pick];

  return (
    <div class={`title-screen ${view}`}>
      <div class="title-bg" aria-hidden="true">
        <InkCanvas width={size[0]} height={size[1]} draw={(c, w, h) => drawLandscape(c, w, h)} deps={[size[0], size[1]]} />
      </div>
      <a class="portfolio-link" href={PORTFOLIO_URL}>
        ← 返回作品集
      </a>

      {view === 'menu' ? (
        <div class="title-stack">
          <h1 class="title-logo" aria-label="墨境 Inkrealm">
            墨境
          </h1>
          <p class="title-sub">
            <span>水墨仙俠・劍氣長城</span>
            <span class="seal-stamp" aria-hidden="true">
              <span>墨</span>
              <span>境</span>
            </span>
          </p>
          <nav class="scroll title-menu" aria-label="主選單">
            <button
              class="btn ink-frame primary-seal"
              onClick={() => {
                onClick();
                setView('classes');
              }}
            >
              踏入仙途
            </button>
            <button
              class="btn ink-frame"
              disabled={!save}
              onClick={() => {
                onClick();
                onContinue();
              }}
            >
              續寫道途
            </button>
            {save && (
              <p class="save-info">
                {CLASSES[save.classId].name}・{realmStage(save.level)}・靈石 {save.stones}
              </p>
            )}
            {saveError && saveError !== '沒有存檔' && <p class="save-info" style={{ color: 'var(--seal-text)' }}>{saveError}</p>}
            <button
              class="btn ink-frame"
              onClick={() => {
                onClick();
                setModal('settings');
              }}
            >
              音畫設定
            </button>
            <button
              class="btn ink-frame"
              onClick={() => {
                onClick();
                setModal('help');
              }}
            >
              操作說明
            </button>
          </nav>
        </div>
      ) : (
        <section class="class-select" aria-labelledby="pick-title">
          <header class="class-head">
            <button
              class="btn ink-frame back"
              onClick={() => {
                onClick();
                setView('menu');
              }}
            >
              ← 返回
            </button>
            <h2 id="pick-title">
              <span class="flourish" aria-hidden="true" />
              擇道入世・四大流派
              <span class="flourish" aria-hidden="true" />
            </h2>
          </header>
          {save && <p class="overwrite-note">注意：踏入新道途會覆蓋目前的存檔。</p>}
          <div class="class-grid" role="radiogroup" aria-label="修仙流派">
            {CLASS_IDS.map((id) => {
              const c = CLASSES[id];
              return (
                <button
                  key={id}
                  class="class-card hanging"
                  role="radio"
                  aria-checked={pick === id}
                  aria-pressed={pick === id}
                  aria-label={`${c.name}，${c.lineage}・${c.title}，資源：${c.resource.name}`}
                  onClick={() => {
                    onClick();
                    setPick(id);
                  }}
                  onDblClick={() => onNew(id)}
                >
                  <span class="hang-inner">
                    <span class="seal-char" aria-hidden="true">
                      {CLASS_SEAL_CHAR[id]}
                    </span>
                    <InkCanvas width={220} height={250} draw={(ctx, w, h) => drawClassPortrait(ctx, id, w, h)} label={`${c.name}立繪`} />
                    <strong class="cname">{c.name}</strong>
                    <span class="meta">資源：{c.resource.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div class="row class-foot">
            <div class="class-detail scroll plain" aria-live="polite">
              <strong>
                {cls.name}・{cls.lineage}・{cls.title}
              </strong>
              {cls.sandbox ? '（天生 99 層）' : ''}
              <p>{cls.desc}</p>
              <span class="meta">
                神通：{cls.slots.map((s) => ABILITIES[s].name).join('、')}；守勢：{ABILITIES[cls.guard].name}
              </span>
            </div>
            <button class="btn primary ink-frame enter" onClick={() => onNew(pick)}>
              踏入道途
            </button>
          </div>
        </section>
      )}

      {modal === 'settings' && (
        <Modal title="音畫設定" onClose={() => setModal('none')}>
          <SettingsForm settings={settings} onSettings={onSettings} onBack={() => setModal('none')} />
        </Modal>
      )}
      {modal === 'help' && <HelpPanel onClose={() => setModal('none')} touch={false} />}
    </div>
  );
}
