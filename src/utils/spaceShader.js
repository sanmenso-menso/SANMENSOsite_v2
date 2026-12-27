/*
 * 壁の穴の向こうに広がる電子の宇宙。フルスクリーンの三角形1枚に、回路・ビットの星・網点の雲を計算で描く。
 * 奥行きは、等間隔に並べた面(層)を手前から奥へ重ねて作る。層と層の間隔を1とする。
 */

export const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
`;

export const FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uSize;      // canvasの画素数
uniform float uPixel;    // canvasの1画素が、画面の何pxか
uniform vec2 uOrigin;    // canvasの左上(画面px)
uniform vec2 uCenter;    // 奥行きが集まる点(画面px)
uniform float uUnit;     // 画面の短い辺の半分(px)
uniform float uTime;
uniform float uTravel;   // 進んだ距離
uniform float uWarp;     // 速さ。信号が線になって流れる
uniform float uGrain;    // 1より大きいと、粗い点で描く
uniform float uStars;
uniform float uCloud;
uniform float uCircuit;
uniform vec3 uBase;
uniform vec3 uCloudA;
uniform vec3 uCloudB;
uniform vec3 uHot;
uniform vec3 uCool;

const float PI = 3.14159265;
const int LAYERS = 10;
const float SPREAD = 0.62;  // 距離1の面で、画面の短い辺の半分にあたる長さ
const float WIRE = 0.34;    // 配線の間隔
const float BIT = 0.21;     // ビットをまく間隔

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash3(vec2 p, float seed) { return hash(p + vec2(seed * 7.31, seed * 3.17)); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amp * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
    amp *= 0.5;
  }
  return sum;
}

/** 並べ方を決めた4x4の点の濃淡(Bayer)。 */
float bayer(vec2 p) {
  p = mod(floor(p), 4.0);
  vec2 low = mod(p, 2.0), high = floor(p / 2.0);
  float a = low.x * 2.0 + low.y * 3.0 - 4.0 * low.x * low.y;
  float b = high.x * 2.0 + high.y * 3.0 - 4.0 * high.x * high.y;
  return (a * 4.0 + b + 0.5) / 16.0;
}

vec3 tint(float pick) {
  if (pick > 0.93) return uHot;
  if (pick > 0.86) return uCool;
  if (pick > 0.62) return mix(uCloudA, vec3(1.0), 0.3);
  return vec3(0.86, 0.95, 0.92);
}

/** 5x5の升目で描く、星のかたち。点、＋、□、四隅だけの枠。 */
float glyph(vec2 cell, float kind) {
  vec2 m = abs(floor(cell) - 2.0);
  float outer = max(m.x, m.y);
  if (outer > 2.0) return 0.0;
  if (kind < 0.55) return step(outer, 0.5);
  if (kind < 0.8) return min(m.x, m.y) < 0.5 ? 1.0 : 0.0;
  if (kind < 0.9) return step(1.5, outer);
  return step(2.5, m.x + m.y);
}

/** 空間に散らばる画素の星。遠いものは1つの点に、近いものだけが形に見える。 */
vec3 bits(vec2 plane, float layer, float scale) {
  vec2 id = floor(plane / BIT);
  float rnd = hash3(id, layer);
  if (rnd > 0.27) return vec3(0.0);
  float pick = hash3(id + 3.7, layer);
  float beat = floor(uTime * (0.4 + pick * 1.6) + rnd * 90.0);
  float shown = step(0.12, hash(vec2(beat, pick * 50.0)));
  vec2 middle = (id + 0.25 + 0.5 * vec2(pick, hash3(id + 9.1, layer))) * BIT;
  // 1升が画面の何pxか。小さすぎるときは、1つの点にまとめる。
  float power = hash3(id + 5.3, layer);
  float unit = 0.006 * scale * (0.6 + power * power);
  vec2 offset = (plane - middle) * scale;
  float lit;
  if (unit > 1.6 * uPixel) lit = glyph(offset / unit + 2.5, hash3(id + 7.7, layer));
  else {
    vec2 far = abs(offset);
    lit = step(max(far.x, far.y), max(uPixel * 0.55, unit * 1.2)) * mix(0.25, 1.0, power);
  }
  return tint(pick) * lit * shown;
}

/** 太さが変わらない線。 */
float stroke(float away, float width) { return clamp(width + 0.5 - away / uPixel, 0.0, 1.0); }

/** 配線のうち、この場所にどれだけ密に走っているか。固まりと空白を作る。 */
float density(vec2 node, float layer) {
  return smoothstep(0.36, 0.74, noise(node * 0.21 + vec2(layer * 0.23, layer * 0.11))) * 0.75;
}

/** 線の上を流れる信号。 */
float signal(float along, float rnd) {
  float at = fract(uTime * (0.12 + rnd * 0.5) + rnd * 17.0) * 3.0 - 1.0;
  float behind = at - along;
  return step(0.0, behind) * exp(-behind * 9.0);
}

/** 縦・横・奥行きの3方向だけに曲がる、途切れ途切れの回路。 */
vec3 circuit(vec2 p, vec2 plane, float layer, float depth, float scale) {
  // 画面の中心を線が貫かないように、升目を半分ずらす。
  vec2 at = plane / WIRE + 0.5;
  float px = WIRE * scale;
  vec3 sum = vec3(0.0);

  // 面の上の、横と縦の線。
  for (int axis = 0; axis < 2; axis++) {
    vec2 q = axis == 0 ? at : at.yx;
    vec2 id = vec2(floor(q.x), floor(q.y + 0.5));
    vec2 node = axis == 0 ? id : id.yx;
    float rnd = hash3(node, layer * 2.0 + float(axis) + 0.5);
    if (rnd < density(node, layer)) {
      float line = stroke(abs(q.y - id.y) * px, 0.5);
      float along = fract(q.x);
      sum += line * (mix(uCloudA, tint(fract(rnd * 31.0)), 0.25) * 0.4 + tint(fract(rnd * 53.0)) * signal(along, fract(rnd * 97.0)) * 2.2);
    }
  }

  // 奥の面へ伸びる線。画面では、奥行きの集まる点へ向かう線になる。
  vec2 ray = p * SPREAD / WIRE;
  for (int i = 0; i < 3; i++) {
    vec2 node = floor(ray * (depth + float(i) * 0.5) + 1.0);
    float rnd = hash3(node, layer * 2.0 + 41.5);
    if (rnd > density(node, layer) * 0.8) continue;
    float reach = clamp(dot(node - 0.5, ray) / max(dot(ray, ray), 0.0001), depth, depth + 1.0);
    float away = length(ray * reach - node + 0.5) * WIRE * uUnit / (reach * SPREAD);
    float line = stroke(away, 0.5) / 1.5;
    float along = reach - depth;
    sum += line * (mix(uCloudA, tint(fract(rnd * 31.0)), 0.25) * 0.4 + tint(fract(rnd * 53.0)) * signal(along, fract(rnd * 97.0)) * (2.2 + uWarp * 2.0));
  }

  // 線の集まる所の端子。
  vec2 near = floor(at + 0.5);
  vec2 off = abs(at - near) * px;
  float pad = 0.011 * scale;
  if (hash3(near, layer + 0.3) < density(near, layer) * 0.7 && pad > uPixel * 0.8) {
    float box = max(off.x, off.y);
    sum += tint(hash3(near + 1.9, layer)) * step(box, pad) * (step(pad - max(uPixel, pad * 0.35), box) * 0.9);
  }
  return sum;
}

/** 速いときだけ、奥から四角く広がって流れる信号の列。 */
vec3 streaks(vec2 p) {
  if (uWarp < 0.01) return vec3(0.0);
  vec3 sum = vec3(0.0);
  float r = max(abs(p.x), abs(p.y));
  float angle = atan(p.y, p.x) / (2.0 * PI) + 0.5;
  for (int i = 0; i < 3; i++) {
    float lanes = 90.0 + float(i) * 70.0;
    float a = angle * lanes;
    float id = floor(a);
    float rnd = hash(vec2(id, float(i) * 9.0 + 2.0));
    float phase = fract(rnd * 7.0 + uTravel * (0.25 + rnd * 0.35));
    float head = phase * phase * 3.2;
    float tail = head * (1.0 - 0.55 * min(uWarp, 1.5));
    float along = smoothstep(tail, head, r) * step(r, head);
    float width = abs(fract(a) - 0.5) * 2.0 * PI * length(p) / lanes * uUnit / uPixel;
    // 線を細かく区切って、流れるデータに見せる。
    float cut = step(0.32, fract(log(r + 0.001) * (9.0 + rnd * 16.0) + rnd * 5.0));
    sum += tint(fract(rnd * 13.0)) * smoothstep(1.3, 0.3, width) * along * cut * step(0.45, rnd) * phase;
  }
  return sum * min(uWarp, 2.0) * uStars;
}

/** 網点で刷ったような星雲。点の並びは一定で、数だけで濃さを表す。画面を斜めに横切る帯に集まる。 */
vec3 clouds(vec2 screen) {
  float size = max(3.0, uPixel * 2.0);
  // 壁の位置が1pxに満たない分だけずれていても、点の形が崩れないように画素へそろえる。
  screen = (floor(screen / uPixel) + 0.5) * uPixel;
  vec2 spot = floor(screen / size);
  vec2 uv = ((spot + 0.5) * size - uCenter) / uUnit;
  vec2 q = uv * 0.7 + vec2(uTime * 0.006, -uTime * 0.004) + 4.2;
  vec2 bend = vec2(fbm(q + 1.7), fbm(q + 8.3));
  float body = fbm(q * 1.4 + bend * 2.6);
  float lane = dot(uv, vec2(0.5, 0.87)) + (bend.x - 0.5) * 1.6;
  float band = exp(-lane * lane * 1.5);
  float gap = smoothstep(0.62, 0.4, fbm(q * 2.4 - bend * 2.2 + 20.0));
  float light = smoothstep(0.26, 0.78, body) * mix(0.18, 1.0, band) * mix(0.12, 1.0, gap) * uCloud;
  float heat = smoothstep(0.62, 1.0, light);
  vec3 color = mix(uCloudA, uCloudB, smoothstep(0.43, 0.62, bend.y));
  color = mix(color, uHot, heat * 0.8);
  vec2 inside = fract(screen / size);
  float shape = step(max(inside.x, inside.y), 0.7);
  return color * (step(bayer(spot), light * 0.9 - 0.03) * shape * mix(0.9, 1.5, heat) + light * 0.1);
}

/** いちばん遠くにある、動かない細かな点。 */
vec3 dust(vec2 screen) {
  vec2 at = (screen - uCenter) / 17.0;
  vec2 id = floor(at);
  float rnd = hash(id + 61.3);
  if (rnd > 0.3) return vec3(0.0);
  vec2 middle = id + 0.2 + 0.6 * vec2(hash(id + 2.2), hash(id + 7.9));
  vec2 off = abs(at - middle) * 17.0;
  float beat = hash(vec2(floor(uTime * (0.3 + rnd * 3.0) + rnd * 80.0), rnd * 40.0));
  return tint(fract(rnd * 29.0)) * step(max(off.x, off.y), uPixel * 0.55) * mix(0.08, 0.4, rnd / 0.3) * step(0.1, beat);
}

void main() {
  vec2 cell = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 screen = uOrigin + cell * uPixel;
  vec2 p = (screen - uCenter) / uUnit;

  vec3 color = uBase + clouds(screen) + dust(screen) * uStars;
  float passed = floor(uTravel), rest = fract(uTravel);
  for (int i = 0; i < LAYERS; i++) {
    float layer = passed + float(i);
    float depth = float(i) + 1.0 - rest;
    float fade = smoothstep(0.1, 1.5, depth) * pow(1.0 - depth / (float(LAYERS) + 1.0), 1.7);
    float scale = uUnit / (depth * SPREAD);
    vec2 plane = p * depth * SPREAD;
    if (uStars > 0.001) color += bits(plane, layer, scale) * fade * uStars;
    if (uCircuit > 0.001) color += circuit(p, plane, layer, depth, scale) * fade * uCircuit;
  }
  color += streaks(p);

  // 明るい所をなだらかに抑える。色味が変わらないよう、いちばん強い色に合わせる。
  float peak = max(max(color.r, color.g), max(color.b, 0.0001));
  color *= (1.0 - exp(-peak * 1.35)) / peak;
  color = pow(color, vec3(0.8));
  float dot4 = bayer(cell) - 0.5;
  if (uGrain > 1.0) {
    float levels = 5.0;
    color = floor(color * levels + 0.5 + dot4 * 0.95) / levels;
  } else {
    color += dot4 / 128.0;
  }
  gl_FragColor = vec4(color, 1.0);
}
`;
