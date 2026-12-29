import * as THREE from './vendor/three.module.min.js';
import { KINDS, WAYS } from './matter-kinds.js';
import { picture } from './models.js';
import { range } from './detail.js';
import { effects } from './effects.js';

// Physically based surfaces. The light that lies on a thing is in its colours already (see art/light.mjs). This works out what the relief
// of its material does to that light, and what the material sends back: the sun as a highlight, the sky or the room as a sheen, each as
// wide and as strong as its roughness and its metal make it.
const SIZE = 512, SIDE = 4;
export const matter = { fine: true, map: { value: null } };
export const matterUniforms = { matterMap: matter.map, matterRange: range, matterOn: effects.materials, roomsOn: effects.rooms };

/** Reads the two pictures into one stack: slope aside, slope up, tone, roughness. */
export async function loadMatter(lowPower, smooth = 1) {
  matter.fine = !lowPower;
  const size = lowPower ? 256 : SIZE, wide = size * SIDE, data = new Uint8Array(size * size * 4 * KINDS.length);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = wide;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pictures = await Promise.all(['matter_n.jpg', 'matter_c.jpg'].map(name => picture(name)));
  pictures.forEach((from, n) => {
    ctx.drawImage(from.image, 0, 0, wide, wide);
    from.dispose();
    const seen = ctx.getImageData(0, 0, wide, wide).data;
    KINDS.forEach((_, k) => {
      const X = k % SIDE * size, Y = Math.floor(k / SIDE) * size;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const to = ((k * size + y) * size + x) * 4 + n * 2, at = ((Y + y) * wide + X + x) * 4;
        data[to] = seen[at];
        data[to + 1] = seen[at + 1];
      }
    });
  });
  const map = new THREE.DataArrayTexture(data, size, size, KINDS.length);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = lowPower ? 1 : smooth;
  map.needsUpdate = true;
  matter.map.value = map;
}

const f = v => v.toFixed(4), table = (name, pick) => `const vec4 ${name}[${KINDS.length}] = vec4[](${KINDS.map(k => `vec4(${pick(k).map(v => f(v ?? 0)).join(', ')})`).join(', ')});`;

/** For the vertex shader: `kind` holds the material (4 bits), the way of the grain (4 bits) and a number of the piece (8 bits). */
export const matterVertex = `
  attribute float kind;
  varying float vKind, vPiece, vShines;
  varying vec3 vWay;
  const vec3 WAYS[${WAYS.length}] = vec3[](${WAYS.map(w => `vec3(${w.map(f).join(', ')})`).join(', ')});
  const float GRAIN[${KINDS.length}] = float[](${KINDS.map(k => k.grain ? '1.0' : '0.0').join(', ')});
  void readKind() {
    float own = mod(kind, 256.0);
    vKind = mod(own, 16.0);
    vWay = WAYS[int(own / 16.0 + 0.01)];
    vPiece = floor(kind / 256.0);
    float way = floor(own / 16.0 + 0.01);
    vShines = GRAIN[int(vKind)] > 0.5 ? 0.0 : way;
    if (vShines > 0.5) vWay = WAYS[0];
  }`;

/** Highlights and mirrors, for either kind of shader. */
export const glintShader = `
  /** A highlight of one light (GGX). */
  float glint(vec3 n, vec3 look, vec3 way, float rough, float f0) {
    vec3 h = normalize(look + way);
    float a = rough * rough, a2 = a * a, nl = max(0.0, dot(n, way)), nv = max(0.05, dot(n, look)), nh = max(0.0, dot(n, h)), d = nh * nh * (a2 - 1.0) + 1.0;
    float bow = f0 + (1.0 - f0) * pow(1.0 - max(0.0, dot(look, h)), 5.0);
    return min(12.0, a2 / (3.1416 * d * d) * 0.25 / mix(nl * nv, 1.0, a * 0.5 + 0.02) * nl * bow);
  }
  /** How much of what lies around comes back: straight on, and at the edge. */
  float mirror(float nv, float rough, float f0) {
    vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float b = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
    return max(0.0, f0 * (-1.04 * b + r.z) + 1.04 * b + r.w);
  }`;

