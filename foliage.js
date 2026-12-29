import * as THREE from './vendor/three.module.min.js';
import { cottages, edge, floorAt, frozenLake, isLakeIce, lakeEdge, pathDistance, snowbanks, villageBeeches, villageFirs } from './village.js?v=26';
import { bakedMaterial, shadeAt, SUN } from './light.js';
import { glintShader } from './matter.js';
import { geometryOf, kindAt } from './models.js';
import { noise } from './noise.js';
import { range } from './detail.js';
import { windShader, windUniforms } from './wind.js';

// Needles and leaves on the trees near the camera. A tree's own model stays as the inside of its crown, and here its green faces are
// strewn with leaves, each a small shape with its own turn and tone. They lie in a shuffled order, so a tree further off draws the first
// few of the same leaves, each of them wider, and no leaf jumps as one comes near.
const KINDS = {
  needles: { count: [3400, 12000], long: [.30, .25], half: [.021, .0125], off: .04, wild: .55, shape: 'needles', dark: .62 },
  beech: { count: [2200, 7000], long: [.17, .13], half: [.052, .036], off: .09, wild: 1, shape: 'leaf', dark: .72 },
  holly: { count: [700, 2400], long: [.12, .095], half: [.036, .026], off: .03, wild: .8, shape: 'leaf', dark: .62 }
};
// along the leaf, aside in half widths, aside in lengths, lifted
const SHAPES = {
  needles: { corners: [[0, -1, 0, 0], [0, 1, 0, 0], [.95, 0, -.3, 0], [0, -1, 0, 0], [0, 1, 0, 0], [1, 0, .22, .5]], faces: [0, 1, 2, 3, 4, 5] },
  leaf: { corners: [[0, 0, 0, 0], [.45, -1, 0, 1], [.45, 1, 0, 1], [1, 0, 0, -1]], faces: [0, 1, 3, 0, 3, 2] }
};
const LEFT = [.36, .14], GLOSS = { needles: '0.50', beech: '0.62', holly: '0.30' };
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const f = v => v.toFixed(4);
/** The share of the leaves that is left at a distance; the shader works out the same. */
const keep = (d, near, far) => d < near ? 1 + (LEFT[0] - 1) * smooth(near * .3, near, d) : LEFT[0] + (LEFT[1] - LEFT[0]) * smooth(near, far, d);

/** Several parts as one geometry; `foliage` tells the crown from the wood. */
export function whole(model) {
  const parts = model.parts.map(p => ({ p, g: geometryOf(p), green: p.name === 'needles' || p.name === 'leaves' ? 1 : 0 })), corners = parts.reduce((n, q) => n + q.p.corners, 0);
  const position = new Float32Array(corners * 3), color = new Uint8Array(corners * 3), foliage = new Uint8Array(corners), normal = new Int8Array(corners * 4), kind = new Uint16Array(corners), open = new Uint8Array(corners), index = [];
  let at = 0;
  for (const { p, g, green } of parts) {
    position.set(g.attributes.position.array, at * 3);
    for (let i = 0; i < p.corners; i++) {
      for (let a = 0; a < 3; a++) color[(at + i) * 3 + a] = p.color[i * 4 + a];
      for (let a = 0; a < 3; a++) normal[(at + i) * 4 + a] = p.normal[i * 4 + a];
      foliage[at + i] = green;
      kind[at + i] = kindAt(p, i);
      open[at + i] = p.normal[i * 4 + 3] * 2;
    }
    for (const i of p.index) index.push(i + at);
    at += p.corners;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3, true));
  geometry.setAttribute('foliage', new THREE.BufferAttribute(foliage, 1));
  geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(normal, 4), 3, 0, true));
  geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
  geometry.setAttribute('open', new THREE.BufferAttribute(open, 1, true));
  geometry.setIndex(index);
  return geometry;
}

