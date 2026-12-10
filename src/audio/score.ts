// 仙俠配樂譜：純函式作曲器（不碰 Web Audio，可在 Node 測試）。
// 以「起承轉合」四小節樂句組織旋律：起＝主題 A、承＝A 的變奏、轉＝對比主題 B、合＝回到主音的收束句。
// 每種情境（標題、坊市、荒野、戰鬥、子時、秘境）各有調式、速度、主奏樂器與伴奏織體。
import { Rng } from '../core/prng';

export type MoodId = 'title' | 'town' | 'wild' | 'combat' | 'midnight' | 'abyss';
export type VoiceId = 'xiao' | 'dizi' | 'guqin' | 'zheng' | 'pad' | 'drum' | 'rim' | 'bell' | 'woodblock';

/** 樂句中的一個音：[五聲音階度數（相對調式主音）, 拍數] */
export type MotifNote = readonly [number, number];
/** 一小節（4 拍）的旋律動機 */
export type Motif = readonly MotifNote[];

export interface NoteEvent {
  voice: VoiceId;
  /** 小節內起始拍 */
  beat: number;
  /** 拍數 */
  dur: number;
  /** 相對宮音的五聲音階度數（已含調式偏移），pad 和弦見 chord */
  deg: number;
  /** 力度 0–1 */
  vel: number;
  /** 笛簫起音滑入：從幾個半音外滑到本音（負＝由下往上的倚音） */
  bend?: number;
  /** 笛簫／古琴揉音深度（cent） */
  vibrato?: number;
  /** 古琴：撥弦後走手滑到的目標度數（相對 deg） */
  slide?: number;
  /** 古琴泛音 */
  harmonic?: boolean;
  /** 聲像 -1..1 */
  pan?: number;
  /** pad 和弦組成音（度數） */
  chord?: number[];
}

export interface Bar {
  mood: MoodId;
  bpm: number;
  beats: number;
  /** 宮音頻率（Hz） */
  root: number;
  /** 本小節是否為新樂句起點 */
  phraseStart: boolean;
  /** 樂句中的位置 0–3（起承轉合） */
  pos: number;
  events: NoteEvent[];
}

type ArpStyle = 'flow' | 'sparse' | 'ostinato' | 'none';
type QinStyle = 'slide' | 'harmonic' | 'punct' | 'none';
type DrumStyle = 'battle' | 'heartbeat' | 'town' | 'none';

export interface MoodDef {
  id: MoodId;
  name: string;
  bpm: number;
  /** 宮音頻率 */
  root: number;
  /** 調式：0 宮、1 商、2 角、3 徵、4 羽（以度數偏移主音） */
  mode: number;
  lead: 'xiao' | 'dizi' | 'guqin';
  /** 主旋律音域偏移（度數；5 = 高八度） */
  leadOct: number;
  leadVel: number;
  vibrato: number;
  /** 新情境第一句只有伴奏（前奏） */
  intro: boolean;
  /** 每第三句改由古琴獨奏旋律（間奏） */
  interlude: boolean;
  a: readonly Motif[];
  b: readonly Motif[];
  c: readonly Motif[];
  /** 四小節和聲根音（相對主音的度數） */
  progression: readonly [number, number, number, number];
  arp: ArpStyle;
  arpVel: number;
  qin: QinStyle;
  drums: DrumStyle;
  pad: boolean;
  padVel: number;
  bells: boolean;
}

const D3 = 146.83;

