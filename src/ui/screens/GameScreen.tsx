// 遊戲畫面：WebGL 畫布、主迴圈、HUD（V2 卷軸樣式）、浮動傷害數字、面板與自動存檔。
import { useEffect, useRef, useState } from 'preact/hooks';
import { Camera } from '../../gfx/camera';
import { InkRenderer } from '../../gfx/renderer';
import type { Game } from '../../game/game';
import { shichen } from '../../game/game';
import { buildFrame } from '../../game/view';
import { ABILITIES } from '../../game/content/abilities';
import { BIOMES, LOCUST_POS } from '../../world';
import { canAfford, realmStage, writeSave, xpToNext, type StorageLike } from '../../game/rules';
import type { AudioPort } from '../../game/ports';
import { InputManager, type UiCommand } from '../input';
import { PORTFOLIO_URL, type Settings, type UrlFlags } from '../config';
import { CLASS_SEAL_CHAR, drawAbilityIcon, drawPotionIcon } from '../art';
import { InkCanvas } from '../components/InkCanvas';
import { drawMinimap } from '../hud/minimap';
import { TouchControls } from '../hud/Touch';
import { InventoryPanel } from '../panels/Inventory';
import { SkillsPanel } from '../panels/Skills';
import { ShopPanel } from '../panels/Shop';
import { HelpPanel, PausePanel } from '../panels/Pause';

type Panel = 'none' | 'inventory' | 'skills' | 'shop' | 'pause' | 'help';

interface Props {
  game: Game;
  audio: AudioPort;
  storage: StorageLike;
  settings: Settings;
  flags: UrlFlags;
  touch: boolean;
  onSettings: (s: Settings) => void;
  onQuit: () => void;
}

interface HudState {
  hp: number;
  maxHp: number;
  res: number;
  maxRes: number;
  level: number;
  xp: number;
  xpNext: number;
  stones: number;
  potions: number;
  potionCd: number;
  cds: number[];
  afford: boolean[];
  tod: number;
  midnight: boolean;
  hint: string | null;
  boss: { name: string; frac: number } | null;
  dead: boolean;
  deathT: number;
  dodgeCd: number;
  perf: string;
  realm: 'overworld' | 'dungeon';
  place: string;
  region: string;
  fullMoon: boolean;
  dew: number;
  gourd: number;
  gourdCap: number;
  siege: number;
  cautious: boolean;
  inWall: boolean;
}

interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'warn';
}

interface Floater {
  el: HTMLSpanElement;
  x: number;
  y: number;
  z: number;
  t: number;
  dx: number;
}

