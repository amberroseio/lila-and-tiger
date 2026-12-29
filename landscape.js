import * as THREE from './vendor/three.module.min.js';
import { cottages, floorAt, frozenLake, isLakeIce, lakeEdge, lampPosts, pathDistance, villageFirs, snowbanks } from './village.js?v=22';
import { courses } from './runner-course.js?v=13';
import { pines } from './forest.js';
import { noise } from './noise.js';
import { SUN, clock, bakedMaterial, shadeAt } from './light.js';
import { geometryOf, loadModel, picture, standing, thinOf } from './models.js';

const TONE = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const skyLook = `
  uniform sampler2D sky;
  vec3 skyTo(vec3 d) {
    float high = asin(clamp(d.y, -1.0, 1.0));
    vec2 at = vec2(atan(d.z, d.x) / 6.2831853, pow(clamp((high + 0.10) / 1.6707963, 0.0, 1.0), 0.6667));
    vec3 c = texture2D(sky, at).rgb;
    return c * c * 2.0;
  }`;

export function nearChasePath(x, z, width) {
  return Object.values(courses).some(course => course.segments.some(segment => {
    const dx = x - segment.x, dz = z - segment.z;
    const along = -Math.sin(segment.yaw) * dx - Math.cos(segment.yaw) * dz;
    const across = Math.cos(segment.yaw) * dx - Math.sin(segment.yaw) * dz;
    return along > -.85 && along < segment.length + .85 && Math.abs(across) < width;
  }));
}

async function makeSky(scene) {
  const map = await picture('sky.jpg', { mips: false, flip: true });
  map.wrapS = THREE.RepeatWrapping;
  const moon = new THREE.Vector3(.76, .30, .58).normalize();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(235, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sky: { value: map }, moon: { value: moon } },
    vertexShader: `
      varying vec3 way;
      void main() { way = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }`,
    fragmentShader: `
      varying vec3 way;
      uniform vec3 moon;
      ${skyLook}
      float lump(vec2 p) { return sin(p.x * 3.1 + 1.7) * sin(p.y * 2.7) + 0.6 * sin(p.x * 6.3 - p.y * 5.1); }
      void main() {
        vec3 d = normalize(way), c = skyTo(d);
        vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0))), up = cross(side, moon);
        vec2 q = vec2(dot(d, side), dot(d, up)) / 0.042;
        float r = length(q), front = step(0.0, dot(d, moon));
        c += vec3(0.42, 0.40, 0.42) * exp(-r * 0.55) * 0.55 * front;
        c = mix(c, vec3(1.75, 1.62, 1.42) * (0.90 + 0.10 * lump(q * 1.3)), (1.0 - smoothstep(0.94, 1.03, r)) * front * 0.94);
        gl_FragColor = vec4(c, 1.0);
        ${TONE}
      }`
  }));
  dome.renderOrder = -20;
  dome.frustumCulled = false;
  scene.add(dome);

  const count = 230, at = new Float32Array(count * 3), size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = noise(i, 82) * Math.PI * 2, y = .30 + noise(i, 50) * .68, r = Math.sqrt(1 - y * y);
    at.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    size[i] = (.5 + 1.6 * noise(i, 9) ** 3) * (Math.cos(a) * r * SUN.x + Math.sin(a) * r * SUN.z > .1 ? .45 : 1);
  }
  // the first star of Christmas stands over the garden
  at.set(new THREE.Vector3(.10, .52, -.85).normalize().toArray(), 0);
  size[0] = 5;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { clock },
    vertexShader: `
      attribute float size;
      uniform float clock;
      varying float power;
      void main() {
        gl_Position = projectionMatrix * viewMatrix * vec4(position * 230.0 + cameraPosition, 1.0);
        power = 0.75 + 0.25 * sin(clock * (1.0 + size) + position.x * 90.0);
        gl_PointSize = 2.4 + size * 2.2;
      }`,
    fragmentShader: `
      varying float power;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = max(0.0, 1.0 - length(p)), ray = max(0.0, 1.0 - 7.0 * abs(p.x * p.y)) * d;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * power * (d * d * 0.8 + ray * 0.35), 1.0);
      }`
  }));
  stars.renderOrder = -19;
  stars.frustumCulled = false;
  scene.add(stars);
  return map;
}

