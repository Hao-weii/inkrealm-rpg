// 音效導演：訂閱遊戲事件匯流排，把事件轉成合成音效，並依情境演奏五聲音階仙俠配樂（score.ts 作曲、synth.ts 演奏）。
import { Biome } from '../world';
import type { Game } from '../game/game';
import type { AudioPort, Volumes } from '../game/ports';
import { Synth, pentatonicFreq } from './synth';
import { Composer, barSeconds, chooseMood, type Bar, type MoodId } from './score';

/** 前瞻排程視窗（秒） */
const LOOKAHEAD = 0.5;

export class AudioDirector implements AudioPort {
  private ctx: AudioContext | null = null;
  private synth: Synth | null = null;
  private volumes: Volumes = { master: 0.8, music: 0.6, sfx: 0.8 };
  private musicTimer: number | null = null;
  private game: Game | null = null;
  private menu = false;
  private lastHitSound = 0;
  private composer = new Composer();
  private nextBar = 0;
  private bars: { gain: GainNode; end: number }[] = [];
  private combatUntil = 0;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.synth = new Synth(this.ctx);
    this.applyVolumes();
    this.synth.startWind();
    this.scheduleMusic();
  }

  setVolumes(v: Volumes): void {
    this.volumes = v;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.synth || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.synth.master.gain.setTargetAtTime(this.volumes.master, t, 0.05);
    this.synth.music.gain.setTargetAtTime(this.volumes.music * 0.7, t, 0.05);
    this.synth.sfx.gain.setTargetAtTime(this.volumes.sfx, t, 0.05);
    this.synth.ambience.gain.setTargetAtTime(this.volumes.sfx * 0.8, t, 0.05);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
  }

  uiClick(): void {
    this.synth?.woodblock();
  }

  uiOpen(): void {
    this.synth?.pluck(pentatonicFreq(10), 0, 0.3, 'sfx');
  }

  setMenuMusic(on: boolean): void {
    this.menu = on;
  }

  /** 目前的配樂情境（含戰鬥遲滯：進入快、離開慢，避免一碰就切歌）。 */
  private currentMood(): { mood: MoodId; intensity: number } {
    const g = this.game;
    const now = this.ctx?.currentTime ?? 0;
    if (!g || this.menu) return { mood: 'title', intensity: 0 };
    const p = g.player;
    const boss = g.bossUid !== null && g.monsters.some((m) => m.uid === g.bossUid && Math.hypot(m.x - p.x, m.z - p.z) < 28);
    const siege = g.siegeWave > 0;
    if (p.combatT < 3 || boss || siege) this.combatUntil = now + 7;
    const combat = now < this.combatUntil;
    const mood = chooseMood({
      menu: false,
      inGame: true,
      midnight: g.midnight,
      siege,
      dungeon: g.src.realm === 'dungeon',
      town: g.biomeHere() === Biome.LizhuTown,
      combat,
      boss,
    });
    return { mood, intensity: boss || siege ? 1 : 0 };
  }

  /**
   * 配樂排程：前瞻式排程器把作曲器產生的小節換算成 AudioContext 時間。
   * 每小節走自己的 GainNode，情境急轉（進出戰鬥、回選單）時可把已排程的音淡出並立刻接上新樂句。
   */
  private scheduleMusic(): void {
    const tick = (): void => {
      const s = this.synth;
      const ctx = this.ctx;
      if (s && ctx && ctx.state === 'running') {
        const now = ctx.currentTime;
        const { mood, intensity } = this.currentMood();
        const playing = this.composer.currentMood;
        if (playing !== null && mood !== playing && (mood === 'combat' || playing === 'combat' || mood === 'title' || playing === 'title')) {
          // 急轉：淡出尚未奏完的小節
          for (const b of this.bars) {
            b.gain.gain.cancelScheduledValues(now);
            b.gain.gain.setValueAtTime(b.gain.gain.value, now);
            b.gain.gain.setTargetAtTime(0, now, mood === 'combat' ? 0.15 : 0.5);
          }
          this.bars = [];
          this.nextBar = now + (mood === 'combat' ? 0.12 : 0.9);
        }
        if (this.nextBar < now) this.nextBar = now + 0.08;
        while (this.nextBar < now + LOOKAHEAD) {
          const bar = this.composer.next(mood, intensity);
          this.playBar(bar, this.nextBar);
          this.nextBar += barSeconds(bar);
        }
        this.bars = this.bars.filter((b) => b.end > now);
        // 風聲：依地貌
        const g = this.game;
        if (g) {
          const b = g.biomeHere();
          const dungeon = g.src.realm === 'dungeon';
          const bamboo = b === Biome.BambooSea ? 1 : 0;
          const peaks = b === Biome.InkPeaks || b === Biome.FrostValley ? 1 : 0;
          s.setWind(dungeon ? 0.15 : 0.35 + peaks * 0.5 + bamboo * 0.25, bamboo * 0.8 + peaks * 0.2);
        } else s.setWind(0.3, 0.4);
      }
      this.musicTimer = window.setTimeout(tick, 120);
    };
    if (this.musicTimer === null) tick();
  }

  private playBar(bar: Bar, t0: number): void {
    const s = this.synth;
    const ctx = this.ctx;
    if (!s || !ctx) return;
    const spb = 60 / bar.bpm;
    const len = barSeconds(bar);
    const gain = ctx.createGain();
    gain.gain.value = 1;
    gain.connect(s.score);
    this.bars.push({ gain, end: t0 + len + 4 });
    const f = (deg: number): number => pentatonicFreq(deg, bar.root);
    const dark = bar.mood === 'midnight' || bar.mood === 'abyss';
    for (const e of bar.events) {
      const t = t0 + e.beat * spb;
      const dur = e.dur * spb;
      switch (e.voice) {
        case 'xiao':
        case 'dizi':
          s.flute(t, f(e.deg), dur, e.vel * 0.55, { kind: e.voice, bend: e.bend, vibrato: e.vibrato, pan: e.pan, dest: gain });
          break;
        case 'guqin':
          if (e.harmonic) s.qinHarmonic(t, f(e.deg), e.vel * 0.5, { pan: e.pan, dest: gain });
          else s.guqin(t, f(e.deg), e.vel * 0.85, { slideRatio: e.slide ? f(e.deg + e.slide) / f(e.deg) : undefined, vibrato: e.vibrato, dur, pan: e.pan, dest: gain });
          break;
        case 'zheng':
          s.zheng(t, f(e.deg), e.vel * 0.55, { pan: e.pan, dest: gain });
          break;
        case 'pad':
          s.pad(t, (e.chord ?? [e.deg]).map(f), dur, e.vel * 0.5, { dark, dest: gain });
          break;
        case 'drum':
          s.drum(e.vel * 0.7, t, gain);
          break;
        case 'rim':
          s.rim(t, e.vel, gain);
          break;
        case 'woodblock':
          s.woodblock(e.vel, t, gain);
          break;
        case 'bell':
          s.chime(f(e.deg), e.vel, 4, t, gain);
          break;
      }
    }
  }

  attach(game: Game): () => void {
    this.game = game;
    const s = (): Synth | null => this.synth;
    const offs = [
      game.bus.on('cast', (e) => {
        const sy = s();
        if (!sy) return;
        if (e.element === 'sword') sy.swordRing(0.9 + Math.random() * 0.25, e.shape === 'melee' ? 0.18 : 0.3);
        else if (e.element === 'thunder') setTimeout(() => s()?.thunder(0.55), e.shape === 'strike' ? 450 : 0);
        else if (e.element === 'fire') sy.fire();
        else if (e.element === 'ice') sy.ice();
        else if (e.shape === 'shield') sy.chime(392, 0.25, 1.6);
        else sy.whoosh();
      }),
      game.bus.on('hit', (e) => {
        const sy = s();
        if (!sy) return;
        const now = performance.now();
        if (now - this.lastHitSound < 45) return;
        this.lastHitSound = now;
        sy.hit(e.crit || e.toPlayer, e.toPlayer ? 0.5 : 0.3);
        if (e.crit) sy.swordRing(1.4, 0.15);
        if (e.weakpoint) sy.pluck(pentatonicFreq(12), 0, 0.2, 'sfx');
      }),
      game.bus.on('kill', (e) => {
        s()?.pluck(pentatonicFreq(e.boss ? 0 : 7), 0, 0.35, 'sfx', e.boss ? -2 : 0);
        if (e.boss) s()?.chime(110, 0.5, 4);
      }),
      game.bus.on('levelUp', () => {
        const sy = s();
        if (!sy) return;
        [0, 2, 4, 5, 7, 10].forEach((d, i) => sy.pluck(pentatonicFreq(d + 5), i * 0.09, 0.35, 'sfx'));
      }),
      game.bus.on('loot', (e) => {
        const sy = s();
        if (!sy) return;
        for (let i = 0; i <= e.item.tier; i++) sy.pluck(pentatonicFreq(10 + i), i * 0.07, 0.25, 'sfx');
      }),
      game.bus.on('stones', () => s()?.pluck(pentatonicFreq(13), 0, 0.12, 'sfx')),
      game.bus.on('playerDeath', () => s()?.chime(98, 0.6, 5)),
      game.bus.on('corpseRecovered', () => s()?.chime(330, 0.3, 2)),
      game.bus.on('dodge', () => s()?.whoosh(0.3)),
      game.bus.on('parry', () => s()?.swordRing(1.6, 0.35)),
      game.bus.on('telegraph', (e) => {
        if (e.boss) s()?.drum(0.35);
      }),
      game.bus.on('realmChange', () => s()?.chime(165, 0.4, 3.5)),
      game.bus.on('midnight', (e) => {
        if (e.active) s()?.chime(87, 0.5, 4);
      }),
      game.bus.on('potion', () => s()?.pluck(pentatonicFreq(9), 0, 0.2, 'sfx')),
      // V2：掌天瓶凝露（羽音高泛音）、蠻荒攻城（戰鼓三通）、神行百變符、採藥、丹成、言出法隨、禁制、機緣
      game.bus.on('vial', () => {
        const sy = s();
        if (!sy) return;
        [14, 12, 16].forEach((d, i) => sy.pluck(pentatonicFreq(d), i * 0.16, 0.18, 'sfx'));
      }),
      game.bus.on('siege', (e) => {
        const sy = s();
        if (!sy) return;
        if (e.active) [0, 0.28, 0.56].forEach((t) => setTimeout(() => s()?.drum(0.5), t * 1000));
        else sy.chime(196, 0.35, 3);
      }),
      game.bus.on('cautious', () => {
        s()?.whoosh(0.4);
        s()?.pluck(pentatonicFreq(11), 0.05, 0.2, 'sfx', 2);
      }),
      game.bus.on('herb', () => s()?.pluck(pentatonicFreq(8), 0, 0.18, 'sfx')),
      game.bus.on('brew', () => {
        const sy = s();
        if (!sy) return;
        sy.fire(0.25);
        [5, 7, 9].forEach((d, i) => sy.pluck(pentatonicFreq(d), 0.25 + i * 0.1, 0.25, 'sfx'));
      }),
      game.bus.on('glyph', () => {
        s()?.woodblock(0.3);
        s()?.chime(262, 0.25, 1.8);
      }),
      game.bus.on('hazard', () => {
        s()?.thunder(0.35);
        s()?.drum(0.4);
      }),
      game.bus.on('fortune', () => s()?.chime(330, 0.3, 2.5)),
    ];
    return () => {
      offs.forEach((o) => o());
      if (this.game === game) this.game = null;
    };
  }
}
