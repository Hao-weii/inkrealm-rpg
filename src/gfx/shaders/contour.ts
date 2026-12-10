// Pass 2：Ink Contour & Dry Brush —— 深度／法線邊緣偵測的焦墨勾邊，粗細隨曲率與筆壓變化；
// 山石折皺處加入飛白皴法；地面朱紅陣紋（妖獸預警、陣法、兵解處）也在此貼合地形繪製。
// V2：文聖儒修的地面墨跡篆字法陣、顛倒五行陣、血色禁地禁制、墜魔谷魔氣；劍氣長城焦墨重勾。
import { HEADER, NOISE, PAPER } from './common';

export const MAX_DECALS = 24;

export const CONTOUR_FS = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 oInk; // rgb 淡彩顏料, a 墨色濃度

uniform sampler2D uG0;
uniform sampler2D uG1;
uniform sampler2D uG2;
uniform vec2 uTexel;
uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform float uTime;
uniform float uInkScale;
uniform float uNight;
uniform vec4 uDecals[${MAX_DECALS}];      // x, z, 半徑, 種類
uniform vec4 uDecalParams[${MAX_DECALS}]; // 進度, 角度, 扇形寬, 透明度
uniform sampler2D uGlyphs; // 篆字圖集：定、鎮、誅、浩（執行期以 Canvas 2D 書寫）

${NOISE}
${PAPER}

float depthAt(vec2 uv) { return texture(uG1, uv).w; }

// 取圖集中第 idx 個字（q 為 -1..1 的字框座標）
float glyphMask(vec2 q, float idx) {
  if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return 0.0;
  vec2 uv = vec2((idx + q.x * 0.5 + 0.5) * 0.25, 0.5 - q.y * 0.5);
  return textureLod(uGlyphs, uv, 0.0).r;
}
vec3 normalAt(vec2 uv) { return texture(uG1, uv).xyz; }

mat2 rot2c(float a) { float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }

