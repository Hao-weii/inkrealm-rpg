// 四階段東方水墨山水渲染器。V2：篆字圖集（執行期 Canvas 2D 書寫，零外部資產）、地貌濃霧。
import { hashInts, hashToUnit } from '../core/prng';
import { clamp, smoothstep } from '../core/math';
import { BIOMES, Biome, CELL, WATER_LEVEL, biomeAt, heightAt, type ChunkSource } from '../world';
import { createProgram, createRenderTarget, createTexture, deleteRenderTarget, type Program, type RenderTarget } from './gl';
import { MAX_CASTERS, MAX_DECALS, MAX_FLOATERS, MAX_LANDMARKS, MAX_LIGHTS, SHADERS } from './shaders';
import { GLYPH_CHARS, drawGlyphAtlas } from './glyphs';
import { LANDMARK_CODES, TerrainTextures } from './terrainTextures';
import type { Decal, EntityInstance, PointLight, RenderFrame, RenderStats } from './types';

const FLOATS_PER_INSTANCE = 24;
const MAX_INSTANCES = 3072;

export interface RendererOptions {
  /** 最大像素比（避免高 DPI 手機過載） */
  maxPixelRatio?: number;
  /** 目標每幀 GPU 毫秒數 */
  targetMs?: number;
}

/** 由時辰計算太陽方向與夜色程度。 */
export function skyForTime(tod: number): { sun: [number, number, number]; night: number } {
  const night = 1 - smoothstep(5, 7, tod) + smoothstep(17.5, 19.5, tod);
  const a = ((tod - 6) / 12) * Math.PI;
  let sun: [number, number, number] = [Math.cos(a) * 0.8, Math.max(0.15, Math.sin(a)), 0.45];
  if (tod < 6 || tod > 18) {
    // 月亮
    const m = (((tod + 6) % 24) / 12) * Math.PI;
    sun = [-Math.cos(m) * 0.7, Math.max(0.2, Math.sin(m) * 0.8), -0.4];
  }
  return { sun, night: clamp(night, 0, 1) };
}

export class InkRenderer {
  readonly gl: WebGL2RenderingContext;
  private progs: Record<'world' | 'contour' | 'entity' | 'wash', Program>;
  private vaoEmpty: WebGLVertexArrayObject;
  private vaoEntity: WebGLVertexArrayObject;
  private instanceBuf: WebGLBuffer;
  private instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
  private gbuf: RenderTarget | null = null;
  private inkRT: RenderTarget | null = null;
  private entRT: RenderTarget | null = null;
  private heightTex: WebGLTexture;
  private infoTex: WebGLTexture;
  private terrain = new TerrainTextures();
  private uploadedVersion = -1;
  private src: ChunkSource | null = null;
  private timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private queries: WebGLQuery[] = [];
  private gpuMsEma = 8;
  private cpuMsEma = 8;
  scale = 1;
  private maxPixelRatio: number;
  private targetMs: number;
  private biomeWash: Float32Array;
  private lastSize = [0, 0];
  private seedF = 0;
  private glyphTex: WebGLTexture;
  private mist = 0.2;
  private mistTint: [number, number, number] = [1, 1, 1];
  lockScale = false;

