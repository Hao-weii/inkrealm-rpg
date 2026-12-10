// Pass 4：Wash, Mist & Paper —— 古宣紙肌理、墨色在紙纖維上的濕潤暈染、青綠淡彩、
// 遠山層層淡化融入雲海留白、月下冷靛夜色與燈火暖色留白。沒有 HDR Bloom。
import { HEADER, NOISE, PAPER } from './common';

export const MAX_LIGHTS = 8;

export const WASH_FS = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 oColor;

uniform sampler2D uScene;  // Pass 2：rgb 顏料, a 墨
uniform sampler2D uEnt0;   // Pass 3：預乘顏料
uniform sampler2D uEnt1;   // Pass 3：預乘墨
uniform sampler2D uG1;     // 法線 + 視距
uniform sampler2D uG2;     // 材質
uniform vec2 uTexel;       // 場景緩衝的 texel
uniform vec2 uResolution;  // 輸出解析度
uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform float uTime;
uniform float uNight;      // 0 白晝 → 1 子夜
uniform vec3 uSunDir;
uniform float uFogDensity;
uniform float uWater;
uniform int uRealm;
uniform float uSeed;
uniform vec4 uLights[${MAX_LIGHTS}]; // xyz, 半徑
uniform float uDanger;      // 0–1：子時妖氣，畫面邊緣朱紅暈
uniform float uHurt;        // 受傷時邊緣墨暈
uniform float uMist;        // 0–1：所在地貌的霧氣濃度（血色禁地濃霧、墜魔谷魔氣）
uniform vec3 uMistTint;     // 霧色（乘在宣紙色上）

${NOISE}
${PAPER}

float paperFiber(vec2 fc) {
  float f = fbm(fc * 0.012) * 0.6 + vnoise(fc * 0.35) * 0.25;
  // 長纖維
  float fib = smoothstep(0.92, 1.0, vnoise(vec2(fc.x * 0.02, fc.y * 0.6) + fbm3(fc * 0.01) * 4.0));
  fib += smoothstep(0.93, 1.0, vnoise(vec2(fc.x * 0.5, fc.y * 0.025) + 9.0));
  return f - fib * 0.12;
}