// 回傳 (陣紋墨色, 陣紋朱紅量)
vec2 decalAt(vec3 p) {
  float ink = 0.0;
  float red = 0.0;
  for (int i = 0; i < ${MAX_DECALS}; i++) {
    vec4 D = uDecals[i];
    if (D.w < 0.5) continue;
    vec4 P = uDecalParams[i];
    vec2 d = p.xz - D.xy;
    float r = length(d);
    float R = D.z;
    if (r > R * 1.15) continue;
    float ang = atan(d.y, d.x);
    float a = P.w;
    int kind = int(D.w + 0.5);
    float rr = r / R;
    if (kind == 1 || kind == 7) {
      // 妖獸預警：朱紅圓陣，隨進度由外向內填滿；外圈符紋
      float ring = smoothstep(0.06, 0.0, abs(rr - 1.0)) ;
      float fill = step(rr, P.x) * 0.35;
      float glyph = step(0.55, vnoise(vec2(ang * 6.0, rr * 4.0) + 3.0)) * smoothstep(0.75, 0.85, rr) * step(rr, 0.97);
      float inner = smoothstep(0.03, 0.0, abs(rr - 0.6)) * 0.6;
      red = max(red, (ring + fill + glyph * 0.7 + inner) * a);
    } else if (kind == 2) {
      // 扇形預警（衝鋒、橫掃）
      float dAng = abs(mod(ang - P.y + 3.14159, 6.28318) - 3.14159);
      float inArc = step(dAng, P.z * 0.5) * step(rr, 1.0);
      float edge = inArc * smoothstep(0.05, 0.0, abs(rr - 1.0)) + smoothstep(0.03, 0.0, abs(dAng - P.z * 0.5)) * step(rr, 1.0);
      red = max(red, (inArc * (0.15 + 0.3 * step(rr, P.x)) + edge) * a);
    } else if (kind == 3) {
      // 八卦陣：陰陽魚 + 外圈卦爻
      float ring = smoothstep(0.03, 0.0, abs(rr - 1.0)) + smoothstep(0.03, 0.0, abs(rr - 0.78));
      float sector = floor((ang + 3.14159 + uTime * 0.3) / 0.7854);
      float line3 = step(0.8, rr) * step(rr, 0.98);
      float yao = step(0.5, fract(rr * 9.0)) * step(0.15, fract((ang + 3.14159 + uTime * 0.3) / 0.7854)) * step(fract((ang + 3.14159 + uTime * 0.3) / 0.7854), 0.85);
      yao *= step(0.4, hash12(vec2(sector, floor(rr * 9.0))));
      vec2 q = vec2(cos(uTime), sin(uTime)) ;
      float s = dot(normalize(d + 1e-5), q);
      float yinyang = step(rr, 0.3) * step(0.0, s) * 0.5;
      ink = max(ink, (ring + line3 * yao * 0.8 + yinyang) * a * 0.85);
    } else if (kind == 4) {
      // 針陣陷阱：細墨圈與放射針
      float ring = smoothstep(0.05, 0.0, abs(rr - 0.9));
      float spokes = smoothstep(0.08, 0.0, abs(fract(ang * 1.2732) - 0.5) - 0.42) * step(rr, 0.9);
      ink = max(ink, (ring + spokes * 0.5) * a * 0.7);
    } else if (kind == 5) {
      // 兵解處：朱紅印記與墨圈
      float ring = smoothstep(0.06, 0.0, abs(rr - 1.0));
      float pulse = 0.5 + 0.5 * sin(uTime * 3.0);
      float cross1 = smoothstep(0.08, 0.0, abs(d.x / R)) + smoothstep(0.08, 0.0, abs(d.y / R));
      red = max(red, (ring + cross1 * step(rr, 0.7) * pulse) * a);
    } else if (kind == 6) {
      // 封靈鎖陣：墨色同心鎖環
      float rings = smoothstep(0.04, 0.0, abs(fract(rr * 3.0 - uTime * 0.5) - 0.5) - 0.42) * step(rr, 1.0);
      ink = max(ink, rings * a);
      red = max(red, smoothstep(0.04, 0.0, abs(rr - 1.0)) * a * 0.7);
    } else if (kind == 8) {
      // 一般墨圈（法術範圍提示）
      ink = max(ink, smoothstep(0.04, 0.0, abs(rr - 1.0)) * a * 0.5);
    } else if (kind == 9) {
      // 言出法隨：墨跡篆字法陣——外圈雙墨線、內圈字跡，落筆時由淡轉濃
      float grow = smoothstep(0.0, 0.35, P.x);
      float ring = smoothstep(0.035, 0.0, abs(rr - 1.0)) + smoothstep(0.025, 0.0, abs(rr - 0.9)) * 0.7;
      float ticks = step(0.75, fract((ang + 3.14159) * 3.8197)) * step(0.9, rr) * step(rr, 1.0);
      vec2 q = rot2c(-P.y) * (d / (R * 0.72));
      float g = glyphMask(vec2(q.x, -q.y), P.z) * grow;
      g *= 0.75 + 0.25 * vnoise(q * 9.0);
      bool zhu = P.z > 1.5 && P.z < 2.5;
      ink = max(ink, (ring * 0.85 + ticks * 0.5) * a * grow);
      if (zhu) red = max(red, g * a); else ink = max(ink, g * a * 0.95);
    } else if (kind == 10) {
      // 顛倒五行陣：五芒相剋連線、五行節點、逆旋外環
      float ring = smoothstep(0.03, 0.0, abs(rr - 1.0)) + smoothstep(0.02, 0.0, abs(rr - 0.92)) * 0.6;
      float star = 1e5;
      for (int k = 0; k < 5; k++) {
        float a0 = float(k) * 1.2566 - 1.5708 - uTime * 0.15;
        float a1 = float(k + 2) * 1.2566 - 1.5708 - uTime * 0.15;
        vec2 e0 = vec2(cos(a0), sin(a0)) * 0.92;
        vec2 e1 = vec2(cos(a1), sin(a1)) * 0.92;
        vec2 pa = d / R - e0;
        vec2 ba = e1 - e0;
        float t = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        star = min(star, length(pa - ba * t));
      }
      float node = 0.0;
      for (int k = 0; k < 5; k++) {
        float a0 = float(k) * 1.2566 - 1.5708 - uTime * 0.15;
        node = max(node, smoothstep(0.1, 0.06, length(d / R - vec2(cos(a0), sin(a0)) * 0.92)));
      }
      float swirl = step(0.6, vnoise(vec2(ang * 4.0 - uTime * 1.5, rr * 6.0))) * step(rr, 0.9) * 0.25;
      ink = max(ink, (ring + smoothstep(0.022, 0.0, star) * 0.8 + swirl) * a);
      red = max(red, node * a);
    } else if (kind == 11) {
      // 血色禁制：未觸發時只隱約可見的暗紅符紋；觸發後朱紅陣紋由外向內收束
      float armed = step(0.0, P.x);
      float hint = (1.0 - armed) * 0.22;
      float ring = smoothstep(0.05, 0.0, abs(rr - 0.85));
      float runes = step(0.6, vnoise(vec2(ang * 5.0, rr * 3.0) + D.x)) * step(rr, 0.8) * step(0.35, rr);
      float fill = armed * step(1.0 - P.x, rr) * step(rr, 1.0) * 0.6;
      red = max(red, ((ring + runes * 0.6) * mix(hint, 1.0, armed) + fill) * a);
    } else if (kind == 12) {
      // 墜魔谷空間裂縫外洩的魔氣：濃墨漩渦
      float sw = vnoise(vec2(ang * 3.0 + rr * 5.0 - uTime * 1.2, rr * 4.0));
      ink = max(ink, smoothstep(0.45, 0.75, sw) * (1.0 - rr) * a * 0.8);
    }
  }
  return vec2(ink, red);
}

