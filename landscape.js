import * as THREE from './vendor/three.module.min.js';
import { cottages, floorAt, frozenLake, isLakeIce, lakeEdge, lampPosts, pathDistance, villageBeeches, villageFirs, hollies, snowbanks } from './village.js?v=28';
import { nearChasePath, stones as places } from './yard.js';
import { pines } from './forest.js';
import { noise } from './noise.js';
import { SUN, clock, bakedMaterial, shadeAt } from './light.js';
import { geometryOf, loadModel, picture, standing, thin } from './models.js';
import { crownMaterial, leavesFor, makeGrass, whole } from './foliage.js';
import { levelsOf, range } from './detail.js';
import { snowLight } from './imprints.js';
import { mirrored } from './mirror.js';
import { SHINING } from './post.js';
import { loadMatter, matterFragment, matterUniforms } from './matter.js';
import { makeBlownThings, windShader, windUniforms } from './wind.js';

const TONE = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
const skyLook = `
  uniform sampler2D sky;
  vec3 skyTo(vec3 d) {
    float high = asin(clamp(d.y, -1.0, 1.0));
    vec2 at = vec2(atan(d.z, d.x) / 6.2831853, pow(clamp((high + 0.10) / 1.6707963, 0.0, 1.0), 0.6667));
    vec3 c = texture2D(sky, at).rgb;
    return c * c * 2.0;
  }`;

async function makeSky(scene) {
  const map = await picture('sky.jpg', { mips: false, flip: true });
  map.wrapS = THREE.RepeatWrapping;
  const moon = new THREE.Vector3(.76, .30, .58).normalize();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(235, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { sky: { value: map }, moon: { value: moon } },
    vertexShader: `
      varying vec3 way;
      void main() { way = position; gl_Position = (projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0)).xyww; gl_Position.z *= 0.99999; }`,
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
        gl_FragColor = vec4(c, 1.0 - clamp((max(c.r, c.g) - 1.05) * 0.5, 0.0, 0.5));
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
    ...SHINING, uniforms: { clock },
    vertexShader: `
      attribute float size;
      uniform float clock;
      varying float power;
      void main() {
        gl_Position = (projectionMatrix * viewMatrix * vec4(position * 230.0 + cameraPosition, 1.0)).xyww;
        gl_Position.z *= 0.99998;
        power = 0.75 + 0.25 * sin(clock * (1.0 + size) + position.x * 90.0);
        gl_PointSize = 2.4 + size * 2.2;
      }`,
    fragmentShader: `
      varying float power;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = max(0.0, 1.0 - length(p)), ray = max(0.0, 1.0 - 7.0 * abs(p.x * p.y)) * d;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * power * (d * d * 0.8 + ray * 0.35), 0.5 * d * d);
      }`
  }));
  stars.renderOrder = -19;
  stars.frustumCulled = false;
  scene.add(stars);
  return map;
}

const stream = `
      // fine snow that a gust drives over the ground in long threads
      float stream(vec2 at, sampler2D grain) {
        vec2 q = vec2(dot(at, WINDWAY) * 0.045 - clock * 0.30, dot(at, vec2(-WINDWAY.y, WINDWAY.x)) * 0.34 + 0.05 * sin(dot(at, WINDWAY) * 0.8 - clock * 1.1));
        return smoothstep(0.50, 0.74, texture2D(grain, q).r) * smoothstep(0.12, 0.7, gustAt(at));
      }`;
