// Pass 3：Entity Pass —— 面向相機的 Quad 上以 2D SDF 繪製修真者、妖獸（朱紅妖丹弱點）、飛劍與符咒彈道。
// 被山石遮擋時改畫淡墨透視輪廓。V2：四大流派法器（養劍葫、陣旗與掌天瓶、書卷筆、仙光）、
// 妖丹弱點以朱紅印泥疊畫於最上層、靈草、言出法隨篆字、陣旗與元磁神山。
import { HEADER, NOISE, PAPER } from './common';

export const ENTITY_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aSize;
layout(location = 2) in float aKind;
layout(location = 3) in vec3 aColor;
layout(location = 4) in vec4 aParams;  // 角度, 動畫相位, 受擊閃爍, 額外
layout(location = 5) in vec3 aParams2; // 妖丹高度(0–1), 透明度, 模式(0 直立看板 1 貼地 2 全向看板)

uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vQ;
flat out int vKind;
out vec3 vColor;
out vec4 vParams;
out vec3 vParams2;
out vec3 vWorld;
out vec2 vSize;

const vec2 CORNERS[6] = vec2[6](vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0));

void main() {
  vec2 c = CORNERS[gl_VertexID];
  int mode = int(aParams2.z + 0.5);
  vec3 world;
  if (mode == 1) {
    float a = aParams.x;
    vec2 l = (c - 0.5) * aSize;
    vec2 r = vec2(l.x * cos(a) - l.y * sin(a), l.x * sin(a) + l.y * cos(a));
    world = aPos + vec3(r.x, 0.0, r.y);
    vQ = l;
  } else if (mode == 2) {
    world = aPos + uCamRight * (c.x - 0.5) * aSize.x + uCamUp * (c.y - 0.5) * aSize.y;
    vQ = (c - 0.5) * aSize;
  } else {
    vec3 right = normalize(vec3(uCamRight.x, 0.0, uCamRight.z));
    world = aPos + right * (c.x - 0.5) * aSize.x + vec3(0.0, c.y * aSize.y, 0.0);
    vQ = vec2((c.x - 0.5) * aSize.x, c.y * aSize.y);
  }
  vKind = int(aKind + 0.5);
  vColor = aColor;
  vParams = aParams;
  vParams2 = aParams2;
  vWorld = world;
  vSize = aSize;
  gl_Position = uViewProj * vec4(world, 1.0);
}
`;

export const ENTITY_FS = /* glsl */ `${HEADER}
in vec2 vQ;
flat in int vKind;
in vec3 vColor;
in vec4 vParams;
in vec3 vParams2;
in vec3 vWorld;
in vec2 vSize;

layout(location = 0) out vec4 oPigment; // 預乘：rgb 顏料 × 覆蓋, a 覆蓋
layout(location = 1) out vec4 oInk;     // 預乘：r 墨 × 覆蓋, a 覆蓋

uniform sampler2D uG1;
uniform sampler2D uGlyphs;
uniform vec2 uViewport;
uniform vec3 uEye;
uniform float uTime;

${NOISE}
${PAPER}

// ── 2D SDF ──
float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float sdEll(vec2 p, vec2 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
float sdTrap(vec2 p, float r1, float r2, float he) {
  vec2 k1 = vec2(r2, he);
  vec2 k2 = vec2(r2 - r1, 2.0 * he);
  p.x = abs(p.x);
  vec2 ca = vec2(p.x - min(p.x, (p.y < 0.0) ? r1 : r2), abs(p.y) - he);
  vec2 cb = p - k1 + k2 * clamp(dot(k1 - p, k2) / dot(k2, k2), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb)));
}
mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }

// 形狀結果：d 距離（以高度正規化的單位）、part 區域（0 身體 1 妖丹 2 濃墨 3 淡彩點綴 4 發光）
struct Shape { float d; int part; };
Shape U(Shape a, float d, int part) { if (d < a.d) { a.d = d; a.part = part; } return a; }

