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

// 草叢小筆觸（參考 Brushwild grassTufts：在草地加上清晰細緻的墨綠草芽）
float grassTufts(vec2 p, float amount) {
  if (amount < 0.05) return 0.0;
  vec2 g = p / 1.45;
  vec2 cell = floor(g);
  vec2 r = hash22(cell);
  if (r.x > amount * 0.34) return 0.0;
  vec2 q = (g - cell - vec2(0.25 + 0.5 * r.y, 0.25 + 0.5 * fract(r.x * 9.3))) * 1.45;
  float m = 0.0;
  for (int k = -1; k <= 1; k++) {
    float lean = float(k) * 0.52 + (r.y - 0.5) * 0.4;
    float h = 0.16 + 0.12 * fract(r.x * 13.7 + float(k) * 0.37);
    vec2 b = vec2(lean * h, h);
    float tt = clamp(dot(q, b) / dot(b, b), 0.0, 1.0);
    float dist = length(q - b * tt);
    m = max(m, (1.0 - smoothstep(0.014, 0.032, dist)) * mix(1.0, 0.45, tt));
  }
  return m;
}

// 統一斜向手繪筆觸排線（加入紙面微抖動與紙齒顆粒，避免大面積斜坡出現機械直線條紋）
float hatchStroke(vec2 px, float density) {
  if (density < 0.05) return 0.0;
  float ang = 1.08;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 w = (vec2(vnoise(px * 0.04), vnoise(px * 0.04 + 17.3)) - 0.5) * 4.0;
  vec2 q = px + w;
  float pitch = 4.6;
  float across = dot(q, perp) / pitch;
  float along = dot(q, dir) / pitch;
  float row = floor(across + 0.5);
  float fy = abs(across - row);
  float rw = mix(0.16, 0.38, clamp(density, 0.0, 1.0));
  float line = 1.0 - smoothstep(rw * 0.35, rw, fy);
  float tooth = vnoise(px * 0.35) * 0.55 + vnoise(vec2(along * 0.16, row * 0.83)) * 0.45;
  float mask = smoothstep(0.58 - density * 0.42, 0.86 - density * 0.22, tooth);
  return line * mask * density * 0.78;
}