export const MOODS: Record<MoodId, MoodDef> = {
  // 標題：宮調、洞簫長音，古琴泛音與古箏輕撥，雲海初開。
  title: {
    id: 'title', name: '雲海初開', bpm: 58, root: D3, mode: 0, lead: 'xiao', leadOct: 5, leadVel: 0.55, vibrato: 16,
    intro: true, interlude: true,
    a: [
      [[0, 1.5], [1, 0.5], [2, 1], [3, 1]],
      [[3, 1.5], [2, 0.5], [1, 1], [0, 1]],
    ],
    b: [
      [[4, 1], [5, 1.5], [4, 0.5], [3, 1]],
      [[5, 2], [4, 1], [3, 1]],
    ],
    c: [
      [[2, 1], [1, 1], [0, 2]],
      [[1, 0.5], [2, 0.5], [1, 1], [0, 2]],
    ],
    progression: [0, 3, -1, 0], arp: 'sparse', arpVel: 0.28, qin: 'harmonic', drums: 'none', pad: true, padVel: 0.3, bells: true,
  },
  // 坊市：徵調、竹笛明亮，古箏流水分解和弦與木魚點板，市井熱鬧。
  town: {
    id: 'town', name: '坊市流水', bpm: 80, root: D3, mode: 3, lead: 'dizi', leadOct: 5, leadVel: 0.45, vibrato: 12,
    intro: true, interlude: true,
    a: [
      [[0, 0.5], [1, 0.5], [2, 1], [1, 0.5], [2, 0.5], [3, 1]],
      [[2, 0.5], [3, 0.5], [4, 1], [3, 1], [2, 1]],
    ],
    b: [
      [[4, 1], [5, 0.5], [4, 0.5], [3, 1], [2, 1]],
      [[5, 0.5], [4, 0.5], [5, 1], [3, 0.5], [4, 0.5], [2, 1]],
    ],
    c: [
      [[2, 1], [1, 0.5], [-1, 0.5], [0, 2]],
      [[3, 0.5], [2, 0.5], [1, 1], [0, 2]],
    ],
    progression: [0, 2, 3, 0], arp: 'flow', arpVel: 0.3, qin: 'none', drums: 'town', pad: true, padVel: 0.18, bells: false,
  },
  // 荒野：羽調、洞簫蒼涼，古琴走手滑音，遠山風聲。
  wild: {
    id: 'wild', name: '蒼山行旅', bpm: 62, root: D3, mode: 4, lead: 'xiao', leadOct: 0, leadVel: 0.55, vibrato: 18,
    intro: true, interlude: true,
    a: [
      [[0, 2], [1, 1], [2, 1]],
      [[2, 1.5], [1, 0.5], [0, 2]],
    ],
    b: [
      [[3, 1], [4, 1], [5, 2]],
      [[4, 1.5], [3, 0.5], [2, 1], [1, 1]],
    ],
    c: [
      [[1, 1], [-1, 1], [0, 2]],
      [[2, 1], [1, 0.5], [-1, 0.5], [0, 2]],
    ],
    progression: [0, -2, 1, 0], arp: 'sparse', arpVel: 0.24, qin: 'slide', drums: 'none', pad: true, padVel: 0.26, bells: false,
  },
  // 戰鬥：商調、竹笛短促動機、古箏十六分音符固定音型與戰鼓。
  combat: {
    id: 'combat', name: '劍氣縱橫', bpm: 108, root: D3, mode: 1, lead: 'dizi', leadOct: 5, leadVel: 0.42, vibrato: 10,
    intro: false, interlude: false,
    a: [
      [[0, 0.5], [0, 0.5], [2, 0.5], [1, 0.5], [0, 1], [-1, 1]],
      [[3, 0.5], [2, 0.5], [3, 0.5], [4, 0.5], [3, 1], [2, 1]],
    ],
    b: [
      [[5, 0.75], [4, 0.25], [3, 0.5], [4, 0.5], [5, 1], [6, 1]],
      [[4, 0.5], [5, 0.5], [6, 1], [5, 0.5], [4, 0.5], [3, 1]],
    ],
    c: [
      [[2, 0.5], [1, 0.5], [0, 0.5], [-1, 0.5], [0, 2]],
      [[3, 0.5], [2, 0.5], [1, 1], [0, 2]],
    ],
    progression: [0, -1, -2, 0], arp: 'ostinato', arpVel: 0.3, qin: 'punct', drums: 'battle', pad: true, padVel: 0.2, bells: false,
  },
  // 子時：低音羽調、洞簫低吟、心跳鼓與遠鐘，妖氣漸濃。
  midnight: {
    id: 'midnight', name: '子夜妖氛', bpm: 50, root: 130.81, mode: 4, lead: 'xiao', leadOct: 0, leadVel: 0.5, vibrato: 22,
    intro: true, interlude: true,
    a: [
      [[0, 3], [-1, 1]],
      [[1, 1.5], [0, 0.5], [-1, 2]],
    ],
    b: [
      [[2, 2], [1, 1], [3, 1]],
      [[3, 1.5], [2, 0.5], [1, 2]],
    ],
    c: [
      [[1, 1], [-1, 1], [0, 2]],
      [[-1, 2], [0, 2]],
    ],
    progression: [0, 0, -1, 0], arp: 'none', arpVel: 0, qin: 'slide', drums: 'heartbeat', pad: true, padVel: 0.32, bells: true,
  },
  // 秘境：角調、古琴獨奏與泛音、深沉鋪底與磬聲，上古魔氣。
  abyss: {
    id: 'abyss', name: '虛天幽境', bpm: 46, root: 123.47, mode: 2, lead: 'guqin', leadOct: 0, leadVel: 0.6, vibrato: 14,
    intro: true, interlude: false,
    a: [
      [[0, 2], [2, 1], [1, 1]],
      [[2, 1], [1, 1], [0, 2]],
    ],
    b: [
      [[3, 2], [2, 1], [4, 1]],
      [[4, 1], [3, 1], [2, 2]],
    ],
    c: [
      [[1, 2], [0, 2]],
      [[2, 1], [-1, 1], [0, 2]],
    ],
    progression: [0, 1, 0, -1], arp: 'none', arpVel: 0, qin: 'harmonic', drums: 'none', pad: true, padVel: 0.34, bells: true,
  },
};

