// Web Audio 即時合成：古琴撥弦（Karplus-Strong 離線生成）、劍鳴、雷法、離火、玄冰、竹林風聲。
// 配樂聲部：洞簫／竹笛（氣聲＋延遲揉音＋倚音滑入）、古琴（走手滑音、吟猱、泛音）、古箏（明亮撥弦）、溫潤鋪底 pad、戰鼓與磬。

/** 五聲音階：宮商角徵羽（相對宮音的半音數） */
export const PENTATONIC = [0, 2, 4, 7, 9];
export const BASE_FREQ = 146.83; // D3 為宮

export function pentatonicFreq(degree: number, base = BASE_FREQ): number {
  const oct = Math.floor(degree / 5);
  const step = ((degree % 5) + 5) % 5;
  return base * Math.pow(2, oct + PENTATONIC[step] / 12);
}

/** Karplus-Strong 撥弦：回傳單聲道樣本（純函式，可測試）。 */
export function karplusStrong(freq: number, sampleRate: number, seconds: number, opts: { damping?: number; brightness?: number; seed?: number } = {}): Float32Array<ArrayBuffer> {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  const period = Math.max(2, Math.round(sampleRate / freq));
  const buf = new Float32Array(period);
  let s = (opts.seed ?? 12345) >>> 0;
  const rand = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const bright = opts.brightness ?? 0.6;
  let prev = 0;
  for (let i = 0; i < period; i++) {
    // 以低通雜訊激發：較柔和的古琴音色
    const r = rand() * 2 - 1;
    prev = prev + (r - prev) * bright;
    buf[i] = prev;
  }
  const damping = opts.damping ?? 0.996;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const cur = buf[idx];
    const nxt = buf[(idx + 1) % period];
    const v = (cur + nxt) * 0.5 * damping;
    buf[idx] = v;
    out[i] = cur;
    idx = (idx + 1) % period;
  }
  // 起音包絡避免爆音
  const att = Math.min(n, Math.floor(sampleRate * 0.004));
  for (let i = 0; i < att; i++) out[i] *= i / att;
  return out;
}

export function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 987654321;
  for (let i = 0; i < d.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  return b;
}

