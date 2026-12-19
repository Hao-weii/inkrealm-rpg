// 介面根元件：主選單 ↔ 遊戲。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Game } from '../game/game';
import { clearSave, readSave, type SaveData } from '../game/rules';
import { CLASSES } from '../game/content/classes';
import type { ClassId } from '../game/rules/types';
import type { AudioPort } from '../game/ports';
import { isTouchDevice, loadSettings, readUrlFlags, safeStorage, saveSettings, type Settings } from './config';
import { TitleScreen } from './screens/TitleScreen';
import { GameScreen } from './screens/GameScreen';
import { InkFilters } from './components/InkFilters';
import { installDebugHooks } from './debugHooks';

export function App({ audio }: { audio: AudioPort }) {
  const flags = useMemo(() => readUrlFlags(), []);
  const storage = useMemo(() => safeStorage(), []);
  const touch = useMemo(() => isTouchDevice(flags), [flags]);
  const [settings, setSettings] = useState<Settings>(() => loadSettings(storage));
  const [game, setGame] = useState<Game | null>(null);
  const gameRef = useRef<Game | null>(null);
  gameRef.current = game;

  // 自動化試玩掛鉤：僅 ?test=1 或開發模式
  useEffect(() => {
    if (!flags.test && !import.meta.env.DEV) return;
    return installDebugHooks(() => gameRef.current);
  }, [flags.test]);
  const [saveInfo, setSaveInfo] = useState<{ data: SaveData | null; error: string | null }>({ data: null, error: null });

  const refreshSave = (): void => {
    const r = readSave(storage);
    setSaveInfo(r.ok ? { data: r.data, error: null } : { data: null, error: r.error });
  };

  useEffect(() => {
    refreshSave();
    audio.setVolumes(settings.volumes);
    // 第一次互動解鎖音效
    const unlock = (): void => {
      audio.unlock();
      audio.setVolumes(settings.volumes);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    // ?new&class=sword：直接開新局（方便分享與測試）
    if (flags.fresh && flags.classId && flags.classId in CLASSES) startNew(flags.classId as ClassId);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSettings = (s: Settings): void => {
    setSettings(s);
    saveSettings(storage, s);
    audio.setVolumes(s.volumes);
  };

  const startNew = (cls: ClassId): void => {
    audio.unlock();
    clearSave(storage);
    const seed = flags.seed ?? (Math.random() * 0xffffffff) >>> 0;
    setGame(new Game({ seed, classId: cls }));
  };

  const cont = (): void => {
    const s = saveInfo.data;
    if (!s) return;
    audio.unlock();
    setGame(new Game({ seed: s.seed, classId: s.classId, save: s }));
  };

  useEffect(() => {
    audio.setMenuMusic(!game);
    document.title = game ? `墨境・${CLASSES[game.player.classId].name}` : '墨境 Inkrealm・水墨仙俠';
  }, [game]);

  if (game) {
    return (
      <>
        <InkFilters />
        <GameScreen
        game={game}
        audio={audio}
        storage={storage}
        settings={settings}
        flags={flags}
        touch={touch}
        onSettings={updateSettings}
        onQuit={() => {
          setGame(null);
          refreshSave();
        }}
        />
      </>
    );
  }
  return (
    <>
      <InkFilters />
      <TitleScreen
      save={flags.fresh ? null : saveInfo.data}
      saveError={saveInfo.error}
      fresh={flags.fresh}
      settings={settings}
      onSettings={updateSettings}
      onContinue={cont}
      onNew={startNew}
      onClick={() => audio.uiClick()}
      />
    </>
  );
}