export const MOOD_IDS = Object.keys(MOODS) as MoodId[];

export interface MoodInput {
  menu: boolean;
  inGame: boolean;
  midnight: boolean;
  siege: boolean;
  dungeon: boolean;
  town: boolean;
  combat: boolean;
  boss: boolean;
}

/** 依遊戲狀態選擇配樂情境（優先序：選單 → 戰鬥 → 秘境 → 子時 → 坊市 → 荒野）。 */
export function chooseMood(s: MoodInput): MoodId {
  if (s.menu || !s.inGame) return 'title';
  if (s.combat || s.boss || s.siege) return 'combat';
  if (s.dungeon) return 'abyss';
  if (s.midnight) return 'midnight';
  if (s.town) return 'town';
  return 'wild';
}

/** 秒數：一小節的長度 */
export function barSeconds(bar: Pick<Bar, 'beats' | 'bpm'>): number {
  return (bar.beats * 60) / bar.bpm;
}

/** 變奏：模進、加花、節奏分割、尾音倒影。保持 4 拍總長。 */
export function varyMotif(m: Motif, rng: Rng): Motif {
  const op = rng.int(0, 3);
  if (op === 0) {
    // 模進：整句上移或下移一個音級（收尾音保留，避免離主音太遠）
    const d = rng.chance(0.5) ? 1 : -1;
    return m.map(([deg, dur], i) => [i === m.length - 1 ? deg : deg + d, dur] as const);
  }
  if (op === 1) {
    // 節奏分割：把最長的音拆成兩半，後半走鄰音
    let li = 0;
    m.forEach(([, dur], i) => {
      if (dur > m[li][1]) li = i;
    });
    const [deg, dur] = m[li];
    if (dur < 1) return m;
    const nb = deg + (rng.chance(0.5) ? 1 : -1);
    return [...m.slice(0, li), [deg, dur / 2] as const, [nb, dur / 2] as const, ...m.slice(li + 1)];
  }
  if (op === 2 && m.length >= 3) {
    // 尾音倒影：以倒數第三音為軸翻轉最後兩音的走向
    const axis = m[m.length - 3][0];
    return m.map(([deg, dur], i) => (i >= m.length - 2 ? ([axis - (deg - axis), dur] as const) : ([deg, dur] as const)));
  }
  return m;
}

