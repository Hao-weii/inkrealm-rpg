// 音效導演：訂閱遊戲事件匯流排，把事件轉成合成音效，並以五聲音階即興古琴配樂。
import { Biome } from '../world';
import type { Game } from '../game/game';
import type { AudioPort, Volumes } from '../game/ports';
import { Synth, pentatonicFreq } from './synth';

export class AudioDirector implements AudioPort {
  private ctx: AudioContext | null = null;
  private synth: Synth | null = null;
  private volumes: Volumes = { master: 0.8, music: 0.6, sfx: 0.8 };
  private musicTimer: number | null = null;
  private game: Game | null = null;
  private melodyDeg = 5;
  private menu = false;
  private lastHitSound = 0;
  private heartbeat = 0;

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

  /** 即興古琴：五聲音階上的隨機漫步，夜晚轉羽調、子時加入鼓聲。 */
  private scheduleMusic(): void {
    const tick = (): void => {
      const s = this.synth;
      const g = this.game;
      let wait = 900;
      if (s) {
        const night = g ? g.timeOfDay < 5.5 || g.timeOfDay > 19 : false;
        const midnight = g?.midnight ?? false;
        const dungeon = g?.src.realm === 'dungeon';
        // 夜晚以羽為主音（降低一個大三度的宮），秘境更低沉
        const base = 146.83 * (night ? 0.84 : 1) * (dungeon ? 0.75 : 1);
        const r = Math.random();
        const stepSize = r < 0.5 ? 1 : r < 0.8 ? 2 : 3;
        this.melodyDeg += Math.random() < 0.5 ? stepSize : -stepSize;
        this.melodyDeg = Math.max(2, Math.min(11, this.melodyDeg));
        const vol = this.menu ? 0.35 : 0.22;
        s.pluck(pentatonicFreq(this.melodyDeg, base), 0, vol, 'music', Math.random() < 0.15 ? -1 : 0);
        if (Math.random() < 0.35) s.pluck(pentatonicFreq(this.melodyDeg - 5, base), 0.02, vol * 0.7, 'music');
        if (Math.random() < 0.12) {
          // 散音泛音點綴
          s.pluck(pentatonicFreq(this.melodyDeg + 5, base), 0.3, vol * 0.4, 'music');
        }
        if (midnight) {
          this.heartbeat++;
          s.drum(0.4);
          if (this.heartbeat % 2 === 0) setTimeout(() => this.synth?.drum(0.25), 220);
        }
        wait = (midnight ? 700 : 900) + Math.random() * (Math.random() < 0.25 ? 2200 : 900);
        // 風聲：依地貌
        if (g) {
          const b = g.biomeHere();
          const bamboo = b === Biome.BambooSea ? 1 : 0;
          const peaks = b === Biome.InkPeaks || b === Biome.FrostValley ? 1 : 0;
          s.setWind(dungeon ? 0.15 : 0.35 + peaks * 0.5 + bamboo * 0.25, bamboo * 0.8 + peaks * 0.2);
        } else s.setWind(0.3, 0.4);
      }
      this.musicTimer = window.setTimeout(tick, wait);
    };
    if (this.musicTimer === null) tick();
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