  constructor(readonly canvas: HTMLCanvasElement, opts: RendererOptions = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('此瀏覽器不支援 WebGL 2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('此裝置不支援浮點渲染目標（EXT_color_buffer_float）');
    this.gl = gl;
    this.maxPixelRatio = opts.maxPixelRatio ?? 2;
    this.targetMs = opts.targetMs ?? 14;
    this.timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;

    this.progs = {
      world: createProgram(gl, SHADERS.world.name, SHADERS.world.vs, SHADERS.world.fs),
      contour: createProgram(gl, SHADERS.contour.name, SHADERS.contour.vs, SHADERS.contour.fs),
      entity: createProgram(gl, SHADERS.entity.name, SHADERS.entity.vs, SHADERS.entity.fs),
      wash: createProgram(gl, SHADERS.wash.name, SHADERS.wash.vs, SHADERS.wash.fs),
    };

    this.vaoEmpty = gl.createVertexArray()!;
    this.vaoEntity = gl.createVertexArray()!;
    this.instanceBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.vaoEntity);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PER_INSTANCE * 4;
    const attr = (loc: number, size: number, offset: number): void => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    attr(0, 3, 0); // 位置
    attr(1, 2, 3); // 尺寸
    attr(2, 1, 5); // 種類
    attr(3, 3, 6); // 顏色
    attr(4, 4, 9); // 參數
    attr(5, 3, 13); // 參數 2
    attr(6, 4, 16); // 動作 (action, actionT, actionSide, yaw)
    attr(7, 4, 20); // 3D 方向 (dir.x, dir.y, dir.z, hasDir)
    gl.bindVertexArray(null);

    const S = this.terrain.size;
    this.heightTex = createTexture(gl, S, S, gl.RG32F, gl.RG, gl.FLOAT, gl.NEAREST);
    this.infoTex = createTexture(gl, S, S, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    this.biomeWash = new Float32Array(BIOMES.flatMap((b) => b.wash));
    this.glyphTex = this.createGlyphTexture();
  }

  /** 以 Canvas 2D 在執行期書寫「定、鎮、誅、浩」四字，作為地面法陣與懸空墨字的圖集。 */
  private createGlyphTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const cell = 128;
    const canvas = document.createElement('canvas');
    canvas.width = cell * GLYPH_CHARS.length;
    canvas.height = cell;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawGlyphAtlas(ctx, cell);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    return tex;
  }

  /** 依相機注視點的地貌平滑調整霧氣濃度與霧色。 */
  private updateMist(x: number, z: number): void {
    let mist = 0.2;
    let tint: [number, number, number] = [1, 1, 1];
    if (this.src) {
      if (this.src.realm === 'dungeon') {
        mist = 0.45;
        tint = [0.86, 0.8, 0.94];
      } else {
        const b = biomeAt(this.src, x, z);
        mist = b.mist;
        if (b.id === Biome.BloodForbidden) tint = [1.0, 0.86, 0.82];
        else if (b.id === Biome.GhostMarsh) tint = [0.9, 0.92, 0.94];
      }
    }
    const k = 0.04;
    this.mist += (mist - this.mist) * k;
    for (let i = 0; i < 3; i++) this.mistTint[i] += (tint[i] - this.mistTint[i]) * k;
  }

  /** 各 Shader 的編譯日誌（驗證零警告）。 */
  compileReports() {
    return Object.values(this.progs).map((p) => p.report);
  }

  setSource(src: ChunkSource): void {
    this.src = src;
    this.seedF = (src.seed % 1000) / 10;
  }

  /** 預先確保地形貼圖已就緒（切換場景時呼叫）。 */
  prepare(x: number, z: number): void {
    if (this.src) this.terrain.update(this.src, x, z, true);
  }

  get terrainTextures(): TerrainTextures {
    return this.terrain;
  }

  /** 由外部（例如沒有 GPU 計時器時）回報每幀 CPU 時間。 */
  reportFrameTime(ms: number): void {
    this.cpuMsEma = this.cpuMsEma * 0.9 + ms * 0.1;
  }

  stats(): RenderStats {
    return {
      gpuMs: this.gpuMsEma,
      cpuMs: this.cpuMsEma,
      scale: this.scale,
      width: this.gbuf?.width ?? 0,
      height: this.gbuf?.height ?? 0,
      timerSupported: !!this.timerExt,
    };
  }

  private ensureTargets(): void {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    const cw = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const ch = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const w = Math.max(64, Math.round(cw * this.scale));
    const h = Math.max(64, Math.round(ch * this.scale));
    if (this.gbuf && this.lastSize[0] === w && this.lastSize[1] === h) return;
    if (this.gbuf) deleteRenderTarget(gl, this.gbuf);
    if (this.inkRT) deleteRenderTarget(gl, this.inkRT);
    if (this.entRT) deleteRenderTarget(gl, this.entRT);
    this.gbuf = createRenderTarget(gl, w, h, [
      { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE },
      { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, filter: gl.NEAREST },
      { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST },
    ]);
    this.inkRT = createRenderTarget(gl, w, h, [{ internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE }]);
    this.entRT = createRenderTarget(gl, w, h, [
      { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE },
      { internalFormat: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE },
    ]);
    this.lastSize = [w, h];
  }

