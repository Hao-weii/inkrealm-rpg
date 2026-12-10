// Pass 3：Entity Pass —— 參考 Brushwild 的 3D 球體邊界光線步進 SDF 實體渲染：
// 修真者（3D 骨架、髮髻冠飾、寬袍交領、五官神韻、流派法器與揮劍動態）、
// 九大妖獸（3D 立體身形、五官與朱紅妖丹弱點）、3D 本命飛劍與清晰水墨劍氣特效。
import { HEADER, NOISE, PAPER } from './common';

export const ENTITY_VS = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aSize;
layout(location = 2) in float aKind;
layout(location = 3) in vec3 aColor;
layout(location = 4) in vec4 aParams;  // 角度/朝向, 動畫相位, 受擊閃爍, 額外(流派/攻擊等)
layout(location = 5) in vec3 aParams2; // 妖丹高度(0–1), 透明度, 模式(0 直立 1 貼地 2 全向看板)
layout(location = 6) in vec4 aAction;  // action, actionT, actionSide, yaw
layout(location = 7) in vec4 aDir;     // 3D 單位方向 xyz, hasDir

uniform mat4 uViewProj;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vQ;
flat out int vKind;
out vec3 vColor;
out vec4 vParams;
out vec3 vParams2;
flat out vec4 vAction;
flat out vec4 vDir;
out vec3 vWorld;
out vec2 vSize;
flat out vec3 vOrigin;

const vec2 CORNERS[6] = vec2[6](
  vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(1.0, 1.0),
  vec2(0.0, 0.0), vec2(1.0, 1.0), vec2(0.0, 1.0)
);