export const matterFragment = () => `
  ${matter.fine ? '#define FINE_MATTER' : ''}
  ${glintShader}
  precision highp sampler2DArray;
  uniform sampler2DArray matterMap;
  uniform float matterRange, matterOn, roomsOn;
  ${table('LOOK', k => [k.scale, k.bump, k.tone, k.vary])}
  ${table('BODY', k => [k.rough, k.shine, k.metal, k.sheen])}
  /** The relief of a material at p, on a face that looks to n, with the grain along a. It bends n; back come tone and roughness, half each for none. */
  vec2 carve(int k, vec3 p, inout vec3 n, vec3 a, float piece, float much) {
    much *= matterOn;
    if (much < 0.02) return vec2(0.5);
    vec4 look = LOOK[k];
    vec3 e = normalize(abs(a.y) < 0.9 ? cross(a, vec3(0.0, 1.0, 0.0)) : vec3(1.0, 0.0, 0.0)), g = cross(a, e);
    vec3 q = vec3(dot(p, e), dot(p, g), dot(p, a)) * look.x, dx = dFdx(q), dy = dFdy(q), m = abs(vec3(dot(n, e), dot(n, g), dot(n, a)));
    // no two boards are cut from the same place of the tree
    q += fract(piece * vec3(0.37, 0.61, 0.83));
    vec2 side = vec2(0.0), looks = vec2(0.0);
    vec3 bent = vec3(0.0), w;
    #ifdef FINE_MATTER
      w = pow(m, vec3(5.0));
      w /= w.x + w.y + w.z;
      w = max(vec3(0.0), w - 0.08);
      w /= w.x + w.y + w.z;
    #else
      w = m.x >= m.y && m.x >= m.z ? vec3(1.0, 0.0, 0.0) : m.y >= m.z ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
    #endif
    vec4 t;
    if (w.x > 0.0) { t = textureGrad(matterMap, vec3(q.yz, float(k)), dx.yz, dy.yz); side = t.xy * 2.0 - 1.004; bent += w.x * (g * side.x + a * side.y); looks += w.x * t.zw; }
    if (w.y > 0.0) { t = textureGrad(matterMap, vec3(q.xz, float(k)), dx.xz, dy.xz); side = t.xy * 2.0 - 1.004; bent += w.y * (e * side.x + a * side.y); looks += w.y * t.zw; }
    if (w.z > 0.0) { t = textureGrad(matterMap, vec3(q.xy, float(k)), dx.xy, dy.xy); side = t.xy * 2.0 - 1.004; bent += w.z * (e * side.x + g * side.y); looks += w.z * t.zw; }
    n = normalize(n + (bent - n * dot(n, bent)) * look.y * much);
    return mix(vec2(0.5), looks, much);
  }
  float roughOf(int k, float seen) { return clamp(BODY[k].x + (seen - 0.5) * 2.0 * LOOK[k].w, 0.05, 1.0); }
  /** The sky of this evening for a mirror that is more or less dull; \`west\` points to the sun, level. */
  vec3 skyIn(vec3 d, vec2 west, float rough) {
    float up = sqrt(max(0.0, d.y)), sunny = max(0.0, dot(normalize(d.xz + 0.0001), west));
    sunny *= sunny * (1.0 - up);
    vec3 sky = vec3(0.36, 0.38, 0.62) + vec3(-0.17, -0.06, 0.13) * up + vec3(0.85, 0.32, 0.02) * sunny;
    // below the horizon lies the snow
    return mix(vec3(0.33, 0.34, 0.50), sky, smoothstep(-0.12 - 0.5 * rough, 0.04 + 0.5 * rough, d.y));
  }
  vec3 roomIn(vec3 d, float rough) {
    return mix(vec3(0.20, 0.115, 0.065), vec3(0.52, 0.36, 0.24), smoothstep(-0.6, 0.8, d.y)) + vec3(1.5, 0.85, 0.36) * pow(max(0.0, dot(d, vec3(0.42, 0.40, 0.814))), mix(40.0, 3.0, rough)) * (1.0 - 0.75 * rough);
  }`;