async function makeGround(scene, lowPower) {
  const [light, grain] = await Promise.all([picture('snow.jpg', { smooth: lowPower ? 4 : 8 }), picture('grain.jpg', { repeat: true, smooth: lowPower ? 2 : 8 })]);
  const n = lowPower ? 76 : 122, wide = 96.8, geometry = new THREE.PlaneGeometry(wide, wide, n, n).rotateX(-Math.PI / 2), at = geometry.attributes.position;
  const half = wide / n / 2;
  for (let i = 0; i < at.count; i++) {
    let x = at.getX(i), z = at.getZ(i), sunk = 0;
    // under a house the snow lies below the floor; the edge of that hole runs inside the walls
    for (const c of cottages) {
      const dx = Math.abs(x - c.x) - c.w / 2, dz = Math.abs(z - c.z) - c.d / 2;
      if (dx > half || dz > half) continue;
      if (dx > -half) x = c.x + Math.sign(x - c.x) * c.w / 2;
      if (dz > -half) z = c.z + Math.sign(z - c.z) * c.d / 2;
      if (dx <= -half && dz <= -half) sunk = .6;
    }
    at.setXYZ(i, x, floorAt(x, z) - sunk, z);
  }
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const ground = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    fog: true, defines: lowPower ? {} : { FINE: 1 },
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), light: { value: light }, grain: { value: grain } },
    vertexShader: `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vW = position;
        vec4 mvPosition = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vW;
      uniform sampler2D light, grain;
      #include <fog_pars_fragment>
      void main() {
        vec3 c = texture2D(light, vW.xz / ${wide.toFixed(1)} + 0.5).rgb;
        c *= c * 2.0;
        float far = length(vW - cameraPosition), sunny = smoothstep(0.30, 1.1, c.r - c.b * 0.55 + 0.25);
        vec2 q = vec2(vW.x * 0.62 - vW.z * 0.78, vW.x * 0.78 + vW.z * 0.62);
        float g = texture2D(grain, q * 0.36).r - 0.5;
        float amount = (0.45 + 0.95 * sunny) * exp(-far * 0.045);
        #ifdef FINE
          g += (texture2D(grain, q.yx * 1.27 + 0.3).r - 0.5) * 0.7 * exp(-far * 0.16);
        #endif
        c *= 1.0 + g * amount;
        #ifdef FINE
          // single flakes that lie just so and send the sun to the eye
          vec2 cell = floor(vW.xz * 34.0);
          float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 look = (cameraPosition - vW) / far;
          float lit = smoothstep(0.985, 1.0, fract(h * 17.0 + dot(look, vec3(3.1, 2.3, 4.7)) * 1.6));
          vec2 in1 = fract(vW.xz * 34.0) - 0.5;
          c += vec3(1.5, 1.25, 1.05) * lit * step(length(in1), 0.36) * step(0.55, h) * (0.12 + sunny) * exp(-far * 0.20);
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
        ${TONE}
      }`
  }));
  scene.add(ground);
  return light;
}

async function makeLake(scene, sky, snowLight) {
  const map = await picture('ice.jpg', { smooth: 8 }), lake = frozenLake, points = [lake.x, lake.y + .052, lake.z], index = [], sides = 72;
  for (const ring of [.6, 1.02]) for (let i = 0; i < sides; i++) {
    const e = lakeEdge(i * 2 * Math.PI / sides);
    points.push(lake.x + (e.x - lake.x) * ring, lake.y + .045, lake.z + (e.z - lake.z) * ring);
  }
  for (let i = 0; i < sides; i++) {
    const a = 1 + i, b = 1 + (i + 1) % sides;
    index.push(0, b, a, a, b, a + sides, b, b + sides, a + sides);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  scene.add(new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, sky: { value: sky }, light: { value: snowLight } },
    vertexShader: `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vW = position;
        vec4 mvPosition = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vW;
      uniform sampler2D map, light;
      ${skyLook}
      #include <fog_pars_fragment>
      void main() {
        vec2 at = (vW.xz - vec2(${lake.x.toFixed(2)}, ${lake.z.toFixed(2)})) / 20.0 + 0.5;
        vec3 ice = texture2D(map, at).rgb;
        ice = pow(ice, vec3(2.2));
        vec3 falls = texture2D(light, vW.xz / 96.8 + 0.5, 3.0).rgb;
        falls *= falls * 2.15;
        float frost = smoothstep(0.10, 0.62, dot(ice, vec3(0.3, 0.5, 0.2)));
        vec3 look = normalize(vW - cameraPosition), n = normalize(vec3(ice.r * 0.10 - 0.03, 1.0, ice.g * 0.10 - 0.04));
        vec3 r = reflect(look, n);
        r.y = abs(r.y) + 0.02;
        float edge = 0.10 + 0.90 * pow(1.0 - max(0.0, -look.y), 4.0);
        vec3 c = mix(ice * falls * 1.15 + vec3(0.01, 0.03, 0.06), skyTo(r), edge * (1.0 - 0.72 * frost));
        c += vec3(1.7, 1.0, 0.5) * pow(max(0.0, dot(r, ${`vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`})), 160.0) * smoothstep(0.5, 1.1, falls.r) * 1.4;
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
        ${TONE}
      }`
  })));
  scene.add(await standing('shore', bakedMaterial()));
}