/** 程序化殘響：指數衰減的雜訊脈衝。 */
export function impulseResponse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let s = 1234 + ch * 777;
    for (let i = 0; i < len; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      d[i] = ((s / 4294967296) * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return b;
}

export class Synth {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  readonly ambience: GainNode;
  /** 配樂混音（作曲器的所有聲部經此進入 music 匯流排） */
  readonly score: GainNode;
  private reverb: ConvolverNode;
  private reverbSend: GainNode;
  private noise: AudioBuffer;
  private plucks = new Map<string, AudioBuffer>();
  private strings = new Map<string, AudioBuffer>();
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.ambience = ctx.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.ambience.connect(this.master);
    this.score = ctx.createGain();
    this.score.connect(this.music);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulseResponse(ctx, 3.2, 2.6);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.master);
    this.noise = noiseBuffer(ctx, 2);
  }

  private env(g: GainNode, t: number, a: number, peak: number, d: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  private out(bus: AudioNode, wet = 0.3, pan = 0): GainNode {
    const g = this.ctx.createGain();
    if (pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(bus);
    } else g.connect(bus);
    if (wet > 0) {
      const s = this.ctx.createGain();
      s.gain.value = wet;
      g.connect(s);
      s.connect(this.reverbSend);
    }
    return g;
  }

  /** 古琴／古箏撥弦，附帶「吟猱」的微滑音。 */
  pluck(freq: number, when = 0, vol = 0.5, bus: 'music' | 'sfx' = 'music', slide = 0): void {
    const key = freq.toFixed(1);
    let buf = this.plucks.get(key);
    if (!buf) {
      const data = karplusStrong(freq, this.ctx.sampleRate, 2.2, { damping: 0.9965, brightness: 0.5, seed: Math.round(freq * 100) });
      buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.plucks.set(key, buf);
    }
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (slide !== 0) {
      src.playbackRate.setValueAtTime(1, t + 0.15);
      src.playbackRate.linearRampToValueAtTime(Math.pow(2, slide / 12), t + 0.5);
    }
    const g = this.out(bus === 'music' ? this.music : this.sfx, 0.45);
    g.gain.value = vol;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    src.connect(lp);
    lp.connect(g);
    src.start(t);
  }

  /** 清脆劍鳴：非諧和泛音＋金屬擦刮雜訊。 */
  swordRing(pitch = 1, vol = 0.35): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.4);
    g.gain.value = vol;
    const partials = [1, 2.76, 5.4, 8.93];
    partials.forEach((p, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 1180 * pitch * p;
      const og = this.ctx.createGain();
      this.env(og, t, 0.004, 0.25 / (i + 1), 0.6 + 0.5 / (i + 1));
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + 1.3);
    });
    this.noiseHit(g, t, 'bandpass', 4200 * pitch, 2, 0.15, 0.08, 9000 * pitch);
  }

  private noiseHit(dest: AudioNode, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, dur: number, toFreq?: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, peak, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.1);
  }

  /** 雷法轟鳴：高頻爆裂＋低頻滾雷。 */
  thunder(vol = 0.6): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.6);
    g.gain.value = vol;
    this.noiseHit(g, t, 'highpass', 2500, 0.7, 0.9, 0.08);
    this.noiseHit(g, t + 0.02, 'bandpass', 900, 1, 0.5, 0.25, 300);
    this.noiseHit(g, t + 0.05, 'lowpass', 400, 0.8, 0.9, 1.8, 60);
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 1);
    const og = this.ctx.createGain();
    this.env(og, t, 0.01, 0.5, 1.0);
    o.connect(og);
    og.connect(g);
    o.start(t);
    o.stop(t + 1.2);
  }

  fire(vol = 0.4): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.25);
    g.gain.value = vol;
    this.noiseHit(g, t, 'lowpass', 1800, 0.8, 0.7, 0.5, 300);
    for (let i = 0; i < 5; i++) this.noiseHit(g, t + 0.05 + Math.random() * 0.4, 'bandpass', 2500 + Math.random() * 2000, 4, 0.3, 0.03);
  }

  ice(vol = 0.35): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.5);
    g.gain.value = vol;
    [2093, 2637, 3136, 3951].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const og = this.ctx.createGain();
      this.env(og, t + i * 0.03, 0.003, 0.2, 0.5);
      o.connect(og);
      og.connect(g);
      o.start(t + i * 0.03);
      o.stop(t + i * 0.03 + 0.6);
    });
    this.noiseHit(g, t, 'highpass', 6000, 0.7, 0.2, 0.2);
  }

  /** 命中：沉悶擊打＋墨點雜訊。 */
  hit(heavy = false, vol = 0.4): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.1);
    g.gain.value = vol;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 160 : 220, t);
    o.frequency.exponentialRampToValueAtTime(heavy ? 45 : 70, t + 0.15);
    const og = this.ctx.createGain();
    this.env(og, t, 0.002, 0.8, heavy ? 0.25 : 0.12);
    o.connect(og);
    og.connect(g);
    o.start(t);
    o.stop(t + 0.35);
    this.noiseHit(g, t, 'bandpass', heavy ? 900 : 1600, 1.2, 0.4, 0.08);
  }

  whoosh(vol = 0.25): void {
    const t = this.ctx.currentTime;
    const g = this.out(this.sfx, 0.15);
    g.gain.value = vol;
    this.noiseHit(g, t, 'bandpass', 500, 1.5, 0.6, 0.22, 2500);
  }

  /** 磬：低沉悠長的金屬鐘聲（陣亡、秘境）。 */
  chime(freq = 220, vol = 0.4, dur = 3, at?: number, dest: AudioNode = this.sfx): void {
    const t = at ?? this.ctx.currentTime;
    const g = this.out(dest, 0.7);
    g.gain.value = vol;
    [1, 2.4, 3.9, 5.6].forEach((p, i) => {
      const o = this.ctx.createOscillator();
      o.frequency.value = freq * p;
      const og = this.ctx.createGain();
      this.env(og, t, 0.005, 0.4 / (i + 1), dur / (1 + i * 0.5));
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
  }

  /** 木魚：介面點擊。 */
  woodblock(vol = 0.25, at?: number, dest: AudioNode = this.sfx): void {
    const t = at ?? this.ctx.currentTime;
    const g = this.out(dest, 0.1);
    g.gain.value = vol;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(820, t);
    o.frequency.exponentialRampToValueAtTime(600, t + 0.05);
    const og = this.ctx.createGain();
    this.env(og, t, 0.001, 0.7, 0.08);
    o.connect(og);
    og.connect(g);
    o.start(t);
    o.stop(t + 0.12);
  }

  /** 鼓：子時心跳。 */
  drum(vol = 0.5, at?: number, dest: AudioNode = this.music): void {
    const t = at ?? this.ctx.currentTime;
    const g = this.out(dest, 0.3);
    g.gain.value = vol;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    const og = this.ctx.createGain();
    this.env(og, t, 0.003, 0.9, 0.45);
    o.connect(og);
    og.connect(g);
    o.start(t);
    o.stop(t + 0.6);
    this.noiseHit(g, t, 'lowpass', 300, 1, 0.3, 0.1);
  }

  // ───────────── 配樂聲部（皆以 AudioContext 絕對時間排程） ─────────────

  /** 撥弦音色快取：古琴（暗、長）與古箏（亮、短）。 */
  private stringBuf(kind: 'qin' | 'zheng', freq: number): AudioBuffer {
    const key = `${kind}${freq.toFixed(1)}`;
    let buf = this.strings.get(key);
    if (!buf) {
      const qin = kind === 'qin';
      const data = karplusStrong(freq, this.ctx.sampleRate, qin ? 3.6 : 2.2, {
        damping: qin ? 0.9986 : 0.9955,
        brightness: qin ? 0.3 : 0.82,
        seed: Math.round(freq * 37) + (qin ? 1 : 2),
      });
      buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.strings.set(key, buf);
    }
    return buf;
  }

  /** 洞簫（柔、暗、氣聲重）／竹笛（亮、帶笛膜嗡鳴）：起音倚音滑入、延遲揉音、氣聲噪音。 */
  flute(t: number, freq: number, dur: number, vol: number, o: { kind?: 'xiao' | 'dizi'; bend?: number; vibrato?: number; pan?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    const xiao = (o.kind ?? 'xiao') === 'xiao';
    const g = this.out(o.dest ?? this.score, xiao ? 0.55 : 0.42, o.pan ?? 0);
    const att = xiao ? 0.12 : 0.05;
    const rel = xiao ? 0.35 : 0.2;
    const end = t + dur + rel;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(vol, t + att);
    amp.gain.linearRampToValueAtTime(vol * (xiao ? 0.78 : 0.85), t + Math.max(att + 0.01, dur));
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(xiao ? 1500 : 3600, t);
    lp.frequency.linearRampToValueAtTime(xiao ? 2200 : 4800, t + att * 2);
    lp.Q.value = 0.4;
    lp.connect(amp);
    amp.connect(g);
    // 共用的音高調變：倚音滑入＋延遲揉音（cent）
    const pitch = ctx.createGain();
    pitch.gain.value = 1;
    const bendCents = (o.bend ?? 0) * 100;
    const vib = o.vibrato ?? 0;
    let lfo: OscillatorNode | null = null;
    let lfoDepth: GainNode | null = null;
    if (vib > 0) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = xiao ? 4.6 : 5.6;
      lfoDepth = ctx.createGain();
      const onset = t + Math.min(0.45, dur * 0.4);
      lfoDepth.gain.setValueAtTime(0, t);
      lfoDepth.gain.setValueAtTime(0, onset);
      lfoDepth.gain.linearRampToValueAtTime(vib, onset + Math.max(0.2, dur * 0.4));
      lfo.connect(lfoDepth);
      lfo.start(t);
      lfo.stop(end + 0.05);
    }
    const partials: [OscillatorType, number, number][] = xiao
      ? [['sine', 1, 1], ['triangle', 1, 0.22], ['sine', 2, 0.1]]
      : [['sine', 1, 1], ['triangle', 1, 0.45], ['sine', 2, 0.28], ['sine', 3, 0.1]];
    for (const [type, mul, gain] of partials) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq * mul;
      if (bendCents !== 0) {
        osc.detune.setValueAtTime(bendCents, t);
        osc.detune.linearRampToValueAtTime(0, t + (bendCents < 0 ? 0.11 : 0.06));
      }
      if (lfoDepth) lfoDepth.connect(osc.detune);
      const og = ctx.createGain();
      og.gain.value = gain * 0.32;
      osc.connect(og);
      og.connect(lp);
      osc.start(t);
      osc.stop(end + 0.05);
    }
    // 氣聲：起音吐氣較強（chiff），之後保留一層柔和氣息
    const nsrc = ctx.createBufferSource();
    nsrc.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * (xiao ? 1.5 : 2.2);
    bp.Q.value = xiao ? 0.9 : 1.6;
    const ng = ctx.createGain();
    const breath = xiao ? 0.5 : 0.28;
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(vol * breath * 1.1, t + att * 0.6);
    ng.gain.linearRampToValueAtTime(vol * breath * 0.3, t + att * 2.5);
    ng.gain.exponentialRampToValueAtTime(0.0001, end);
    nsrc.connect(bp);
    bp.connect(ng);
    ng.connect(g);
    nsrc.start(t, (freq * 0.013) % 1.5);
    nsrc.stop(end + 0.05);
  }

  /** 古琴：暗沉撥弦＋琴身共鳴；slideRatio 為走手滑音目標頻率比；vibrato 為吟猱（cent）。 */
  guqin(t: number, freq: number, vol: number, o: { slideRatio?: number; vibrato?: number; dur?: number; pan?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    const g = this.out(o.dest ?? this.score, 0.5, o.pan ?? 0);
    g.gain.value = vol;
    const src = ctx.createBufferSource();
    src.buffer = this.stringBuf('qin', freq);
    const dur = o.dur ?? 2;
    if (o.slideRatio && o.slideRatio !== 1) {
      const s0 = t + Math.min(0.35, dur * 0.3);
      src.playbackRate.setValueAtTime(1, s0);
      src.playbackRate.linearRampToValueAtTime(o.slideRatio, s0 + Math.min(0.5, dur * 0.35));
    }
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 3.8;
      const depth = ctx.createGain();
      // playbackRate 為比例：cent → 比例差
      const d = Math.pow(2, o.vibrato / 1200) - 1;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(d, t + Math.min(1.2, dur * 0.6));
      lfo.connect(depth);
      depth.connect(src.playbackRate);
      lfo.start(t);
      lfo.stop(t + 3.7);
    }
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1700;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 190;
    body.Q.value = 1.2;
    body.gain.value = 5;
    src.connect(body);
    body.connect(lp);
    lp.connect(g);
    src.start(t);
  }

  /** 古琴泛音：輕觸琴徽的純淨鐘磬般音色。 */
  qinHarmonic(t: number, freq: number, vol: number, o: { pan?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    const g = this.out(o.dest ?? this.score, 0.65, o.pan ?? 0);
    g.gain.value = vol;
    [
      [1, 0.6, 3.2],
      [2, 0.12, 1.6],
      [3, 0.05, 0.9],
    ].forEach(([mul, peak, d]) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * mul;
      const og = ctx.createGain();
      this.env(og, t, 0.004, peak, d);
      osc.connect(og);
      og.connect(g);
      osc.start(t);
      osc.stop(t + d + 0.1);
    });
    this.noiseHit(g, t, 'bandpass', freq * 4, 3, 0.05, 0.03);
  }

  /** 古箏：明亮撥弦。 */
  zheng(t: number, freq: number, vol: number, o: { pan?: number; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    const g = this.out(o.dest ?? this.score, 0.4, o.pan ?? 0);
    g.gain.value = vol;
    const src = ctx.createBufferSource();
    src.buffer = this.stringBuf('zheng', freq);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4800;
    src.connect(lp);
    lp.connect(g);
    src.start(t);
  }

  /** 溫潤低音鋪底：雙鋸齒微走音＋緩慢呼吸的低通，長起音、長釋放（與下一小節交疊）。 */
  pad(t: number, freqs: readonly number[], dur: number, vol: number, o: { dark?: boolean; dest?: AudioNode } = {}): void {
    const ctx = this.ctx;
    const g = this.out(o.dest ?? this.score, 0.6);
    const att = Math.min(1.4, dur * 0.4);
    const rel = 2.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + rel);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const cut = o.dark ? 420 : 760;
    lp.frequency.setValueAtTime(cut * 0.7, t);
    lp.frequency.linearRampToValueAtTime(cut, t + att);
    lp.frequency.linearRampToValueAtTime(cut * 0.8, t + dur + rel);
    lp.Q.value = 0.5;
    lp.connect(g);
    const per = 1 / Math.max(1, freqs.length * 2.4);
    for (const f of freqs) {
      for (const det of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = per * 0.6;
        osc.connect(og);
        og.connect(lp);
        osc.start(t);
        osc.stop(t + dur + rel + 0.05);
      }
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = f;
      const sg = ctx.createGain();
      sg.gain.value = per;
      sub.connect(sg);
      sg.connect(lp);
      sub.start(t);
      sub.stop(t + dur + rel + 0.05);
    }
  }

  /** 戰鼓邊擊（小鼓／梆子）。 */
  rim(t: number, vol: number, dest: AudioNode = this.score): void {
    const g = this.out(dest, 0.15);
    g.gain.value = vol;
    this.noiseHit(g, t, 'bandpass', 2200, 2.5, 0.6, 0.06);
  }

  /** 竹林／山間風聲：持續的濾波雜訊，由 setWind 調整。 */
  startWind(): void {
    if (this.windSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 500;
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(this.ambience);
    src.start();
    this.windSrc = src;
    this.windFilter = f;
    this.windGain = g;
  }

  setWind(strength: number, rustle: number): void {
    if (!this.windGain || !this.windFilter) return;
    const t = this.ctx.currentTime;
    const gust = 0.6 + 0.4 * Math.sin(t * 0.4) * Math.sin(t * 0.17 + 1);
    this.windGain.gain.setTargetAtTime(strength * gust * 0.18, t, 0.5);
    this.windFilter.frequency.setTargetAtTime(350 + rustle * 1800 * gust, t, 0.5);
  }
}