/** All leaves of one model: foot, colour (with the light of the place it grows from) and `leaf`, from the foot to the point and its place in the order. */
function strew(model, kind, lowPower, much = 1) {
  const k = KINDS[kind], pick = pair => pair[lowPower ? 0 : 1], count = Math.round(pick(k.count) * much), { corners, faces: ends } = SHAPES[k.shape], per = corners.length;
  const part = model.parts.find(p => p.name === 'needles' || p.name === 'leaves'), P = geometryOf(part).attributes.position.array, C = part.color, I = part.index;
  const upto = new Float32Array(I.length / 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3(), way = new THREE.Vector3(), across = new THREE.Vector3(), point = new THREE.Vector3(), foot = new THREE.Vector3();
  let sum = 0, state = 7919, top = 0;
  const random = () => { state = Math.imul(state ^ (state >>> 15), 2246822519) + 1831565813 | 0; return ((state ^ (state >>> 13)) >>> 0) / 4294967296; };
  for (let i = 0; i < I.length; i += 3) {
    a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3).sub(a); c.fromArray(P, I[i + 2] * 3).sub(a);
    // more of them out at the ends of the boughs, where one sees them against the snow
    upto[i / 3] = sum += b.cross(c).length() * (kind === 'needles' ? .25 + Math.hypot(a.x, a.z) : 1);
    top = Math.max(top, a.y);
  }
  const at = new Float32Array(count * per * 3), tint = new Uint8Array(count * per * 3), leaf = new Float32Array(count * per * 4), face = new Int8Array(count * per * 4), index = new Uint32Array(count * ends.length);
  for (let i = 0; i < count; i++) {
    const aim = random() * sum;
    let low = 0, high = upto.length - 1;
    while (low < high) { const mid = low + high >> 1; if (upto[mid] < aim) low = mid + 1; else high = mid; }
    const [p, q, r] = [I[low * 3], I[low * 3 + 1], I[low * 3 + 2]];
    let u = random(), v = random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    a.fromArray(P, p * 3); b.fromArray(P, q * 3); c.fromArray(P, r * 3);
    foot.set(0, 0, 0).addScaledVector(a, w).addScaledVector(b, u).addScaledVector(c, v);
    up.crossVectors(b.sub(a), c.sub(a)).normalize();
    out.set(foot.x, kind === 'needles' ? 0 : foot.y - top * .55, foot.z).normalize();
    foot.addScaledVector(up, k.off * random());
    way.set(random() - .5, random() - .5, random() - .5).multiplyScalar(2 * k.wild).add(out);
    if (kind === 'needles') { way.addScaledVector(up, -way.dot(up) * .6); way.y -= .22; } else { way.addScaledVector(up, .25); way.y -= .35; }
    way.normalize();
    across.crossVectors(way, up);
    if (across.lengthSq() < 1e-4) across.set(1, 0, 0);
    across.normalize();
    point.crossVectors(across, way);
    const size = .65 + .7 * random(), long = pick(k.long) * size, half = pick(k.half) * size, tone = .62 + .85 * random(), frost = kind !== 'beech' && random() < .16 ? .30 : 0, warm = .94 + .12 * random();
    corners.forEach(([along, wide, splay, lift], n) => {
      const o = i * per + n, aside = wide * half + splay * long, high = lift * half * .35 - along * along * long * .1, shade = tone * (.72 + .55 * along);
      foot.toArray(at, o * 3);
      for (let e = 0; e < 3; e++) {
        const light = ((C[p * 4 + e] * w + C[q * 4 + e] * u + C[r * 4 + e] * v) / 255) ** 2 * shade * (e ? e === 2 ? 2 - warm : 1 : warm);
        // the ends of some are white with rime
        tint[o * 3 + e] = Math.min(255, Math.round(255 * Math.sqrt(light + frost * along * along * [.75, .80, 1][e] * (.35 + light * 4))));
        leaf[o * 4 + e] = way.getComponent(e) * along * long + across.getComponent(e) * aside + point.getComponent(e) * high;
      }
      leaf[o * 4 + 3] = (i + .5) / count;
      // where its flat side looks, and the sun at its foot
      for (let e = 0; e < 3; e++) face[o * 4 + e] = Math.round(point.getComponent(e) * 127);
      face[o * 4 + 3] = part.normal[p * 4 + 3];
    });
    ends.forEach((n, e) => { index[i * ends.length + e] = i * per + n; });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3, true));
  geometry.setAttribute('leaf', new THREE.BufferAttribute(leaf, 4));
  geometry.setAttribute('face', new THREE.BufferAttribute(face, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = geometryOf(part).boundingSphere ?? (geometryOf(part).computeBoundingSphere(), geometryOf(part).boundingSphere);
  geometry.userData = { count, per: ends.length };
  return geometry;
}

const strewn = new Map();
/** Leaves for one tree. Give it to `follow` with the distance each frame. */
export function leavesFor(model, name, kind, lowPower, reach, much) {
  if (!strewn.has(name)) strewn.set(name, strew(model, kind, lowPower, much));
  const all = strewn.get(name), geometry = new THREE.BufferGeometry();
  // the same numbers for every tree of the kind, but each draws as many of them as it needs
  for (const key of Object.keys(all.attributes)) geometry.setAttribute(key, all.attributes[key]);
  geometry.setIndex(all.index);
  geometry.boundingSphere = all.boundingSphere;
  const mesh = new THREE.Mesh(geometry, leafMaterial(reach, kind));
  mesh.userData.watched = true;
  mesh.visible = false;
  return { mesh, follow(metres) {
    const away = metres / range.value;
    mesh.visible = away < reach.y;
    if (mesh.visible) geometry.setDrawRange(0, Math.ceil(all.userData.count * keep(away, reach.x, reach.y)) * all.userData.per);
  } };
}

const reachShader = ({ x, y }) => `
  float leafAway = distance((modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, cameraPosition.xz) / viewRange;
  float leafKeep = leafAway < ${f(x)} ? mix(1.0, ${f(LEFT[0])}, smoothstep(${f(x * .3)}, ${f(x)}, leafAway)) : mix(${f(LEFT[0])}, ${f(LEFT[1])}, smoothstep(${f(x)}, ${f(y)}, leafAway));`;
const materials = new Map();
function patched(key, options, change) {
  if (!materials.has(key)) {
    const material = bakedMaterial(options), before = material.onBeforeCompile;
    material.onBeforeCompile = shader => { before(shader); shader.uniforms.viewRange = range; change(shader); };
    material.customProgramCacheKey = () => key;
    material.side = THREE.DoubleSide;
    materials.set(key, material);
  }
  return materials.get(key);
}
function leafMaterial(reach, kind) {
  return patched(`leaves-${kind}-${reach.x}-${reach.y}`, { sway: true, surface: false }, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 leaf, face;\nuniform float viewRange;\n${glintShader}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${reachShader(reach)}
        vec3 leafAt = (modelMatrix * vec4(position, 1.0)).xyz;
        float leafSize = clamp((leafKeep - leaf.w) / (0.12 * leafKeep), 0.0, 1.0) * min(2.4, inversesqrt(leafKeep)) * (1.0 - smoothstep(0.78, 1.0, leafAway / ${f(reach.y)}));
        float leafBeat = clock * 5.0 + leaf.w * 900.0, leafGust = gustAt(leafAt.xz);
        vec3 leafBlown = vec3(sin(leafBeat), cos(leafBeat * 1.31), sin(leafBeat * 0.83)) * length(leaf.xyz) * (0.06 + 0.34 * leafGust) * windForce;
        leafBlown.xz += WINDWAY * length(leaf.xyz) * leafGust * ${kind === 'beech' ? '0.7' : '0.35'};
        transformed += (leaf.xyz + leafBlown) * leafSize;
        // the low sun comes through a leaf that hangs before it
        vColor.rgb *= 1.0 + ${kind === 'beech' ? '1.1' : '0.5'} * pow(max(0.0, dot(normalize(leafAt - cameraPosition), vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)}))), 3.0);
        // wax on a leaf throws back the sun and the sky, on whichever side one sees
        vec3 leafLook = normalize(cameraPosition - leafAt), leafFace = normalize(mat3(modelMatrix) * face.xyz);
        leafFace *= dot(leafFace, leafLook) < 0.0 ? -1.0 : 1.0;
        vColor.rgb += (vec3(2.55, 1.52, 0.86) * face.w * glint(leafFace, leafLook, vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)}), ${GLOSS[kind]}, 0.04)
          + vec3(0.24, 0.31, 0.58) * mirror(max(0.0, dot(leafFace, leafLook)), ${GLOSS[kind]}, 0.04) * (0.3 + 0.7 * leaf.w)) * 0.8;`);
  });
}
/** For the inside of a crown: darker while leaves hang before it. */
export function crownMaterial(reach, kind) {
  return patched(`crown-${kind}-${reach.x}-${reach.y}`, { sway: true }, shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float foliage;\nuniform float viewRange;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${reachShader(reach)}
        vColor.rgb *= mix(1.0, ${f(KINDS[kind].dark)}, foliage * (1.0 - smoothstep(0.5, 0.95, leafAway / ${f(reach.y)})));`);
  });
}