void main() {
  vec4 g0 = texture(uG0, vUv);
  vec4 g1 = texture(uG1, vUv);
  vec4 g2 = texture(uG2, vUv);
  float t = g1.w;
  vec3 n = g1.xyz;
  float mat = g2.g * 32.0;
  bool sky = mat < 0.5;

  // 筆壓：沿螢幕的低頻噪點，讓線條有粗細變化
  vec2 px = vUv / uTexel;
  float press = 0.55 + 0.9 * vnoise(px / 37.0 + vec2(uTime * 0.02, 0.0));
  float distW = sky ? 1.0 : mix(1.8, 0.7, smoothstep(8.0, 140.0, t));

  // 曲率：鄰近法線差異
  vec3 nx1 = normalAt(vUv + vec2(uTexel.x, 0.0));
  vec3 nx0 = normalAt(vUv - vec2(uTexel.x, 0.0));
  vec3 ny1 = normalAt(vUv + vec2(0.0, uTexel.y));
  vec3 ny0 = normalAt(vUv - vec2(0.0, uTexel.y));
  float curvature = clamp(length(nx1 - nx0) + length(ny1 - ny0), 0.0, 2.0);

  // 劍氣長城：焦墨重勾，線條更粗更濃
  bool wallMat = abs(mat - 16.0) < 0.5;
  float radius = uInkScale * distW * press * (1.0 + curvature * 0.8) * (wallMat ? 1.7 : 1.0);
  float edge = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 o = vec2(cos(a), sin(a)) * radius * uTexel;
    vec4 s = texture(uG1, vUv + o);
    float dt = abs(s.w - t) / max(min(s.w, t), 0.5);
    float de = smoothstep(0.06, 0.18, dt);
    float ne = smoothstep(0.35, 0.7, 1.0 - dot(s.xyz, n));
    if (sky && s.w > 1e3) { de = 0.0; ne = 0.0; }
    edge = max(edge, max(de, ne * 0.85));
  }
  // 斷筆：線條偶爾留白
  float breakNoise = vnoise(px / 9.0 + 11.0);
  edge *= smoothstep(0.12, 0.3, breakNoise);

  float ink = 0.0;
  vec3 pigment = vec3(1.0);
  vec3 wpos = vec3(0.0);
  if (!sky) {
    vec4 wp = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rd = normalize(wp.xyz / wp.w - uEye);
    wpos = uEye + rd * t;
    float lit = g0.a;
    float slope = g2.a;
    float ao = g2.r;

    // 淡彩：與宣紙相乘，亮處留白
    float washAmt = mix(0.75, 0.35, smoothstep(0.55, 1.0, lit));
    pigment = mix(vec3(1.0), g0.rgb, washAmt);

    // 暗面淡墨渲染
    float shade = (1.0 - lit) * 0.5 + (1.0 - ao) * 0.6;
    ink = shade * 0.55;

    // 飛白皴法：陡坡與暗面，沿坡向的乾筆紋
    bool rocky = mat < 1.5 || mat == 5.0 || mat == 11.0 || mat == 12.0 || wallMat;
    if (rocky) {
      vec2 across = normalize(vec2(-n.z, n.x) + 1e-4);
      float u = dot(wpos.xz, across);
      float v = wpos.y;
      float stroke = smoothstep(0.45, 0.7, fbm3(vec2(u * 0.9, v * 0.12)));
      float dry = step(0.38, vnoise(vec2(u * 7.0, v * 0.6))); // 飛白縫隙
      float where = smoothstep(0.3, 0.65, slope) * (0.4 + 0.6 * (1.0 - lit));
      ink = max(ink, stroke * dry * where * 0.85);
      // 遠處皴紋淡化
      ink *= mix(1.0, 0.6, smoothstep(60.0, 200.0, t));
    }
    if (mat == 2.0) ink = max(ink, 0.45); // 竹以墨寫
    if (mat == 3.0) ink = max(ink, 0.35 + 0.3 * step(0.5, vnoise(wpos.xz * 2.0 + wpos.y)));
    if (mat == 6.0) {
      // 水面：橫向淡墨水紋
      float wave = smoothstep(0.85, 1.0, sin(wpos.z * 1.3 + fbm3(wpos.xz * 0.2) * 6.0 + uTime));
      ink = wave * 0.25;
      pigment = mix(vec3(1.0), g0.rgb, 0.5);
    }
    if (wallMat) {
      // 牆磚橫縫的乾筆皴擦
      float course = smoothstep(0.05, 0.0, abs(fract(wpos.y * 1.1) - 0.5) - 0.45);
      ink = max(ink, course * 0.35 * step(0.4, vnoise(vec2(wpos.x * 2.0, wpos.y * 9.0))));
    }
    if (mat == 17.0) ink = max(ink, 0.7); // 空間裂縫：濃墨
    if (mat == 10.0 || (g2.b > 0.5 && mat != 17.0)) ink *= 0.2;

    // 地面陣紋
    vec2 dec = decalAt(wpos);
    ink = max(ink, dec.x);
    pigment = mix(pigment, SEAL_RED, clamp(dec.y, 0.0, 1.0));
    ink = mix(ink, ink * 0.4, clamp(dec.y, 0.0, 1.0));
  }

  ink = max(ink, edge * (sky ? 0.0 : (wallMat ? 1.0 : 0.95)));
  oInk = vec4(pigment, clamp(ink, 0.0, 1.0));
}
`;