void main() {
  vec2 c = CORNERS[gl_VertexID];
  int kind = int(aKind + 0.5);
  int mode = int(aParams2.z + 0.5);
  vec3 world;
  if (kind <= 9 && mode == 0) {
    // 3D SDF 修真者與妖獸：以包圍球生成相機面向的四邊形
    float s = aSize.y;
    vec3 center = aPos + vec3(0.0, 0.52 * s, 0.0);
    float rad = max(aSize.x, aSize.y) * 0.72 + 0.12;
    vec2 cc = c * 2.0 - 1.0;
    world = center + (uCamRight * cc.x + uCamUp * cc.y) * rad;
    vQ = cc * rad;
  } else if (kind == 10) {
    // 3D SDF 本命飛劍
    float rad = max(aSize.x, aSize.y) * 0.72;
    vec2 cc = c * 2.0 - 1.0;
    world = aPos + (uCamRight * cc.x + uCamUp * cc.y) * rad;
    vQ = cc * rad;
  } else if (mode == 1) {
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
  vKind = kind;
  vColor = aColor;
  vParams = aParams;
  vParams2 = aParams2;
  vAction = aAction;
  vDir = aDir;
  vWorld = world;
  vSize = aSize;
  vOrigin = aPos;
  gl_Position = uViewProj * vec4(world, 1.0);
}
`;

export const ENTITY_FS = /* glsl */ `${HEADER}
in vec2 vQ;
flat in int vKind;
in vec3 vColor;
in vec4 vParams;
in vec3 vParams2;
flat in vec4 vAction;
flat in vec4 vDir;
in vec3 vWorld;
in vec2 vSize;
flat in vec3 vOrigin;

layout(location = 0) out vec4 oPigment; // 預乘：rgb 顏料 × 覆蓋, a 覆蓋
layout(location = 1) out vec4 oInk;     // 預乘：r 墨 × 覆蓋, a 覆蓋

uniform sampler2D uG1;
uniform sampler2D uGlyphs;
uniform vec2 uViewport;
uniform vec3 uEye;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTime;

${NOISE}
${PAPER}

// ── 通用數學與 2D/3D SDF ──
mat2 rot2(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float sdCircle(vec2 p, float r) { return length(p) - r; }
float sdBox2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a; vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float sdEll(vec2 p, vec2 r) {
  float k0 = length(p / r); float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}

// 3D SDF 基本形
float sdCapsule3(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a; vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float sdTaper3(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 pa = p - a; vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - mix(r1, r2, h);
}
float sdBox3(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}
float sdEll3(vec3 p, vec3 r) {
  float k0 = length(p / r); float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-4);
}
float sdFrustum3(vec3 p, float h, float r1, float r2) {
  vec2 q = vec2(length(p.xz), p.y);
  vec2 k1 = vec2(r2, h); vec2 k2 = vec2(r2 - r1, 2.0 * h);
  vec2 ca = vec2(q.x - min(q.x, q.y < 0.0 ? r1 : r2), abs(q.y) - h);
  vec2 cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / max(dot(k2, k2), 1e-5), 0.0, 1.0);
  float s = (cb.x < 0.0 && ca.y < 0.0) ? -1.0 : 1.0;
  return s * sqrt(min(dot(ca, ca), dot(cb, cb)));
}
float sdTorusZ3(vec3 p, float R, float r) {
  vec2 q = vec2(length(p.xy) - R, p.z);
  return length(q) - r;
}

// 紙面斜向細排線陰影
float entHatch(vec2 px, float density) {
  if (density < 0.05) return 0.0;
  float ang = 1.08;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 perp = vec2(-dir.y, dir.x);
  float across = dot(px, perp) / 4.2;
  float row = floor(across + 0.5);
  float fy = abs(across - row);
  float line = 1.0 - smoothstep(0.16, 0.34, fy);
  return line * density;
}

// ── 3D 骨架與修真者模型（參考 Brushwild humanoid.js 3D 結構） ──
struct Pose3 {
  vec3 hip;
  vec3 chest;
  vec3 head;
  vec3 handL;
  vec3 handR;
  vec3 footL;
  vec3 footR;
  vec3 bladeDir;
};

Pose3 buildCultivatorPose(float phase, float style, float act, float at, float side) {
  Pose3 P;
  float s = sin(phase * 2.0);
  float c = cos(phase * 2.0);
  float mv = smoothstep(0.02, 0.25, abs(s) + abs(c) * 0.2) * (phase > 0.01 ? 1.0 : 0.0);
  float idle = sin(uTime * 2.2);
  float bob = abs(c) * 0.024 * mv + 0.008 * idle;
  float floatY = (style > 2.5 && style < 3.5) ? 0.07 + 0.025 * sin(uTime * 2.5) : 0.0;

  P.hip = vec3(0.0, 0.42 + bob + floatY, 0.0);
  P.chest = P.hip + vec3(0.0, 0.21, 0.015);
  P.head = P.chest + vec3(0.0, 0.26, 0.01);

  float stride = 0.14 * mv;
  P.footL = vec3(-0.08, 0.06 + max(c, 0.0) * 0.05 * mv + floatY * 0.7, s * stride);
  P.footR = vec3(0.08, 0.06 + max(-c, 0.0) * 0.05 * mv + floatY * 0.7, -s * stride);

  P.handL = P.chest + vec3(-0.2, -0.14 + 0.015 * idle, 0.08 - s * 0.08 * mv);
  P.handR = P.chest + vec3(0.2, -0.12 + 0.015 * idle, 0.1 + s * 0.08 * mv);
  P.bladeDir = normalize(vec3(0.28, 0.72, 0.52));

  if (style < 0.5) {
    P.handR = P.chest + vec3(0.21, -0.09 + 0.015 * idle, 0.16);
    P.bladeDir = normalize(vec3(0.22, 0.58 + 0.1 * sin(uTime * 2.0), 0.72));
  } else if (style < 1.5) {
    P.handR = P.chest + vec3(0.21, -0.05, 0.14);
    P.handL = P.chest + vec3(-0.19, -0.04, 0.17);
  } else if (style < 2.5) {
    P.handL = P.chest + vec3(-0.12, -0.11, 0.2);
    P.handR = P.chest + vec3(0.12, -0.11, 0.2);
  }

  // ── 依 EntityAction 驅動 3D 骨架動作（揮劍、御劍指訣、掐訣、守勢、身法閃避） ──
  if (act > 0.5 && act < 1.5) {
    // Swing：0–0.35 凌厲揮斬，0.35–1 收勢（連段左右交替）
    float cut = smoothstep(0.0, 0.35, at);
    float rec = smoothstep(0.45, 1.0, at);
    float ang = mix(1.45 * side, -1.25 * side, cut);
    vec3 swingHand = P.chest + vec3(sin(ang) * 0.32, 0.04 + 0.14 * (1.0 - cut), cos(ang) * 0.28);
    vec3 swingDir = normalize(vec3(sin(ang), 0.15 + 0.45 * (1.0 - cut), cos(ang)));
    P.handR = mix(swingHand, P.handR, rec);
    P.bladeDir = normalize(mix(swingDir, P.bladeDir, rec));
    P.chest.z += 0.06 * (1.0 - rec);
    P.head.z += 0.04 * (1.0 - rec);
    P.handL = mix(P.chest + vec3(-0.22 * side, -0.04, -0.12), P.handL, rec);
  } else if (act > 1.5 && act < 2.5) {
    // Thrust（御劍指訣）：前推劍指、身形前傾
    float push = smoothstep(0.0, 0.28, at) * (1.0 - smoothstep(0.55, 1.0, at));
    P.handR = mix(P.handR, P.chest + vec3(0.06, 0.04, 0.34), push);
    P.handL = mix(P.handL, P.chest + vec3(-0.16, 0.02, 0.2), push);
    P.bladeDir = normalize(mix(P.bladeDir, vec3(0.0, 0.18, 0.98), push));
    P.chest.z += 0.05 * push;
  } else if (act > 2.5 && act < 3.5) {
    // Cast（掐訣施法）：雙手合舉蓄勢再推開
    float gather = smoothstep(0.0, 0.4, at) * (1.0 - smoothstep(0.7, 1.0, at));
    P.handL = mix(P.handL, P.chest + vec3(-0.14, 0.16, 0.22), gather);
    P.handR = mix(P.handR, P.chest + vec3(0.14, 0.16, 0.22), gather);
    P.chest.y += 0.03 * gather;
  } else if (act > 3.5 && act < 4.5) {
    // Guard（守勢格擋）：橫劍護胸
    float g = 1.0 - smoothstep(0.75, 1.0, at);
    P.handR = mix(P.handR, P.chest + vec3(-0.08, 0.02, 0.24), g);
    P.bladeDir = normalize(mix(P.bladeDir, vec3(0.85, 0.52, 0.08), g));
    P.chest.z -= 0.04 * g;
  } else if (act > 4.5 && act < 5.5) {
    // Dodge（身法閃避）：前俯疾馳
    float d = 1.0 - smoothstep(0.65, 1.0, at);
    P.chest.z += 0.12 * d;
    P.head.z += 0.1 * d;
    P.handL.z -= 0.18 * d;
    P.handR.z -= 0.18 * d;
  }
  return P;
}

float mapCultivator(vec3 p, Pose3 P, float style, float phase, out float mat) {
  // mat: 1=膚色, 2=墨髮/冠, 3=道袍主色, 4=腰帶滾邊, 5=靴/深衣, 6=鋼刃, 7=木/葫蘆, 8=翠玉/陣旗, 9=仙光/金飾
  mat = 1.0;
  vec3 hp = p - P.head;
  // 3D 頭型（略微立體蛋形，非生硬小球）
  float d = sdEll3(hp, vec3(0.155, 0.165, 0.152));

  // 分層墨髮＋瀏海缺口＋髮髻冠飾
  float hair = sdEll3(hp - vec3(0.0, 0.022, -0.02), vec3(0.172, 0.175, 0.168));
  hair = max(hair, hp.z * 0.85 - hp.y * 0.5 - 0.08 - 0.012 * sin(hp.x * 38.0));
  // 頂部髮髻
  float bun = length(hp - vec3(0.0, 0.19, -0.04)) - 0.058;
  hair = smin(hair, bun, 0.03);
  // 飄逸後髮
  float tailSway = sin(uTime * 2.8 + phase) * 0.025;
  hair = smin(hair, sdTaper3(hp, vec3(0.0, 0.04, -0.14), vec3(tailSway, -0.18, -0.22), 0.065, 0.028), 0.04);
  if (hair < d) { d = hair; mat = 2.0; }

  // 脖頸與交領上身
  float neck = sdCapsule3(p, P.chest + vec3(0.0, 0.08, 0.0), P.head + vec3(0.0, -0.1, 0.0), 0.058);
  if (neck < d) { d = neck; mat = 1.0; }

  float torso = sdTaper3(p, P.hip + vec3(0.0, 0.04, 0.0), P.chest + vec3(0.0, 0.05, 0.0), 0.115, 0.125);
  // 寬袍下裳（帶微褶波動）
  float hemTop = P.hip.y + 0.05;
  float hemBot = (style > 2.5 && style < 3.5) ? P.hip.y - 0.24 : 0.09;
  float hh = (hemTop - hemBot) * 0.5;
  vec3 sp = p - vec3(P.hip.x, hemBot + hh, P.hip.z);
  float pleat = 0.008 * sin(atan(sp.x, sp.z) * 6.0 + phase * 1.5) * smoothstep(hh, -hh, sp.y);
  float skirt = sdFrustum3(sp, hh, 0.185, 0.115) - 0.008 - pleat;
  float robe = smin(torso, skirt, 0.035);
  // 寬大雙袖
  float sleeveL = sdTaper3(p, P.chest + vec3(-0.12, 0.03, 0.0), P.handL, 0.058, 0.064);
  float sleeveR = sdTaper3(p, P.chest + vec3(0.12, 0.03, 0.0), P.handR, 0.058, 0.064);
  robe = smin(robe, min(sleeveL, sleeveR), 0.03);
  if (robe < d) { d = robe; mat = 3.0; }

  // 雙手與雙靴
  float hands = min(length(p - P.handL), length(p - P.handR)) - 0.042;
  if (hands < d) { d = hands; mat = 1.0; }
  float boots = min(
    sdEll3(p - P.footL - vec3(0.0, -0.01, 0.02), vec3(0.048, 0.04, 0.072)),
    sdEll3(p - P.footR - vec3(0.0, -0.01, 0.02), vec3(0.048, 0.04, 0.072))
  );
  if (boots < d) { d = boots; mat = 5.0; }

  // 束腰革帶
  float belt = sdEll3(p - (P.hip + vec3(0.0, 0.05, 0.0)), vec3(0.128, 0.028, 0.122));
  if (belt < d) { d = belt; mat = 4.0; }

  // 流派專屬 3D 法器與冠飾
  float bobProp = sin(uTime * 2.4) * 0.018;
  if (style < 0.5) {
    // 本命劍修：右手 3D 長劍 + 背後 3D 養劍葫 + 環身小飛劍
    vec3 hiltA = P.handR - P.bladeDir * 0.08;
    vec3 hiltB = P.handR + P.bladeDir * 0.05;
    vec3 tip = P.handR + P.bladeDir * 0.52;
    vec3 side = normalize(cross(P.bladeDir, vec3(0.0, 1.0, 0.0)) + vec3(0.001, 0.0, 0.0));
    float hilt = sdCapsule3(p, hiltA, hiltB, 0.018);
    float guard = sdCapsule3(p, hiltB - side * 0.07, hiltB + side * 0.07, 0.018);
    float blade = sdTaper3(p, hiltB, tip, 0.026, 0.006);
    if (hilt < d) { d = hilt; mat = 5.0; }
    if (guard < d) { d = guard; mat = 9.0; }
    if (blade < d) { d = blade; mat = 6.0; }
    // 背後大養劍葫
    vec3 gp = p - (P.chest + vec3(-0.1, -0.04, -0.15));
    float gourd = smin(length(gp) - 0.072, length(gp - vec3(0.03, 0.09, -0.01)) - 0.048, 0.02);
    if (gourd < d) { d = gourd; mat = 7.0; }
    // 懸浮本命飛劍（肩旁微動）
    vec3 fsP = P.chest + vec3(-0.27, 0.18 + bobProp, -0.05);
    float fBlade = sdTaper3(p, fsP - vec3(0.0, 0.14, 0.0), fsP + vec3(0.0, 0.18, 0.0), 0.018, 0.005);
    if (fBlade < d) { d = fBlade; mat = 6.0; }
  } else if (style < 1.5) {
    // 符陣雙修：3D 陣旗 + 左手翠玉掌天瓶 + 道冠
    float crown = sdBox3(hp - vec3(0.0, 0.21, -0.03), vec3(0.032, 0.042, 0.032)) - 0.006;
    if (crown < d) { d = crown; mat = 9.0; }
    float pole = sdCapsule3(p, P.handR - vec3(0.0, 0.34, 0.0), P.handR + vec3(0.02, 0.44, 0.0), 0.014);
    if (pole < d) { d = pole; mat = 7.0; }
    vec3 fp = p - (P.handR + vec3(0.11, 0.34, 0.0));
    fp.z += sin(fp.x * 16.0 - uTime * 4.0) * 0.015;
    float flag = sdBox3(fp, vec3(0.09, 0.075, 0.01)) - 0.005;
    if (flag < d) { d = flag; mat = 9.0; }
    vec3 vp = p - (P.handL + vec3(0.0, 0.07, 0.02));
    float vial = smin(sdEll3(vp, vec3(0.04, 0.052, 0.04)), sdCapsule3(vp, vec3(0.0, 0.04, 0.0), vec3(0.0, 0.085, 0.0), 0.016), 0.012);
    if (vial < d) { d = vial; mat = 8.0; }
  } else if (style < 2.5) {
    // 文聖儒修：黑色儒冠 + 展開書卷 + 懸空巨筆
    float hat = sdBox3(hp - vec3(0.0, 0.19, -0.01), vec3(0.08, 0.055, 0.08)) - 0.012;
    if (hat < d) { d = hat; mat = 5.0; }
    vec3 scP = p - ((P.handL + P.handR) * 0.5 + vec3(0.0, 0.0, 0.05));
    float scroll = sdBox3(scP, vec3(0.15, 0.065, 0.015)) - 0.005;
    if (scroll < d) { d = scroll; mat = 9.0; }
    float rollers = min(
      sdCapsule3(scP, vec3(-0.15, -0.075, 0.0), vec3(-0.15, 0.075, 0.0), 0.015),
      sdCapsule3(scP, vec3(0.15, -0.075, 0.0), vec3(0.15, 0.075, 0.0), 0.015)
    );
    if (rollers < d) { d = rollers; mat = 7.0; }
  } else if (style < 3.5) {
    // 十四境散仙：腦後仙光圓輪 + 玉冠 + 拂塵
    float halo = sdTorusZ3(p - (P.head + vec3(0.0, 0.02, -0.12)), 0.24 + bobProp * 0.4, 0.015);
    if (halo < d) { d = halo; mat = 9.0; }
    float whiskH = sdCapsule3(p, P.handR, P.handR + vec3(0.08, 0.18, 0.08), 0.014);
    if (whiskH < d) { d = whiskH; mat = 7.0; }
    float whisk = sdEll3(p - (P.handR + vec3(0.11, 0.24, 0.1)), vec3(0.04, 0.085, 0.04));
    if (whisk < d) { d = whisk; mat = 9.0; }
  } else {
    // 坊市掌櫃：竹笠＋貨簍
    float hat = sdEll3(hp - vec3(0.0, 0.14, 0.0), vec3(0.22, 0.055, 0.22));
    if (hat < d) { d = hat; mat = 7.0; }
    float pack = sdBox3(p - (P.chest + vec3(0.0, 0.02, -0.18)), vec3(0.12, 0.14, 0.09)) - 0.02;
    if (pack < d) { d = pack; mat = 7.0; }
  }
  return d;
}

// ── 九大妖獸 3D SDF 模型（立體有五官、肢體動態、朱紅妖丹弱點） ──
float mapMonster(int kind, vec3 p, float phase, float coreH, out float mat) {
  // mat: 0=主體, 1=腹/淡部, 2=深墨(蹄/角/鬚), 3=配件/金飾, 10=朱紅妖丹
  float w = sin(phase * 2.4);
  float c = cos(phase * 2.4);
  float bob = abs(c) * 0.035;
  float d = 1e4;
  mat = 0.0;

  if (kind == 1 || kind == 8) {
    // 妖狼 / 靈鹿：四足立體身軀、吻部、尖耳／鹿角、擺尾
    vec3 bp = p - vec3(0.0, 0.36 + bob, 0.0);
    d = sdEll3(bp, vec3(0.19, 0.17, 0.32));
    vec3 hp = p - vec3(0.0, 0.56 + bob, 0.26);
    float head = smin(sdEll3(hp, vec3(0.14, 0.13, 0.15)), sdEll3(hp - vec3(0.0, -0.03, 0.12), vec3(0.075, 0.06, 0.1)), 0.04);
    d = smin(d, head, 0.05);
    // 雙耳
    vec3 ep = vec3(abs(hp.x), hp.y, hp.z);
    float ears = sdTaper3(ep, vec3(0.08, 0.09, -0.02), vec3(0.12, 0.2, -0.04), 0.042, 0.012);
    if (ears < d) { d = ears; mat = 2.0; }
    // 四足（以左右對稱簡化，避免內層迴圈被 HLSL/FXC 展開拖慢編譯）
    vec3 lp = vec3(abs(p.x), p.y, p.z);
    float legF = sdTaper3(lp, vec3(0.12, 0.3 + bob, 0.18), vec3(0.12, 0.04, 0.18 + w * 0.08), 0.048, 0.032);
    float legB = sdTaper3(lp, vec3(0.12, 0.3 + bob, -0.18), vec3(0.12, 0.04, -0.18 - w * 0.08), 0.048, 0.032);
    float legs = min(legF, legB);
    if (legs < d) { d = legs; mat = 2.0; }
    float tail = sdTaper3(p, vec3(0.0, 0.4 + bob, -0.28), vec3(w * 0.08, 0.54 + bob, -0.46), 0.055, 0.02);
    if (tail < d) { d = tail; mat = 1.0; }
    if (kind == 8) {
      float ant = sdCapsule3(ep, vec3(0.05, 0.12, 0.0), vec3(0.14, 0.28, -0.04), 0.016);
      ant = min(ant, sdCapsule3(ep, vec3(0.1, 0.2, -0.02), vec3(0.19, 0.25, 0.04), 0.012));
      if (ant < d) { d = ant; mat = 3.0; }
    }
  } else if (kind == 2) {
    // 巨猿（徹底替換原本的平面紅圓）：魁梧 3D 胸背、粗壯擺臂、寬吻巨頭
    vec3 chest = vec3(0.0, 0.46 + bob, 0.02);
    d = smin(sdEll3(p - chest, vec3(0.25, 0.23, 0.21)), sdEll3(p - vec3(0.0, 0.28 + bob, -0.02), vec3(0.2, 0.16, 0.18)), 0.06);
    vec3 hp = p - vec3(0.0, 0.72 + bob, 0.08);
    float head = smin(sdEll3(hp, vec3(0.155, 0.145, 0.15)), sdEll3(hp - vec3(0.0, -0.04, 0.1), vec3(0.095, 0.075, 0.085)), 0.04);
    d = smin(d, head, 0.04);
    // 粗壯雙臂與拳頭
    vec3 fL = vec3(-0.31, 0.12 + max(w, 0.0) * 0.06, 0.06 + w * 0.12);
    vec3 fR = vec3(0.31, 0.12 + max(-w, 0.0) * 0.06, 0.06 - w * 0.12);
    float arms = min(
      sdTaper3(p, chest + vec3(-0.22, 0.08, 0.0), fL, 0.085, 0.068),
      sdTaper3(p, chest + vec3(0.22, 0.08, 0.0), fR, 0.085, 0.068)
    );
    d = smin(d, arms, 0.04);
    float fists = min(length(p - fL), length(p - fR)) - 0.082;
    if (fists < d) { d = fists; mat = 2.0; }
    float legs = min(
      sdTaper3(p, vec3(-0.12, 0.22 + bob, -0.02), vec3(-0.14, 0.05, -w * 0.08), 0.072, 0.055),
      sdTaper3(p, vec3(0.12, 0.22 + bob, -0.02), vec3(0.14, 0.05, w * 0.08), 0.072, 0.055)
    );
    if (legs < d) { d = legs; mat = 2.0; }
  } else if (kind == 3) {
    // 飛禽：流線 3D 鳥身、振翅雙翼、尖喙
    float flap = sin(phase * 4.5 + uTime * 5.0);
    vec3 bp = p - vec3(0.0, 0.52 + flap * 0.04, 0.0);
    d = sdEll3(bp, vec3(0.14, 0.12, 0.22));
    vec3 hp = bp - vec3(0.0, 0.14, 0.18);
    d = smin(d, length(hp) - 0.095, 0.04);
    float beak = sdTaper3(hp, vec3(0.0, -0.01, 0.08), vec3(0.0, -0.03, 0.2), 0.036, 0.008);
    if (beak < d) { d = beak; mat = 3.0; }
    vec3 wp = vec3(abs(bp.x) - 0.1, bp.y - 0.02, bp.z);
    wp.xy = rot2(flap * 0.55) * wp.xy;
    float wings = sdEll3(wp - vec3(0.19, 0.0, -0.02), vec3(0.24, 0.035, 0.12));
    if (wings < d) { d = wings; mat = 1.0; }
  } else if (kind == 4) {
    // 蛇蛟：3D 蜿蜒龍蛇身與犄角龍首（展開為四段平滑球體以加速編譯）
    float s0 = sin(phase * 2.2) * 0.14;
    float s1 = sin(1.8 + phase * 2.2) * 0.16;
    float s2 = sin(3.6 + phase * 2.2) * 0.15;
    float s3 = sin(5.4 + phase * 2.2) * 0.12;
    d = sdTaper3(p, vec3(s0, 0.14, -0.26), vec3(s1, 0.28, -0.08), 0.11, 0.105);
    d = smin(d, sdTaper3(p, vec3(s1, 0.28, -0.08), vec3(s2, 0.44, 0.1), 0.105, 0.095), 0.04);
    d = smin(d, sdTaper3(p, vec3(s2, 0.44, 0.1), vec3(s3, 0.58, 0.26), 0.095, 0.115), 0.04);
    vec3 hp = p - vec3(s3, 0.58, 0.26);
    float horns = sdTaper3(vec3(abs(hp.x), hp.y, hp.z), vec3(0.06, 0.08, -0.02), vec3(0.13, 0.2, -0.1), 0.022, 0.008);
    if (horns < d) { d = horns; mat = 3.0; }
  } else if (kind == 5) {
    // 怨靈：漂浮幽靈水滴＋擺動雙翼＋頂部魂環（參考 Brushwild 精靈）
    float hover = 0.05 * sin(uTime * 3.0 + phase);
    vec3 bp = p - vec3(0.0, 0.52 + hover, 0.0);
    d = smin(length(bp) - 0.2, sdTaper3(bp, vec3(0.0, -0.1, 0.0), vec3(sin(uTime * 4.0) * 0.06, -0.34, -0.04), 0.12, 0.025), 0.06);
    vec3 wp = vec3(abs(bp.x), bp.y, bp.z);
    float fins = sdEll3(wp - vec3(0.24, 0.0, -0.02), vec3(0.1, 0.04, 0.05));
    if (fins < d) { d = fins; mat = 1.0; }
    float halo = sdTorusZ3((bp - vec3(0.0, 0.26, 0.0)).xzy, 0.11, 0.022);
    if (halo < d) { d = halo; mat = 3.0; }
  } else if (kind == 6) {
    // 傀儡：厚重 3D 岩甲巨身＋金色石拳（參考 Brushwild 石魔像）
    vec3 bp = p - vec3(0.0, 0.44 + bob * 0.6, 0.0);
    d = sdBox3(bp, vec3(0.2, 0.2, 0.16)) - 0.06;
    float head = sdEll3(p - vec3(0.0, 0.72 + bob * 0.6, 0.02), vec3(0.14, 0.13, 0.13));
    d = smin(d, head, 0.03);
    vec3 fL = vec3(-0.3, 0.26 + w * 0.04, 0.08);
    vec3 fR = vec3(0.3, 0.26 - w * 0.04, 0.08);
    float gaunt = min(sdBox3(p - fL, vec3(0.09, 0.11, 0.1)) - 0.03, sdBox3(p - fR, vec3(0.09, 0.11, 0.1)) - 0.03);
    if (gaunt < d) { d = gaunt; mat = 3.0; }
    float feet = min(sdBox3(p - vec3(-0.11, 0.1, 0.0), vec3(0.075, 0.09, 0.09)) - 0.02, sdBox3(p - vec3(0.11, 0.1, 0.0), vec3(0.075, 0.09, 0.09)) - 0.02);
    if (feet < d) { d = feet; mat = 2.0; }
  } else if (kind == 7) {
    // 妖蟾：飽滿 3D 蟾身＋雙突眼＋厚腳
    vec3 bp = p - vec3(0.0, 0.26 + bob * 0.8, 0.0);
    d = sdEll3(bp, vec3(0.28, 0.19, 0.26));
    vec3 ep = vec3(abs(bp.x), bp.y, bp.z);
    float eyes = length(ep - vec3(0.12, 0.18, 0.12)) - 0.072;
    d = smin(d, eyes, 0.025);
    float legs = sdEll3(ep - vec3(0.22, -0.12, -0.05), vec3(0.09, 0.07, 0.12));
    if (legs < d) { d = legs; mat = 1.0; }
  } else {
    // 劍靈（kind == 9）：3D 懸浮巨劍＋環繞劍氣環
    vec3 q = p - vec3(0.0, 0.52 + 0.04 * sin(uTime * 2.5), 0.0);
    q.xy = rot2(sin(phase) * 0.12) * q.xy;
    float blade = sdBox3(q - vec3(0.0, 0.06, 0.0), vec3(0.055, 0.34, 0.016)) - 0.005;
    float guard = sdBox3(q - vec3(0.0, -0.26, 0.0), vec3(0.17, 0.025, 0.03)) - 0.005;
    float hilt = sdCapsule3(q, vec3(0.0, -0.28, 0.0), vec3(0.0, -0.42, 0.0), 0.022);
    d = blade;
    mat = 1.0;
    if (guard < d) { d = guard; mat = 3.0; }
    if (hilt < d) { d = hilt; mat = 2.0; }
    float aura = sdTorusZ3(q, 0.34, 0.014);
    if (aura < d) { d = aura; mat = 3.0; }
  }

  // 朱紅妖丹弱點（鑲嵌於妖獸胸口正前方，3D 圓珠略微凸出，醒目好辨識）
  float coreY = clamp(coreH, 0.25, 0.72) + bob * 0.6;
  float coreZ = (kind == 1 || kind == 8) ? 0.29 : (kind == 7 ? 0.24 : 0.18);
  float coreR = 0.068 + 0.006 * sin(uTime * 4.5);
  float core = length(p - vec3(0.0, coreY, coreZ)) - coreR;
  if (core < d) { d = core; mat = 10.0; }
  return d;
}

// ── 3D 本命飛劍模型（取代扁平紙片矩形！） ──
float mapFlyingSword(vec3 p, out float mat) {
  // 劍尖朝 +X，劍柄朝 -X
  mat = 0.0;
  // 雙刃立體菱形劍身
  vec3 b = p - vec3(0.08, 0.0, 0.0);
  float taper = clamp(1.0 - (b.x - 0.22) / 0.24, 0.05, 1.0);
  float blade = sdBox3(b, vec3(0.36, 0.036 * taper, 0.014 * taper)) - 0.006;
  // 劍格護手
  float guard = sdBox3(p - vec3(-0.28, 0.0, 0.0), vec3(0.022, 0.11, 0.028)) - 0.006;
  // 劍柄與首
  float hilt = sdCapsule3(p, vec3(-0.3, 0.0, 0.0), vec3(-0.46, 0.0, 0.0), 0.022);
  // 朱紅劍穗微擺
  float tasSway = sin(uTime * 12.0 + p.x * 14.0) * 0.025;
  float tassel = sdTaper3(p, vec3(-0.47, 0.0, 0.0), vec3(-0.62, tasSway, 0.0), 0.022, 0.006);
  float d = blade;
  if (guard < d) { d = guard; mat = 1.0; }
  if (hilt < d) { d = hilt; mat = 2.0; }
  if (tassel < d) { d = tassel; mat = 3.0; }
  return d;
}

// ── 2D 彈道與特效（符、針、火球、冰錐、掌風等） ──
struct Shape { float d; int part; };
Shape U(Shape a, float d, int part) { if (d < a.d) { a.d = d; a.part = part; } return a; }

Shape projectile2D(int kind, vec2 p, float life) {
  Shape s = Shape(1e5, 0);
  if (kind == 11) { // 黃符
    vec2 q = rot2(life * 9.0) * p;
    s = U(s, sdBox2(q, vec2(0.12, 0.22)), 3);
    s = U(s, sdSeg(q, vec2(0.0, 0.15), vec2(0.0, -0.15), 0.014), 1);
    s = U(s, sdSeg(q, vec2(-0.07, 0.05), vec2(0.07, 0.05), 0.014), 1);
  } else if (kind == 12) { // 飛針
    s = U(s, sdSeg(p, vec2(-0.32, 0.0), vec2(0.32, 0.0), 0.014), 2);
    s = U(s, sdEll(p - vec2(-0.42, 0.0), vec2(0.24, 0.02)), 4);
  } else if (kind == 13) { // 離火球
    float d = sdCircle(p, 0.28) + (vnoise(p * 10.0 + uTime * 6.0) - 0.5) * 0.1;
    s = U(s, d, 4);
    s = U(s, sdCircle(p, 0.13), 1);
  } else if (kind == 14) { // 冰錐
    vec2 a = abs(p);
    s = U(s, (a.x * 0.35 + a.y - 0.12), 3);
  } else if (kind == 15) { // 幽冥球
    float d = sdCircle(p, 0.26) + (vnoise(p * 8.0 - uTime * 4.0) - 0.5) * 0.12;
    s = U(s, d, 2);
    s = U(s, sdEll(p - vec2(-0.38, 0.0), vec2(0.28, 0.09)), 0);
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
  float style = vParams.w;

  // 防止 ANGLE/FXC 強制展開 26 次光線步進與 4 次法線求值（將 D3D11 編譯從 44 秒降至 2 秒內）
  int zero = min(int(uTime * 0.0), 0);

  // ── 分支 A：3D SDF 修真者與九大妖獸（kind 0..9, mode 0） ──
  if (kind <= 9 && mode == 0) {
    float S = max(vSize.y, 0.5);
    // 建立 3D 朝向：有世界 yaw 時朝實際移動／出招方向轉動（偏微面向相機保留正臉辨識），否則用 3/4 轉角
    vec3 toCam = uEye - vOrigin;
    vec3 bZ = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(0.0, 0.0, 1e-4));
    vec3 bX = normalize(cross(vec3(0.0, 1.0, 0.0), bZ));
    vec3 rdW = normalize(vWorld - uEye);
    vec3 roW = uEye - vOrigin;
    vec3 lo = vec3(dot(roW, bX), roW.y, dot(roW, bZ)) / S;
    vec3 ld = normalize(vec3(dot(rdW, bX), rdW.y, dot(rdW, bZ)));

    float yaw = vParams.x >= 0.0 ? -0.44 : 0.44;
    if (vAction.w < 500.0) {
      vec3 fwdW = vec3(cos(vAction.w), 0.0, sin(vAction.w));
      float fx = dot(fwdW, bX);
      float fz = dot(fwdW, bZ);
      yaw = -atan(fx, fz);
    }
    mat2 R = rot2(yaw);
    lo.xz = R * lo.xz;
    ld.xz = R * ld.xz;

    // 妖獸蓄勢（Windup）後縮與撲擊（Lunge）前衝
    float mShiftZ = 0.0;
    if (kind >= 1 && kind <= 9) {
      if (vAction.x > 5.5 && vAction.x < 6.5) mShiftZ = -0.12 * vAction.y;
      else if (vAction.x > 6.5) mShiftZ = 0.2 * sin(clamp(vAction.y, 0.0, 1.0) * 3.14159);
    }
    lo.z -= mShiftZ;

    // 球體包圍體求交
    vec3 sc = vec3(0.0, 0.52, 0.0);
    float bR = 0.88;
    vec3 oc = lo - sc;
    float b = dot(oc, ld);
    float h = b * b - (dot(oc, oc) - bR * bR);
    if (h < 0.0) discard;
    h = sqrt(h);
    float t = max(-b - h, 0.0);
    float tEnd = -b + h;

    Pose3 pose = buildCultivatorPose(phase, style, vAction.x, vAction.y, vAction.z);
    float mat = 0.0;
    float minD = 1e3;
    float tEdge = t;
    float inner = 0.0;
    bool hit = false;
    float wLine = 0.022;
    for (int i = zero; i < 26; i++) {
      vec3 q = lo + ld * t;
      float d = (kind == 0) ? mapCultivator(q, pose, style, phase, mat) : mapMonster(kind, q, phase, vParams2.x, mat);
      if (d < 0.005) { hit = true; break; }
      if (d < minD) { minD = d; tEdge = t; }
      else if (minD < wLine * 0.65 && d > minD + wLine * 0.45) {
        inner = max(inner, smoothstep(wLine * 0.65, wLine * 0.2, minD));
      }
      t += d * 0.94;
      if (t > tEnd) break;
    }

    float contour = hit ? 0.0 : smoothstep(wLine, wLine * 0.42, minD);
    float edge = max(contour, inner * 0.82);
    if (!hit && edge < 0.02) discard;

    // 深度遮擋測試（被山石竹林遮住時畫淡墨輪廓）
    float tw = (hit ? t : tEdge) * S;
    float tWorld = texture(uG1, gl_FragCoord.xy / uViewport).w;
    bool occluded = tw > tWorld + 0.75;

    vec3 pig = vColor;
    float ink = 0.0;
    float cov = hit ? 1.0 : edge;

    if (hit) {
      vec3 p = lo + ld * t;
      // IQ 四面體迴圈法線（只內聯一次，大幅縮短 D3D11 編譯時間）
      float dm = 0.0;
      vec3 n = vec3(0.0);
      for (int i = zero; i < 4; i++) {
        vec3 ev = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
        float dd = (kind == 0) ? mapCultivator(p + 0.005 * ev, pose, style, phase, dm) : mapMonster(kind, p + 0.005 * ev, phase, vParams2.x, dm);
        n += ev * dd;
      }
      n = normalize(n);
      // 明暗立體光照（左上方主光＋頂部天光＋輪廓暗邊）
      vec3 sunL = normalize(vec3(-0.45, 0.72, 0.52));
      float diff = clamp(dot(n, sunL) * 0.6 + 0.45, 0.0, 1.0);
      float rim = 1.0 - clamp(dot(n, -ld), 0.0, 1.0);
      float shade = clamp(1.0 - diff, 0.0, 1.0);
      int m = int(mat + 0.5);

      if (kind == 0) {
        if (m == 1) {
          // 膚色＋精緻臉部五官（眉、雙眼高光、淡腮紅、微笑）
          pig = vec3(0.97, 0.89, 0.79);
          vec3 f = p - pose.head;
          if (f.z > 0.04 && length(f) < 0.2) {
            float side = f.x < 0.0 ? -1.0 : 1.0;
            vec2 ev = vec2(f.x - side * 0.056, f.y + 0.008);
            float blink = step(0.965, fract(uTime * 0.25));
            float eye = (1.0 - blink) * smoothstep(1.0, 0.72, length(ev / vec2(0.023, 0.032)));
            float glint = smoothstep(0.011, 0.006, length(ev - vec2(-0.007, 0.012)));
            float brow = smoothstep(0.011, 0.004, abs(ev.y - 0.045 + ev.x * side * 0.12)) * step(abs(ev.x), 0.028);
            float mouth = smoothstep(0.008, 0.003, abs(f.y + 0.056 - f.x * f.x * 12.0)) * step(abs(f.x), 0.022);
            float cheek = smoothstep(0.035, 0.01, length(vec2(abs(f.x) - 0.088, f.y + 0.04)));
            pig = mix(pig, vec3(0.95, 0.66, 0.64), cheek * 0.45);
            ink = max(ink, max(brow * 0.85, mouth * 0.75));
            if (eye > 0.3) {
              pig = vec3(0.14, 0.13, 0.15);
              ink = 1.0 - glint * 0.92;
              if (glint > 0.4) { pig = vec3(1.0); ink = 0.0; }
            }
          }
        } else if (m == 2) {
          // 墨髮
          pig = vec3(0.22, 0.2, 0.2);
          ink = 0.35 + shade * 0.35;
        } else if (m == 3) {
          // 道袍主色＋交領深墨滾邊＋袍擺褶線
          pig = mix(vec3(0.96, 0.94, 0.9), vColor, 0.78);
          float collar = abs((p.x - pose.chest.x) + (p.y - pose.chest.y) * 0.55) < 0.022 && p.z > 0.04 && p.y > pose.hip.y + 0.06 ? 1.0 : 0.0;
          if (collar > 0.5) { pig *= 0.48; ink = max(ink, 0.55); }
          float hem = p.y < 0.145 ? 1.0 : 0.0;
          if (hem > 0.5) pig = mix(pig, vColor * 0.65, 0.7);
        } else if (m == 4) {
          // 腰帶（流派色）
          pig = style < 0.5 ? vec3(0.24, 0.36, 0.46) : (style < 1.5 ? vec3(0.24, 0.48, 0.36) : vec3(0.32, 0.28, 0.25));
          if (abs(p.x) < 0.025 && p.z > 0.06) pig = vec3(0.86, 0.68, 0.3);
        } else if (m == 5) {
          pig = vec3(0.26, 0.22, 0.2);
          ink = 0.28;
        } else if (m == 6) {
          // 精鋼劍刃＋石青靈光
          pig = mix(vec3(0.76, 0.85, 0.92), vec3(0.98, 0.99, 1.0), diff);
        } else if (m == 7) {
          // 養劍葫／木質法器
          pig = vec3(0.78, 0.58, 0.3);
          if (style < 0.5 && abs(p.y - (pose.chest.y + 0.01)) < 0.018) pig = SEAL_RED;
        } else if (m == 8) {
          // 掌天瓶翠玉
          pig = vec3(0.35, 0.72, 0.54);
        } else {
          // 金飾／仙光／黃旗／書卷
          pig = vec3(0.94, 0.82, 0.48);
        }
      } else {
        // 九大妖獸著色＋立體五官＋朱紅妖丹
        if (m == 10) {
          // 朱紅妖丹弱點
          pig = mix(SEAL_RED, vec3(1.0, 0.52, 0.36), smoothstep(0.3, 0.9, diff));
          ink = smoothstep(0.58, 0.86, rim) * 0.9;
        } else if (m == 2) {
          pig = vColor * 0.52;
        } else if (m == 3) {
          pig = vec3(0.88, 0.72, 0.34);
        } else if (m == 1) {
          pig = mix(vColor, vec3(0.94, 0.9, 0.82), 0.45);
        } else {
          pig = vColor;
        }
        // 妖獸兇萌雙眼（依種類定位在頭部前方）
        if (m == 0) {
          vec3 headC = (kind == 1 || kind == 8) ? vec3(0.0, 0.56, 0.26)
                     : (kind == 2 ? vec3(0.0, 0.72, 0.08)
                     : (kind == 3 ? vec3(0.0, 0.66, 0.18)
                     : (kind == 5 ? vec3(0.0, 0.52, 0.0)
                     : (kind == 6 ? vec3(0.0, 0.72, 0.02)
                     : (kind == 7 ? vec3(0.0, 0.44, 0.12) : vec3(0.0, 0.6, 0.28))))));
          vec3 f = p - headC;
          if (f.z > 0.03 && length(f) < 0.24) {
            float spread = (kind == 7) ? 0.12 : 0.062;
            vec2 ev = vec2(abs(f.x) - spread, f.y - 0.01);
            float eye = smoothstep(0.036, 0.022, length(ev));
            float glint = smoothstep(0.014, 0.007, length(ev - vec2(-0.008, 0.01)));
            float brow = smoothstep(0.012, 0.004, abs(ev.y - 0.038 + (abs(f.x) - spread) * 0.45)) * step(abs(ev.x), 0.036);
            ink = max(ink, brow * 0.88);
            if (eye > 0.3) {
              pig = (kind == 6 || kind == 5) ? vec3(0.98, 0.78, 0.28) : vec3(0.14, 0.12, 0.14);
              ink = (kind == 6 || kind == 5) ? 0.15 : (1.0 - glint * 0.9);
              if (glint > 0.45) { pig = vec3(1.0); ink = 0.0; }
            }
          }
        }
      }

      // 統一立體受光、背光斜向排線陰影與清晰內輪廓
      pig *= mix(0.74, 1.06, diff);
      float hLine = entHatch(gl_FragCoord.xy, smoothstep(0.28, 0.82, shade) * 0.7);
      ink = max(ink, hLine * 0.48);
      ink = max(ink, inner * 0.88);
      ink = max(ink, smoothstep(0.74, 0.95, rim) * 0.42);
    } else {
      // 外輪廓焦墨線
      pig = INK_COLOR;
      ink = 0.96;
    }

    if (flash > 0.0) {
      pig = mix(pig, SEAL_RED, flash * 0.65);
      ink = mix(ink, 0.9, flash * 0.45);
    }
    if (kind == 5) alpha *= 0.8 + 0.16 * sin(uTime * 3.0);

    if (occluded) {
      cov = edge * 0.65;
      ink = 0.5;
      pig = PAPER_COLOR;
    }
    cov *= alpha;
    if (cov < 0.005) discard;
    oPigment = vec4(pig * cov, cov);
    oInk = vec4(clamp(ink, 0.0, 1.0) * cov, 0.0, 0.0, cov);
    return;
  }

  // ── 分支 B：真 3D 世界導向本命飛劍（kind == 10，吃 Claude 提供的 3D 單位飛行方向 aDir！） ──
  if (kind == 10) {
    float S = max(vSize.x, 0.8);
    vec3 rdW = normalize(vWorld - uEye);
    vec3 roW = uEye - vOrigin;
    vec3 lo;
    vec3 ld;
    if (vDir.w > 0.5 && length(vDir.xyz) > 0.1) {
      // 真實世界空間 3D 座標系：+X 沿飛行方向 dir，+Y 向上，+Z 側向（完美呈現御劍弧線俯仰與透視！）
      vec3 fx = normalize(vDir.xyz);
      vec3 upRef = abs(fx.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 fz = normalize(cross(fx, upRef));
      vec3 fy = cross(fz, fx);
      lo = vec3(dot(roW, fx), dot(roW, fy), dot(roW, fz)) / S;
      ld = normalize(vec3(dot(rdW, fx), dot(rdW, fy), dot(rdW, fz)));
    } else {
      vec3 bX = normalize(uCamRight);
      vec3 bY = normalize(uCamUp);
      vec3 bZ = normalize(cross(bX, bY));
      lo = vec3(dot(roW, bX), dot(roW, bY), dot(roW, bZ)) / S;
      ld = normalize(vec3(dot(rdW, bX), dot(rdW, bY), dot(rdW, bZ)));
      mat2 Rf = rot2(-vParams.x);
      lo.xy = Rf * lo.xy;
      ld.xy = Rf * ld.xy;
      mat2 Rt = rot2(0.38);
      lo.yz = Rt * lo.yz;
      ld.yz = Rt * ld.yz;
    }

    float bR = 0.76;
    float b = dot(lo, ld);
    float h = b * b - (dot(lo, lo) - bR * bR);
    if (h < 0.0) discard;
    h = sqrt(h);
    float t = max(-b - h, 0.0);
    float tEnd = -b + h;

    float mat = 0.0;
    float minD = 1e3;
    bool hit = false;
    for (int i = zero; i < 20; i++) {
      float d = mapFlyingSword(lo + ld * t, mat);
      if (d < 0.005) { hit = true; break; }
      minD = min(minD, d);
      t += d * 0.95;
      if (t > tEnd) break;
    }

    // 劍身後的流動劍氣尾焰
    vec2 sp2 = rot2(-vParams.x) * (vQ / S);
    float wake = smoothstep(0.075, 0.0, abs(sp2.y)) * smoothstep(-0.72, -0.15, sp2.x) * smoothstep(0.18, -0.15, sp2.x) * 0.55;
    float contour = hit ? 0.0 : smoothstep(0.025, 0.008, minD);
    if (!hit && contour < 0.02 && wake < 0.02) discard;

    vec3 pig = vColor;
    float ink = 0.0;
    float cov = hit ? 1.0 : max(contour, wake);
    if (hit) {
      vec3 p = lo + ld * t;
      vec2 e = vec2(0.004, -0.004);
      float dm = 0.0;
      vec3 n = normalize(
        e.xyy * mapFlyingSword(p + e.xyy, dm) + e.yyx * mapFlyingSword(p + e.yyx, dm) +
        e.yxy * mapFlyingSword(p + e.yxy, dm) + e.xxx * mapFlyingSword(p + e.xxx, dm)
      );
      float diff = clamp(dot(n, normalize(vec3(-0.3, 0.7, 0.6))) * 0.55 + 0.5, 0.0, 1.0);
      int m = int(mat + 0.5);
      if (m == 0) {
        pig = mix(vColor, vec3(0.96, 0.98, 1.0), 0.55 + 0.35 * diff);
        ink = smoothstep(0.012, 0.0, abs(p.y)) * 0.3;
      } else if (m == 1) {
        pig = vec3(0.86, 0.68, 0.32) * diff;
      } else if (m == 2) {
        pig = vec3(0.28, 0.24, 0.22);
        ink = 0.35;
      } else {
        pig = SEAL_RED;
      }
    } else if (contour >= wake) {
      pig = INK_COLOR;
      ink = 0.92;
    } else {
      pig = mix(vColor, vec3(0.92, 0.97, 1.0), 0.45);
      ink = 0.0;
    }

    cov *= alpha;
    if (cov < 0.005) discard;
    oPigment = vec4(pig * cov, cov);
    oInk = vec4(clamp(ink, 0.0, 1.0) * cov, 0.0, 0.0, cov);
    return;
  }

  // ── 分支 C：貼地劍弧、法陣特效、靈草、懸空墨字與其餘 2D 彈道 ──
  vec3 pig = vColor;
  float ink = 0.0;
  float cov = 0.0;
  float aa = 0.012;
  Shape s = Shape(1e5, 0);
  vec2 p = (mode == 0) ? (vQ / vSize.y) : (vQ / max(vSize.x, vSize.y));
  if (mode == 0 && vParams.x < 0.0) p.x = -p.x;

  if (kind == 16) { // 天雷
    float x = p.x * 3.0;
    float jag = (vnoise(vec2(p.y * 14.0, floor(uTime * 20.0))) - 0.5) * 0.24;
    float d = abs(x - jag) - 0.022 * (1.0 + p.y);
    float br = abs(x - jag - (p.y - 0.5) * 0.6) - 0.012;
    d = min(d, max(br, abs(p.y - 0.55) - 0.12));
    s = U(s, d / 3.0, 4);
  } else if (kind == 18) { // 銳利水墨劍弧（支援左右連段方向 actionSide）
    float r = length(p);
    float ang = atan(p.y, p.x);
    float prog = phase;
    float swSide = vAction.z < 0.0 ? -1.0 : 1.0;
    float sweep = ang + swSide * (prog - 0.45) * 0.9;
    float arcW = 1.95;
    float edgeT = clamp(1.0 - abs(sweep) / (arcW * 0.5), 0.0, 1.0);
    float bandW = 0.095 * pow(edgeT, 0.65);
    float rad = 0.34 + 0.08 * prog;
    float d = max(abs(r - rad) - bandW, abs(sweep) - arcW * 0.5);
    float outerEdge = smoothstep(0.024, 0.0, abs(r - (rad + bandW * 0.58))) * edgeT;
    cov = smoothstep(0.018, -0.012, d) * (1.0 - smoothstep(0.55, 1.0, prog));
    float dry = mix(0.65, 1.0, vnoise(vec2(r * 45.0, sweep * 5.0)));
    cov *= dry;
    pig = mix(vec3(0.24, 0.48, 0.66), vec3(0.95, 0.98, 1.0), outerEdge);
    ink = smoothstep(0.028, 0.0, abs(r - (rad - bandW * 0.45))) * edgeT * 0.85;
    cov *= alpha;
    if (cov < 0.005) discard;
    oPigment = vec4(pig * cov, cov);
    oInk = vec4(clamp(ink, 0.0, 1.0) * cov, 0.0, 0.0, cov);
    return;
  } else if (kind == 19) { // 護體靈光
    float d = abs(sdEll(p, vec2(0.42, 0.48))) - 0.014;
    s = U(s, d, 4);
  } else if (kind == 20) { // 靈石
    vec2 q = p - vec2(0.0, sin(uTime * 3.0 + phase) * 0.05);
    vec2 a = abs(q);
    s = U(s, (a.x * 1.3 + a.y - 0.25) * 0.7, 3);
  } else if (kind == 21) { // 法寶掉落光柱
    float beam = abs(p.x) - 0.055 * (1.0 - p.y);
    s = U(s, beam, 4);
    s = U(s, sdCircle(p - vec2(0.0, 0.1 + sin(uTime * 2.0) * 0.02), 0.08), 3);
    alpha *= 1.0 - smoothstep(0.4, 1.0, p.y) * 0.8;
  } else if (kind == 22) { // 兵解處墓碑
    s = U(s, sdBox2(p - vec2(0.0, 0.32), vec2(0.17, 0.3)) - 0.03, 0);
    s = U(s, sdBox2(p - vec2(0.0, 0.42), vec2(0.06, 0.06)), 1);
  } else if (kind == 23) { // 精細墨點星散（取代原本笨重黑塊！）
    float r = length(p);
    float ang = atan(p.y, p.x);
    float ring = abs(r - (0.14 + phase * 0.3)) - 0.025 * (1.0 - phase);
    float drop = step(0.55, vnoise(vec2(ang * 5.0 + vParams.w * 11.0, r * 12.0)));
    cov = smoothstep(0.02, -0.008, ring) * drop * (1.0 - phase) * 0.85 * alpha;
    if (cov < 0.005) discard;
    oPigment = vec4(vColor * cov, cov);
    oInk = vec4(0.85 * cov, 0.0, 0.0, cov);
    return;
  } else if (kind == 24) { // 貼地衝擊環
    float r = length(p);
    float d = abs(r - 0.44 * (0.3 + 0.7 * phase)) - 0.024 * (1.0 - phase);
    s = U(s, d, 2);
    alpha *= 1.0 - phase;
  } else if (kind == 26) { // 花瓣 / 墨點 / 劍氣光絲（隨 phase 自然淡出）
    s = U(s, sdEll(rot2(vParams.x + phase * 3.0) * p, vec2(0.32, 0.12)), 4);
    alpha *= clamp(1.0 - phase, 0.0, 1.0);
  } else if (kind == 27) { // 靈草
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
  } else if (kind == 28) { // 言出法隨懸空墨字
    float grow = smoothstep(0.0, 0.2, phase);
    vec2 q = p / max(grow, 0.05);
    float gm = 0.0;
    if (abs(q.x) < 0.5 && abs(q.y) < 0.5) gm = textureLod(uGlyphs, vec2((vParams.w + q.x + 0.5) * 0.25, 0.5 - q.y), 0.0).r;
    float gd = gm > 0.04 ? 0.03 - gm * 0.06 : 0.6;
    s = U(s, gd, 2);
    alpha *= 1.0 - smoothstep(0.65, 1.0, phase);
  } else if (kind == 29) { // 元磁神山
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
    s = projectile2D(kind, q, phase);
  }

  float d = s.d;
  cov = smoothstep(aa, -aa, d);
  float outline = smoothstep(aa * 3.2, 0.0, abs(d));
  if (s.part == 0) { pig = vColor; ink = 0.16 + outline * 0.8; }
  else if (s.part == 1) { pig = SEAL_RED; ink = outline * 0.25; }
  else if (s.part == 2) { pig = vColor * 0.5; ink = 0.85; }
  else if (s.part == 3) { pig = vColor; ink = outline * 0.65; }
  else { cov = smoothstep(0.08, -0.02, d); pig = vColor; ink = 0.0; }

  if (kind >= 11 && kind != 18 && kind != 22 && kind != 24 && kind != 28 && kind != 29) ink *= 0.7;
  if (kind == 28) {
    bool redInk = vColor.r > 0.5 && vColor.g < 0.5;
    pig = redInk ? SEAL_RED : vColor;
    ink = redInk ? 0.15 : 0.92;
  }
  if (flash > 0.0) {
    pig = mix(pig, SEAL_RED, flash * 0.6);
    ink = mix(ink, 0.9, flash * 0.5);
  }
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