/** One tuft: some blades with joints. x: aside, y: way up, and `blade`: foot x, foot z, turn, own number. */
function tuft(blades, joints) {
  const p = [], blade = [], index = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.4, r = Math.sqrt((b + .4) / blades) * .17, first = p.length / 3, tell = () => blade.push(Math.cos(a) * r, Math.sin(a) * r, noise(b * 3.1, 2.2), noise(b * 1.7, 8.8));
    for (let j = 0; j < joints; j++) for (const s of [-1, 1]) { p.push(s, j / joints, 0); tell(); }
    p.push(0, 1, 0); tell();
    for (let j = 0; j + 1 < joints; j++) { const k = first + j * 2; index.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    index.push(first + joints * 2 - 2, first + joints * 2 - 1, first + joints * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4));
  geometry.setIndex(index);
  return geometry;
}

/**
 * Winter grass, every blade its own. It grows in clumps where the snow is thin: along walls, round the lake, in the open meadow. `clear`
 * tells whether a place must stay free.
 */
export function makeGrass(scene, lowPower, clear) {
  const step = lowPower ? .52 : .34, near = 26, reach = 96, cell = 8, cells = new Map(), here = {}, land = edge - 1;
  const n = Math.floor(land * 2 / step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + noise(i * 1.31, j * 1.17)) * step - land, z = (j + noise(j * 1.23 + 40, i * 1.41)) * step - land;
    let wall = 9;
    for (const c of cottages) wall = Math.min(wall, Math.max(Math.abs(x - c.x) - c.w / 2, Math.abs(z - c.z) - c.d / 2));
    if (wall < .28) continue;
    const e = lakeEdge(Math.atan2(z - frozenLake.z, x - frozenLake.x)), rim = Math.hypot(x - frozenLake.x, z - frozenLake.z) / Math.hypot(e.x - frozenLake.x, e.z - frozenLake.z);
    if (rim < 1.03) continue;
    const patch = .62 * noise(x * .13 + 7, z * .13) + .38 * noise(x * .41, z * .41 + 9), reeds = rim < 1.2 ? .20 * noise(x * .5, z * .5 + 30) + .10 : 0;
    const thick = patch + (wall < 1.1 ? .12 : 0) + reeds + (Math.max(Math.abs(x), Math.abs(z)) > land - 1.4 ? .12 : 0);
    if (thick < .60 + .26 * noise(i * 7.7, j * 5.3)) continue;
    const path = pathDistance(x, z);
    if (path < 1.55 || isLakeIce(x, z) || snowbanks.some(b => Math.hypot(x - b.x, z - b.z) < 1.7) || clear(x, z)) continue;
    if ([...villageFirs, ...villageBeeches].some(t => Math.hypot(x - t.x, z - t.z) < .9)) continue;
    const key = Math.floor(x / cell) + '/' + Math.floor(z / cell);
    if (!cells.has(key)) cells.set(key, []);
    const tall = (.24 + .55 * smooth(.55, .95, thick) + (reeds ? .16 : 0)) * (.7 + .6 * noise(i * 3.3, j * 9.1)) * smooth(1.4, 2.6, path + .4);
    cells.get(key).push({ x, z, tall: Math.max(.14, tall), order: noise(i * 11.3, j * 13.7) });
  }

  const shapes = [tuft(lowPower ? 7 : 9, lowPower ? 1 : 2), tuft(4, 1)], half = lowPower ? [.0165, .034] : [.0105, .028];
  const pushers = { value: [new THREE.Vector3(0, -99, 0), new THREE.Vector3(0, -99, 0)] }, uniforms = { ...windUniforms, pushers, viewRange: range };
  const looks = [0, 1].map(level => new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uniforms),
    vertexShader: `
      attribute vec4 blade, tuftAt, tuftTone;
      varying vec3 vTone;
      uniform vec3 pushers[2];
      uniform float viewRange;
      #include <fog_pars_vertex>
      ${windShader}
      void main() {
        float way = position.y, own = fract(blade.w * 7.0 + tuftTone.w * 13.0), clump = tuftTone.w * 6.2832;
        float metres = distance(tuftAt.xz, cameraPosition.xz), away = metres / viewRange, left = mix(1.0, 0.30, smoothstep(${f(near * .6)}, ${f(reach)}, away));
        // the last ones of the order shrink away before they are left out
        float grown = clamp((left - tuftTone.w) / 0.08, 0.0, 1.0) * (1.0 - smoothstep(0.82, 1.0, away / ${f(reach)}));
        float turn = clump * 3.0 + (blade.z - 0.5) * 3.4, tall = tuftAt.w * (0.55 + 0.75 * own) * grown;
        vec2 out2 = vec2(cos(turn), sin(turn)), across = vec2(-out2.y, out2.x), eye = normalize(cameraPosition.xz - tuftAt.xz + 0.001);
        // seen on its edge a blade would flicker: it turns part of the way to the eye
        vec2 facing = vec2(-eye.y, eye.x) * (dot(across, vec2(-eye.y, eye.x)) < 0.0 ? -1.0 : 1.0);
        vec2 spread = normalize(mix(across, facing, 0.5));
        float gust = gustAt(tuftAt.xz), lean = tall * (0.20 + 0.65 * fract(own * 23.7)), narrow = 1.0 - 0.75 * way * way;
        vec3 p = vec3(tuftAt.x, tuftAt.y - 0.03 + tall * way - 0.18 * lean * way * way, tuftAt.z);
        p.xz += blade.xy * (0.7 + tuftAt.w) + out2 * lean * way * way + spread * position.x * ${f(half[level])} * narrow * grown * (1.0 + metres * ${f(lowPower ? .035 : .025)});
        float shiver = sin(clock * 7.0 + own * 400.0), sway = sin(dot(tuftAt.xz, vec2(-0.31, 0.23)) - clock * 2.1);
        vec2 push = WINDWAY * (0.07 + 0.07 * sway + 0.85 * gust) + vec2(shiver, -shiver) * (0.02 + 0.07 * gust);
        for (int i = 0; i < 2; i++) {
          vec2 from = tuftAt.xz + blade.xy - pushers[i].xz;
          push += normalize(from + 0.001) * 0.75 * exp(-dot(from, from) * 5.0) * step(abs(pushers[i].y - tuftAt.y), 0.5);
        }
        push *= tall * way * way * (windForce * 0.75 + 0.25);
        p.xz += push;
        p.y -= dot(push, push) / max(0.05, tall) * 0.6;
        // straw, some still green, white at the heads with rime; at the foot the light of the snow it stands in
        vec3 straw = mix(vec3(0.62, 0.40, 0.17), vec3(0.93, 0.70, 0.36), fract(own * 57.3)), green = vec3(0.24, 0.33, 0.14);
        vec3 tone = mix(straw, green, step(0.74, fract(own * 91.7 + clump)) * (1.0 - 0.6 * way));
        tone = mix(tone, vec3(0.95, 0.93, 1.0), smoothstep(0.55, 1.0, way) * step(0.55, fract(own * 33.1)) * 0.75);
        tone *= 0.42 + 0.85 * way + 0.7 * gust * way;
        tone = mix(vec3(0.80, 0.80, 0.90), tone, smoothstep(0.0, 0.22, way));
        // against the low sun dry straw glows
        tone *= 1.0 + 1.2 * way * smoothstep(0.4, 0.8, tuftTone.r) * pow(max(0.0, dot(normalize(p - cameraPosition), vec3(${f(SUN.x)}, ${f(SUN.y)}, ${f(SUN.z)}))), 4.0);
        vTone = tone * tuftTone.rgb * tuftTone.rgb * 2.0;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vTone;
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(vTone, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));

  const fields = [];
  let tufts = 0;
  for (const [key, list] of cells) {
    list.sort((a, b) => a.order - b.order);
    tufts += list.length;
    const at = new Float32Array(list.length * 4), tone = new Uint8Array(list.length * 4), box = new THREE.Box3();
    list.forEach((t, i) => {
      const y = floorAt(t.x, t.z), { sun, lamp } = shadeAt(t.x, t.z, here), light = [.30 + 1.05 * sun + 1.1 * lamp, .35 + .72 * sun + .62 * lamp, .52 + .42 * sun + .22 * lamp];
      at.set([t.x, y, t.z, t.tall], i * 4);
      tone.set([...light.map(v => Math.min(255, Math.round(Math.sqrt(v / 2) * 255))), Math.round((i + .5) / list.length * 255)], i * 4);
      box.expandByPoint(new THREE.Vector3(t.x, y, t.z));
    });
    box.expandByScalar(.8);
    const [cx, cz] = key.split('/').map(v => (Number(v) + .5) * cell), sphere = box.getBoundingSphere(new THREE.Sphere());
    const places = new THREE.InstancedBufferAttribute(at, 4), tones = new THREE.InstancedBufferAttribute(tone, 4, true);
    const meshes = shapes.map((shape, level) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute('position', shape.attributes.position);
      geometry.setAttribute('blade', shape.attributes.blade);
      geometry.setIndex(shape.index);
      geometry.setAttribute('tuftAt', places);
      geometry.setAttribute('tuftTone', tones);
      geometry.boundingSphere = sphere;
      const mesh = new THREE.Mesh(geometry, looks[level]);
      mesh.userData.watched = true;
      mesh.visible = false;
      scene.add(mesh);
      return mesh;
    });
    fields.push({ cx, cz, meshes, count: list.length });
  }
  return { tufts, update(camera, cats) {
    cats.forEach((cat, i) => pushers.value[i].set(cat.x, cat.y, cat.z));
    for (const { cx, cz, meshes, count } of fields) {
      const away = Math.hypot(Math.max(0, Math.abs(cx - camera.position.x) - cell / 2), Math.max(0, Math.abs(cz - camera.position.z) - cell / 2)) / range.value;
      const close = away < near;
      meshes[0].visible = close;
      meshes[1].visible = !close && away < reach;
      const shown = Math.min(count, Math.ceil(count * (1 - .70 * smooth(near * .6, reach, away)) + 1));
      for (const mesh of meshes) mesh.geometry.instanceCount = shown;
    }
  } };
}
