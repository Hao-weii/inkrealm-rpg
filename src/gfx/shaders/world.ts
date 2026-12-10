// Pass 1：World Pass —— 全螢幕 Raymarching 山水高度場、竹林道具、亭台樓閣、懸浮山峰與秘境石壁；
// V2：劍氣長城（解析式 SDF 城牆、垛口、城門與朱紅劍意符文）、驪珠洞天廊橋與古槐、青石板老街、
// 血色禁地丹霞層理、墜魔谷空間裂縫與魔氣石壁。
import { BIOME_COUNT, SWORD_WALL } from '../../world';
import { HEADER, NOISE } from './common';

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export const MAX_LANDMARKS = 16;
export const MAX_FLOATERS = 8;
export const MAX_CASTERS = 16;

export const WORLD_FS = /* glsl */ `${HEADER}
in vec2 vUv;
layout(location = 0) out vec4 oAlbedo;      // rgb 淡彩, a 受光
layout(location = 1) out vec4 oNormalDepth; // xyz 世界法線, w 視距
layout(location = 2) out vec4 oMaterial;    // r AO, g 材質/32, b 自發光, a 坡度

uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform vec3 uFocus; // 相機注視點（玩家）：視線上的遮擋物會被剖開
uniform sampler2D uHeight; // RG32F：r 頂點高度、g 道具基座高度
uniform sampler2D uInfo;   // RGBA8：r 地貌、g 地形、b 道具種類、a 道具偏移
uniform vec2 uHmOrigin;
uniform float uHmCell;
uniform int uHmSize;
uniform float uTime;
uniform vec3 uSunDir;
uniform float uWater;
uniform int uRealm;
uniform float uFar;
uniform vec3 uBiomeWash[${BIOME_COUNT}];
uniform vec4 uLandmarks[${MAX_LANDMARKS}]; // xyz 位置, w 種類（0 無、1 亭、2 秘境門、3 石碑、4 廊橋、5 古槐）
uniform vec4 uLandmarkRot[${MAX_LANDMARKS}]; // x 旋轉, y 縮放
uniform vec4 uFloaters[${MAX_FLOATERS}];    // xyz 中心, w 半徑
uniform vec4 uCasters[${MAX_CASTERS}];      // xyz 角色/妖獸腳底位置, w 陰影半徑
uniform int uCasterCount;

${NOISE}

const float M_SKY = 0.0;
const float M_TERRAIN = 1.0;
const float M_BAMBOO = 2.0;
const float M_FOLIAGE = 3.0;
const float M_WOOD = 4.0;
const float M_ROCK = 5.0;
const float M_WATER = 6.0;
const float M_ROOF = 7.0;
const float M_ICE = 8.0;
const float M_METAL = 9.0;
const float M_LANTERN = 10.0;
const float M_FLOATER = 11.0;
const float M_WALL = 12.0;
const float M_FLOOR = 13.0;
const float M_PEACH = 14.0;
const float M_GATE = 15.0;
const float M_SWALL = 16.0;
const float M_RIFT = 17.0;
const float M_BANNER = 18.0;
const float M_LOCUST = 19.0;
const int BIOME_MAX = ${BIOME_COUNT - 1};

// ── 劍氣長城常數（與 world/constants.ts 同步） ──
const float SW_BASE = ${f(SWORD_WALL.baseZ)};
const float SW_AMP = ${f(SWORD_WALL.amp)};
const float SW_FREQ = ${SWORD_WALL.freq};
const float SW_AMP2 = ${f(SWORD_WALL.amp2)};
const float SW_FREQ2 = ${SWORD_WALL.freq2};
const float SW_HALF = ${f(SWORD_WALL.halfThick)};
const float SW_TOP = ${f(SWORD_WALL.topY)};
const float SW_GATE_EVERY = ${f(SWORD_WALL.gateEvery)};
const float SW_GATE_HALF = ${f(SWORD_WALL.gateHalf)};
const float SW_PLATEAU = ${f(SWORD_WALL.plateau)};

// ── 高度場 ──
float hmFetch(ivec2 c) {
  c = clamp(c, ivec2(0), ivec2(uHmSize - 1));
  return texelFetch(uHeight, c, 0).r;
}
float terrainH(vec2 xz) {
  vec2 g = (xz - uHmOrigin) / uHmCell;
  vec2 i = floor(g);
  vec2 f = g - i;
  ivec2 c = ivec2(i);
  float h00 = hmFetch(c);
  float h10 = hmFetch(c + ivec2(1, 0));
  float h01 = hmFetch(c + ivec2(0, 1));
  float h11 = hmFetch(c + ivec2(1, 1));
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}

// ── SDF 基本形 ──
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}
float sdTorusY(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}
float sdTorusZ(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xy) - t.x, p.z);
  return length(q) - t.y;
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
vec2 opU(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }

// ── 小型道具 ──
vec2 propSDF(int kind, vec3 q, float s, float hsh) {
  // q：以道具基座為原點的局部座標。單一出口，避免 HLSL 的未初始化警告。
  vec2 res = vec2(1e5, 0.0);
  if (kind == 1) { // 竹叢：三根竹竿
    float d = 1e5;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      vec2 off = vec2(cos(fk * 2.1 + hsh * 6.0), sin(fk * 2.1 + hsh * 6.0)) * 0.35 * s;
      float lean = (hash12(vec2(hsh, fk)) - 0.5) * 0.6;
      float sway = sin(uTime * 1.3 + hsh * 10.0 + fk) * 0.25;
      vec3 top = vec3(off.x + lean + sway, 8.5 * s - fk * 0.8, off.y + sway * 0.5);
      d = min(d, sdCapsule(q, vec3(off.x, 0.0, off.y), top, 0.07 * s));
      float bLeaf = sdEllipsoid(q - top - vec3(0.25, -0.6, 0.0), vec3(0.95, 0.28, 0.58) * s)
                  + (vnoise(q.xz * 3.2 + q.y * 2.1 + fk * 4.0) - 0.5) * 0.18 * s;
      d = min(d, bLeaf * 0.85);
    }
    res = vec2(d, M_BAMBOO);
  } else if (kind == 2) { // 松：斜幹 + 層疊針葉雲冠（微擾動避免塑膠感）
    vec3 top = vec3(0.55 * s, 4.1 * s, 0.2 * s);
    vec2 r = vec2(sdCapsule(q, vec3(0.0), top, 0.24 * s), M_WOOD);
    r = opU(r, vec2(sdCapsule(q, vec3(0.35, 2.7, 0.1) * s, vec3(-0.75, 3.2, 0.25) * s, 0.11 * s), M_WOOD));
    float leafN = (vnoise(q.xz * 2.2 + q.y * 1.9 + hsh * 13.0) - 0.5) * 0.26 * s;
    float c = sdEllipsoid(q - top - vec3(0.35, 0.35, 0.0) * s, vec3(2.05, 0.58, 1.7) * s);
    c = smin(c, sdEllipsoid(q - top - vec3(-0.95, -0.9, 0.25) * s, vec3(1.5, 0.48, 1.3) * s), 0.25 * s);
    c = smin(c, sdEllipsoid(q - top - vec3(0.0, 1.05, -0.15) * s, vec3(1.3, 0.44, 1.15) * s), 0.25 * s);
    c += leafN;
    res = opU(r, vec2(c * 0.82, M_FOLIAGE));
  } else if (kind == 3) { // 桃樹
    vec2 r = vec2(sdCapsule(q, vec3(0.0), vec3(0.2, 2.4, 0.0) * s, 0.2 * s), M_WOOD);
    float c = sdEllipsoid(q - vec3(0.2, 3.4, 0.0) * s, vec3(1.8, 1.3, 1.8) * s);
    c += (vnoise(q.xy * 3.0 + q.z) - 0.5) * 0.3 * s;
    res = opU(r, vec2(c, M_PEACH));
  } else if (kind == 4) { // 枯樹
    float d = sdCapsule(q, vec3(0.0), vec3(0.3, 3.5, 0.0) * s, 0.2 * s);
    d = min(d, sdCapsule(q, vec3(0.2, 2.2, 0.0) * s, vec3(1.6, 3.6, 0.4) * s, 0.08 * s));
    d = min(d, sdCapsule(q, vec3(0.25, 2.8, 0.0) * s, vec3(-1.1, 4.1, -0.3) * s, 0.07 * s));
    res = vec2(d, M_WOOD);
  } else if (kind == 5) { // 怪石
    float d = sdEllipsoid(q - vec3(0.0, 0.5, 0.0) * s, vec3(1.3, 1.1, 1.0) * s);
    d += (vnoise(q.xz * 2.0 + q.y * 1.7) - 0.5) * 0.35 * s;
    res = vec2(d, M_ROCK);
  } else if (kind == 6) { // 蘆葦
    float d = 1e5;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      vec3 b = vec3(cos(fk * 2.4) * 0.3, 0.0, sin(fk * 2.4) * 0.3) * s;
      float sway = sin(uTime * 2.0 + fk + hsh * 9.0) * 0.3;
      d = min(d, sdCapsule(q, b, b + vec3(sway, 2.2 * s, 0.0), 0.04 * s));
    }
    res = vec2(d, M_BAMBOO);
  } else if (kind == 7) { // 冰晶
    vec3 a = abs(q - vec3(0.0, 1.4 * s, 0.0));
    res = vec2((a.x + a.z * 0.8 + a.y * 0.45 - 0.9 * s) * 0.57, M_ICE);
  } else if (kind == 8) { // 插地古劍
    vec3 p = q;
    p.xy = rot2(0.25 * (hsh - 0.5)) * p.xy;
    float d = sdBox(p - vec3(0.0, 1.0 * s, 0.0), vec3(0.06, 1.1, 0.015) * s);
    d = min(d, sdBox(p - vec3(0.0, 2.15 * s, 0.0), vec3(0.3, 0.05, 0.05) * s));
    d = min(d, sdCapsule(p, vec3(0.0, 2.2, 0.0) * s, vec3(0.0, 2.65, 0.0) * s, 0.04 * s));
    res = vec2(d, M_METAL);
  } else if (kind == 9) { // 石燈籠
    vec2 r = vec2(sdBox(q - vec3(0.0, 0.6, 0.0) * s, vec3(0.15, 0.6, 0.15) * s), M_ROCK);
    r = opU(r, vec2(sdBox(q - vec3(0.0, 1.45, 0.0) * s, vec3(0.32, 0.25, 0.32) * s), M_LANTERN));
    res = opU(r, vec2(sdBox(q - vec3(0.0, 1.8, 0.0) * s, vec3(0.45, 0.06, 0.45) * s) - 0.04, M_ROCK));
  } else if (kind == 10) { // 空間裂縫：直立的鋸齒狀虛空裂口
    vec3 r = q - vec3(0.0, 2.0 * s, 0.0);
    float jag = (vnoise(vec2(r.y * 3.0, hsh * 20.0 + uTime * 0.6)) - 0.5) * 0.35 * s;
    float d = sdEllipsoid(r + vec3(jag, 0.0, 0.0), vec3(0.42, 2.0, 0.08) * s);
    res = vec2(d * 0.8, M_RIFT);
  } else if (kind == 11) { // 戰旗：旗桿 + 迎風朱紅旗面
    vec2 r = vec2(sdCapsule(q, vec3(0.0), vec3(0.0, 5.0 * s, 0.0), 0.06 * s), M_WOOD);
    vec3 b = q - vec3(0.75 * s, 4.2 * s, 0.0);
    b.z -= sin(b.x * 2.2 - uTime * 3.0 + hsh * 6.0) * 0.18 * s;
    res = opU(r, vec2(sdBox(b, vec3(0.75, 0.55, 0.02) * s) * 0.8, M_BANNER));
  }
  return res;
}

vec2 propsAt(vec3 p) {
  vec2 res = vec2(1e5, 0.0);
  vec2 g = (p.xz - uHmOrigin) / uHmCell;
  ivec2 c0 = ivec2(floor(g));
  vec2 worldCell0 = floor(uHmOrigin / uHmCell + 0.5);
  for (int dz = -1; dz <= 1; dz++) {
    for (int dx = -1; dx <= 1; dx++) {
      ivec2 c = c0 + ivec2(dx, dz);
      if (c.x < 0 || c.y < 0 || c.x >= uHmSize - 1 || c.y >= uHmSize - 1) continue;
      vec4 info = texelFetch(uInfo, c, 0);
      int kind = int(info.b * 255.0 + 0.5);
      if (kind == 0) continue;
      int pk = int(info.a * 255.0 + 0.5);
      vec2 j = vec2(float(pk >> 4), float(pk & 15)) / 15.0;
      vec2 base = uHmOrigin + (vec2(c) + 0.15 + 0.7 * j) * uHmCell;
      float by = texelFetch(uHeight, c, 0).g;
      vec2 wc = worldCell0 + vec2(c);
      float hsh = hash12(wc * 0.731);
      float s = 0.75 + 0.5 * hash12(wc * 1.37 + 3.1);
      vec3 q = p - vec3(base.x, by, base.y);
      // 粗略邊界剔除
      if (dot(q.xz, q.xz) > 25.0 * s * s && kind != 1) continue;
      q.xz = rot2(hsh * 6.2831) * q.xz;
      res = opU(res, propSDF(kind, q, s, hsh));
    }
  }
  return res;
}

// ── 地標：亭台、秘境月門、石碑 ──
vec2 landmarkSDF(vec3 p) {
  vec2 res = vec2(1e5, 0.0);
  for (int i = 0; i < ${MAX_LANDMARKS}; i++) {
    vec4 L = uLandmarks[i];
    if (L.w < 0.5) continue;
    vec3 q = p - L.xyz;
    float s = uLandmarkRot[i].y;
    if (dot(q, q) > 200.0 * s * s) {
      res.x = min(res.x, length(q) - 10.0 * s);
      continue;
    }
    q.xz = rot2(uLandmarkRot[i].x) * q.xz;
    q /= s;
    if (L.w < 1.5) { // 八角亭
      vec2 r = vec2(sdBox(q - vec3(0.0, 0.25, 0.0), vec3(3.2, 0.25, 3.2)), M_ROCK);
      vec3 a = vec3(abs(q.x), q.y, abs(q.z));
      r = opU(r, vec2(sdCapsule(a, vec3(2.4, 0.5, 2.4), vec3(2.4, 4.0, 2.4), 0.16), M_WOOD));
      float rr = length(q.xz);
      float roofY = 4.2 + 2.6 * (1.0 - smoothstep(0.0, 4.2, rr)) + 0.5 * smoothstep(2.6, 4.2, rr);
      float roof = max(abs(q.y - roofY) - 0.18, rr - 4.4);
      roof = min(roof, sdCapsule(q, vec3(0.0, 6.6, 0.0), vec3(0.0, 7.4, 0.0), 0.12));
      r = opU(r, vec2(roof * 0.7, M_ROOF));
      r.x *= s;
      res = opU(res, r);
    } else if (L.w < 2.5) { // 秘境月門
      float ring = sdTorusZ(q - vec3(0.0, 3.2, 0.0), vec2(3.0, 0.45));
      float base = sdBox(q - vec3(0.0, 0.2, 0.0), vec3(3.8, 0.2, 1.0));
      vec2 r = opU(vec2(ring, M_GATE), vec2(base, M_ROCK));
      r.x *= s;
      res = opU(res, r);
    } else if (L.w < 3.5) { // 石碑
      float d = sdBox(q - vec3(0.0, 1.6, 0.0), vec3(0.7, 1.6, 0.22)) - 0.03;
      d = min(d, sdBox(q - vec3(0.0, 3.35, 0.0), vec3(0.95, 0.15, 0.35)));
      res = opU(res, vec2(d * s, M_ROCK));
    } else if (L.w < 4.5) { // 廊橋：拱形橋面、廊柱、歇山屋頂
      float arch = 0.55 + 1.1 * (1.0 - (q.x / 8.0) * (q.x / 8.0));
      float deck = max(abs(q.y - arch) - 0.22, sdBox(q, vec3(8.0, 10.0, 2.6)));
      vec2 r = vec2(deck * 0.8, M_WOOD);
      vec3 a = vec3(mod(q.x + 2.0, 4.0) - 2.0, q.y, abs(q.z));
      float colH = arch + 2.9;
      float cols = sdCapsule(a, vec3(0.0, arch, 2.25), vec3(0.0, colH, 2.25), 0.12);
      cols = max(cols, abs(q.x) - 6.2);
      r = opU(r, vec2(cols, M_WOOD));
      float rail = sdBox(vec3(q.x, q.y - arch - 0.65, abs(q.z) - 2.25), vec3(6.2, 0.05, 0.05));
      r = opU(r, vec2(rail * 0.8, M_WOOD));
      float roofY = colH + 0.25 + 1.3 * (1.0 - smoothstep(0.0, 3.6, abs(q.z)));
      float roof = max(abs(q.y - roofY) - 0.16, sdBox(q - vec3(0.0, roofY, 0.0), vec3(7.0, 2.0, 3.6)));
      r = opU(r, vec2(roof * 0.7, M_ROOF));
      r.x *= s;
      res = opU(res, r);
    } else { // 驪珠洞天古槐：虯曲主幹、橫枝與團團樹冠
      vec3 b = q;
      b.x += sin(q.y * 0.6) * 0.35;
      float trunk = sdCapsule(b, vec3(0.0), vec3(0.4, 4.2, 0.2), 0.85 - q.y * 0.08);
      trunk = min(trunk, sdCapsule(q, vec3(0.4, 3.6, 0.2), vec3(3.4, 5.8, 0.8), 0.35));
      trunk = min(trunk, sdCapsule(q, vec3(0.3, 3.9, 0.0), vec3(-2.8, 6.2, -0.9), 0.32));
      trunk = min(trunk, sdCapsule(q, vec3(0.4, 4.2, 0.2), vec3(0.6, 7.0, 2.2), 0.28));
      vec2 r = vec2(trunk, M_WOOD);
      float c = sdEllipsoid(q - vec3(0.4, 7.4, 0.3), vec3(4.6, 2.4, 4.4));
      c = min(c, sdEllipsoid(q - vec3(3.6, 6.4, 1.0), vec3(2.6, 1.6, 2.4)));
      c = min(c, sdEllipsoid(q - vec3(-3.0, 6.6, -1.0), vec3(2.8, 1.7, 2.6)));
      c += (fbm3(q.xz * 0.9 + q.y * 0.7) - 0.5) * 0.9;
      r = opU(r, vec2(c * 0.7, M_LOCUST));
      // 樹身繫著的朱紅祈福布條
      float rib = max(abs(length(b.xz - vec2(0.15, 0.05)) - 0.82) - 0.06, abs(q.y - 2.1) - 0.16);
      r = opU(r, vec2(rib, M_BANNER));
      r.x *= s;
      res = opU(res, r);
    }
  }
  return res;
}

// ── 懸浮山峰 ──
vec2 floaterSDF(vec3 p) {
  float d = 1e5;
  for (int i = 0; i < ${MAX_FLOATERS}; i++) {
    vec4 F = uFloaters[i];
    if (F.w <= 0.0) continue;
    vec3 q = p - F.xyz;
    q.y -= sin(uTime * 0.3 + F.x * 0.1) * 1.5;
    float r = F.w;
    if (dot(q, q) > 9.0 * r * r) {
      d = min(d, length(q) - 2.5 * r);
      continue;
    }
    // 上平下尖的倒錐，加噪點皺褶
    float top = sdEllipsoid(q, vec3(r, r * 0.35, r));
    float t = clamp(-q.y / (r * 2.2), 0.0, 1.0);
    float cone = length(q.xz) - r * (1.0 - t) * 0.95;
    cone = max(cone, q.y);
    cone = max(cone, -q.y - r * 2.2);
    float f = smin(top, cone * 0.8, r * 0.3);
    f += (fbm3(q.xz * 0.15 + q.y * 0.2) - 0.5) * r * 0.25;
    d = min(d, f);
  }
  return vec2(d, M_FLOATER);
}

// ── 劍氣長城：沿正弦曲線綿延的古牆，城門、垛口與牆基 ──
float swordWallZ(float x) { return SW_BASE + SW_AMP * sin(x * SW_FREQ) + SW_AMP2 * sin(x * SW_FREQ2 + 1.3); }
float swordWallSlope(float x) { return SW_AMP * SW_FREQ * cos(x * SW_FREQ) + SW_AMP2 * SW_FREQ2 * cos(x * SW_FREQ2 + 1.3); }
// 垂直於牆面的帶號距離（正值 = 南側城內）
float swordWallPerp(vec3 p) {
  float k = swordWallSlope(p.x);
  return (p.z - swordWallZ(p.x)) * inversesqrt(1.0 + k * k);
}
vec2 swordWallSDF(vec3 p) {
  float d = swordWallPerp(p);
  if (abs(d) > 24.0) return vec2(abs(d) - 18.0, M_SWALL);
  // 牆身：下寬上窄的收分
  float batter = (SW_TOP - p.y) * 0.06;
  float body = max(abs(d) - SW_HALF - max(batter, 0.0), p.y - SW_TOP);
  body = max(body, SW_TOP - 40.0 - p.y);
  // 外側（北面）垛口與內側女牆
  float cell = mod(p.x, 2.6) - 1.3;
  float merlon = sdBox(vec3(cell, p.y - SW_TOP - 0.75, d + SW_HALF - 0.35), vec3(0.72, 0.75, 0.35));
  float parapet = sdBox(vec3(0.0, p.y - SW_TOP - 0.35, d - SW_HALF + 0.25), vec3(1e3, 0.35, 0.25));
  body = min(body, min(merlon, parapet));
  // 城門：拱形門洞
  float gx = mod(p.x, SW_GATE_EVERY) - SW_GATE_EVERY * 0.5;
  float gy = p.y - SW_PLATEAU - 3.0;
  float opening = gy < 0.0 ? abs(gx) - SW_GATE_HALF : length(vec2(gx, gy)) - SW_GATE_HALF;
  opening = max(opening, SW_PLATEAU - 12.0 - p.y);
  body = max(body, -opening);
  return vec2(body * 0.85, M_SWALL);
}

// 城牆劍意符文：牆面上一格格以朱砂寫就的劍字（程序筆畫）
float wallRune(vec2 uv) {
  vec2 cell = floor(uv);
  vec2 f = fract(uv) - 0.5;
  float h = hash12(cell * 1.37 + 5.1);
  if (h > 0.42) return 0.0;
  float d = 1e5;
  // 每格 4 筆：一豎、一橫、兩撇捺，端點由雜湊決定
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    vec2 a = (hash22(cell + fk * 7.3) - 0.5) * 0.7;
    vec2 b = (hash22(cell + fk * 3.1 + 11.0) - 0.5) * 0.7;
    if (k == 0) { a = vec2(a.x * 0.3, 0.34); b = vec2(a.x, -0.34); }
    if (k == 1) { a = vec2(-0.3, a.y * 0.5); b = vec2(0.3, a.y * 0.5); }
    vec2 pa = f - a;
    vec2 ba = b - a;
    float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    d = min(d, length(pa - ba * t));
  }
  return smoothstep(0.07, 0.035, d);
}

vec2 sceneObjects(vec3 p, bool nearGround) {
  vec2 r = landmarkSDF(p);
  if (uRealm == 0) r = opU(r, floaterSDF(p));
  if (uRealm == 0) r = opU(r, swordWallSDF(p));
  if (nearGround) r = opU(r, propsAt(p));
  // 剖面：相機到玩家的視線膠囊內、玩家頭頂以上的景物一律挖空（屋頂、樹冠、浮峰不擋視線）
  float cut = max(sdCapsule(p, uFocus + vec3(0.0, 2.5, 0.0), uEye, 4.5), uFocus.y + 2.5 - p.y);
  r.x = max(r.x, -cut);
  return r;
}

vec3 objNormal(vec3 p, bool nearGround) {
  int zero = min(int(uTime * 0.0), 0);
  vec3 n = vec3(0.0);
  for (int i = zero; i < 4; i++) {
    vec3 e = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    n += e * sceneObjects(p + e * 0.015, nearGround).x;
  }
  return normalize(n);
}

vec3 terrainNormal(vec2 xz) {
  float e = uHmCell * 0.5;
  float hx = terrainH(xz + vec2(e, 0.0)) - terrainH(xz - vec2(e, 0.0));
  float hz = terrainH(xz + vec2(0.0, e)) - terrainH(xz - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e, -hz));
  // 岩石皺褶細節（只影響法線，供皴法使用）
  float slope = 1.0 - n.y;
  vec2 d = vec2(fbm3(xz * 0.35) - 0.5, fbm3(xz.yx * 0.35 + 7.0) - 0.5);
  n = normalize(n + vec3(d.x, 0.0, d.y) * slope * 0.8);
  return n;
}

float terrainAO(vec2 xz, float h) {
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.5708 + 0.4;
    vec2 o = vec2(cos(a), sin(a)) * 4.0;
    s += max(0.0, terrainH(xz + o) - h);
  }
  return clamp(1.0 - s * 0.06, 0.25, 1.0);
}

void main() {
  vec4 ndc = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec4 wp = uInvViewProj * ndc;
  vec3 rd = normalize(wp.xyz / wp.w - uEye);
  vec3 ro = uEye;

  // 高度場範圍
  vec2 bmin = uHmOrigin + uHmCell;
  vec2 bmax = uHmOrigin + vec2(float(uHmSize - 2)) * uHmCell;
  vec2 rdxz = rd.xz;
  rdxz = mix(rdxz, vec2(1e-5), vec2(lessThan(abs(rdxz), vec2(1e-5))));
  vec2 inv = 1.0 / rdxz;
  vec2 t0 = (bmin - ro.xz) * inv;
  vec2 t1 = (bmax - ro.xz) * inv;
  float tExit = min(max(t0.x, t1.x), max(t0.y, t1.y));
  float tMax = min(uFar, tExit);

  float waterT = rd.y < 0.0 && uRealm == 0 ? (uWater - ro.y) / rd.y : 1e9;
  if (waterT < 0.0) waterT = 1e9;

  float t = 0.05;
  float mat = M_SKY;
  bool hit = false;
  bool hitTerrain = false;
  float kStep = uRealm == 1 ? 0.35 : 0.55;
  int zero = min(int(uTime * 0.0), 0);
  for (int i = zero; i < 160; i++) {
    vec3 p = ro + rd * t;
    float h = terrainH(p.xz);
    float dT = (p.y - h) * kStep;
    bool near = p.y < h + 10.0;
    vec2 o = sceneObjects(p, near);
    float d = min(dT, o.x);
    float eps = 0.002 * t + 0.01;
    if (d < eps) {
      hit = true;
      if (dT <= o.x) { hitTerrain = true; mat = M_TERRAIN; }
      else { mat = o.y; }
      break;
    }
    t += max(d, 0.01 + t * 0.004);
    if (t > tMax || t > waterT) break;
  }

  if (waterT < t && waterT < tMax) {
    t = waterT;
    hit = true;
    hitTerrain = false;
    mat = M_WATER;
  }

  if (!hit) {
    oAlbedo = vec4(1.0, 1.0, 1.0, 1.0);
    oNormalDepth = vec4(0.0, 1.0, 0.0, uFar * 4.0);
    oMaterial = vec4(1.0, 0.0, 0.0, 0.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n;
  float ao = 1.0;
  float slope = 0.0;
  vec3 albedo = vec3(0.9);
  float emissive = 0.0;
  ivec2 cell = clamp(ivec2(floor((p.xz - uHmOrigin) / uHmCell)), ivec2(0), ivec2(uHmSize - 2));
  vec4 info = texelFetch(uInfo, cell, 0);
  int biome = int(info.r * 255.0 + 0.5);
  int tile = int(info.g * 255.0 + 0.5);
  // 地貌淡彩：以噪點扭曲的雙線性混色，讓邊界像水墨暈開而非格狀
  vec2 wg = (p.xz - uHmOrigin) / uHmCell - 0.5 + (vec2(fbm3(p.xz * 0.06), fbm3(p.zx * 0.06 + 7.3)) - 0.5) * 6.0;
  ivec2 w0 = clamp(ivec2(floor(wg)), ivec2(0), ivec2(uHmSize - 3));
  vec2 wf = smoothstep(0.0, 1.0, clamp(wg - vec2(w0), 0.0, 1.0));
  vec3 wa = uBiomeWash[clamp(int(texelFetch(uInfo, w0, 0).r * 255.0 + 0.5), 0, BIOME_MAX)];
  vec3 wb = uBiomeWash[clamp(int(texelFetch(uInfo, w0 + ivec2(1, 0), 0).r * 255.0 + 0.5), 0, BIOME_MAX)];
  vec3 wc = uBiomeWash[clamp(int(texelFetch(uInfo, w0 + ivec2(0, 1), 0).r * 255.0 + 0.5), 0, BIOME_MAX)];
  vec3 wd = uBiomeWash[clamp(int(texelFetch(uInfo, w0 + ivec2(1, 1), 0).r * 255.0 + 0.5), 0, BIOME_MAX)];
  vec3 wash = mix(mix(wa, wb, wf.x), mix(wc, wd, wf.x), wf.y);

  if (mat == M_WATER) {
    float bedH = terrainH(p.xz);
    float wDepth = max(uWater - bedH, 0.0);
    float rip = fbm3(p.xz * 0.35 + vec2(uTime * 0.18, uTime * 0.12));
    n = normalize(vec3((rip - 0.5) * 0.18, 1.0, (fbm3(p.zx * 0.35 - uTime * 0.15) - 0.5) * 0.18));
    vec3 shallowCol = vec3(0.54, 0.75, 0.74);
    vec3 deepCol = vec3(0.28, 0.52, 0.62);
    albedo = mix(shallowCol, deepCol, smoothstep(0.15, 2.8, wDepth));
    albedo = mix(albedo, vec3(0.62, 0.8, 0.82), rip * 0.22);
    // 岸邊細白水沫
    float wob = vnoise(p.xz * 1.4 + uTime * 0.25);
    float foam = (1.0 - smoothstep(0.05, 0.22 + 0.12 * wob, wDepth));
    float ring = smoothstep(0.75, 0.92, sin(wDepth * 10.0 - uTime * 1.6 + wob * 3.5)) * (1.0 - smoothstep(0.25, 1.1, wDepth)) * 0.5;
    albedo = mix(albedo, vec3(0.95, 0.94, 0.9), clamp(foam + ring, 0.0, 1.0));
    slope = 0.0;
  } else if (hitTerrain) {
    n = terrainNormal(p.xz);
    slope = 1.0 - n.y;
    ao = terrainAO(p.xz, p.y);
    if (uRealm == 1) {
      // 墜魔谷／虛天殿：上古魔氣浸染的深紫石壁，地磚縫中透出紫芒
      bool wall = tile == 4;
      mat = wall ? M_WALL : M_FLOOR;
      if (wall || slope > 0.3) {
        float strata = fbm3(vec2(p.x + p.z, p.y * 3.0) * 0.4);
        albedo = mix(vec3(0.4, 0.36, 0.46), vec3(0.3, 0.27, 0.36), strata);
      } else {
        vec2 tl = fract(p.xz * 0.5);
        float seam = step(0.94, max(tl.x, tl.y));
        albedo = mix(vec3(0.78, 0.74, 0.76), vec3(0.42, 0.36, 0.5), seam);
        float vein = smoothstep(0.03, 0.0, abs(fbm3(p.xz * 0.35) - 0.5));
        albedo = mix(albedo, vec3(0.56, 0.36, 0.72), vein * 0.6);
        emissive = vein * 0.35;
      }
    } else {
      float h = p.y;
      // 溫潤青綠草地與土坡基調（避免大片空洞米白）
      float patchN = fbm3(p.xz * 0.08 + 1.9);
      float microN = vnoise(p.xz * 0.85 + 5.2);
      vec3 meadow = mix(vec3(0.74, 0.81, 0.68), vec3(0.62, 0.74, 0.58), patchN);
      albedo = mix(wash, meadow, 0.42);
      albedo = mix(albedo, albedo * vec3(0.93, 0.96, 0.89), microN * 0.35);
      // 陡坡露出青灰山岩，低窪水畔偏苔綠，高處覆雪
      albedo = mix(albedo, vec3(0.54, 0.52, 0.48), smoothstep(0.28, 0.65, slope));
      albedo = mix(albedo, STONE_GREEN_W, smoothstep(uWater + 2.8, uWater + 0.3, h) * 0.55);
      float snow = smoothstep(62.0, 80.0, h + fbm3(p.xz * 0.05) * 10.0) * (1.0 - smoothstep(0.5, 0.8, slope));
      albedo = mix(albedo, vec3(0.98, 0.97, 0.95), snow);
      // 血色禁地：赤紅丹霞的水平層理
      float danxia = biome == 2 ? 1.0 : 0.0;
      if (danxia > 0.5) {
        float band = sin(h * 1.4 + fbm3(p.xz * 0.04) * 6.0) * 0.5 + 0.5;
        vec3 rock = mix(vec3(0.78, 0.33, 0.24), vec3(0.9, 0.56, 0.42), band);
        albedo = mix(albedo, rock, smoothstep(0.12, 0.5, slope) * 0.9);
        albedo = mix(albedo, vec3(0.84, 0.46, 0.36), 0.25);
      }
      // 平滑道路遮罩（雙線性取樣＋微擾動，徹底消除方塊鋸齒階梯）
      vec2 rg = (p.xz - uHmOrigin) / uHmCell - 0.5 + (vec2(vnoise(p.xz * 0.45), vnoise(p.zx * 0.45 + 11.3)) - 0.5) * 0.32;
      ivec2 r0 = clamp(ivec2(floor(rg)), ivec2(0), ivec2(uHmSize - 3));
      vec2 rf = clamp(rg - vec2(r0), 0.0, 1.0);
      float ra = abs(texelFetch(uInfo, r0, 0).g * 255.0 - 2.0) < 0.5 ? 1.0 : 0.0;
      float rb = abs(texelFetch(uInfo, r0 + ivec2(1, 0), 0).g * 255.0 - 2.0) < 0.5 ? 1.0 : 0.0;
      float rc = abs(texelFetch(uInfo, r0 + ivec2(0, 1), 0).g * 255.0 - 2.0) < 0.5 ? 1.0 : 0.0;
      float rd2 = abs(texelFetch(uInfo, r0 + ivec2(1, 1), 0).g * 255.0 - 2.0) < 0.5 ? 1.0 : 0.0;
      float roadRaw = mix(mix(ra, rb, rf.x), mix(rc, rd2, rf.x), rf.y);
      float roadMask = smoothstep(0.36, 0.58, roadRaw);
      float roadCurb = smoothstep(0.28, 0.4, roadRaw) * (1.0 - smoothstep(0.46, 0.62, roadRaw));
      if (roadMask > 0.01 || roadCurb > 0.01) {
        if (biome == 4) {
          // 驪珠洞天青石板老街：錯縫石板、深墨縫線與緣石
          vec2 sp = p.xz * vec2(0.55, 0.8);
          sp.x += step(1.0, mod(floor(sp.y), 2.0)) * 0.5;
          vec2 sf = fract(sp);
          float seam = smoothstep(0.065, 0.01, min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)));
          float tone = (hash12(floor(sp)) - 0.5) * 0.12;
          vec3 slab = mix(vec3(0.68, 0.71, 0.72) + tone, vec3(0.32, 0.35, 0.38), seam);
          albedo = mix(albedo, slab, roadMask);
          albedo = mix(albedo, vec3(0.46, 0.49, 0.48), roadCurb * 0.6);
        } else {
          vec3 dirt = mix(vec3(0.82, 0.74, 0.6), vec3(0.72, 0.63, 0.49), microN);
          albedo = mix(albedo, dirt, roadMask * 0.82);
        }
      }
      // 青綠山氣淡彩
      float dots = smoothstep(0.52, 0.85, fbm3(p.xz * 0.11 + 3.7)) * (1.0 - slope) * (1.0 - roadMask);
      albedo = mix(albedo, STONE_BLUE_W, dots * 0.14);
    }
  } else {
    bool near = p.y < terrainH(p.xz) + 10.0;
    n = objNormal(p, near);
    ao = 0.88;
    slope = 1.0 - abs(n.y);
    if (mat == M_BAMBOO) {
      albedo = mix(vec3(0.34, 0.58, 0.4), vec3(0.48, 0.7, 0.48), smoothstep(-0.2, 0.7, n.y));
      if (fract(p.y * 0.8) < 0.065) albedo *= 0.45;
    } else if (mat == M_FOLIAGE) {
      // 松針葉簇微擾動與頂部受光漸層
      vec3 j = vec3(vnoise(p.xz * 2.4 + 1.7), vnoise(p.xy * 2.4 + 5.3), vnoise(p.zy * 2.4 + 9.1)) - 0.5;
      n = normalize(n + j * 0.55 + vec3(0.0, 0.15, 0.0));
      albedo = mix(vec3(0.24, 0.44, 0.36), vec3(0.42, 0.63, 0.47), smoothstep(-0.2, 0.75, n.y));
    } else if (mat == M_PEACH) {
      vec3 j = vec3(vnoise(p.xz * 2.6 + 3.1), vnoise(p.xy * 2.6 + 7.2), vnoise(p.zy * 2.6 + 2.4)) - 0.5;
      n = normalize(n + j * 0.45);
      albedo = mix(vec3(0.86, 0.56, 0.62), vec3(0.97, 0.78, 0.8), smoothstep(-0.2, 0.7, n.y));
    } else if (mat == M_WOOD) {
      float grain = vnoise(vec2(p.x * 3.0 + p.z * 3.0, p.y * 1.4));
      albedo = mix(vec3(0.46, 0.32, 0.22), vec3(0.6, 0.44, 0.31), grain);
    } else if (mat == M_ROCK) {
      float cr = vnoise(p.xz * 1.6 + p.y * 1.2);
      albedo = mix(vec3(0.58, 0.56, 0.52), vec3(0.72, 0.7, 0.65), cr);
    } else if (mat == M_ROOF) {
      // 青瓦屋面瓦楞條紋
      float tileRib = smoothstep(0.35, 0.85, sin(atan(n.z, n.x) * 28.0 + (p.x + p.z) * 2.2) * 0.5 + 0.5);
      albedo = mix(vec3(0.28, 0.34, 0.4), vec3(0.42, 0.49, 0.55), tileRib * 0.55);
    }
    else if (mat == M_ICE) albedo = vec3(0.76, 0.9, 0.96);
    else if (mat == M_METAL) albedo = vec3(0.58, 0.62, 0.66);
    else if (mat == M_LANTERN) { albedo = vec3(1.0, 0.86, 0.55); emissive = 1.0; }
    else if (mat == M_FLOATER) {
      albedo = mix(vec3(0.48, 0.54, 0.5), vec3(0.38, 0.58, 0.46), smoothstep(0.55, 0.88, n.y));
    }
    else if (mat == M_GATE) { albedo = vec3(0.6, 0.62, 0.68); emissive = 0.35; }
    else if (mat == M_SWALL) {
      // 蒼茫古牆：青灰牆磚、牆面朱紅劍意符文
      float course = smoothstep(0.04, 0.0, abs(fract(p.y * 1.1) - 0.5) - 0.46);
      float brickTone = hash12(floor(vec2(p.x * 0.7 + floor(p.y * 1.1) * 0.5, p.y * 1.1))) * 0.08;
      albedo = mix(vec3(0.66, 0.65, 0.62) - brickTone, vec3(0.38, 0.38, 0.39), course * 0.55);
      if (abs(n.y) < 0.6) {
        float u = p.x * 0.55;
        float rune = wallRune(vec2(u, (p.y - SW_PLATEAU) * 0.55));
        rune *= step(SW_PLATEAU + 2.5, p.y) * step(p.y, SW_TOP - 1.0);
        albedo = mix(albedo, vec3(0.784, 0.235, 0.137), rune);
        emissive = rune * 0.55;
      }
    }
    else if (mat == M_RIFT) { albedo = vec3(0.32, 0.16, 0.42); emissive = 0.8; }
    else if (mat == M_BANNER) albedo = vec3(0.8, 0.25, 0.15);
    else if (mat == M_LOCUST) {
      vec3 j = vec3(vnoise(p.xz * 2.0 + 1.1), vnoise(p.xy * 2.0 + 4.2), vnoise(p.zy * 2.0 + 8.3)) - 0.5;
      n = normalize(n + j * 0.5);
      albedo = mix(vec3(0.3, 0.46, 0.34), vec3(0.5, 0.64, 0.44), smoothstep(-0.2, 0.8, n.y));
    }
  }

  vec3 L = normalize(uSunDir);
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float hemi = 0.5 + 0.5 * n.y;
  float sh = 1.0;
  // 地標投射軟陰影（單次取樣避免 HLSL/FXC 展開過慢）與角色腳底接觸投影
  if (hitTerrain && t < 90.0) {
    float ld1 = landmarkSDF(p + L * 2.2).x;
    float ld2 = landmarkSDF(p + L * 5.0).x;
    sh = min(sh, clamp(ld1 * 0.9, 0.25, 1.0));
    sh = min(sh, clamp(ld2 * 0.45, 0.35, 1.0));
    for (int i = 0; i < ${MAX_CASTERS}; i++) {
      if (i >= uCasterCount) break;
      vec4 c = uCasters[i];
      vec2 cd = p.xz - c.xz - L.xz * 0.18;
      float rr = length(cd) / max(c.w, 0.2);
      float csh = smoothstep(0.32, 1.05, rr);
      float dy = abs(p.y - c.y);
      sh = min(sh, mix(1.0, 0.3 + 0.7 * csh, 1.0 - smoothstep(0.6, 2.4, dy)));
    }
  }
  float lit = clamp((diff * (0.35 + 0.65 * sh) * 0.72 + hemi * 0.34) * ao, 0.0, 1.0);

  oAlbedo = vec4(albedo, lit);
  oNormalDepth = vec4(n, t);
  oMaterial = vec4(ao, mat / 32.0, emissive, slope);
}
`.replace(/STONE_GREEN_W/g, 'vec3(0.33, 0.55, 0.42)').replace(/STONE_BLUE_W/g, 'vec3(0.235, 0.42, 0.55)');
