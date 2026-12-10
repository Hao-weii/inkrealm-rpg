// 仙俠配樂作曲器：結構化樂句、情境區分、可重現。
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Composer, MOODS, MOOD_IDS, barSeconds, chooseMood, motifBeats, varyMotif, type MoodInput } from '../src/audio/score';
import { Rng } from '../src/core/prng';

const base: MoodInput = { menu: false, inGame: true, midnight: false, siege: false, dungeon: false, town: false, combat: false, boss: false };

describe('配樂作曲器', () => {
  it('每個動機都剛好四拍，變奏後仍是四拍', () => {
    const rng = new Rng(7);
    for (const id of MOOD_IDS) {
      const m = MOODS[id];
      for (const motif of [...m.a, ...m.b, ...m.c]) {
        expect(motifBeats(motif), `${id}`).toBeCloseTo(4);
        for (let i = 0; i < 20; i++) expect(motifBeats(varyMotif(motif, rng))).toBeCloseTo(4);
      }
    }
  });

  it('六種情境的速度、調式或主奏樂器彼此不同', () => {
    const sig = MOOD_IDS.map((id) => `${MOODS[id].bpm}/${MOODS[id].mode}/${MOODS[id].lead}/${MOODS[id].root}`);
    expect(new Set(sig).size).toBe(MOOD_IDS.length);
    expect(MOODS.combat.bpm).toBeGreaterThan(MOODS.wild.bpm * 1.5);
    expect(MOODS.combat.drums).toBe('battle');
    expect(MOODS.midnight.drums).toBe('heartbeat');
  });

  it('情境選擇的優先序', () => {
    expect(chooseMood({ ...base, menu: true, combat: true })).toBe('title');
    expect(chooseMood({ ...base, inGame: false })).toBe('title');
    expect(chooseMood({ ...base, town: true, combat: true })).toBe('combat');
    expect(chooseMood({ ...base, siege: true, midnight: true })).toBe('combat');
    expect(chooseMood({ ...base, dungeon: true })).toBe('abyss');
    expect(chooseMood({ ...base, midnight: true, town: true })).toBe('midnight');
    expect(chooseMood({ ...base, town: true })).toBe('town');
    expect(chooseMood(base)).toBe('wild');
  });

  it('同一種子產生同一首曲子', () => {
    const a = new Composer(42);
    const b = new Composer(42);
    for (let i = 0; i < 24; i++) {
      const mood = MOOD_IDS[Math.floor(i / 4) % MOOD_IDS.length];
      expect(a.next(mood)).toEqual(b.next(mood));
    }
  });

  it('樂句起承轉合：四小節一句，合句的主旋律收在調式主音上', () => {
    for (const id of MOOD_IDS) {
      const c = new Composer(`t-${id}`);
      const def = MOODS[id];
      let checked = 0;
      for (let i = 0; i < 48; i++) {
        const bar = c.next(id);
        expect(bar.pos).toBe(i % 4);
        expect(bar.phraseStart).toBe(i % 4 === 0);
        expect(barSeconds(bar)).toBeGreaterThan(1.5);
        expect(barSeconds(bar)).toBeLessThan(6);
        for (const e of bar.events) {
          expect(Number.isInteger(e.deg)).toBe(true);
          expect(e.vel).toBeGreaterThan(0);
          expect(e.vel).toBeLessThanOrEqual(1);
          expect(e.beat).toBeGreaterThanOrEqual(0);
          expect(e.beat).toBeLessThan(4);
        }
        if (bar.pos === 3) {
          const melody = bar.events.filter((e) => e.voice === 'xiao' || e.voice === 'dizi' || (e.voice === 'guqin' && !e.harmonic));
          const last = melody.sort((x, y) => x.beat - y.beat).at(-1);
          if (last) {
            expect(last.beat + last.dur).toBeCloseTo(4);
            expect((((last.deg - def.mode) % 5) + 5) % 5, id).toBe(0);
            checked++;
          }
        }
      }
      expect(checked, id).toBeGreaterThan(0);
    }
  });

  it('新情境以前奏開始（無主旋律），戰鬥則立即進入', () => {
    const c = new Composer(1);
    const intro = c.next('wild');
    expect(intro.events.some((e) => e.voice === 'xiao')).toBe(false);
    expect(intro.events.some((e) => e.voice === 'pad')).toBe(true);
    const fight = c.next('combat');
    expect(fight.events.some((e) => e.voice === 'dizi')).toBe(true);
    expect(fight.events.filter((e) => e.voice === 'zheng').length).toBe(16);
    expect(fight.events.some((e) => e.voice === 'drum')).toBe(true);
  });

  it('作曲器不用 Math.random（可重現）', () => {
    const src = readFileSync(resolve(__dirname, '../src/audio/score.ts'), 'utf8');
    expect(src).not.toMatch(/Math\.random/);
  });
});