export function GameScreen({ game, audio, storage, settings, flags, touch, onSettings, onQuit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<InputManager | null>(null);
  const panelRef = useRef<Panel>('none');
  const settingsRef = useRef(settings);
  const camRef = useRef<Camera | null>(null);
  const [panel, setPanelState] = useState<Panel>('none');
  const [hud, setHud] = useState<HudState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banner, setBanner] = useState<{ id: number; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState('');
  const [, setTick] = useState(0);
  settingsRef.current = settings;

  const setPanel = (p: Panel): void => {
    panelRef.current = p;
    setPanelState(p);
    if (inputRef.current) inputRef.current.blocked = p !== 'none';
    if (p !== 'none') audio.uiOpen();
  };

  const save = (): void => {
    try {
      writeSave(storage, game.toSave());
      const d = new Date();
      setSavedAt(`${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`);
    } catch {
      pushToast('存檔失敗：儲存空間不可用', 'warn');
    }
  };

  const toastId = useRef(0);
  const pushToast = (text: string, tone: Toast['tone'] = 'info'): void => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  };
  const showBanner = (text: string): void => setBanner({ id: Date.now(), text });

  useEffect(() => {
    const canvas = canvasRef.current!;
    let renderer: InkRenderer;
    try {
      renderer = new InkRenderer(canvas);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    const applyQuality = (): void => {
      const q = settingsRef.current.quality;
      renderer.lockScale = q !== 'auto';
      if (q === 'low') renderer.scale = 0.5;
      if (q === 'high') renderer.scale = 1;
    };
    applyQuality();
    const camera = new Camera();
    camRef.current = camera;
    const p0 = game.player;
    camera.target = [p0.x, p0.y + 1.2, p0.z];
    renderer.setSource(game.src);
    renderer.prepare(p0.x, p0.z);
    const input = new InputManager(canvas);
    inputRef.current = input;
    input.onCommand = (c: UiCommand) => {
      const cur = panelRef.current;
      if (c === 'pause') setPanel(cur === 'none' ? 'pause' : 'none');
      else if (c === 'inventory') setPanel(cur === 'inventory' ? 'none' : 'inventory');
      else if (c === 'skills') setPanel(cur === 'skills' ? 'none' : 'skills');
      else if (c === 'help') setPanel(cur === 'help' ? 'none' : 'help');
    };
    const detachAudio = audio.attach(game);
    audio.setMenuMusic(false);

    // ── 浮動數字 ──
    const floaters: Floater[] = [];
    const addFloater = (x: number, y: number, z: number, text: string, cls: string): void => {
      const host = floatRef.current;
      if (!host) return;
      const el = document.createElement('span');
      el.className = `floater ${cls}`;
      el.textContent = text;
      el.setAttribute('aria-hidden', 'true');
      host.appendChild(el);
      floaters.push({ el, x, y, z, t: 0, dx: (Math.random() - 0.5) * 30 });
      if (floaters.length > 60) floaters.shift()?.el.remove();
    };

    const offs = [
      game.bus.on('hit', (e) => {
        const cls = e.toPlayer ? 'player' : e.crit ? 'crit' : '';
        addFloater(e.x, e.y, e.z, `${e.blocked ? '格 ' : ''}${e.amount}`, `${cls}${e.weakpoint ? ' weak' : ''}`);
      }),
      game.bus.on('miss', (e) => addFloater(e.x, e.y, e.z, e.text, 'miss')),
      game.bus.on('heal', (e) => addFloater(game.player.x, game.player.y + 2.6, game.player.z, `+${e.amount}`, 'heal')),
      game.bus.on('toast', (e) => pushToast(e.text, e.tone)),
      game.bus.on('levelUp', (e) => {
        showBanner(e.realmChanged ? `突破・${e.realm}` : e.realm);
        pushToast(`修為精進：${e.realm}，獲得功法點`, 'good');
        save();
      }),
      game.bus.on('biomeEnter', (e) => showBanner(e.name)),
      game.bus.on('realmChange', (e) => {
        renderer.setSource(game.src);
        renderer.prepare(game.player.x, game.player.z);
        camera.target = [game.player.x, game.player.y + 1.2, game.player.z];
        camera.pitch = e.realm === 'dungeon' ? 1.1 : 0.6;
        camera.distance = e.realm === 'dungeon' ? 15 : 20;
        showBanner(e.name);
        save();
      }),
      game.bus.on('loot', (e) => pushToast(`獲得「${e.item.name}」`, e.item.tier >= 3 ? 'good' : 'info')),
      game.bus.on('kill', (e) => e.boss && showBanner(`${e.name} 伏誅`)),
      game.bus.on('dungeonCleared', () => save()),
      game.bus.on('shop', () => setPanel('shop')),
      game.bus.on('playerDeath', () => save()),
      game.bus.on('siege', (e) => e.active && showBanner(`蠻荒攻城・第 ${e.wave} 波`)),
      game.bus.on('vial', () => save()),
    ];

    // ── 主迴圈 ──
    let raf = 0;
    let last = performance.now();
    let hudAcc = 0;
    let miniAcc = 1;
    let fpsAcc = 0;
    let fpsFrames = 0;
    let fps = 60;
    let saveAcc = 0;
    let running = true;
    const loop = (now: number): void => {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      renderer.reportFrameTime(dt * 1000);
      const p = game.player;
      const paused = panelRef.current !== 'none';
      const inp = input.sample(camera, p, (x, z) => game.groundY(x, z));
      // 觸控自動瞄準最近的妖獸
      if (touch && !inp.aim) {
        let best: [number, number] | null = null;
        let bd = 22;
        for (const m of game.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - p.x, m.z - p.z);
          if (d < bd) {
            bd = d;
            best = [m.x, m.z];
          }
        }
        inp.aim = best;
      }
      if (!paused) game.update(dt, inp);

      // 相機跟隨與震動
      camera.yaw += inp.camYaw * dt * 1.8;
      camera.distance = Math.max(8, Math.min(30, camera.distance + inp.camZoom * 1.5));
      const k = 1 - Math.exp(-dt * 9);
      const tgt: [number, number, number] = [p.x, p.y + 1.2, p.z];
      camera.target = [camera.target[0] + (tgt[0] - camera.target[0]) * k, camera.target[1] + (tgt[1] - camera.target[1]) * k, camera.target[2] + (tgt[2] - camera.target[2]) * k];
      const shake = settingsRef.current.reduceMotion ? 0 : game.shake * game.shake * 0.5;
      const saved = camera.target;
      if (shake > 0) camera.target = [saved[0] + (Math.random() - 0.5) * shake, saved[1] + (Math.random() - 0.5) * shake, saved[2] + (Math.random() - 0.5) * shake];
      renderer.render(buildFrame(game, camera, now / 1000));
      camera.target = saved;

      // 浮動數字跟隨世界座標
      const host = floatRef.current;
      if (host) {
        const w = host.clientWidth;
        const h = host.clientHeight;
        const still = settingsRef.current.reduceMotion;
        for (let i = floaters.length - 1; i >= 0; i--) {
          const f = floaters[i];
          f.t += dt;
          if (f.t > 1) {
            f.el.remove();
            floaters.splice(i, 1);
            continue;
          }
          const s = camera.project([f.x, f.y, f.z], w, h);
          if (!s) {
            f.el.style.opacity = '0';
            continue;
          }
          const rise = still ? 0 : f.t * 40;
          f.el.style.transform = `translate(${s[0] + (still ? 0 : f.dx * f.t)}px, ${s[1] - rise}px) translate(-50%, -50%)`;
          f.el.style.opacity = String(f.t < 0.7 ? 1 : 1 - (f.t - 0.7) / 0.3);
        }
      }

      fpsAcc += dt;
      fpsFrames++;
      if (fpsAcc > 0.5) {
        fps = fpsFrames / fpsAcc;
        fpsAcc = 0;
        fpsFrames = 0;
      }

      // 小地圖
      miniAcc += dt;
      if (miniAcc > 0.35 && miniRef.current) {
        miniAcc = 0;
        const ctx = miniRef.current.getContext('2d');
        if (ctx) drawMinimap(ctx, game, miniRef.current.width, camera.yaw);
      }

      // HUD（10 Hz）
      hudAcc += dt;
      if (hudAcc > 0.1) {
        hudAcc = 0;
        const cls = p.cls;
        const ids = [cls.basic, ...cls.slots, cls.guard];
        const boss = game.bossUid !== null ? game.monsters.find((m) => m.uid === game.bossUid && m.alive) : undefined;
        const st = renderer.stats();
        setHud({
          hp: p.hp,
          maxHp: p.stats.maxHp,
          res: p.res,
          maxRes: p.stats.maxRes,
          level: p.level,
          xp: p.xp,
          xpNext: xpToNext(p.level),
          stones: p.stones,
          potions: p.potions,
          potionCd: p.potionCd / 6,
          cds: ids.map((id) => {
            const a = ABILITIES[id];
            const total = a.cooldown * (1 - p.stats.cdr);
            return total > 0 ? Math.min(1, (p.cooldowns[id] ?? 0) / total) : 0;
          }),
          afford: ids.map((id) => canAfford(p.res, ABILITIES[id].cost)),
          tod: game.timeOfDay,
          midnight: game.midnight,
          hint: game.interactHint(),
          boss: boss ? { name: boss.def.name, frac: Math.max(0, boss.hp / boss.stats.maxHp) } : null,
          dead: !p.alive,
          deathT: p.deathT,
          dodgeCd: p.dodgeCd,
          perf: `${fps.toFixed(0)} fps・GPU ${st.timerSupported ? st.gpuMs.toFixed(1) + 'ms' : '—'}・CPU ${st.cpuMs.toFixed(1)}ms・解析度 ${(st.scale * 100).toFixed(0)}% (${st.width}×${st.height})`,
          realm: game.src.realm,
          place: game.dungeon ? game.dungeon.name.split('・')[0] : BIOMES[game.biomeHere()].name,
          region: game.dungeon
            ? `${game.dungeon.name.split('・')[1] ?? ''}・鎮守妖王${game.bossUid !== null ? '在此' : '已伏誅'}`
            : game.biomeHere() === 4
              ? '青石板老街・坊市'
              : `距驪珠洞天 ${Math.round(Math.hypot(p.x - LOCUST_POS[0], p.z - LOCUST_POS[1]) / 50)} 里`,
          fullMoon: game.fullMoonTonight(),
          dew: p.dew,
          gourd: p.gourd,
          gourdCap: game.gourdCap(),
          siege: game.siegeWave,
          cautious: p.cautiousT > 0,
          inWall: game.inSwordWall(),
        });
        applyQuality();
      }

      saveAcc += dt;
      if (saveAcc > 20) {
        saveAcc = 0;
        save();
      }
    };
    raf = requestAnimationFrame(loop);

    const onHide = (): void => {
      if (document.visibilityState === 'hidden') {
        save();
        audio.suspend();
      } else {
        audio.resume();
        last = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    canvas.focus();
    // 測試與除錯用
    (window as unknown as { __inkrealm?: unknown }).__inkrealm = { game, renderer, camera };

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      offs.forEach((o) => o());
      detachAudio();
      input.dispose();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      floaters.forEach((f) => f.el.remove());
      renderer.dispose();
      save();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  if (error) {
    return (
      <div class="error-screen">
        <div class="scroll">
          <h2>畫卷無法展開</h2>
          <p>{error}</p>
          <p>請改用支援 WebGL 2 的瀏覽器（新版 Chrome、Edge、Firefox 或 Safari 15 以上）。</p>
          <div class="row">
            <button class="btn" onClick={onQuit}>
              返回主選單
            </button>
            <a class="btn" href={PORTFOLIO_URL}>
              返回作品集
            </a>
          </div>
        </div>
      </div>
    );
  }

  const p = game.player;
  const cls = p.cls;
  const ids = [cls.basic, ...cls.slots, cls.guard];
  const keys = ['左鍵', '1', '2', '3', '4', '右鍵'];
  const near = game.interactHint() === '與坊市掌櫃交易';
  const sealChar = CLASS_SEAL_CHAR[p.classId];

  return (
    <div class={`game-root ${touch ? 'touch' : ''}`}>
      <canvas
        ref={canvasRef}
        class="game-canvas"
        tabIndex={0}
        role="application"
        aria-label="墨境遊戲畫面。WASD 移動，滑鼠左鍵普攻，1 到 4 施展神通，右鍵或 C 守勢，空白鍵閃避，H 開啟操作說明。"
      />
      <div class="floaters" ref={floatRef} />
      <a class="portfolio-link" href={PORTFOLIO_URL}>
        ← 返回作品集
      </a>

      {hud && (
        <div class="hud">
          <section class="hud-card scroll-h status" aria-label="角色狀態">
            <div class="realm">
              <span class="seal-mini" aria-hidden="true">
                {sealChar}
              </span>
              <strong>
                {cls.name}・{realmStage(hud.level)}
              </strong>
              <span class="lv">{hud.level} 層</span>
            </div>
            <div class="bar-row">
              <span class="bar-name">氣血</span>
              <div class="bar hp" role="meter" aria-label="氣血" aria-valuemin={0} aria-valuemax={Math.round(hud.maxHp)} aria-valuenow={Math.round(hud.hp)}>
                <i style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }} />
              </div>
              <span class="bar-num">
                {Math.ceil(hud.hp)}/{Math.round(hud.maxHp)}
              </span>
            </div>
            <div class="bar-row">
              <span class="bar-name">{cls.resource.name.length > 2 ? '浩然' : cls.resource.name}</span>
              <div class={`bar res ${cls.resource.kind}`} role="meter" aria-label={cls.resource.name} aria-valuemin={0} aria-valuemax={Math.round(hud.maxRes)} aria-valuenow={Math.round(hud.res)}>
                <i style={{ width: `${(hud.res / hud.maxRes) * 100}%` }} />
              </div>
              <span class="bar-num">
                {Math.floor(hud.res)}/{Math.round(hud.maxRes)}
              </span>
            </div>
            {cls.resource.kind === 'intent' && (
              <div class="bar-row small">
                <span class="bar-name">劍葫</span>
                <div class="bar gourd" role="meter" aria-label="養劍葫溫養的劍意" aria-valuemin={0} aria-valuemax={hud.gourdCap} aria-valuenow={Math.round(hud.gourd)}>
                  <i style={{ width: `${(hud.gourd / hud.gourdCap) * 100}%` }} />
                </div>
                <span class="bar-num">
                  {Math.floor(hud.gourd)}/{hud.gourdCap}
                </span>
              </div>
            )}
            {!cls.sandbox && (
              <div class="bar xp" role="meter" aria-label="修為" aria-valuemin={0} aria-valuemax={hud.xpNext} aria-valuenow={Math.round(hud.xp)}>
                <i style={{ width: `${Math.min(100, (hud.xp / hud.xpNext) * 100)}%` }} />
              </div>
            )}
            {(hud.cautious || hud.inWall) && (
              <div class="status-tags">
                {hud.cautious && <span class="tag seal">神行百變</span>}
                {hud.inWall && cls.resource.kind === 'intent' && <span class="tag">劍意 ×2</span>}
              </div>
            )}
          </section>

          {!hud.boss && (
            <div class="hud-brand" aria-hidden="true">
              墨境
              <span class="seal-stamp tiny">
                <span>墨</span>
                <span>境</span>
              </span>
            </div>
          )}

          <div class="topright">
            <section class={`hud-card place ink-frame-box ${hud.midnight ? 'midnight' : ''}`} aria-live="polite" aria-label="所在地與時辰">
              <strong class="place-name">{hud.place}</strong>
              <span class="place-sub">
                <span>{hud.region}</span>
                <span>
                  {shichen(hud.tod)}
                  {hud.fullMoon ? '・月圓' : ''}
                </span>
              </span>
              {hud.midnight && <span class="place-warn">{hud.siege > 0 ? `蠻荒攻城・第 ${hud.siege} 波` : '子時・妖獸狂暴'}</span>}
            </section>
            <div class="hud-buttons">
              <button class="btn ink-frame small" onClick={() => setPanel('inventory')}>
                儲物袋{!touch && <kbd class="key-hint">I</kbd>}
              </button>
              <button class="btn ink-frame small" onClick={() => setPanel('skills')}>
                功法神通{!touch && <kbd class="key-hint">K</kbd>}
              </button>
              {touch && (
                <button class="btn ink-frame small" onClick={() => setPanel('pause')} aria-label="暫停選單">
                  ☰
                </button>
              )}
            </div>
            {!touch && (
              <div class="hud-card minimap">
                <canvas ref={miniRef} width={150} height={150} style={{ width: 150, height: 150 }} role="img" aria-label="小地圖：黑點為妖獸，圓圈為秘境月門，朱紅方印為兵解處" />
              </div>
            )}
          </div>

          {hud.boss && (
            <section class="hud-card bossbar" aria-label={`首領 ${hud.boss.name}`}>
              <strong>{hud.boss.name}</strong>
              <div class="bar hp">
                <i style={{ width: `${hud.boss.frac * 100}%` }} />
              </div>
            </section>
          )}

          {!touch && (
            <div class="hud-card scroll-h skillbar" role="toolbar" aria-label="神通">
              {ids.map((id, i) => {
                const a = ABILITIES[id];
                return (
                  <button
                    key={id}
                    class={`slot ${i === 0 ? 'basic' : ''} ${i === 5 ? 'guard' : ''} ${hud.afford[i] ? '' : 'unaffordable'}`}
                    aria-label={`${a.name}${hud.cds[i] > 0 ? '，冷卻中' : ''}${hud.afford[i] ? '' : `，${cls.resource.name}不足`}`}
                    onClick={() => {
                      if (!inputRef.current) return;
                      if (i >= 1 && i <= 4) inputRef.current.touch.abilities[i - 1] = true;
                      if (i === 5) inputRef.current.touch.guard = true;
                    }}
                    tabIndex={-1}
                  >
                    <span class="slot-icon">
                      <InkCanvas width={48} draw={(c, w) => drawAbilityIcon(c, id, w)} />
                      {hud.cds[i] > 0 && <span class="cd" style={{ '--cd': `${hud.cds[i] * 360}deg` } as Record<string, string>} />}
                      <span class="key">{keys[i]}</span>
                      {a.cost > 0 && <span class="cost">{a.cost}</span>}
                    </span>
                    <span class="slot-label">{a.short}</span>
                  </button>
                );
              })}
              <button class="slot" aria-label={`回春丹 ${hud.potions} 枚`} onClick={() => game.drinkPotion()} tabIndex={-1}>
                <span class="slot-icon">
                  <InkCanvas width={48} draw={(c, w) => drawPotionIcon(c, w)} />
                  {hud.potionCd > 0 && <span class="cd" style={{ '--cd': `${hud.potionCd * 360}deg` } as Record<string, string>} />}
                  <span class="key">R</span>
                  <span class="cost">×{hud.potions}</span>
                </span>
                <span class="slot-label">丹藥</span>
              </button>
            </div>
          )}

          <div class="hud-card wallet" aria-label="資產">
            <span>靈石 {hud.stones}</span>
            <span title="掌天瓶中的參天造化露">造化露 {hud.dew}</span>
            {touch && <span>回春丹 {hud.potions}</span>}
            {game.corpse && <span style={{ color: 'var(--seal-text)' }}>兵解處 {game.corpse.stones}</span>}
          </div>

          {hud.hint && !hud.dead && (
            <div class="hud-card hint">
              {!touch && <kbd>F</kbd>}
              {hud.hint}
            </div>
          )}

          {settings.showFps || flags.debug ? <div class="hud-card perf">{hud.perf}</div> : null}

          {hud.dead && (
            <div class="death" role="alert">
              <h2>兵解</h2>
              <p>{Math.max(0, Math.ceil(hud.deathT))} 息後於驪珠洞天重塑肉身……</p>
            </div>
          )}
        </div>
      )}

      <div class="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} class={`hud-card toast ${t.tone}`}>
            {t.text}
          </div>
        ))}
      </div>
      {banner && (
        <div key={banner.id} class="banner" aria-hidden="true">
          {banner.text}
        </div>
      )}

      {touch && inputRef.current && panel === 'none' && <TouchControls input={inputRef.current} slots={[...cls.slots]} guardName={ABILITIES[cls.guard].name} />}

      {panel === 'inventory' && <InventoryPanel game={game} canSell={near} touch={touch} onClose={() => setPanel('none')} onChange={() => setTick((x) => x + 1)} onAction={() => audio.uiClick()} />}
      {panel === 'skills' && <SkillsPanel game={game} onClose={() => setPanel('none')} onChange={() => setTick((x) => x + 1)} onAction={() => audio.uiClick()} />}
      {panel === 'shop' && <ShopPanel game={game} onClose={() => setPanel('none')} onOpenInventory={() => setPanel('inventory')} onChange={() => setTick((x) => x + 1)} onAction={() => audio.uiClick()} />}
      {panel === 'help' && <HelpPanel onClose={() => setPanel('none')} touch={touch} />}
      {panel === 'pause' && (
        <PausePanel
          settings={settings}
          onSettings={onSettings}
          onResume={() => setPanel('none')}
          onSave={() => {
            save();
            pushToast('道途已刻錄', 'good');
          }}
          onQuit={() => {
            save();
            onQuit();
          }}
          onHelp={() => setPanel('help')}
          savedAt={savedAt}
        />
      )}
    </div>
  );
}
