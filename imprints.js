import * as THREE from './vendor/three.module.min.js';
import { floorAt } from './village.js?v=25';
import { makeTrackStamp } from './footprints.js?v=25';
import { noise } from './noise.js';
import { SUN } from './light.js';

// Prints that are pressed into the snow. Each kind of foot has a small relief: a map of its slopes and its depth. A print has no colour of
// its own. It lights the snow that is already drawn there anew: the wall towards the sun lies dark, the far one is bright, the bottom gets
// the blue of the sky, and the rim that the foot pushed up casts its shadow in. The eye's ray is followed down into the relief.
const MARKS = ['cat', 'dog', 'boot', 'bird'], CELL = 128, DEEP = .22;
/** The low sun and the baked picture of the snow, which tells where it shines. */
export const snowLight = { value: null };

function blurred(from, r) {
  let a = from;
  for (let pass = 0; pass < 4; pass++) {
    const b = new Float32Array(a.length), across = pass % 2 === 0;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const X = across ? x + k : x, Y = across ? y : y + k;
        if (X >= 0 && Y >= 0 && X < CELL && Y < CELL) sum += a[Y * CELL + X];
      }
      b[y * CELL + x] = sum / (2 * r + 1);
    }
    a = b;
  }
  return a;
}

/** Heights of one print, 0 for the untouched snow, -1 for the deepest place; rows from the heel to the toes. */
function relief(mark) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }), inset = CELL * .10;
  ctx.drawImage(makeTrackStamp(mark, '#fff'), inset, inset, CELL - 2 * inset, CELL - 2 * inset);
  const seen = ctx.getImageData(0, 0, CELL, CELL).data, foot = new Float32Array(CELL * CELL);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) foot[(CELL - 1 - y) * CELL + x] = seen[(y * CELL + x) * 4 + 3] / 255;
  // toes and pad stand at the bottom of one hollow, for the whole foot sinks in; what it pushed aside lies round it
  const pads = blurred(foot, 3), near = blurred(foot, 6), wide = blurred(foot, 9), h = new Float32Array(CELL * CELL);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const i = y * CELL + x, hollow = THREE.MathUtils.smoothstep(near[i], .10, .55), edge = Math.min(x, y, CELL - 1 - x, CELL - 1 - y) / CELL;
    const crumbs = noise(x * .11, y * .11) - .5 + .4 * (noise(x * .27, y * .27) - .5), rim = Math.min(1, wide[i] * 4) * (1 - hollow);
    h[i] = (-.50 * hollow - .42 * pads[i] + rim * (.26 + .12 * crumbs) + .05 * crumbs * hollow) * THREE.MathUtils.smoothstep(edge, 0, .10);
  }
  return h;
}

let atlas;
function reliefs() {
  if (atlas) return atlas;
  const n = CELL * 2, data = new Uint8Array(n * n * 4), byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  MARKS.forEach((mark, k) => {
    const h = relief(mark), at = (x, y) => h[Math.max(0, Math.min(CELL - 1, y)) * CELL + Math.max(0, Math.min(CELL - 1, x))];
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const o = ((y + (k >> 1) * CELL) * n + x + (k % 2) * CELL) * 4;
      const nx = -(at(x + 1, y) - at(x - 1, y)) * CELL / 2 * DEEP, ny = -(at(x, y + 1) - at(x, y - 1)) * CELL / 2 * DEEP, l = Math.hypot(nx, ny, 1);
      data.set([byte(nx / l * .5 + .5), byte(ny / l * .5 + .5), byte(1 / l), byte(.75 + h[y * CELL + x] * .75)], o);
    }
  });
  atlas = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
  return atlas;
}