Shape cultivator(vec2 p, float phase, float style) {
  Shape s = Shape(1e5, 0);
  float sway = sin(phase * 2.0) * 0.025;
  vec2 rp = p - vec2(0.0, 0.3);
  rp.x -= sway * (0.3 - rp.y) * 2.0;
  s = U(s, sdTrap(rp, 0.2, 0.09, 0.3), 0);
  // 飄逸長袖
  vec2 sl = p - vec2(0.14, 0.52);
  sl = rot2(-0.6 + sin(phase) * 0.15) * sl;
  s = U(s, sdEll(sl, vec2(0.12, 0.05)), 0);
  vec2 sl2 = p - vec2(-0.13, 0.5);
  sl2 = rot2(0.7 + sin(phase + 1.3) * 0.15) * sl2;
  s = U(s, sdEll(sl2, vec2(0.11, 0.045)), 0);
  // 腰帶
  s = U(s, sdBox2(p - vec2(0.0, 0.42), vec2(0.105, 0.012)), 3);
  // 頭與髮髻
  s = U(s, sdCircle(p - vec2(0.0, 0.7), 0.065), 0);
  s = U(s, sdCircle(p - vec2(0.0, 0.79), 0.032), 2);
  s = U(s, sdEll(p - vec2(-0.02, 0.73), vec2(0.07, 0.04)), 2);
  // 流派法器
  float bob = sin(uTime * 2.0) * 0.02;
  if (style < 0.5) {
    // 本命劍修：背負長劍、腰懸養劍葫
    s = U(s, sdSeg(p, vec2(-0.26, 0.55 + bob), vec2(0.02, 0.98 + bob), 0.012), 3);
    s = U(s, sdSeg(p, vec2(-0.25, 0.6 + bob), vec2(-0.19, 0.56 + bob), 0.018), 2);
    vec2 gp = p - vec2(0.13, 0.33);
    float gourd = min(sdCircle(gp, 0.045), sdCircle(gp - vec2(0.0, 0.065), 0.03));
    s = U(s, gourd, 3);
    s = U(s, sdSeg(p, vec2(0.13, 0.41), vec2(0.1, 0.43), 0.01), 1);
  } else if (style < 1.5) {
    // 符陣雙修：手持陣旗、腰繫掌天瓶
    s = U(s, sdSeg(p, vec2(0.2, 0.3), vec2(0.24, 0.98), 0.01), 2);
    vec2 fp = p - vec2(0.31, 0.88);
    fp.y += sin(uTime * 3.0 + fp.x * 20.0) * 0.012;
    s = U(s, sdBox2(fp, vec2(0.07, 0.06)), 1);
    vec2 vp = p - vec2(-0.12, 0.33);
    s = U(s, min(sdEll(vp, vec2(0.035, 0.05)), sdBox2(vp - vec2(0.0, 0.06), vec2(0.014, 0.02))), 3);
  } else if (style < 2.5) {
    // 文聖儒修：儒冠、手捧書卷、懸空毛筆
    s = U(s, sdBox2(p - vec2(0.0, 0.8), vec2(0.06, 0.03)), 2);
    vec2 bp = rot2(0.2) * (p - vec2(0.17, 0.48));
    s = U(s, sdBox2(bp, vec2(0.07, 0.05)), 3);
    s = U(s, sdSeg(bp, vec2(0.0, -0.05), vec2(0.0, 0.05), 0.006), 2);
    vec2 brush = p - vec2(-0.22, 0.78 + bob);
    s = U(s, sdSeg(brush, vec2(0.0, 0.12), vec2(0.03, -0.06), 0.012), 0);
    s = U(s, sdEll(brush - vec2(0.035, -0.09), vec2(0.018, 0.035)), 2);
  } else if (style < 3.5) {
    // 十四境散仙：腦後仙光圓輪、手持拂塵
    vec2 dp = p - vec2(0.0, 0.72);
    s = U(s, abs(sdCircle(dp, 0.14 + bob)) - 0.008, 4);
    s = U(s, sdSeg(p, vec2(0.16, 0.45), vec2(0.24, 0.7), 0.01), 2);
    s = U(s, sdEll(p - vec2(0.25, 0.4), vec2(0.03, 0.1)), 3);
  } else {
    // 坊市掌櫃：背著貨簍
    s = U(s, sdBox2(p - vec2(-0.2, 0.55), vec2(0.08, 0.12)) - 0.01, 3);
    s = U(s, sdSeg(p, vec2(-0.27, 0.62), vec2(-0.13, 0.62), 0.006), 2);
  }
  return s;
}