void main() {
  vec4 g0 = texture(uG0, vUv);
  vec4 g1 = texture(uG1, vUv);
  vec4 g2 = texture(uG2, vUv);
  float t = g1.w;
  vec3 n = g1.xyz;
  float mat = g2.g * 32.0;
  bool sky = mat < 0.5;

  // 俐落緊緻的焦墨勾邊（對齊 Brushwild 銳利線條：1.0–1.6 texel，徹底去除 6px 糊邊）
  vec2 px = vUv / uTexel;
  vec2 wob = (vec2(vnoise(px * 0.06), vnoise(px * 0.06 + 9.3)) - 0.5) * 0.85 * uTexel;
  float press = 0.78 + 0.26 * vnoise(px * 0.035);
  float distW = sky ? 1.0 : mix(1.25, 0.75, smoothstep(10.0, 110.0, t));
  bool wallMat = abs(mat - 16.0) < 0.5;
  float rPx = clamp(uInkScale * distW * (wallMat ? 1.35 : 1.0), 0.85, 1.65);

  float edge = 0.0;
  float farN = t;
  vec2 dirs[4] = vec2[4](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0));
  for (int i = 0; i < 4; i++) {
    vec2 uvN = vUv + wob + dirs[i] * rPx * uTexel;
    vec4 s1 = texture(uG1, uvN);
    vec4 s2 = texture(uG2, uvN);
    float smat = s2.g * 32.0;
    farN = max(farN, s1.w);
    float dt = (s1.w - t) / max(t, 0.8);
    // 僅在前景色塊側描邊，線條乾淨不雙重糊開，柔化反鋸齒
    float de = smoothstep(0.035, 0.14, dt);
    float ne = smoothstep(0.3, 0.74, 1.0 - dot(s1.xyz, n)) * step(1.5, mat);
    float me = (abs(smat - mat) > 0.5 && s1.w >= t * 0.985) ? 0.86 : 0.0;
    if (sky && s1.w > 1e3) { de = 0.0; ne = 0.0; me = 0.0; }
    edge = max(edge, max(max(de, me), ne * 0.8));
  }
  edge *= press * (1.0 - 0.55 * smoothstep(45.0, 140.0, t));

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

    // 保留飽滿溫潤的水彩淡彩（避免把平地洗成死白米色）
    float washAmt = mix(0.95, 0.76, smoothstep(0.65, 1.0, lit));
    pigment = mix(vec3(1.0), g0.rgb, washAmt);

    // 背光面與投影處改用細緻斜向手繪排線＋柔暗色（取代髒灰平塗）
    float shade = clamp((1.0 - lit) * 0.75 + (1.0 - ao) * 0.45, 0.0, 1.0);
    float hLine = hatchStroke(px, smoothstep(0.22, 0.85, shade));
    pigment = mix(pigment, pigment * vec3(0.76, 0.78, 0.85), shade * 0.42);
    ink = max(ink, hLine * 0.42);

    // 草地細筆草芽（近中景清晰點綴）
    if (mat > 0.5 && mat < 1.5 && slope < 0.25 && t < 55.0) {
      float greenness = clamp((g0.g - g0.r) * 6.0 + 0.4, 0.0, 1.0);
      float tuft = grassTufts(wpos.xz, greenness * (1.0 - smoothstep(32.0, 55.0, t)));
      pigment = mix(pigment, vec3(0.24, 0.46, 0.3), tuft * 0.72);
      ink = max(ink, tuft * 0.28);
    }

    // 飛白皴法：山崖陡坡處乾淨有力的斧劈皴
    bool rocky = (mat < 1.5 && slope > 0.28) || mat == 5.0 || mat == 11.0 || mat == 12.0 || wallMat;
    if (rocky) {
      vec2 across = normalize(vec2(-n.z, n.x) + 1e-4);
      float u = dot(wpos.xz, across);
      float v = wpos.y;
      float stroke = smoothstep(0.5, 0.75, fbm3(vec2(u * 0.85, v * 0.16)));
      float dry = step(0.45, vnoise(vec2(u * 6.0, v * 0.7)));
      float where = smoothstep(0.32, 0.65, slope) * (0.35 + 0.65 * (1.0 - lit));
      ink = max(ink, stroke * dry * where * 0.65 * mix(1.0, 0.45, smoothstep(55.0, 160.0, t)));
    }
    if (mat == 2.0) ink = max(ink, 0.28);
    if (mat == 3.0 || mat == 19.0) {
      // 樹冠葉脈點墨
      float leafMark = smoothstep(0.66, 0.84, vnoise(wpos.xz * 2.2 + wpos.y * 1.4)) * (1.0 - lit * 0.5);
      ink = max(ink, leafMark * 0.38);
    }
    if (mat == 6.0) {
      // 清晰水波筆觸線
      vec2 wg = vec2((wpos.x + uTime * 0.35) / 2.2, wpos.z / 0.9);
      vec2 wc = floor(wg);
      vec2 wr = hash22(wc);
      vec2 wq = (wg - wc - 0.5) * vec2(2.2, 0.9);
      float wy = 0.04 * sin(wq.x * 6.0 + wr.y * 6.28);
      float wave = (1.0 - smoothstep(0.015, 0.038, abs(wq.y - wy))) * step(abs(wq.x), 0.35 + 0.35 * wr.y) * step(wr.x, 0.42);
      pigment = mix(pigment, vec3(0.24, 0.46, 0.58), wave * 0.6);
      ink = max(ink, wave * 0.28);
    }
    if (wallMat) {
      float course = smoothstep(0.05, 0.0, abs(fract(wpos.y * 1.1) - 0.5) - 0.45);
      ink = max(ink, course * 0.35 * step(0.42, vnoise(vec2(wpos.x * 2.0, wpos.y * 9.0))));
    }
    if (mat == 17.0) ink = max(ink, 0.72);
    if (mat == 10.0 || (g2.b > 0.5 && mat != 17.0)) ink *= 0.15;

    // 地面陣紋
    vec2 dec = decalAt(wpos);
    ink = max(ink, dec.x);
    pigment = mix(pigment, SEAL_RED, clamp(dec.y, 0.0, 1.0));
    ink = mix(ink, ink * 0.35, clamp(dec.y, 0.0, 1.0));
  }

  ink = max(ink, edge * (sky ? 0.0 : (wallMat ? 0.96 : 0.9)));
  oInk = vec4(pigment, clamp(ink, 0.0, 1.0));
}
`;