/** Room for `count` prints. With `fade` the oldest ones fill up with snow before their place is used again. */
export function makeImprints(scene, count, { fade = false, fine = true } = {}) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), kinds = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2), pressed = { value: 0 };
  geometry.setAttribute('kind', kinds);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3, toneMapped: false,
    // twice what is drawn there times this: half grey leaves the snow as it is
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
    defines: { STEPS: fine ? 12 : 5, SHADE: fine ? 9 : 4 },
    uniforms: { relief: { value: reliefs() }, light: snowLight, pressed },
    vertexShader: `
      attribute vec2 kind;
      uniform float pressed;
      varying vec3 vW, vRight, vFront;
      varying vec2 vAt, vCell;
      varying float vNew;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vRight = normalize(instanceMatrix[0].xyz);
        vFront = -normalize(instanceMatrix[2].xyz);
        vAt = uv;
        vCell = vec2(mod(kind.x, 2.0), floor(kind.x / 2.0));
        vNew = ${fade ? `1.0 - smoothstep(${(count * .62).toFixed(1)}, ${(count * .98).toFixed(1)}, pressed - kind.y)` : '1.0'};
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform sampler2D relief, light;
      varying vec3 vW, vRight, vFront;
      varying vec2 vAt, vCell;
      varying float vNew;
      vec2 gx, gy;
      vec4 seen(vec2 at) { return textureGrad(relief, (clamp(at, 0.02, 0.98) + vCell) * 0.5, gx, gy); }
      float high(vec2 at) { return (seen(at).a - 0.75) / 0.75; }
      void main() {
        gx = dFdx(vAt) * 0.5; gy = dFdy(vAt) * 0.5;
        vec3 up = normalize(cross(vRight, vFront)), eye = cameraPosition - vW;
        float far = length(eye);
        eye /= far;
        // down along the eye's ray until it meets the snow
        vec3 ray = vec3(dot(eye, vRight), dot(eye, vFront), max(0.55, dot(eye, up)));
        vec2 slip = -ray.xy / ray.z * ${DEEP.toFixed(2)} / float(STEPS), at = vAt;
        float depth = 0.0, h = high(at), last = h;
        for (int i = 0; i < STEPS; i++) {
          if (h >= depth) break;
          last = h - depth;
          depth -= 1.0 / float(STEPS);
          at += slip;
          h = high(at);
        }
        if (depth < 0.0) at -= slip * clamp((h - depth) / max(0.001, h - depth - last), 0.0, 1.0);
        vec4 own = seen(at);
        h = (own.a - 0.75) / 0.75;
        vec3 n = normalize(vec3((own.rg * 2.0 - 1.0) * vNew, max(0.05, own.b)));
        const vec3 SUNWAY = vec3(${SUN.toArray().map(v => v.toFixed(4)).join(', ')});
        vec3 sun = vec3(dot(SUNWAY, vRight), dot(SUNWAY, vFront), dot(SUNWAY, up));
        // is there snow between this place and the sun?
        float open = 1.0;
        vec2 to = sun.xy / max(0.15, sun.z) * ${DEEP.toFixed(2)};
        for (int i = 1; i <= SHADE; i++) {
          float rise = float(i) / float(SHADE) * 0.85;
          open = min(open, 1.0 - clamp((high(at + to * rise) - h - rise) * 3.5, 0.0, 1.0));
        }
        vec3 c = texture2D(light, vW.xz / 96.8 + 0.5).rgb;
        c *= c * 2.0;
        float sunny = smoothstep(0.30, 1.1, c.r - c.b * 0.55 + 0.25);
        vec3 warm = vec3(1.05, 0.72, 0.42) * sunny, sky = vec3(0.32, 0.37, 0.52);
        float flat_ = max(0.12, sun.z), hollow = 1.0 + 0.62 * min(0.0, h);
        // under the open sky the west is the brighter half, also in the shade
        float half_ = 0.62 + 0.38 * n.z + 0.42 * dot(n.xy, normalize(sun.xy + 0.0001));
        vec3 was = sky + warm, now = sky * half_ * hollow + warm * min(2.2, max(0.0, dot(n, sun)) / flat_) * open;
        vec3 f = min(pow(now / was, vec3(0.55)), 1.22) * mix(vec3(1.0), vec3(0.86, 0.94, 1.07), min(1.0, -h * 1.6) * step(h, 0.0));
        float edge = smoothstep(0.0, 0.06, min(min(vAt.x, vAt.y), min(1.0 - vAt.x, 1.0 - vAt.y)));
        gl_FragColor = vec4(mix(vec3(1.0), f, edge * vNew * exp(-far * 0.028)) * 0.5, 1.0);
      }`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = -1;
  mesh.userData.watched = true;
  scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    mesh,
    /** `facing`: where the toes point, as the animals have it. */
    press(mark, x, z, facing, size) {
      const e = .2, i = pressed.value % count;
      n.set(floorAt(x - e, z) - floorAt(x + e, z), 2 * e, floorAt(x, z - e) - floorAt(x, z + e)).normalize();
      tilt.setFromUnitVectors(up, n);
      q.setFromAxisAngle(up, facing).premultiply(tilt);
      mesh.setMatrixAt(i, m.compose(p.set(x, floorAt(x, z) + .016, z), q, s.set(size, size, size)));
      kinds.setXY(i, MARKS.indexOf(mark), pressed.value++);
      mesh.count = Math.min(count, pressed.value);
      mesh.instanceMatrix.needsUpdate = kinds.needsUpdate = true;
    },
    clear() { mesh.count = pressed.value = 0; }
  };
}