Shape monster(int kind, vec2 p, float phase, float coreH) {
  Shape s = Shape(1e5, 0);
  float w = sin(phase * 2.0);
  if (kind == 1 || kind == 8) { // 走獸 / 靈鹿
    s = U(s, sdEll(p - vec2(0.0, 0.5), vec2(0.5, 0.2)), 0);
    s = U(s, sdCircle(p - vec2(0.48, 0.66), 0.14), 0);
    s = U(s, sdSeg(p, vec2(0.55, 0.78), vec2(0.5, 0.92), 0.03), 2);
    for (int i = 0; i < 4; i++) {
      float fx = -0.32 + float(i) * 0.21;
      float sw = (i % 2 == 0 ? w : -w) * 0.08;
      s = U(s, sdSeg(p, vec2(fx, 0.4), vec2(fx + sw, 0.03), 0.04), 2);
    }
    s = U(s, sdSeg(p, vec2(-0.48, 0.55), vec2(-0.7, 0.75 + w * 0.05), 0.04), 2);
    if (kind == 8) {
      s = U(s, sdSeg(p, vec2(0.48, 0.78), vec2(0.4, 1.0), 0.015), 2);
      s = U(s, sdSeg(p, vec2(0.44, 0.9), vec2(0.3, 0.98), 0.012), 2);
      s = U(s, sdSeg(p, vec2(0.52, 0.78), vec2(0.62, 1.0), 0.015), 2);
    }
  } else if (kind == 2) { // 巨猿
    s = U(s, sdEll(p - vec2(0.0, 0.5), vec2(0.32, 0.36)), 0);
    s = U(s, sdCircle(p - vec2(0.05, 0.9), 0.15), 0);
    s = U(s, sdSeg(p, vec2(0.25, 0.7), vec2(0.42, 0.12 + w * 0.05), 0.08), 0);
    s = U(s, sdSeg(p, vec2(-0.25, 0.7), vec2(-0.42, 0.12 - w * 0.05), 0.08), 0);
    s = U(s, sdEll(p - vec2(0.05, 0.93), vec2(0.1, 0.04)), 2);
  } else if (kind == 3) { // 飛禽
    float flap = sin(phase * 4.0);
    s = U(s, sdEll(p - vec2(0.0, 0.55), vec2(0.28, 0.13)), 0);
    s = U(s, sdSeg(p, vec2(0.2, 0.6), vec2(0.35, 0.85), 0.03), 0);
    s = U(s, sdCircle(p - vec2(0.37, 0.88), 0.06), 0);
    s = U(s, sdSeg(p, vec2(0.42, 0.88), vec2(0.55, 0.85), 0.012), 2);
    vec2 wp = p - vec2(-0.05, 0.6);
    wp = rot2(flap * 0.6) * wp;
    s = U(s, sdEll(wp - vec2(-0.1, 0.18), vec2(0.4, 0.08)), 0);
    s = U(s, sdSeg(p, vec2(0.0, 0.45), vec2(0.03, 0.05), 0.015), 2);
  } else if (kind == 4) { // 蛇蛟
    float d = 1e5;
    for (int i = 0; i < 9; i++) {
      float fi = float(i) / 8.0;
      vec2 c = vec2(-0.6 + fi * 1.1, 0.25 + sin(fi * 7.0 + phase * 2.0) * 0.12 + fi * 0.15);
      d = min(d, sdCircle(p - c, 0.13 - fi * 0.03 + 0.04 * step(0.99, fi)));
    }
    s = U(s, d, 0);
    s = U(s, sdCircle(p - vec2(0.53, 0.55 + sin(7.0 + phase * 2.0) * 0.12), 0.12), 0);
    s = U(s, sdSeg(p, vec2(0.55, 0.65), vec2(0.42, 0.85), 0.015), 2);
  } else if (kind == 5) { // 怨靈
    vec2 q = p - vec2(0.0, 0.6);
    float body = sdEll(q, vec2(0.28, 0.35));
    float tail = sdSeg(p, vec2(0.0, 0.4), vec2(sin(phase * 3.0) * 0.15, 0.02), 0.08);
    s = U(s, min(body, tail) + (vnoise(p * 12.0 + uTime) - 0.5) * 0.04, 0);
    s = U(s, sdCircle(p - vec2(-0.08, 0.68), 0.035), 2);
    s = U(s, sdCircle(p - vec2(0.08, 0.68), 0.035), 2);
  } else if (kind == 6) { // 傀儡
    s = U(s, sdBox2(p - vec2(0.0, 0.5), vec2(0.28, 0.22)) - 0.03, 0);
    s = U(s, sdBox2(p - vec2(0.0, 0.85), vec2(0.13, 0.1)) - 0.02, 0);
    s = U(s, sdBox2(p - vec2(0.36, 0.45 + w * 0.03), vec2(0.07, 0.22)), 0);
    s = U(s, sdBox2(p - vec2(-0.36, 0.45 - w * 0.03), vec2(0.07, 0.22)), 0);
    s = U(s, sdBox2(p - vec2(0.14, 0.13), vec2(0.08, 0.13)), 2);
    s = U(s, sdBox2(p - vec2(-0.14, 0.13), vec2(0.08, 0.13)), 2);
  } else if (kind == 7) { // 蟾
    s = U(s, sdEll(p - vec2(0.0, 0.3), vec2(0.5, 0.28)), 0);
    s = U(s, sdCircle(p - vec2(0.2, 0.58), 0.08), 0);
    s = U(s, sdCircle(p - vec2(-0.2, 0.58), 0.08), 0);
    s = U(s, sdCircle(p - vec2(0.2, 0.6), 0.03), 2);
    s = U(s, sdCircle(p - vec2(-0.2, 0.6), 0.03), 2);
    s = U(s, sdEll(p - vec2(0.0, 0.18), vec2(0.35, 0.03)), 2);
  } else if (kind == 9) { // 劍靈
    vec2 q = rot2(sin(phase) * 0.1) * (p - vec2(0.0, 0.55));
    s = U(s, sdBox2(q, vec2(0.05, 0.4)), 3);
    s = U(s, sdBox2(q - vec2(0.0, 0.4), vec2(0.18, 0.025)), 2);
    s = U(s, sdSeg(q, vec2(0.0, 0.42), vec2(0.0, 0.58), 0.025), 2);
    s = U(s, abs(sdEll(q, vec2(0.3, 0.5))) - 0.01, 0);
  }
  return s;
}