async function makeGround(scene, lowPower) {
  const [light, grain] = await Promise.all([picture('snow.jpg', { smooth: lowPower ? 4 : 8 }), picture('grain.jpg', { repeat: true, smooth: lowPower ? 2 : 8 }), loadMatter(lowPower, 8)]);
  snowLight.value = light;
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
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...windUniforms, ...matterUniforms, light: { value: light }, grain: { value: grain } },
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
      ${matterFragment()}
      ${windShader}${stream}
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
        c *= 1.0 + g * amount * 0.7;
        // the crust: its small slopes turn to the sun or away from it, and it shines a little towards one who looks into the light
        vec3 look = (cameraPosition - vW) / far;
        float near = 1.0 - smoothstep(0.4, 1.0, far / (30.0 * max(0.15, matterRange)));
        if (near > 0.0) {
          vec4 crust = texture(matterMap, vec3(q.yx * 0.62, 1.0));
          #ifdef FINE_MATTER
            crust = mix(crust, texture(matterMap, vec3(q * 0.17, 1.0)), 0.45);
          #endif
          const vec3 SUNWAY = vec3(${SUN.toArray().map(v => v.toFixed(4)).join(', ')});
          vec2 lean = (crust.xy * 2.0 - 1.004) * 0.42 * near;
          vec3 n = normalize(vec3(lean.y * 0.62 + lean.x * 0.78, 1.0, lean.x * 0.62 - lean.y * 0.78));
          vec3 warm = vec3(0.92, 0.55, 0.31) * sunny, air = vec3(0.30, 0.34, 0.52);
          c *= (air * (1.0 + 0.5 * dot(n, vec3(-0.857, 0.0, -0.514))) + warm * max(0.0, dot(n, SUNWAY)) / SUNWAY.y) / (air + warm);
          c += vec3(2.55, 1.52, 0.86) * sunny * glint(n, look, SUNWAY, 0.38 + 0.30 * crust.w, 0.03) * near;
        }
        c += (c * 0.35 + vec3(0.17, 0.15, 0.17)) * stream(vW.xz, grain) * exp(-far * 0.03);
        #ifdef FINE
          // single flakes that lie just so and send the sun to the eye
          vec2 cell = floor(vW.xz * 34.0);
          float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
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
  return { light, grain };
}