/**
 * For a thing with its light in its colours. All ways are those of the model itself: `sunWay` and `look` were turned to it, and `turn`
 * (cosine, sine) turns a way back to the world. `open`: how much of the sun gets there.
 */
export const matterBaked = room => `
  /** Behind a lit window: walls, floor and ceiling where the eye's ray meets them, a lamp, and here and there a small tree. */
  vec3 roomBehind(vec3 p, vec3 n, vec3 eye) {
    vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n)), big = vec3(2.7, 3.05, 2.6), d = vec3(-dot(eye, t), -eye.y, max(0.05, dot(eye, n)));
    vec2 q = vec2(dot(p, t) + 40.0, p.y + 0.02), cell = floor(q / big.xy);
    vec3 o = vec3(q - cell * big.xy, 0.0), k = (step(0.0, d) * big - o) / (abs(d) + 0.0001) * sign(d + 0.00001);
    float own = fract(sin(dot(cell + floor(n.xz * 3.0 + 0.5) * 7.0, vec2(12.9898, 78.233))) * 43758.5453), far = min(k.x, min(k.y, k.z));
    vec3 hit = o + d * far, lamp = vec3(mix(0.7, 2.0, own), 2.2, 1.5), c = mix(vec3(0.95, 0.62, 0.34), vec3(0.86, 0.50, 0.30), step(0.5, own));
    if (k.y < k.x && k.y < k.z) c = d.y > 0.0 ? vec3(0.85, 0.66, 0.44) : vec3(0.42, 0.22, 0.10);
    else if (k.z < k.x) {
      // a picture on the far wall, and the boards below it
      vec2 frame = abs(hit.xy - vec2(big.x - lamp.x, 1.72)) - vec2(0.34, 0.26);
      c = mix(c, vec3(0.32, 0.17, 0.09), 1.0 - smoothstep(0.0, 0.03, max(frame.x, frame.y)));
      c = mix(c, vec3(0.30, 0.42, 0.36), 1.0 - smoothstep(-0.07, -0.04, max(frame.x, frame.y)));
      c *= hit.y < 0.95 ? 0.72 : 1.0;
    }
    vec3 to = lamp - hit;
    c *= 0.34 + 1.9 / (0.75 + dot(to, to));
    float near = dot(lamp - o, d) / dot(d, d), miss = length(o + d * near - lamp);
    if (near < far + 0.3) c += vec3(1.0, 0.72, 0.36) * (1.6 * (1.0 - smoothstep(0.08, 0.13, miss)) + 0.25 * exp(-miss * 4.0));
    if (own > 0.42) {
      // the tree stands a step behind the glass
      vec3 s = o + d * (0.9 / d.z);
      float up = (s.y - 0.35) / 1.5, side = abs(s.x - (big.x - lamp.x)), bough = (1.0 - up) * 0.52 * (0.78 + 0.22 * fract(up * 5.0 + 0.2));
      if (up > 0.0 && up < 1.0 && side < bough) {
        vec2 g = fract(s.xy * 7.0) - 0.5;
        c = vec3(0.05, 0.11, 0.06) + vec3(1.0, 0.62, 0.24) * (1.0 - smoothstep(0.08, 0.20, length(g + 0.2 * sin(floor(s.yx * 7.0) * 9.0)))) * 1.2;
      }
    }
    return c;
  }
  vec3 matterLight(vec3 c, vec3 p, vec3 plain, vec3 a, float kind, float piece, float shines, float open, vec3 sunWay, vec3 look, vec2 turn, float away) {
    int k = int(kind + 0.5);
    float near = 1.0 - smoothstep(0.45, 1.0, away / (${room ? '18.0' : '42.0'} * clamp(matterRange, 0.15, 1.0)));
    if (k < 1 || dot(plain, plain) < 0.1) return c;
    ${room ? '' : `if (shines > 1.5 && roomsOn > 0.0) c = mix(c, dot(c, vec3(0.4, 0.5, 0.1)) * 1.75 * roomBehind(p, normalize(plain), normalize(look)), roomsOn * (1.0 - smoothstep(26.0, 52.0, away)));`}
    if (matterOn <= 0.0) return c;
    #ifndef FINE_MATTER
      // a small device works this out only for what is near
      if (near <= 0.0) return c;
    #endif
    vec3 eye = normalize(look), flat_ = normalize(plain), n = flat_;
    // a thin leaf or a hem may be seen from behind
    if (dot(n, eye) < 0.0) n = flat_ = normalize(n - 1.02 * dot(n, eye) * eye);
    vec2 seen = carve(k, p, n, a, piece, near);
    float rough = roughOf(k, seen.y), nv = max(0.0, dot(n, eye));
    vec4 body = BODY[k];
    ${room ? `
      // lamps and hearth are somewhere above and before what one sees
      vec3 from = normalize(eye * 0.55 + vec3(0.25, 0.8, 0.2));
      vec3 much = vec3((0.42 + max(0.0, dot(n, from))) / (0.42 + max(0.0, dot(flat_, from))));
    ` : `
      vec3 sun = vec3(2.55, 1.52, 0.86) * open, air = vec3(0.30, 0.33, 0.55), west = normalize(vec3(sunWay.x, 0.35, sunWay.z));
      float now = 0.62 + 0.30 * n.y + 0.34 * dot(n, west), was = 0.62 + 0.30 * flat_.y + 0.34 * dot(flat_, west);
      vec3 much = (air * max(0.15, now) + sun * max(0.0, (dot(n, sunWay) + 0.10) / 1.10)) / (air * max(0.15, was) + sun * max(0.0, (dot(flat_, sunWay) + 0.10) / 1.10));
    `}
    vec3 lit = c * min(vec3(2.4), much) * (1.0 + (seen.x - 0.5) * 2.0 * LOOK[k].z);
    vec3 back = reflect(-eye, n), d = vec3(turn.x * back.x + turn.y * back.z, back.y, turn.x * back.z - turn.y * back.x);
    vec3 around = ${room ? 'roomIn(d, rough)' : `skyIn(d, normalize(vec2(turn.x * sunWay.x + turn.y * sunWay.z, turn.x * sunWay.z - turn.y * sunWay.x)), rough)`};
    // a dark corner has nothing to mirror
    float bright = dot(c, vec3(0.35, 0.5, 0.15)), clear = ${room ? 'smoothstep(0.0, 0.10, bright)' : 'max(0.45 + 0.55 * open, 0.5) * smoothstep(0.0, 0.06, bright)'};
    vec3 hue = mix(vec3(1.0), c / max(0.02, max(c.r, max(c.g, c.b))), body.z);
    vec3 extra = around * mirror(nv, rough, body.y) * hue * clear;
    ${room ? 'extra += vec3(1.5, 0.95, 0.5) * hue * glint(n, eye, from, max(0.16, rough), body.y) * 0.30 * clear;' : 'if (open > 0.02) extra += sun * hue * glint(n, eye, sunWay, max(0.12, rough), body.y) * 1.3;'}
    // loose threads and crystals catch light at the edge
    extra += lit * body.w * pow(1.0 - nv, 3.0) * 0.8;
    #ifdef FINE_MATTER
      ${room ? '' : `if (k == 1 && away < 14.0) {
        vec3 cell = floor(p * 40.0), part = fract(p * 40.0) - 0.5;
        float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        extra += vec3(1.4, 1.2, 1.05) * smoothstep(0.985, 1.0, fract(h * 17.0 + dot(eye, vec3(3.1, 2.3, 4.7)) * 1.6)) * step(dot(part, part), 0.10) * step(0.6, h) * (0.10 + open) * exp(-away * 0.20);
      }`}
    #endif
    lit = lit * (1.0 - 0.62 * body.z) + extra;
    #ifndef FINE_MATTER
      lit = mix(c, lit, near);
    #endif
    return mix(c, lit, matterOn);
  }`;