// 遠山：依方位角的多層山脊剪影
float ridge(float az, float k, float seed) {
  float h = fbm3(vec2(az * k + seed, seed * 1.7));
  h = pow(h, 1.6);
  return h;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec4 g1 = texture(uG1, vUv);
  float t = g1.w;
  bool sky = t > 1e3;

  vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(wp.xyz / wp.w - uEye);

  // ── 宣紙肌理（溫潤清晰，不吃掉線條對比） ──
  float fiber = paperFiber(fc);
  vec3 paper = PAPER_COLOR * (0.97 + 0.05 * fiber);

  // ── 清晰焦墨合成：取消大面積 6 點擴散糊邊，保留銳利輪廓與細緻紙紋顆粒 ──
  vec4 sc = texture(uScene, vUv);
  float ink = sc.a * mix(0.92, 1.06, vnoise(fc * 0.55));
  vec3 pigment = sc.rgb;

  // ── 遠景雲海與地貌薄霧：近中景（<55m）保持完全清澈通透，遠山再漸融雲霧 ──
  float fog = 0.0;
  vec3 pos = uEye + rd * t;
  if (!sky) {
    float distFog = smoothstep(58.0, 215.0, t) * (uRealm == 1 ? 0.78 : 0.65);
    // 僅在遠方低谷保留雲海留白
    float cloud = fbm(pos.xz * 0.012 + vec2(uTime * 0.01, uTime * 0.006));
    float lowMist = smoothstep(uWater + 8.0, uWater - 3.0, pos.y + cloud * 7.0) * (0.3 + 0.4 * cloud);
    fog = clamp(distFog + lowMist * (uRealm == 0 ? 1.0 : 0.0) * smoothstep(42.0, 110.0, t), 0.0, 0.88);
    // 濃霧地貌（血色禁地、墜魔谷）僅在中遠景柔化，不遮蔽近景戰鬥清晰度
    float roll = fbm3(pos.xz * 0.03 + vec2(uTime * 0.04, -uTime * 0.025));
    float groundMist = max(0.0, uMist - 0.15) * smoothstep(26.0, 95.0, t) * (0.35 + 0.45 * roll);
    fog = max(fog, clamp(groundMist * 0.6, 0.0, 0.7));
    fog = max(fog, smoothstep(165.0, 245.0, t));
  }

  vec3 col;
  if (sky) {
    col = paper;
    if (uRealm == 0) {
      float az = atan(rd.z, rd.x);
      float el = rd.y;
      // 三層遠山：越遠越淡越高
      for (int i = 2; i >= 0; i--) {
        float fi = float(i);
        float k = 2.0 + fi * 1.3;
        float base = -0.02 + fi * 0.035;
        float h = base + ridge(az, k, uSeed + fi * 13.1) * (0.12 + fi * 0.04);
        float inside = smoothstep(0.004, -0.004, el - h);
        // 山腳沒入雲海
        float foot = smoothstep(base - 0.06, base + 0.06, el);
        float density = mix(0.55, 0.16, fi / 2.0) * foot;
        // 山體內的濕筆漸層：山頂濃、山腰淡
        float grad = smoothstep(h - 0.08, h, el) * 0.6 + 0.4;
        float edgeLine = smoothstep(0.006, 0.0, abs(el - h)) * 0.5 * foot;
        float m = inside * density * grad + edgeLine * (1.0 - fi * 0.3);
        m *= 0.85 + 0.3 * vnoise(vec2(az * 40.0, el * 80.0));
        col = mix(col, mix(INK_COLOR, vec3(0.3, 0.38, 0.4), fi / 2.0 * 0.6), clamp(m, 0.0, 1.0));
      }
      // 日／月
      vec3 L = normalize(uSunDir);
      float sd = 1.0 - dot(rd, L);
      float disc = smoothstep(0.0009, 0.0006, sd);
      vec3 discCol = mix(SEAL_RED, vec3(0.97, 0.96, 0.9), uNight);
      col = mix(col, discCol, disc * (uNight > 0.5 ? 0.9 : 0.55));
      // 天際雲紋
      float c = fbm(rd.xz / max(rd.y + 0.15, 0.05) * 0.8 + uTime * 0.01);
      col = mix(col, paper, smoothstep(0.55, 0.75, c) * 0.5);
    } else {
      col = PAPER_COLOR * 0.35 * uMistTint;
    }
  } else {
    // 淡彩乘上紙色，再疊墨
    col = paper * mix(vec3(1.0), pigment, 1.0 - fog * 0.9);
    col = mix(col, INK_COLOR, clamp(ink, 0.0, 1.0) * (1.0 - fog * 0.92));
    // 雲霧留白（帶紙紋），濃霧地貌帶淡淡霧色
    col = mix(col, paper * uMistTint, fog);
  }

  // ── 角色層 ──
  vec4 e0 = texture(uEnt0, vUv);
  vec4 e1 = texture(uEnt1, vUv);
  if (e0.a > 0.001) {
    vec3 epig = e0.rgb / e0.a;
    float einkC = e1.r / max(e1.a, 1e-4);
    vec3 ecol = paper * epig;
    ecol = mix(ecol, INK_COLOR, clamp(einkC, 0.0, 1.0));
    col = mix(col, ecol, clamp(e0.a, 0.0, 1.0));
  }

  // ── 夜色：冷靛水墨；燈籠與護體靈光照亮處還原暖色宣紙 ──
  if (uNight > 0.001) {
    float warm = 0.0;
    vec3 lp = sky ? uEye + rd * 50.0 : pos;
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec4 Lt = uLights[i];
      if (Lt.w <= 0.0) continue;
      float d = length(lp - Lt.xyz);
      warm += smoothstep(Lt.w, Lt.w * 0.15, d);
    }
    vec4 g2 = texture(uG2, vUv);
    warm += g2.b;
    warm = clamp(warm, 0.0, 1.0);
    vec3 indigo = col * vec3(0.38, 0.44, 0.66) + vec3(0.02, 0.03, 0.07);
    vec3 nightCol = mix(col, indigo, uNight * 0.9);
    vec3 warmCol = col * vec3(1.04, 0.98, 0.86);
    col = mix(nightCol, warmCol, warm * uNight);
  }

  // ── 子時妖氣與受傷：畫面邊緣暈開 ──
  vec2 sv = fc / uResolution - 0.5;
  float vig = dot(sv, sv);
  float edgeN = fbm3(fc * 0.01 + uTime * 0.1);
  col = mix(col, SEAL_RED * 0.8, smoothstep(0.12, 0.35, vig + edgeN * 0.08) * uDanger * 0.35);
  col = mix(col, INK_COLOR, smoothstep(0.1, 0.35, vig + edgeN * 0.1) * uHurt * 0.6);
  // 卷軸四周的舊紙色
  col *= 1.0 - smoothstep(0.18, 0.5, vig) * 0.18;

  oColor = vec4(col, 1.0);
}
`;