export function motifBeats(m: Motif): number {
  return m.reduce((t, [, d]) => t + d, 0);
}

/** 依序產生配樂小節的作曲器（同一種子 → 同一首曲子）。 */
export class Composer {
  private rng: Rng;
  private mood: MoodId | null = null;
  private pos = 0;
  private phrase = 0;
  private plan: Motif[] = [];
  private leadVoice: VoiceId | null = null;

  constructor(seed: number | string = 'inkrealm-score') {
    this.rng = new Rng(seed);
  }

  get currentMood(): MoodId | null {
    return this.mood;
  }

  /** 切換情境時從新樂句（前奏）開始。 */
  next(mood: MoodId, intensity = 0): Bar {
    if (mood !== this.mood) {
      this.mood = mood;
      this.pos = 0;
      this.phrase = 0;
    }
    const def = MOODS[mood];
    if (this.pos === 0) this.planPhrase(def);
    const events: NoteEvent[] = [];
    const root = def.progression[this.pos] + def.mode;
    this.lead(def, events);
    this.accompany(def, root, events, intensity);
    const bar: Bar = { mood, bpm: def.bpm * (1 + intensity * 0.06), beats: 4, root: def.root, phraseStart: this.pos === 0, pos: this.pos, events };
    this.pos++;
    if (this.pos >= 4) {
      this.pos = 0;
      this.phrase++;
    }
    return bar;
  }

  private planPhrase(def: MoodDef): void {
    const r = this.rng;
    const a = r.pick(def.a);
    this.plan = [a, varyMotif(a, r), r.pick(def.b), r.pick(def.c)];
    if (def.intro && this.phrase === 0) this.leadVoice = null;
    else if (def.interlude && this.phrase % 3 === 2) this.leadVoice = 'guqin';
    else this.leadVoice = def.lead;
  }

  private lead(def: MoodDef, out: NoteEvent[]): void {
    const voice = this.leadVoice;
    if (!voice) return;
    const r = this.rng;
    const motif = this.plan[this.pos];
    // 起承平穩、轉句最強、合句漸弱
    const contour = [0.85, 0.9, 1, 0.8][this.pos];
    const oct = voice === 'guqin' && def.lead !== 'guqin' ? def.leadOct - 5 : def.leadOct;
    let beat = 0;
    motif.forEach(([deg, dur], i) => {
      const last = i === motif.length - 1;
      const ev: NoteEvent = {
        voice,
        beat,
        dur,
        deg: deg + def.mode + oct,
        vel: def.leadVel * contour * (i === 0 ? 1 : 0.88 + r.next() * 0.12),
      };
      if (voice === 'guqin') {
        // 琴：長音吟猱，偶爾走手上滑到鄰音
        if (dur >= 1.5) ev.vibrato = def.vibrato;
        if (dur >= 1 && !last && r.chance(0.3)) ev.slide = r.chance(0.6) ? 1 : -1;
      } else {
        if (dur >= 1 && r.chance(0.4)) ev.bend = r.chance(0.75) ? -2 : 2;
        if (last && this.pos === 3) ev.bend = -2;
        ev.vibrato = dur >= 1.5 ? def.vibrato : dur >= 1 ? def.vibrato * 0.5 : 0;
      }
      out.push(ev);
      beat += dur;
    });
  }