  private pollTimers(): void {
    const gl = this.gl;
    const ext = this.timerExt;
    if (!ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (this.queries.length > 0) {
      const q = this.queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      if (!disjoint) this.gpuMsEma = this.gpuMsEma * 0.85 + (ns / 1e6) * 0.15;
      gl.deleteQuery(q);
      this.queries.shift();
    }
  }

  /** 動態解析度：依 GPU（或 CPU）幀時間調整渲染比例。 */
  private adaptScale(): void {
    if (this.lockScale) return;
    const ms = this.timerExt ? this.gpuMsEma : this.cpuMsEma;
    let s = this.scale;
    if (ms > this.targetMs * 1.15) s -= 0.05;
    else if (ms < this.targetMs * 0.65) s += 0.05;
    s = Math.round(clamp(s, 0.7, 1) * 20) / 20;
    this.scale = s;
  }

  private uploadTerrain(): void {
    const gl = this.gl;
    const S = this.terrain.size;
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RG, gl.FLOAT, this.terrain.height);
    gl.bindTexture(gl.TEXTURE_2D, this.infoTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, this.terrain.info);
    this.uploadedVersion = this.terrain.version;
  }

  private floaters(cx: number, cz: number): Float32Array {
    const out = new Float32Array(MAX_FLOATERS * 4);
    if (!this.src || this.src.realm !== 'overworld') return out;
    const G = 140;
    const gx0 = Math.floor(cx / G);
    const gz0 = Math.floor(cz / G);
    const list: [number, number, number, number, number][] = [];
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const gx = gx0 + dx;
        const gz = gz0 + dz;
        const h = hashInts(this.src.seed, gx, gz, 4242);
        if (hashToUnit(h) > 0.4) continue;
        const x = (gx + 0.2 + 0.6 * hashToUnit(hashInts(h, 1))) * G;
        const z = (gz + 0.2 + 0.6 * hashToUnit(hashInts(h, 2))) * G;
        const b = biomeAt(this.src, x, z).id;
        if (b === Biome.LizhuTown || b === Biome.SwordWall) continue;
        const y = Math.max(heightAt(this.src, x, z), WATER_LEVEL) + 40 + hashToUnit(hashInts(h, 3)) * 35;
        const r = 7 + hashToUnit(hashInts(h, 4)) * 9;
        list.push([x, y, z, r, Math.hypot(x - cx, z - cz)]);
      }
    }
    list.sort((a, b) => a[4] - b[4]);
    list.slice(0, MAX_FLOATERS).forEach((f, i) => out.set([f[0], f[1], f[2], f[3]], i * 4));
    return out;
  }

  private landmarkUniforms(cx: number, cz: number): { pos: Float32Array; rot: Float32Array } {
    const pos = new Float32Array(MAX_LANDMARKS * 4);
    const rot = new Float32Array(MAX_LANDMARKS * 4);
    const list = [...this.terrain.landmarks].sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz)).slice(0, MAX_LANDMARKS);
    list.forEach((p, i) => {
      pos.set([p.x, p.y, p.z, LANDMARK_CODES[p.kind] ?? 0], i * 4);
      rot.set([p.rot, p.kind === 'pavilion' ? p.scale * 0.9 : p.scale, 0, 0], i * 4);
    });
    return { pos, rot };
  }

  render(frame: RenderFrame): void {
    const gl = this.gl;
    const t0 = performance.now();
    this.pollTimers();
    this.adaptScale();
    this.ensureTargets();
    const gbuf = this.gbuf!;
    const inkRT = this.inkRT!;
    const entRT = this.entRT!;
    const cam = frame.camera;
    cam.aspect = this.canvas.width / this.canvas.height;
    cam.far = 250;
    cam.update(this.src ? (x, z) => heightAt(this.src!, x, z) : undefined);

    if (this.src) {
      this.terrain.update(this.src, cam.target[0], cam.target[2]);
      if (this.uploadedVersion !== this.terrain.version) this.uploadTerrain();
    }

    const sky = skyForTime(frame.timeOfDay);
    this.updateMist(cam.target[0], cam.target[2]);
    const realm = this.src?.realm === 'dungeon' ? 1 : 0;
    let query: WebGLQuery | null = null;
    if (this.timerExt && this.queries.length < 4) {
      query = gl.createQuery();
      if (query) gl.beginQuery(this.timerExt.TIME_ELAPSED_EXT, query);
    }

    // ── Pass 1：World ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, gbuf.fbo);
    gl.viewport(0, 0, gbuf.width, gbuf.height);
    gl.disable(gl.BLEND);
    let p = this.progs.world;
    gl.useProgram(p.program);
    const u = (prog: Program, name: string): WebGLUniformLocation | null => prog.uniforms.get(name) ?? null;
    gl.uniformMatrix4fv(u(p, 'uInvViewProj'), false, cam.invViewProj);
    gl.uniform3fv(u(p, 'uEye'), cam.eye);
    gl.uniform3fv(u(p, 'uFocus'), cam.target);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.uniform1i(u(p, 'uHeight'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.infoTex);
    gl.uniform1i(u(p, 'uInfo'), 1);
    gl.uniform2f(u(p, 'uHmOrigin'), this.terrain.originX, this.terrain.originZ);
    gl.uniform1f(u(p, 'uHmCell'), CELL);
    gl.uniform1i(u(p, 'uHmSize'), this.terrain.size);
    gl.uniform1f(u(p, 'uTime'), frame.time);
    gl.uniform3fv(u(p, 'uSunDir'), sky.sun);
    gl.uniform1f(u(p, 'uWater'), WATER_LEVEL);
    gl.uniform1i(u(p, 'uRealm'), realm);
    gl.uniform1f(u(p, 'uFar'), cam.far);
    gl.uniform3fv(u(p, 'uBiomeWash'), this.biomeWash);
    const lm = this.landmarkUniforms(cam.target[0], cam.target[2]);
    gl.uniform4fv(u(p, 'uLandmarks'), lm.pos);
    gl.uniform4fv(u(p, 'uLandmarkRot'), lm.rot);
    gl.uniform4fv(u(p, 'uFloaters'), this.floaters(cam.target[0], cam.target[2]));
    const casters = this.packCasters(frame, cam.target[0], cam.target[2]);
    gl.uniform4fv(u(p, 'uCasters'), casters.data);
    gl.uniform1i(u(p, 'uCasterCount'), casters.count);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── Pass 2：Ink Contour & Dry Brush ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, inkRT.fbo);
    p = this.progs.contour;
    gl.useProgram(p.program);
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gbuf.textures[i]);
    }
    gl.uniform1i(u(p, 'uG0'), 0);
    gl.uniform1i(u(p, 'uG1'), 1);
    gl.uniform1i(u(p, 'uG2'), 2);
    gl.uniform2f(u(p, 'uTexel'), 1 / gbuf.width, 1 / gbuf.height);
    gl.uniformMatrix4fv(u(p, 'uInvViewProj'), false, cam.invViewProj);
    gl.uniform3fv(u(p, 'uEye'), cam.eye);
    gl.uniform1f(u(p, 'uTime'), frame.time);
    gl.uniform1f(u(p, 'uInkScale'), clamp(gbuf.height / 720, 0.9, 1.5));
    gl.uniform1f(u(p, 'uNight'), sky.night);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
    gl.uniform1i(u(p, 'uGlyphs'), 3);
    const dec = packDecals(frame.decals);
    gl.uniform4fv(u(p, 'uDecals'), dec.a);
    gl.uniform4fv(u(p, 'uDecalParams'), dec.b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── Pass 3：Entity ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, entRT.fbo);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const n = this.packEntities(frame, cam.eye);
    if (n > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      p = this.progs.entity;
      gl.useProgram(p.program);
      gl.uniformMatrix4fv(u(p, 'uViewProj'), false, cam.viewProj);
      gl.uniform3fv(u(p, 'uCamRight'), cam.right);
      gl.uniform3fv(u(p, 'uCamUp'), cam.up);
      gl.uniform3fv(u(p, 'uEye'), cam.eye);
      gl.uniform1f(u(p, 'uTime'), frame.time);
      gl.uniform2f(u(p, 'uViewport'), entRT.width, entRT.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gbuf.textures[1]);
      gl.uniform1i(u(p, 'uG1'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
      gl.uniform1i(u(p, 'uGlyphs'), 1);
      gl.bindVertexArray(this.vaoEntity);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceData, 0, n * FLOATS_PER_INSTANCE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      gl.disable(gl.BLEND);
    }

    // ── Pass 4：Wash, Mist & Paper ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    p = this.progs.wash;
    gl.useProgram(p.program);
    const texs = [inkRT.textures[0], entRT.textures[0], entRT.textures[1], gbuf.textures[1], gbuf.textures[2]];
    const names = ['uScene', 'uEnt0', 'uEnt1', 'uG1', 'uG2'];
    texs.forEach((tx, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.uniform1i(u(p, names[i]), i);
    });
    gl.uniform2f(u(p, 'uTexel'), 1 / gbuf.width, 1 / gbuf.height);
    gl.uniform2f(u(p, 'uResolution'), this.canvas.width, this.canvas.height);
    gl.uniformMatrix4fv(u(p, 'uInvViewProj'), false, cam.invViewProj);
    gl.uniform3fv(u(p, 'uEye'), cam.eye);
    gl.uniform1f(u(p, 'uTime'), frame.time);
    gl.uniform1f(u(p, 'uNight'), sky.night);
    gl.uniform3fv(u(p, 'uSunDir'), sky.sun);
    gl.uniform1f(u(p, 'uFogDensity'), realm === 1 ? 0.012 : 0.0045);
    gl.uniform1f(u(p, 'uWater'), WATER_LEVEL);
    gl.uniform1i(u(p, 'uRealm'), realm);
    gl.uniform1f(u(p, 'uSeed'), this.seedF);
    gl.uniform4fv(u(p, 'uLights'), this.packLights(frame.lights, cam.target[0], cam.target[2]));
    gl.uniform1f(u(p, 'uDanger'), frame.danger);
    gl.uniform1f(u(p, 'uHurt'), frame.hurt);
    gl.uniform1f(u(p, 'uMist'), this.mist);
    gl.uniform3fv(u(p, 'uMistTint'), this.mistTint);
    gl.bindVertexArray(this.vaoEmpty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    if (query && this.timerExt) {
      gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
      this.queries.push(query);
    }
    this.cpuMsEma = this.cpuMsEma * 0.95 + (performance.now() - t0) * 0.05;
  }

  private packCasters(frame: RenderFrame, cx: number, cz: number): { data: Float32Array; count: number } {
    const data = new Float32Array(MAX_CASTERS * 4);
    const list = frame.entities
      .filter((e) => e.mode === 0 && e.kind <= 9 && e.alpha > 0.2)
      .map((e) => ({ e, d: (e.x - cx) ** 2 + (e.z - cz) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_CASTERS);
    list.forEach(({ e }, i) => {
      data.set([e.x, e.y, e.z, Math.max(0.45, e.w * 0.42)], i * 4);
    });
    return { data, count: list.length };
  }

  private packLights(extra: PointLight[], cx: number, cz: number): Float32Array {
    const out = new Float32Array(MAX_LIGHTS * 4);
    const lanterns = this.terrain.lanterns
      .map((l) => ({ x: l.x, y: l.y + 1.5, z: l.z, radius: 9 }))
      .sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz));
    const all = [...extra, ...lanterns].slice(0, MAX_LIGHTS);
    all.forEach((l, i) => out.set([l.x, l.y, l.z, l.radius], i * 4));
    return out;
  }

  private packEntities(frame: RenderFrame, eye: readonly number[]): number {
    // 為帶拖尾的飛劍／彈道補上流暢劍氣光絲實例，再依模式與遠近排序
    const expanded: EntityInstance[] = [];
    for (const e of frame.entities) {
      expanded.push(e);
      if (e.trail && e.trail.length > 0 && e.alpha > 0.05) {
        const len = e.trail.length;
        for (let k = 0; k < len; k++) {
          const cur = e.trail[k];
          const prev = k === 0 ? [e.x, e.y, e.z] : e.trail[k - 1];
          const dx = prev[0] - cur[0];
          const dy = prev[1] - cur[1];
          const dz = prev[2] - cur[2];
          const frac = (k + 1) / (len + 1);
          const sz = Math.max(0.28, e.w * (0.42 * (1 - frac * 0.65)));
          expanded.push({
            x: (cur[0] + prev[0]) * 0.5,
            y: (cur[1] + prev[1]) * 0.5,
            z: (cur[2] + prev[2]) * 0.5,
            w: sz,
            h: sz,
            kind: 26,
            color: e.color,
            angle: Math.atan2(dz, dx),
            phase: 0.2 + frac * 0.72,
            flash: 0,
            extra: dy,
            coreH: 0,
            alpha: e.alpha * (1 - frac) * 0.65,
            mode: 2,
          });
        }
      }
    }
    const list = expanded
      .map((e) => ({ e, d: (e.x - eye[0]) ** 2 + (e.y - eye[1]) ** 2 + (e.z - eye[2]) ** 2 }))
      .sort((a, b) => (a.e.mode === 1 ? 0 : 1) - (b.e.mode === 1 ? 0 : 1) || b.d - a.d);
    const n = Math.min(list.length, MAX_INSTANCES);
    const D = this.instanceData;
    for (let i = 0; i < n; i++) {
      const e = list[i].e;
      const o = i * FLOATS_PER_INSTANCE;
      D[o] = e.x;
      D[o + 1] = e.y;
      D[o + 2] = e.z;
      D[o + 3] = e.w;
      D[o + 4] = e.h;
      D[o + 5] = e.kind;
      D[o + 6] = e.color[0];
      D[o + 7] = e.color[1];
      D[o + 8] = e.color[2];
      D[o + 9] = e.angle;
      D[o + 10] = e.phase;
      D[o + 11] = e.flash;
      D[o + 12] = e.extra;
      D[o + 13] = e.coreH;
      D[o + 14] = e.alpha;
      D[o + 15] = e.mode;
      D[o + 16] = e.action ?? 0;
      D[o + 17] = e.actionT ?? 0;
      D[o + 18] = e.actionSide ?? 1;
      D[o + 19] = e.yaw ?? 999;
      D[o + 20] = e.dir ? e.dir[0] : 0;
      D[o + 21] = e.dir ? e.dir[1] : 0;
      D[o + 22] = e.dir ? e.dir[2] : 0;
      D[o + 23] = e.dir ? 1 : 0;
    }
    return n;
  }

  dispose(): void {
    const gl = this.gl;
    if (this.gbuf) deleteRenderTarget(gl, this.gbuf);
    if (this.inkRT) deleteRenderTarget(gl, this.inkRT);
    if (this.entRT) deleteRenderTarget(gl, this.entRT);
    Object.values(this.progs).forEach((p) => gl.deleteProgram(p.program));
    gl.deleteTexture(this.heightTex);
    gl.deleteTexture(this.infoTex);
    gl.deleteTexture(this.glyphTex);
  }
}

export function packDecals(decals: Decal[]): { a: Float32Array; b: Float32Array } {
  const a = new Float32Array(MAX_DECALS * 4);
  const b = new Float32Array(MAX_DECALS * 4);
  decals.slice(0, MAX_DECALS).forEach((d, i) => {
    a.set([d.x, d.z, d.radius, d.kind], i * 4);
    b.set([d.progress, d.angle, d.arc, d.alpha], i * 4);
  });
  return { a, b };
}
