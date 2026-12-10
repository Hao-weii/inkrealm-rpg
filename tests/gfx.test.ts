import { describe, expect, it } from 'vitest';
import { TerrainTextures, PROP_CODES } from '../src/gfx/terrainTextures';
import { skyForTime } from '../src/gfx/renderer';
import { Camera } from '../src/gfx/camera';
import { CELL, OverworldSource, DungeonSource, generateDungeon, heightAt } from '../src/world';
import { SHADERS } from '../src/gfx/shaders';

describe('地形貼圖打包', () => {
  const src = new OverworldSource(2024);
  const tt = new TerrainTextures(256);

  it('貼圖頂點高度與世界高度一致', () => {
    tt.update(src, 30, -20);
    for (const [i, j] of [[0, 0], [10, 200], [128, 128], [255, 3], [77, 255]]) {
      const x = tt.originX + i * CELL;
      const z = tt.originZ + j * CELL;
      expect(tt.height[(j * 256 + i) * 2]).toBeCloseTo(heightAt(src, x, z), 3);
    }
  });

  it('移動不到一個區塊不重建，跨區塊才重建', () => {
    tt.update(src, 0, 0, true);
    const v = tt.version;
    expect(tt.update(src, 5, 5)).toBe(false);
    expect(tt.update(src, 200, 0)).toBe(true);
    expect(tt.version).toBe(v + 1);
  });

  it('道具被寫入資訊貼圖', () => {
    tt.update(src, 0, 0, true);
    let props = 0;
    for (let k = 0; k < 256 * 256; k++) if (tt.info[k * 4 + 2] > 0) props++;
    expect(props).toBeGreaterThan(50);
    expect(Object.values(PROP_CODES).every((c) => c! > 0 && c! < 16)).toBe(true);
  });

  it('秘境也能打包（牆高 7）', () => {
    const ds = new DungeonSource(generateDungeon(5, 1));
    tt.update(ds, 64, 64, true);
    let walls = 0;
    for (let k = 0; k < 256 * 256; k++) if (tt.height[k * 2] > 6.9) walls++;
    expect(walls).toBeGreaterThan(1000);
  });
});

describe('天色與相機', () => {
  it('白晝無夜色、子夜全夜色', () => {
    expect(skyForTime(12).night).toBe(0);
    expect(skyForTime(0).night).toBe(1);
    expect(skyForTime(12).sun[1]).toBeGreaterThan(0.9);
  });

  it('相機投影與射線互為反函數', () => {
    const cam = new Camera();
    cam.target = [10, 5, 10];
    cam.aspect = 1.5;
    cam.update();
    const s = cam.project([12, 5, 8], 1200, 800)!;
    const r = cam.ray(s[0], s[1], 1200, 800);
    const t = (12 - r.origin[0]) / r.dir[0];
    expect(r.origin[2] + r.dir[2] * t).toBeCloseTo(8, 2);
  });

  it('四個 Pass 的 Shader 都存在且為 GLSL ES 3.00', () => {
    for (const s of Object.values(SHADERS)) {
      expect(s.vs.startsWith('#version 300 es')).toBe(true);
      expect(s.fs.startsWith('#version 300 es')).toBe(true);
    }
  });
});