/** The firs of the village. Far away a tree is a simple one; near, it has every bough. */
async function plantFirs(scene, lowPower) {
  const material = bakedMaterial({ sway: true }), [far, tree, ...near] = await Promise.all(['pine', 'christmas_tree', 'fir_1', 'fir_2', 'fir_3'].map(loadModel));
  const firs = villageFirs.map((fir, i) => {
    const root = new THREE.Group(), size = i ? fir.height / 8 : 1;
    root.position.set(fir.x, floorAt(fir.x, fir.z), fir.z);
    root.scale.set(size, size, size);
    const close = new THREE.Mesh(geometryOf((i ? near[i % 3] : tree).parts[0]), material);
    root.add(close);
    let simple = null;
    if (i || lowPower) {
      simple = new THREE.Mesh(i ? geometryOf(far.parts[0]) : thinOf(tree.parts[0], .2), material);
      simple.visible = false;
      root.add(simple);
    }
    scene.add(root);
    return { fir, root, close, simple };
  });
  const limit = lowPower ? 22 : 60;
  return (camera, burst, time, reduced) => {
    for (const { fir, root, close, simple } of firs) {
      if (simple) {
        const d = Math.hypot(fir.x - camera.position.x, fir.z - camera.position.z), was = close.visible;
        close.visible = d < (fir === villageFirs[0] ? 13 : limit) + (was ? 1.5 : 0);
        simple.visible = !close.visible;
      }
      const age = burst && Math.abs(burst.tree.x - fir.x) + Math.abs(burst.tree.z - fir.z) < .1 ? time - burst.start : 9;
      const shake = !reduced && age >= 0 && age < 1.8 ? Math.exp(-age * 3) * .045 : 0;
      root.rotation.set(shake * Math.sin(age * 21), 0, shake * Math.cos(age * 24));
    }
  };
}

async function plantHills(scene) {
  scene.add(await standing('hills', bakedMaterial({ air: .66 })));
  scene.add(await standing('rim', bakedMaterial()));
  const model = await loadModel('pine'), geometry = geometryOf(model.parts[0]), material = bakedMaterial({ air: .74 }), groups = new Map();
  for (const pine of pines) {
    const key = Math.floor((Math.atan2(pine[2], pine[0]) / Math.PI / 2 + .5) * 12);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(pine);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
  for (const group of groups.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, group.length);
    group.forEach(([x, y, z, size, turn], i) => {
      const slim = .86 + .3 * (turn / 6.3), k = .88 + .24 * noise(x, z);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(0, turn * .16 - .5, 0)), new THREE.Vector3(size * slim, size, size * slim)));
      mesh.setColorAt(i, tint.setRGB(k, k, k * 1.04));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

/** Dry grass through the snow, and stones in the garden. What stands in the shade is given the colour of the shade. */
async function plantSmall(scene, lowPower) {
  const [grass, ...rocks] = await Promise.all(['grass', 'rock_1', 'rock_2'].map(loadModel)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color(), here = {};
  const field = (part, material, list) => {
    const cells = new Map();
    for (const item of list) {
      const key = Math.floor(item.x / 24) + '/' + Math.floor(item.z / 24);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
    for (const cell of cells.values()) {
      const mesh = new THREE.InstancedMesh(geometryOf(part), material, cell.length);
      cell.forEach(({ x, z, down = 0, turn, size, tall = 1 }, i) => {
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, floorAt(x, z) - down, z), q.setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(size, size * tall, size)));
        const { sun, lamp } = shadeAt(x, z, here);
        mesh.setColorAt(i, tint.setRGB(.44 + .56 * sun + .5 * lamp, .54 + .46 * sun + .25 * lamp, .82 + .18 * sun));
      });
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  };
  const free = (x, z, gap) => !isLakeIce(x, z) && Math.hypot(x - frozenLake.x, z - frozenLake.z) > 9.4 &&
    !cottages.some(c => Math.abs(x - c.x) < c.w / 2 + gap && Math.abs(z - c.z) < c.d / 2 + gap) && !snowbanks.some(b => Math.hypot(x - b.x, z - b.z) < 2.4);
  const blades = [];
  for (let i = 0; i < (lowPower ? 900 : 1800); i++) {
    const x = (noise(i, 31.24) - .5) * 88, z = (noise(i, 53.92) - .5) * 86, path = pathDistance(x, z), thick = noise(x * .14 + 7, z * .14);
    if (path < 1.75 || thick < .55 || nearChasePath(x, z, 1.55) || !free(x, z, 1.0)) continue;
    blades.push({ x, z, down: .06, turn: i * 2.4, size: .45 + noise(i, 76) * .65, tall: .8 + noise(i, 12) * .5 });
  }
  const twoSided = bakedMaterial({ sway: false });
  twoSided.side = THREE.DoubleSide;
  field(grass.parts[0], twoSided, blades);
  const stones = [[], []];
  for (let i = 0; i < 134; i++) {
    const ring = i / 133 * Math.PI * 4, radius = 5 + noise(i, 31) * 13, x = Math.cos(ring) * radius, z = -25 + Math.sin(ring) * radius * .53;
    if (nearChasePath(x, z, 1.68) || !free(x, z, .6)) continue;
    if (lowPower && i % 2) continue;
    stones[i % 2 && !lowPower ? 1 : i >> 1 & 1].push({ x, z, down: .04, turn: noise(i, 3) * 1.4 - .7, size: (pathDistance(x, z) > 1.4 ? .30 : .10) + noise(i, 42) * .20 });
  }
  const rockMaterial = bakedMaterial();
  stones.forEach((list, k) => list.length && field(rocks[k].parts[0], rockMaterial, list));
}

let dot;
export function softDot() {
  if (dot) return dot;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'), fall = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  fall.addColorStop(0, 'rgba(255,255,255,1)');
  fall.addColorStop(.35, 'rgba(255,255,255,.55)');
  fall.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, 64, 64);
  return dot = new THREE.CanvasTexture(canvas);
}

