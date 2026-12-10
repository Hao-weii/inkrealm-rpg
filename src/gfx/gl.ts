// WebGL 2 輔助函式：編譯（並收集警告）、貼圖、FBO。

export interface CompileReport {
  name: string;
  ok: boolean;
  /** 編譯與連結日誌（空字串代表零警告零錯誤） */
  vertexLog: string;
  fragmentLog: string;
  linkLog: string;
}

export class ShaderError extends Error {
  constructor(readonly report: CompileReport) {
    super(`Shader「${report.name}」編譯失敗：\n${report.vertexLog}\n${report.fragmentLog}\n${report.linkLog}`);
  }
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): { shader: WebGLShader; log: string; ok: boolean } {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('createShader failed');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  const ok = !!gl.getShaderParameter(sh, gl.COMPILE_STATUS);
  const log = (gl.getShaderInfoLog(sh) ?? '').trim();
  return { shader: sh, log, ok };
}

export interface Program {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation>;
  report: CompileReport;
}

export function createProgram(gl: WebGL2RenderingContext, name: string, vsSrc: string, fsSrc: string, throwOnError = true): Program {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  const program = gl.createProgram();
  if (!program) throw new Error('createProgram failed');
  gl.attachShader(program, vs.shader);
  gl.attachShader(program, fs.shader);
  gl.linkProgram(program);
  const linked = !!gl.getProgramParameter(program, gl.LINK_STATUS);
  const report: CompileReport = {
    name,
    ok: vs.ok && fs.ok && linked,
    vertexLog: vs.log,
    fragmentLog: fs.log,
    linkLog: (gl.getProgramInfoLog(program) ?? '').trim(),
  };
  gl.deleteShader(vs.shader);
  gl.deleteShader(fs.shader);
  if (!report.ok && throwOnError) throw new ShaderError(report);
  const uniforms = new Map<string, WebGLUniformLocation>();
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const base = info.name.replace(/\[0\]$/, '');
    const loc = gl.getUniformLocation(program, info.name);
    if (loc) uniforms.set(base, loc);
  }
  return { program, uniforms, report };
}

export function createTexture(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  internalFormat: number,
  format: number,
  type: number,
  filter: number = gl.LINEAR,
  data: ArrayBufferView | null = null,
): WebGLTexture {
  const t = gl.createTexture();
  if (!t) throw new Error('createTexture failed');
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

export interface RenderTarget {
  fbo: WebGLFramebuffer;
  textures: WebGLTexture[];
  width: number;
  height: number;
}

export interface AttachmentSpec {
  internalFormat: number;
  format: number;
  type: number;
  filter?: number;
}

export function createRenderTarget(gl: WebGL2RenderingContext, w: number, h: number, specs: AttachmentSpec[]): RenderTarget {
  const fbo = gl.createFramebuffer();
  if (!fbo) throw new Error('createFramebuffer failed');
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const textures = specs.map((s, i) => {
    const t = createTexture(gl, w, h, s.internalFormat, s.format, s.type, s.filter ?? gl.LINEAR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    return t;
  });
  gl.drawBuffers(specs.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer incomplete: 0x${status.toString(16)}`);
  return { fbo, textures, width: w, height: h };
}

export function deleteRenderTarget(gl: WebGL2RenderingContext, rt: RenderTarget): void {
  rt.textures.forEach((t) => gl.deleteTexture(t));
  gl.deleteFramebuffer(rt.fbo);
}