Shape projectile(int kind, vec2 p, float life) {
  Shape s = Shape(1e5, 0);
  if (kind == 10) { // 飛劍
    s = U(s, sdBox2(p - vec2(0.05, 0.0), vec2(0.3, 0.025)), 3);
    s = U(s, sdSeg(p, vec2(-0.3, 0.0), vec2(-0.42, 0.0), 0.03), 2);
    s = U(s, sdBox2(p - vec2(-0.26, 0.0), vec2(0.015, 0.07)), 2);
    s = U(s, sdEll(p - vec2(-0.7, 0.0), vec2(0.35, 0.03)), 4);
  } else if (kind == 11) { // 符
    vec2 q = rot2(life * 9.0) * p;
    s = U(s, sdBox2(q, vec2(0.12, 0.22)), 3);
    s = U(s, sdSeg(q, vec2(0.0, 0.15), vec2(0.0, -0.15), 0.012), 1);
    s = U(s, sdSeg(q, vec2(-0.07, 0.05), vec2(0.07, 0.05), 0.012), 1);
  } else if (kind == 12) { // 飛針
    s = U(s, sdSeg(p, vec2(-0.3, 0.0), vec2(0.3, 0.0), 0.012), 2);
    s = U(s, sdEll(p - vec2(-0.45, 0.0), vec2(0.25, 0.015)), 4);
  } else if (kind == 13) { // 離火球
    float d = sdCircle(p, 0.3) + (vnoise(p * 10.0 + uTime * 6.0) - 0.5) * 0.12;
    s = U(s, d, 4);
    s = U(s, sdCircle(p, 0.12), 1);
  } else if (kind == 14) { // 冰錐
    vec2 a = abs(p);
    s = U(s, (a.x * 0.35 + a.y - 0.12), 3);
  } else if (kind == 15) { // 幽冥球
    float d = sdCircle(p, 0.28) + (vnoise(p * 8.0 - uTime * 4.0) - 0.5) * 0.15;
    s = U(s, d, 2);
    s = U(s, sdEll(p - vec2(-0.4, 0.0), vec2(0.3, 0.1)), 0);
  } else if (kind == 17) { // 掌風
    float d = max(sdCircle(p - vec2(-0.1, 0.0), 0.45), -sdCircle(p - vec2(-0.3, 0.0), 0.45));
    s = U(s, d, 4);
  }
  return s;
}