/** Lamps shine a little into the air round them. [x, y, z, size] */
export function addHalos(scene, list) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => l.slice(0, 3)), 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(list.map(l => l[3]), 1));
  const halos = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, clock, tall: { value: 700 } },
    vertexShader: `
      attribute float size;
      uniform float clock, tall;
      varying float power;
      void main() {
        vec4 p = viewMatrix * vec4(position, 1.0);
        p.xyz *= 1.0 - 0.18 / max(0.4, -p.z);
        gl_Position = projectionMatrix * p;
        power = (0.93 + 0.07 * sin(clock * 5.0 + position.x * 7.0)) * exp(p.z * 0.012) * smoothstep(0.4, 2.0, -p.z);
        gl_PointSize = min(300.0, size * tall * projectionMatrix[1][1] * 0.5 / -p.z);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float power;
      void main() {
        float a = texture2D(map, gl_PointCoord).a;
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.20) * a * a * 0.62 * power, 1.0);
      }`
  }));
  scene.add(halos);
  return halos;
}

/** Falling snow: the same flakes for ever, in a box that goes with the eye. The graphics chip moves them. */
export function makeSnowfall(scene, lowPower) {
  const count = lowPower ? 420 : 1300, seeds = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) seeds[i] = noise(i * .77 + 3, 5.5 + i % 3);
  for (let i = 0; i < count; i++) seeds.set([(i * .61803) % 1, (i * .75488) % 1, (i * .56984) % 1], i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const time = { value: 0 }, tall = { value: 700 };
  const flakes = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, tall, map: { value: softDot() } },
    vertexShader: `
      uniform float time, tall;
      varying float power;
      void main() {
        vec3 box = vec3(30.0, 15.0, 30.0), kind = fract(position * 37.0);
        vec3 p = position * box + vec3(time * (0.35 + 0.3 * kind.x), -time * (0.55 + 0.5 * kind.y), time * 0.22);
        p.x += 0.35 * sin(time * (0.7 + kind.z) + kind.x * 40.0);
        p.z += 0.35 * cos(time * (0.6 + kind.x) + kind.z * 40.0);
        p = mod(p - cameraPosition, box) - box * 0.5;
        vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0);
        gl_Position = projectionMatrix * v;
        float d = length(v.xyz);
        power = smoothstep(0.6, 2.2, d) * (1.0 - smoothstep(11.0, 15.0, d)) * 0.85;
        gl_PointSize = clamp((0.030 + 0.045 * kind.z) * tall * projectionMatrix[1][1] * 0.5 / d, 1.5, 22.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float power;
      void main() { gl_FragColor = vec4(1.0, 0.95, 0.93, texture2D(map, gl_PointCoord).a * power); }`
  }));
  flakes.frustumCulled = false;
  flakes.renderOrder = 6;
  scene.add(flakes);
  return { flakes, time, tall };
}