async function makeLake(scene, sky, { light: snowLight, grain }) {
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
  const ice_ = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, sky: { value: sky }, light: { value: snowLight }, grain: { value: grain }, ...windUniforms, ...matterUniforms, mirrorMap: mirrored.map, mirrorWay: mirrored.way, mirrorOn: mirrored.on },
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
      uniform sampler2D map, light, grain, mirrorMap;
      uniform mat4 mirrorWay;
      uniform float mirrorOn;
      ${matterFragment()}
      ${skyLook}
      ${windShader}${stream}
      #include <fog_pars_fragment>
      void main() {
        vec2 at = (vW.xz - vec2(${lake.x.toFixed(2)}, ${lake.z.toFixed(2)})) / 20.0 + 0.5;
        vec3 ice = texture2D(map, at).rgb;
        ice = pow(ice, vec3(2.2));
        vec3 falls = texture2D(light, vW.xz / 96.8 + 0.5, 3.0).rgb;
        falls *= falls * 2.15;
        float frost = smoothstep(0.10, 0.62, dot(ice, vec3(0.3, 0.5, 0.2)));
        vec3 look = normalize(vW - cameraPosition), n;
        vec4 skin = texture(matterMap, vec3(vW.xz * 0.45, 10.0));
        n = normalize(vec3(ice.r * 0.10 - 0.03 + (skin.x - 0.502) * 0.16, 1.0, ice.g * 0.10 - 0.04 + (skin.y - 0.502) * 0.16));
        vec3 r = reflect(look, n);
        r.y = abs(r.y) + 0.02;
        float edge = 0.10 + 0.90 * pow(1.0 - max(0.0, -look.y), 4.0);
        // breath and old scratches make it dull in places
        float dull = clamp(0.10 + 0.45 * frost + 0.22 * skin.w, 0.08, 0.8);
        vec3 around = skyTo(r);
        if (mirrorOn > 0.0) {
          vec4 q = mirrorWay * vec4(vW, 1.0);
          vec2 m = q.xy / q.w + n.xz * vec2(0.55, 0.9) * 0.35;
          // dull ice spreads what it mirrors, most of all up and down
          vec3 sum = vec3(0.0);
          for (int i = 0; i < 6; i++) { float a = float(i) - 2.5; sum += texture2D(mirrorMap, m + vec2(0.0012 * sin(a * 5.0), 0.0040 * a) * (0.35 + 2.6 * dull)).rgb; }
          sum = pow(sum / 6.0, vec3(2.2));
          // back from the colours of the screen to light
          sum = min(vec3(4.0), sum * 1.05 / (1.12 - sum));
          around = mix(around, sum, mirrorOn);
          edge = max(edge, 0.30 * mirrorOn);
        }
        vec3 c = mix(ice * falls * 1.15 + vec3(0.01, 0.03, 0.06), around, edge * (1.0 - 0.72 * frost) * (1.0 - 0.35 * dull));
        c += vec3(2.55, 1.52, 0.86) * smoothstep(0.5, 1.1, falls.r) * glint(n, -look, vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}), dull, 0.04);
        c = mix(c, falls * 0.95 + 0.08, 0.62 * stream(vW.xz, grain) * exp(-length(vW - cameraPosition) * 0.03));
        gl_FragColor = vec4(c, 1.0 - clamp((max(c.r, c.g) - 1.5) * 0.16, 0.0, 0.4));
        #include <fog_fragment>
        ${TONE}
      }`
  }));
  scene.add(ice_);
  scene.add(await standing('shore', bakedMaterial()));
  return ice_;
}

/** Evergreens, beeches and hollies. Near, a tree has every needle or leaf; then its boughs; then lighter copies of them; far off, a simple fir. */
async function plantTrees(scene, lowPower, detail) {
  const [far, tree, ...rest] = await Promise.all(['pine', 'christmas_tree', 'fir_1', 'fir_2', 'fir_3', 'beech_1', 'beech_2', 'holly'].map(loadModel));
  const reach = { needles: { x: 34, y: 95 }, beech: { x: 36, y: 100 }, holly: { x: 22, y: 62 } };
  const list = [
    ...villageFirs.map((fir, i) => ({ ...fir, kind: 'needles', name: i ? `fir_${i % 3 + 1}` : 'christmas_tree', model: i ? rest[i % 3] : tree, size: i ? fir.height / 8 : 1, much: i ? 1 : 1.6, simple: i > 0 })),
    ...villageBeeches.map((beech, i) => ({ ...beech, kind: 'beech', name: `beech_${i % 2 + 1}`, model: rest[3 + i % 2], size: beech.height / 8 })),
    ...hollies.map(holly => ({ ...holly, kind: 'holly', name: 'holly', model: rest[5] }))
  ];
  const wholes = new Map();
  const trees = list.map(({ x, z, kind, name, model, size, much, simple }) => {
    if (!wholes.has(model)) wholes.set(model, levelsOf(whole(model), kind === 'holly' ? [.07, .15] : kind === 'beech' ? [.05, .10, .2, .4] : [.10, .2, .4]));
    const root = new THREE.Group(), levels = [...wholes.get(model)];
    root.position.set(x, floorAt(x, z), z);
    root.scale.setScalar(size);
    const crown = new THREE.Mesh(levels[0].geometry, crownMaterial(reach[kind], kind)), leaves = leavesFor(model, name, kind, lowPower, reach[kind], much);
    crown.userData.watched = true;
    root.add(crown, leaves.mesh);
    let plain = null;
    if (simple) {
      plain = new THREE.Mesh(geometryOf(far.parts[0]), farMaterial ??= bakedMaterial({ sway: true }));
      plain.userData.watched = true;
      plain.visible = false;
      root.add(plain);
    }
    scene.add(root);
    // a tablet leaves out the finest copy of the trees that have the most twigs
    return { x, z, size, root, crown, leaves, plain, levels, least: lowPower && levels.length > 2 && kind !== 'needles' ? 1 : 0, at: 0, bare: 180 };
  });
  return (camera, tall, burst, time, reduced) => {
    const focal = tall / 2 * camera.projectionMatrix.elements[5], pixels = 1.5 / range.value;
    for (const t of trees) {
      const { x, z, size, root, crown, leaves, plain, levels } = t, away = Math.hypot(x - camera.position.x, z - camera.position.z), cell = Math.max(.5, away - 2) * pixels / focal / size;
      let level = t.least;
      while (level + 1 < levels.length && levels[level + 1].cell < cell * (level + 1 <= t.at ? 1.1 : 1)) level++;
      if (level !== t.at || crown.geometry !== levels[level].geometry) crown.geometry = levels[t.at = level].geometry;
      leaves.follow(away);
      if (plain) {
        plain.visible = away > t.bare * range.value + (plain.visible ? -1.5 : 0);
        crown.visible = !plain.visible;
      }
      const age = burst && Math.abs(burst.tree.x - x) + Math.abs(burst.tree.z - z) < .1 ? time - burst.start : 9;
      const shake = !reduced && age >= 0 && age < 1.8 ? Math.exp(-age * 3) * .045 : 0;
      root.rotation.set(shake * Math.sin(age * 21), 0, shake * Math.cos(age * 24));
    }
  };
}
let farMaterial;

async function plantHills(scene, lowPower, detail) {
  scene.add(await standing('hills', bakedMaterial({ air: .66 })));
  scene.add(await standing('rim', bakedMaterial()));
  const near = await loadModel('fir_2'), q = new THREE.Quaternion();
  const items = pines.map(([x, y, z, size, turn]) => {
    const slim = .86 + .3 * (turn / 6.3), k = .88 + .24 * noise(x, z);
    return { x, y: y + size * 4, z, size, color: new THREE.Color().setRGB(k, k, k * 1.04),
      matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(0, turn * .16 - .5, 0)), new THREE.Vector3(size * slim, size, size * slim)) };
  });
  detail.crowd(scene, items, [{ geometry: thin(whole(near), .13) }, { geometry: thin(whole(near), .24), from: 46 }, { geometry: thin(whole(near), .75), from: 95 }, { geometry: thin(whole(near), 1.3), from: 165 }],
    bakedMaterial({ air: .74, sway: true }), { r: 5 });
}

/** Stones in the garden. What stands in the shade is given the colour of the shade. */
async function plantStones(scene, detail) {
  const rocks = await Promise.all(['rock_1', 'rock_2'].map(loadModel)), q = new THREE.Quaternion(), here = {}, stones = [[], []];
  for (const { x, y, z, size, turn, kind } of places) {
    const { sun, lamp } = shadeAt(x, z, here);
    stones[kind].push({ x, y, z, size, color: new THREE.Color().setRGB(.44 + .56 * sun + .5 * lamp, .54 + .46 * sun + .25 * lamp, .82 + .18 * sun),
      matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(size, size, size)) });
  }
  const material = bakedMaterial();
  stones.forEach((list, k) => list.length && detail.crowd(scene, list, levelsOf(geometryOf(rocks[k].parts[0]), [.12, .26, .5]), material, { r: 2 }));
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
    ...SHINING, uniforms: { map: { value: softDot() }, clock, tall: { value: 700 } },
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
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.20) * a * a * 0.50 * power, 0.0);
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
  const time = { value: 0 }, tall = { value: 700 }, blown = { value: new THREE.Vector2() };
  const flakes = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time, tall, blown, map: { value: softDot() } },
    vertexShader: `
      uniform float time, tall;
      uniform vec2 blown;
      varying float power;
      void main() {
        vec3 box = vec3(30.0, 15.0, 30.0), kind = fract(position * 37.0);
        vec3 p = position * box + vec3(time * (0.35 + 0.3 * kind.x), -time * (0.55 + 0.5 * kind.y), time * 0.22);
        p.xz += blown * (0.75 + 0.5 * kind.z);
        p.x += 0.35 * sin(time * (0.7 + kind.z) + kind.x * 40.0);
        p.z += 0.35 * cos(time * (0.6 + kind.x) + kind.z * 40.0);
        p = mod(p - cameraPosition, box) - box * 0.5;
        vec4 v = viewMatrix * vec4(p + cameraPosition, 1.0);
        gl_Position = projectionMatrix * v;
        float d = length(v.xyz);
        // a few come close to the eye, too near to be sharp
        float close = step(0.985, kind.z) * (1.0 - smoothstep(1.4, 3.4, d));
        power = mix(smoothstep(0.6, 2.2, d) * (1.0 - smoothstep(11.0, 15.0, d)) * 0.85, 0.30 * smoothstep(0.35, 0.9, d), close);
        gl_PointSize = clamp((0.030 + 0.045 * kind.z) * tall * projectionMatrix[1][1] * 0.5 / d * (1.0 + 1.6 * close), 1.5, mix(22.0, 90.0, close));
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float power;
      void main() { gl_FragColor = vec4(1.0, 0.95, 0.93, texture2D(map, gl_PointCoord).a * power); }`
  }));
  flakes.frustumCulled = false;
  flakes.renderOrder = 6;
  scene.add(flakes);
  return { flakes, time, tall, blown };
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
      void main() {
        // more than one: a clod, with an edge and a side in the shade
        float solid = smoothstep(1.0, 2.0, vTone.a);
        // no two alike, and none of them round
        vec2 to = gl_PointCoord - 0.5;
        float edge = 1.0 + solid * 0.18 * sin(atan(to.y, to.x) * 3.0 + vTone.r * 190.0) * sin(atan(to.y, to.x) * 2.0 + vTone.g * 310.0);
        gl_FragColor = vec4(vTone.rgb * mix(vec3(1.0), vec3(0.72, 0.79, 0.93), solid * smoothstep(0.42, 0.72, gl_PointCoord.y * 0.8 + gl_PointCoord.x * 0.2)), min(1.0, vTone.a * texture2D(map, clamp(0.5 + to * edge, 0.0, 1.0)).a));
      }`
  }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  let next = 0, busy = false;
  return {
    tall,
    /** `fall`: metres a second faster each second. `grow`: metres a second. */
    puff(x, y, z, { vx = 0, vy = 0, vz = 0, fall = 0, size: wide = .1, grow = 0, life = 1, alpha = .5, color = [.86, .90, 1] }) {
      live[next] = { x, y, z, vx, vy, vz, fall, wide, grow, life, alpha, color, age: 0 };
      next = (next + 1) % count;
      busy = points.visible = true;
    },
    move(dt) {
      if (!busy) return;
      busy = false;
      for (let i = 0; i < count; i++) {
        const p = live[i];
        if (!p || (p.age += dt) >= p.life) { live[i] = null; size[i] = 0; tone[i * 4 + 3] = 0; continue; }
        busy = true;
        const slow = Math.exp(-dt * 1.2);
        p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow - p.fall * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = p.age / p.life;
        at.set([p.x, p.y, p.z], i * 3);
        size[i] = p.wide + p.grow * p.age;
        tone.set([...p.color, p.alpha * Math.min(1, t * 8) * (1 - t) ** 1.3], i * 4);
      }
      points.visible = busy;
      for (const name of ['position', 'size', 'tone']) geometry.attributes[name].needsUpdate = true;
    }
  };
}

export async function makeLandscape(scene, lowPower, detail) {
  const [sky, light] = await Promise.all([makeSky(scene), makeGround(scene, lowPower)]);
  const [trees, ice] = await Promise.all([plantTrees(scene, lowPower, detail), makeLake(scene, sky, light), plantHills(scene, lowPower, detail), plantStones(scene, detail)]);
  const post = await loadModel('lantern');
  detail.crowd(scene, lampPosts.map(([x, z]) => ({ x, y: floorAt(x, z), z, size: 1, matrix: new THREE.Matrix4().makeTranslation(x, floorAt(x, z), z) })), levelsOf(geometryOf(post.parts[0])), bakedMaterial(), { r: 2.6 });
  const grass = makeGrass(scene, lowPower, (x, z) => nearChasePath(x, z, 1.55)), blown = makeBlownThings(scene, lowPower, softDot());
  return { trees, grass, blown, ice };
}