void main() {
  int kind = vKind;
  int mode = int(vParams2.z + 0.5);
  float alpha = vParams2.y;
  float flash = vParams.z;
  float phase = vParams.y;
  vec3 pig = vColor;
  float ink = 0.0;
  float cov = 0.0;
  float aa = 0.012;

  Shape s = Shape(1e5, 0);
  vec2 p;
  if (mode == 0) {
    // 直立：以高度正規化，左右依朝向翻轉
    p = vQ / vSize.y;
    if (vParams.x < 0.0) p.x = -p.x;
  } else {
    p = vQ / max(vSize.x, vSize.y);
  }

  if (kind == 0) {
    s = cultivator(p, phase, vParams.w);
  } else if (kind >= 1 && kind <= 9) {
    s = monster(kind, p, phase, vParams2.x);
  } else if (kind == 16) { // 天雷
    float x = p.x * 3.0;
    float jag = (vnoise(vec2(p.y * 14.0, floor(uTime * 20.0))) - 0.5) * 0.25;
    float d = abs(x - jag) - 0.02 * (1.0 + p.y);
    float br = abs(x - jag - (p.y - 0.5) * 0.6) - 0.012;
    d = min(d, max(br, abs(p.y - 0.55) - 0.12));
    s = U(s, d / 3.0, 4);
  } else if (kind == 18) { // 劍弧（貼地）
    float r = length(p);
    float ang = atan(p.y, p.x);
    float arcW = 1.6;
    float prog = phase;
    float inArc = abs(ang) - arcW * 0.5;
    float d = max(abs(r - 0.38) - 0.05 * (1.0 - abs(ang) / arcW), inArc);
    s = U(s, d, 2);
    float dry = step(0.35, vnoise(vec2(r * 60.0, ang * 3.0)));
    alpha *= (1.0 - prog) * mix(0.4, 1.0, dry);
  } else if (kind == 19) { // 護體靈光
    float d = abs(sdEll(p, vec2(0.42, 0.48))) - 0.012;
    s = U(s, d, 4);
  } else if (kind == 20) { // 靈石
    vec2 q = p - vec2(0.0, sin(uTime * 3.0 + phase) * 0.05);
    vec2 a = abs(q);
    s = U(s, (a.x * 1.3 + a.y - 0.25) * 0.7, 3);
  } else if (kind == 21) { // 法寶掉落：品級色光柱
    float beam = abs(p.x) - 0.06 * (1.0 - p.y);
    s = U(s, beam, 4);
    s = U(s, sdCircle(p - vec2(0.0, 0.1 + sin(uTime * 2.0) * 0.02), 0.08), 3);
    alpha *= 1.0 - smoothstep(0.4, 1.0, p.y) * 0.8;
  } else if (kind == 22) { // 兵解處墓碑
    s = U(s, sdBox2(p - vec2(0.0, 0.32), vec2(0.17, 0.3)) - 0.03, 0);
    s = U(s, sdBox2(p - vec2(0.0, 0.42), vec2(0.06, 0.06)), 1);
  } else if (kind == 23) { // 墨點飛濺
    float r = length(p);
    float ang = atan(p.y, p.x);
    float spikes = vnoise(vec2(ang * 3.0, vParams.w * 13.0)) * 0.25;
    float d = r - (0.15 + spikes) * (0.6 + phase);
    s = U(s, d, 2);
    alpha *= 1.0 - phase;
  } else if (kind == 24) { // 貼地衝擊環
    float r = length(p);
    float d = abs(r - 0.45 * (0.3 + 0.7 * phase)) - 0.03 * (1.0 - phase);
    s = U(s, d, 2);
    alpha *= 1.0 - phase;
  } else if (kind == 26) { // 花瓣 / 火星
    s = U(s, sdEll(rot2(phase * 6.0) * p, vec2(0.3, 0.15)), 3);
  } else if (kind == 27) { // 靈草（extra：0 玉髓芝 1 紫猴花 2 回春草 3 黃龍草）
    float hk = vParams.w;
    float sway = sin(uTime * 1.6 + phase) * 0.03;
    s = U(s, abs(sdCircle(p - vec2(0.0, 0.35), 0.3 + 0.02 * sin(uTime * 2.0 + phase))) - 0.01, 4);
    if (hk < 0.5) {
      s = U(s, sdSeg(p, vec2(0.0, 0.0), vec2(sway, 0.3), 0.025), 2);
      s = U(s, sdEll(p - vec2(sway, 0.34), vec2(0.17, 0.07)), 3);
      s = U(s, sdEll(p - vec2(0.12, 0.2), vec2(0.1, 0.045)), 3);
    } else if (hk < 1.5) {
      s = U(s, sdSeg(p, vec2(0.0, 0.0), vec2(sway, 0.38), 0.015), 2);
      for (int k = 0; k < 5; k++) {
        float a = float(k) * 1.2566 + 0.3;
        s = U(s, sdEll(rot2(a) * (p - vec2(sway, 0.42)) - vec2(0.0, 0.07), vec2(0.04, 0.07)), 3);
      }
      s = U(s, sdCircle(p - vec2(sway, 0.42), 0.03), 2);
    } else if (hk < 2.5) {
      for (int k = 0; k < 4; k++) {
        float fk = float(k) - 1.5;
        s = U(s, sdSeg(p, vec2(fk * 0.05, 0.0), vec2(fk * 0.14 + sway, 0.32 - abs(fk) * 0.05), 0.018), 3);
      }
    } else {
      s = U(s, sdSeg(p, vec2(0.0, 0.0), vec2(sway, 0.5), 0.015), 2);
      for (int k = 0; k < 3; k++) {
        float fy = 0.22 + float(k) * 0.1;
        s = U(s, sdEll(p - vec2(sway * fy * 2.0, fy), vec2(0.09, 0.03)), 3);
      }
    }
  } else if (kind == 28) { // 言出法隨：懸空墨字
    float grow = smoothstep(0.0, 0.2, phase);
    vec2 q = p / max(grow, 0.05);
    float gm = 0.0;
    if (abs(q.x) < 0.5 && abs(q.y) < 0.5) gm = textureLod(uGlyphs, vec2((vParams.w + q.x + 0.5) * 0.25, 0.5 - q.y), 0.0).r;
    // 字外不留距離場（避免外暈把整個字框染成灰塊）
    float gd = gm > 0.04 ? 0.03 - gm * 0.06 : 0.6;
    s = U(s, gd, 2);
    alpha *= 1.0 - smoothstep(0.65, 1.0, phase);
  } else if (kind == 29) { // 元磁神山：自天而降的墨色山體
    vec2 q = p - vec2(0.0, (1.0 - smoothstep(0.0, 0.7, phase)) * 0.9);
    float m = max(abs(q.x) * 1.6 + q.y - 0.75, -q.y);
    m = min(m, max(abs(q.x - 0.22) * 2.0 + q.y - 0.55, -q.y));
    m += (vnoise(q * 14.0) - 0.5) * 0.04;
    s = U(s, m, 0);
    s = U(s, abs(m + 0.06) - 0.012, 2);
    alpha *= 1.0 - smoothstep(0.85, 1.0, phase);
  } else if (kind == 30) { // 陣旗
    s = U(s, sdSeg(p, vec2(0.0, 0.0), vec2(0.0, 0.95), 0.018), 2);
    vec2 fp = p - vec2(0.13, 0.8);
    fp.y += sin(uTime * 4.0 + fp.x * 18.0 + vParams.w) * 0.02;
    s = U(s, sdBox2(fp, vec2(0.12, 0.09)), 3);
    s = U(s, sdCircle(fp, 0.035), 2);
  } else {
    vec2 q = rot2(-vParams.x) * p;
    s = projectile(kind, q, phase);
  }

  // 妖丹弱點：朱紅印泥疊畫於身體之上（不被身體 SDF 吞掉），並以墨圈勾邊、緩慢脈動
  if (kind >= 1 && kind <= 9) {
    float coreR = 0.085 + 0.008 * sin(uTime * 4.0);
    float cd = sdCircle(p - vec2(0.0, vParams2.x), coreR);
    if (cd < aa * 3.5) {
      s.d = min(s.d, cd);
      s.part = cd < 0.0 ? 1 : 5;
    }
  }

  float d = s.d;
  cov = smoothstep(aa, -aa, d);
  float outline = smoothstep(aa * 3.5, 0.0, abs(d));

  if (s.part == 0) {
    pig = vColor;
    ink = 0.18 + outline * 0.8;
  } else if (s.part == 1) {
    pig = SEAL_RED;
    ink = outline * 0.25;
  } else if (s.part == 2) {
    pig = vColor * 0.5;
    ink = 0.85;
  } else if (s.part == 3) {
    pig = vColor;
    ink = outline * 0.6;
  } else if (s.part == 5) {
    // 妖丹外的墨圈
    cov = max(cov, outline);
    pig = SEAL_RED * 0.6;
    ink = 0.85;
  } else {
    // 發光：只上淡彩不上墨，邊緣柔化
    cov = smoothstep(0.08, -0.02, d);
    pig = vColor;
    ink = 0.0;
  }
  if (kind >= 10 && kind != 18 && kind != 22 && kind != 23 && kind != 24 && kind != 28 && kind != 29) ink *= 0.7;
  if (kind == 28) {
    // 墨字：濃墨，朱字（誅）以朱砂書寫
    bool redInk = vColor.r > 0.5 && vColor.g < 0.5;
    pig = redInk ? SEAL_RED : vColor;
    ink = redInk ? 0.15 : 0.92;
  }
  // 受擊閃爍：墨色加深轉朱
  if (flash > 0.0) {
    pig = mix(pig, SEAL_RED, flash * 0.6);
    ink = mix(ink, 0.9, flash * 0.5);
  }
  // 怨靈半透明
  if (kind == 5) alpha *= 0.75 + 0.2 * sin(uTime * 3.0);

  // 遮擋：被山石竹林擋住時只畫淡墨透視輪廓
  if (mode != 1) {
    float tWorld = texture(uG1, gl_FragCoord.xy / uViewport).w;
    float tFrag = length(vWorld - uEye);
    if (tFrag > tWorld + 0.8) {
      cov = outline * 0.6;
      ink = 0.45;
      pig = PAPER_COLOR;
    }
  }

  cov *= alpha;
  if (cov < 0.003) discard;
  oPigment = vec4(pig * cov, cov);
  oInk = vec4(clamp(ink, 0.0, 1.0) * cov, 0.0, 0.0, cov);
}
`;