/** Little clouds: breath, kicked snow, smoke, snow out of the trees. */
export function makePuffs(scene, count = 150) {
  const at = new Float32Array(count * 3), size = new Float32Array(count), tone = new Float32Array(count * 4), live = Array.from({ length: count }, () => null);
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, n] of [['position', at, 3], ['size', size, 1], ['tone', tone, 4]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, n).setUsage(THREE.DynamicDrawUsage));
  const tall = { value: 700 };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: softDot() }, tall },
    vertexShader: `
      attribute float size;
      attribute vec4 tone;
      uniform float tall;
      varying vec4 vTone;
      void main() {
        vec4 p = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        vTone = tone;
        gl_PointSize = min(260.0, size * tall * projectionMatrix[1][1] * 0.5 / max(0.2, -p.z));
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying vec4 vTone;
      void main() { gl_FragColor = vec4(vTone.rgb, vTone.a * texture2D(map, gl_PointCoord).a); }`
  }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  let next = 0;
  return {
    tall,
    /** `fall`: metres a second faster each second. `grow`: metres a second. */
    puff(x, y, z, { vx = 0, vy = 0, vz = 0, fall = 0, size: wide = .1, grow = 0, life = 1, alpha = .5, color = [.86, .90, 1] }) {
      live[next] = { x, y, z, vx, vy, vz, fall, wide, grow, life, alpha, color, age: 0 };
      next = (next + 1) % count;
    },
    move(dt) {
      for (let i = 0; i < count; i++) {
        const p = live[i];
        if (!p || (p.age += dt) >= p.life) { live[i] = null; size[i] = 0; tone[i * 4 + 3] = 0; continue; }
        const slow = Math.exp(-dt * 1.2);
        p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow - p.fall * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = p.age / p.life;
        at.set([p.x, p.y, p.z], i * 3);
        size[i] = p.wide + p.grow * p.age;
        tone.set([...p.color, p.alpha * Math.min(1, t * 8) * (1 - t) ** 1.3], i * 4);
      }
      for (const name of ['position', 'size', 'tone']) geometry.attributes[name].needsUpdate = true;
    }
  };
}

/** Where cats have walked there are prints, until many newer ones have been made. */
export function makePrints(scene, count = 220) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const pad = (x, y, rx, ry) => {
    ctx.fillStyle = 'rgba(255,240,230,.50)';
    ctx.beginPath(); ctx.ellipse(x - 1.5, y - 1.2, rx + 2.2, ry + 2.2, 0, 0, 7); ctx.fill();
  };
  const hole = (x, y, rx, ry) => {
    ctx.fillStyle = 'rgba(38,52,104,.80)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
  };
  const all = [[32, 40, 12, 10], [15, 27, 5, 6.5], [26, 17, 5, 7], [39, 17, 5, 7], [50, 27, 5, 6.5]];
  all.forEach(p => pad(...p));
  all.forEach(p => hole(...p));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }), count);
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
  scene.add(mesh);
  let next = 0;
  return (x, z, facing, size) => {
    const e = .2, y = floorAt(x, z);
    n.set(floorAt(x - e, z) - floorAt(x + e, z), 2 * e, floorAt(x, z - e) - floorAt(x, z + e)).normalize();
    tilt.setFromUnitVectors(up, n);
    q.setFromAxisAngle(up, facing).premultiply(tilt);
    mesh.setMatrixAt(next, m.compose(p.set(x, y + .018, z), q, s.set(size, 1, size)));
    next = (next + 1) % count;
    mesh.instanceMatrix.needsUpdate = true;
  };
}

export async function makeLandscape(scene, lowPower) {
  const [sky, light] = await Promise.all([makeSky(scene), makeGround(scene, lowPower)]);
  const [firs] = await Promise.all([plantFirs(scene, lowPower), makeLake(scene, sky, light), plantHills(scene), plantSmall(scene, lowPower)]);
  const post = await loadModel('lantern'), posts = new THREE.InstancedMesh(geometryOf(post.parts[0]), bakedMaterial(), lampPosts.length), m = new THREE.Matrix4();
  lampPosts.forEach(([x, z], i) => posts.setMatrixAt(i, m.makeTranslation(x, floorAt(x, z), z)));
  posts.frustumCulled = false;
  scene.add(posts);
  return { firs };
}
