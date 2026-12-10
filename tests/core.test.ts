import { describe, expect, it } from 'vitest';
import { Rng, hashInts, hashString } from '../src/core/prng';
import { SimplexNoise } from '../src/core/noise';
import { EventBus } from '../src/core/events';
import { m4 } from '../src/core/math';

describe('Rng', () => {
  it('同一種子產生相同序列', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('字串種子與整數種子都可用，且輸出在 [0,1)', () => {
    const r = new Rng('墨境');
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('int 包含兩端且分佈大致均勻', () => {
    const r = new Rng(7);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60000; i++) counts[r.int(0, 5)]++;
    for (const c of counts) expect(c).toBeGreaterThan(9000);
  });

  it('狀態可儲存與還原', () => {
    const r = new Rng(9);
    r.next();
    const st = r.getState();
    const v = r.next();
    r.setState(st);
    expect(r.next()).toBe(v);
  });

  it('座標雜湊為決定性', () => {
    expect(hashInts(1, 2, 3)).toBe(hashInts(1, 2, 3));
    expect(hashInts(1, 2, 3)).not.toBe(hashInts(1, 3, 2));
    expect(hashString('abc')).toBe(hashString('abc'));
  });
});

describe('SimplexNoise', () => {
  it('決定性且值域有界', () => {
    const a = new SimplexNoise(1);
    const b = new SimplexNoise(1);
    for (let i = 0; i < 500; i++) {
      const x = i * 0.37;
      const y = i * -0.71;
      const v = a.noise2(x, y);
      expect(v).toBe(b.noise2(x, y));
      expect(Math.abs(v)).toBeLessThanOrEqual(1.0001);
      expect(Math.abs(a.noise3(x, y, i * 0.1))).toBeLessThanOrEqual(1.0001);
      const f = a.fbm2(x, y);
      expect(Math.abs(f)).toBeLessThanOrEqual(1.0001);
      const r = a.ridged2(x, y);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
  });

  it('不同種子不同結果', () => {
    expect(new SimplexNoise(1).noise2(3.3, 4.4)).not.toBe(new SimplexNoise(2).noise2(3.3, 4.4));
  });
});

describe('EventBus', () => {
  it('發送、取消與 once', () => {
    const bus = new EventBus<{ hit: number; msg: string }>();
    const got: number[] = [];
    const off = bus.on('hit', (n) => got.push(n));
    bus.once('hit', (n) => got.push(n * 10));
    bus.emit('hit', 1);
    bus.emit('hit', 2);
    off();
    bus.emit('hit', 3);
    expect(got).toEqual([1, 10, 2]);
  });
});

describe('Mat4', () => {
  it('invert(m) * m = I', () => {
    const p = m4.perspective(1, 1.5, 0.1, 100);
    const v = m4.lookAt([3, 4, 5], [0, 0, 0], [0, 1, 0]);
    const m = m4.multiply(p, v);
    const inv = m4.invert(m)!;
    const id = m4.multiply(inv, m);
    for (let i = 0; i < 16; i++) expect(id[i]).toBeCloseTo(i % 5 === 0 ? 1 : 0, 4);
  });
});