  private accompany(def: MoodDef, root: number, out: NoteEvent[], intensity: number): void {
    const r = this.rng;
    // 和聲音：根音、三度、五度、八度、高三度（五聲音階內）
    const chord = [root, root + 2, root + 3, root + 5, root + 7];
    if (def.pad) {
      const warm = def.id === 'title' || def.id === 'town' ? [root - 3] : [];
      out.push({ voice: 'pad', beat: 0, dur: 4, deg: root - 10, chord: [root - 10, root - 7, ...warm], vel: def.padVel });
    }
    switch (def.arp) {
      case 'flow': {
        const pat = [0, 1, 2, 3, 4, 3, 2, 1];
        pat.forEach((ci, i) => out.push({ voice: 'zheng', beat: i * 0.5, dur: 0.5, deg: chord[ci] - 5, vel: def.arpVel * (i % 4 === 0 ? 1 : 0.7), pan: -0.4 + ci * 0.2 }));
        break;
      }
      case 'sparse': {
        // 輪指刮奏（由低到高）＋後半小節兩個回音
        for (let i = 0; i < 4; i++) out.push({ voice: 'zheng', beat: i * 0.14, dur: 2, deg: chord[i] - 5, vel: def.arpVel * (1 - i * 0.12), pan: -0.5 + i * 0.3 });
        out.push({ voice: 'zheng', beat: 2, dur: 1, deg: chord[3] - 5, vel: def.arpVel * 0.6, pan: 0.3 });
        if (r.chance(0.6)) out.push({ voice: 'zheng', beat: 3, dur: 1, deg: chord[2] - 5, vel: def.arpVel * 0.5, pan: -0.2 });
        break;
      }
      case 'ostinato': {
        const pat = [0, 0, 2, 0, 1, 0, 2, 3, 0, 0, 2, 0, 3, 2, 1, 2];
        pat.forEach((ci, i) => out.push({ voice: 'zheng', beat: i * 0.25, dur: 0.25, deg: chord[ci] - 5, vel: def.arpVel * (i % 4 === 0 ? 1 : i % 2 === 0 ? 0.7 : 0.5), pan: i % 2 ? 0.25 : -0.25 }));
        break;
      }
      case 'none':
        break;
    }
    // 古琴伴奏（琴獨奏樂句時讓位）
    if (this.leadVoice !== 'guqin') {
      if (def.qin === 'slide' && (this.pos === 0 || this.pos === 2)) {
        out.push({ voice: 'guqin', beat: 0, dur: 3, deg: root - 5, vel: 0.5, slide: r.chance(0.5) ? 1 : -1, vibrato: 12 });
      } else if (def.qin === 'harmonic' && (this.pos === 1 || this.pos === 3)) {
        out.push({ voice: 'guqin', beat: 2, dur: 2, deg: root + 5, vel: 0.32, harmonic: true });
        out.push({ voice: 'guqin', beat: 2.5, dur: 1.5, deg: root + 8, vel: 0.24, harmonic: true });
      } else if (def.qin === 'punct' && (this.pos === 0 || this.pos === 2)) {
        out.push({ voice: 'guqin', beat: 0, dur: 2, deg: root - 5, vel: 0.6, slide: -1 });
      }
    }
    switch (def.drums) {
      case 'battle': {
        const big = 0.55 + intensity * 0.3;
        for (const b of [0, 1.5, 2]) out.push({ voice: 'drum', beat: b, dur: 0.5, deg: 0, vel: b === 0 ? big : big * 0.7 });
        out.push({ voice: 'drum', beat: 3.5, dur: 0.5, deg: 0, vel: big * 0.5 });
        for (const b of [1, 3]) out.push({ voice: 'rim', beat: b, dur: 0.25, deg: 0, vel: 0.3 });
        if (intensity > 0.5) for (const b of [0.75, 2.75]) out.push({ voice: 'drum', beat: b, dur: 0.25, deg: 0, vel: big * 0.6 });
        break;
      }
      case 'heartbeat':
        out.push({ voice: 'drum', beat: 0, dur: 0.4, deg: 0, vel: 0.32 });
        out.push({ voice: 'drum', beat: 0.45, dur: 0.4, deg: 0, vel: 0.2 });
        break;
      case 'town':
        for (const b of [0, 1.5, 2]) out.push({ voice: 'woodblock', beat: b, dur: 0.25, deg: 0, vel: b === 0 ? 0.12 : 0.08 });
        break;
      case 'none':
        break;
    }
    if (def.bells && this.pos === (def.id === 'midnight' ? 2 : 0)) out.push({ voice: 'bell', beat: def.id === 'midnight' ? 2 : 0, dur: 4, deg: root, vel: 0.2 });
  }
}
