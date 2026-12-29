import * as THREE from './vendor/three.module.min.js';
import { SUN } from './light.js';
import { effects } from './effects.js';

// The last step of a frame. The village is drawn into a picture of its own first; then lamps, windows and glints get their glow, the low
// sun sends rays past the trees, corners and paws get their soft shade, and the colours are balanced. How strongly a place glows stands in
// the picture's alpha: 1 for not at all. What is drawn over a lamp covers its glow too.
const VERTEX = 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** A picture that takes colours as the screen would, so that every material looks the same in it as without it. */
export function screenTarget(samples, depth = false) {
  const target = new THREE.WebGLRenderTarget(4, 4, { samples, stencilBuffer: true, depthBuffer: true });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  target.texture.internalFormat = 'RGBA8';
  target.texture.generateMipmaps = false;
  // three.js puts tone and colour space only on what goes to a screen, or to a headset
  target.isXRRenderTarget = true;
  if (depth) target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat);
  return target;
}

export function makePost(renderer) {
  const gl = renderer.getContext();
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const frame = screenTarget(4, true), half = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const glows = Array.from({ length: 6 }, half), shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), rays = half();
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(triangle), stage = new THREE.Scene(), eye = new THREE.Camera();
  mesh.frustumCulled = false;
  stage.add(mesh);
  stage.matrixWorldAutoUpdate = false;
  const pass = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const own = value => ({ value }), texel = own(new THREE.Vector2()), from = own(null), spread = own(1);
  const seen = own(frame.texture), depth = own(frame.depthTexture), lens = own(new THREE.Vector4()), size = own(new THREE.Vector2()), sunAt = own(new THREE.Vector3());

  const bright = pass(`
    varying vec2 at; uniform sampler2D seen; uniform vec2 texel;
    vec3 one(vec2 p) { vec4 c = texture2D(seen, p); float g = clamp(1.0 - c.a, 0.0, 1.0); return c.rgb * c.rgb * g * (1.0 + 2.5 * g); }
    void main() { gl_FragColor = vec4((one(at + texel * vec2(-0.5)) + one(at + texel * vec2(0.5)) + one(at + texel * vec2(0.5, -0.5)) + one(at + texel * vec2(-0.5, 0.5))) * 0.25, 1.0); }`, { seen, texel });
  const down = pass(`
    varying vec2 at; uniform sampler2D from; uniform vec2 texel;
    void main() {
      vec3 c = texture2D(from, at).rgb * 4.0;
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0) * texel; c += texture2D(from, at + o).rgb; }
      gl_FragColor = vec4(c / 8.0, 1.0);
    }`, { from, texel });
  const up = pass(`
    varying vec2 at; uniform sampler2D from; uniform vec2 texel; uniform float spread;
    void main() {
      vec3 c = vec3(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(from, at + vec2(x, y) * texel).rgb * float((2 - abs(x)) * (2 - abs(y)));
      gl_FragColor = vec4(c / 16.0 * spread, 1.0);
    }`, { from, texel, spread }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // lens: how wide and high one metre before the eye looks, then near and far
  const place = `
    uniform highp sampler2D depth; uniform vec4 lens;
    float metres(vec2 p) { float d = textureLod(depth, p, 0.0).r; return lens.z * lens.w / (lens.w - d * (lens.w - lens.z)); }
    // the middle of the dot at p: between two dots chance would pick one, and whole rows would come out wrong
    vec2 dot_(vec2 p) { return (floor(p * size + 0.25) + 0.5) / size; }
    vec3 spot(vec2 p) { float z = metres(p); return vec3((p * 2.0 - 1.0) * lens.xy * z, -z); }`;
  const corners = pass(`
    varying vec2 at; uniform vec2 size; ${place}
    void main() {
      vec2 mid = dot_(at);
      vec3 p = spot(mid);
      if (-p.z > 34.0) { gl_FragColor = vec4(1.0); return; }
      vec2 t = 1.0 / size;
      vec3 l = p - spot(mid - vec2(t.x, 0.0)), r = spot(mid + vec2(t.x, 0.0)) - p, d = p - spot(mid - vec2(0.0, t.y)), u = spot(mid + vec2(0.0, t.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
      float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) * 6.2832, sum = 0.0, reach = 0.55;
      for (int i = 0; i < 11; i++) {
        float k = (float(i) + 0.5) / 11.0, a = float(i) * 2.39996 + turn;
        vec2 q = dot_(mid + vec2(cos(a), sin(a)) * k * reach / lens.xy * 0.5 / max(0.6, -p.z));
        vec3 v = spot(q) - p;
        float far = length(v);
        sum += max(0.0, dot(v / max(far, 0.001), n) - 0.16) * (1.0 - smoothstep(reach * 0.5, reach * 1.5, far));
      }
      gl_FragColor = vec4(vec3(mix(max(0.0, 1.0 - sum / 11.0 * 2.5), 1.0, smoothstep(16.0, 34.0, -p.z))), 1.0);
    }`, { depth, lens, size });
  const beams = pass(`
    varying vec2 at; uniform sampler2D seen; uniform highp sampler2D depth; uniform vec3 sunAt; uniform float wide;
    void main() {
      vec2 way = (sunAt.xy - at) * 0.85;
      float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))), sum = 0.0;
      for (int i = 0; i < 28; i++) {
        float k = (float(i) + turn) / 28.0;
        vec2 p = at + way * k, off = (p - sunAt.xy) * vec2(wide, 1.0);
        if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) continue;
        sum += step(0.99999, textureLod(depth, p, 0.0).r) * exp(-dot(off, off) * 5.5) * (1.0 - 0.6 * k);
      }
      gl_FragColor = vec4(vec3(1.0, 0.55, 0.28) * sum / 28.0 * sunAt.z, 1.0);
    }`, { seen, depth, sunAt, wide: own(1) });
  const last = pass(`
    varying vec2 at; uniform sampler2D seen, glow, shade, rays; uniform vec2 size; uniform float corners, beams, glows, time, wide; ${place}
    void main() {
      vec3 c = texture2D(seen, at).rgb;
      if (corners > 0.0) {
        // the shade is worked out for every second dot: four of them, and only those that lie as far away, make a smooth one
        vec2 t = 2.0 / size;
        float here = metres(at), sum = 0.0, all = 0.0001;
        for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
          vec2 q = at + (vec2(x, y) - 0.5) * t;
          float w = 1.0 / (0.02 + abs(metres(q) - here) / here);
          sum += texture2D(shade, q).r * w; all += w;
        }
        float dark = 1.0 - sum / all;
        // shade under the evening sky is blue, not black; lamps have none
        c *= 1.0 - dark * corners * vec3(0.86, 0.78, 0.62) * smoothstep(0.4, 1.0, texture2D(seen, at).a);
      }
      vec3 light = (glows > 0.0 ? texture2D(glow, at).rgb * 0.62 * glows : vec3(0.0)) + (beams > 0.0 ? texture2D(rays, at).rgb * 0.85 : vec3(0.0));
      light = 1.0 - exp(-light);
      c = 1.0 - (1.0 - min(c, vec3(1.0))) * (1.0 - light);
      // warm lights, blue shades, and a little more depth between them
      float l = dot(c, vec3(0.30, 0.59, 0.11));
      c = mix(vec3(l), c, 1.07);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
      c += (1.0 - l) * (1.0 - l) * vec3(-0.012, -0.002, 0.018) + l * l * vec3(0.012, 0.004, -0.010);
      vec2 off = (at - 0.5) * vec2(mix(1.0, wide, 0.5), 1.0);
      c *= 1.0 - 0.24 * smoothstep(0.36, 1.05, length(off));
      // a grain finer than one step of colour, against bands in the sky
      c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`, { seen, depth, lens, size, glow: own(glows[0].texture), shade: own(shade.texture), rays: own(rays.texture), corners: own(0), beams: own(0), glows: own(0), time: own(0), wide: own(1) });

  let wide = 4, high = 4;
  const run = (material, target) => {
    mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  };
  const sun = new THREE.Vector3(), drawn = new THREE.Vector2();
  return {
    /** `corners` and `beams`: how much soft shade and sun rays, 0 for none. What shows nothing is not worked out. */
    render(scene, camera, { corners: shaded = 0, beams: rayed = 0, time = 0 } = {}) {
      renderer.getDrawingBufferSize(drawn);
      if (drawn.x !== wide || drawn.y !== high) {
        wide = drawn.x; high = drawn.y;
        const part = k => [Math.max(2, Math.round(wide / k)), Math.max(2, Math.round(high / k))];
        frame.setSize(wide, high);
        shade.setSize(...part(2));
        rays.setSize(...part(4));
        glows.forEach((g, i) => g.setSize(...part(2 << i)));
      }
      renderer.setRenderTarget(frame);
      renderer.clear();
      renderer.render(scene, camera);
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      const p = camera.projectionMatrix.elements;
      lens.value.set(1 / p[0], 1 / p[5], camera.near, camera.far);
      size.value.set(wide, high);
      const ratio = wide / high;
      texel.value.set(1 / wide, 1 / high);
      const glowing = effects.glow.value;
      if (glowing > 0) {
        run(bright, glows[0]);
        for (let i = 1; i < glows.length; i++) {
          from.value = glows[i - 1].texture;
          texel.value.set(1 / glows[i - 1].width, 1 / glows[i - 1].height);
          run(down, glows[i]);
        }
        for (let i = glows.length - 1; i > 0; i--) {
          from.value = glows[i].texture;
          texel.value.set(1 / glows[i].width, 1 / glows[i].height);
          spread.value = .85;
          run(up, glows[i - 1]);
        }
      }
      if (shaded > 0) run(corners, shade);
      sun.copy(SUN).multiplyScalar(200).add(camera.position).project(camera);
      const ahead = camera.getWorldDirection(eye.position).dot(SUN), power = rayed && rayed * THREE.MathUtils.smoothstep(ahead, .35, .85);
      if (power > 0) {
        sunAt.value.set(sun.x * .5 + .5, sun.y * .5 + .5, power * 1.7);
        beams.uniforms.wide.value = ratio;
        run(beams, rays);
      }
      last.uniforms.corners.value = shaded;
      last.uniforms.glows.value = glowing;
      last.uniforms.beams.value = power;
      last.uniforms.time.value = time % 7;
      last.uniforms.wide.value = ratio;
      run(last, null);
      renderer.autoClear = auto;
    }
  };
}

/** For light that is added to the picture and glows by itself; the shader's alpha says how strongly. */
export const SHINING = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
