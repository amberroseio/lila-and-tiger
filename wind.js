import * as THREE from './vendor/three.module.min.js';
import { cottages, edge, floorAt } from './village.js?v=27';
import { noise } from './noise.js';

// One wind for everything: slow fronts that cross the village, so that grass, trees, leaves and snow all bow as the same gust goes by.
export const clock = { value: 0 };
/** 0 when the player asks for less motion. */
export const force = { value: 1 };
const WAY = [.86, .51];
/** How strong the gust is at a place, 0 to 1. The same sum as in `windShader`. */
export function gustAt(x, z, t = clock.value) {
  const front = (x * WAY[0] + z * WAY[1]) * .105 - t * .78 + 1.5 * Math.sin(x * -.031 + z * .043 + t * .13);
  return (.5 + .5 * Math.sin(front)) ** 4 * (.62 + .38 * Math.sin(x * .021 - z * .034 - t * .19)) * force.value;
}
export const windShader = `
  uniform float clock, windForce;
  const vec2 WINDWAY = vec2(${WAY[0].toFixed(2)}, ${WAY[1].toFixed(2)});
  float gustAt(vec2 at) {
    float front = dot(at, WINDWAY) * 0.105 - clock * 0.78 + 1.5 * sin(dot(at, vec2(-0.031, 0.043)) + clock * 0.13);
    float g = 0.5 + 0.5 * sin(front);
    return g * g * g * g * (0.62 + 0.38 * sin(dot(at, vec2(0.021, -0.034)) - clock * 0.19)) * windForce;
  }`;
export const windUniforms = { clock, windForce: force };

/** The lie of the land for the graphics chip: height, and whether a thing may blow through there. */
function landMap() {
  const n = 160, wide = 92, data = new Uint16Array(n * n * 2), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ((i + .5) / n - .5) * wide, z = ((j + .5) / n - .5) * wide;
    const shut = Math.max(Math.abs(x), Math.abs(z)) > edge - .4 || cottages.some(c => Math.abs(x - c.x) < c.w / 2 + .35 && Math.abs(z - c.z) < c.d / 2 + .35);
    data[(j * n + i) * 2] = half(floorAt(x, z));
    data[(j * n + i) * 2 + 1] = half(shut ? 0 : 1);
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, wide };
}

/** What the gusts carry: copper leaves that lie still, then run and tumble, and fine snow that streams low over the ground. */
export function makeBlownThings(scene, lowPower, dot) {
  const { map, wide } = landMap(), uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...windUniforms, land: { value: map } };
  const carry = `
    uniform sampler2D land;
    ${windShader}
    vec2 landAt(vec2 at) { return texture2D(land, at / ${wide.toFixed(1)} + 0.5).rg; }`;

  const count = lowPower ? 70 : 170, box = 34, leaf = new THREE.InstancedBufferGeometry();
  // a leaf bent along its middle: x aside, y along, z up
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, .15, .42, -.55, .16, .50, .15, .20, 0, 1.15, .34, -.50, .15, .20, -.42, -.55, .16, 0, -.1, 0], 3));
  leaf.setIndex([6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0]);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([(i * .61803) % 1, (i * .75488) % 1, noise(i, 7.3), noise(i * 1.7, 3.1)], i * 4);
  leaf.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  leaf.instanceCount = count;
  const leaves = new THREE.Mesh(leaf, new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide, uniforms,
    vertexShader: `
      attribute vec4 seed;
      varying vec3 vTone;
      #include <fog_pars_vertex>
      ${carry}
      void main() {
        // each goes with the fronts at a pace of its own: most of its way in the gust, hardly any between
        float pace = 0.78, own = seed.z * 6.2832, t = clock * windForce, turn = t * pace - own;
        float run = 1.9 * (t - 0.86 * sin(turn) / pace) + own * 3.0, lift = 0.5 - 0.5 * cos(turn);
        lift *= lift;
        vec2 at = seed.xy * ${box.toFixed(1)} + WINDWAY * run + vec2(-WINDWAY.y, WINDWAY.x) * 0.7 * sin(t * 0.9 + own * 5.0) * lift;
        at = mod(at - cameraPosition.xz, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)} + cameraPosition.xz;
        vec2 lie = landAt(at);
        float hop = lift * (0.12 + 1.5 * seed.w * seed.w) * (0.55 + 0.45 * sin(t * (2.0 + seed.w * 2.0) + own * 7.0));
        float size = (0.050 + 0.045 * seed.w) * step(0.98, lie.y) * (1.0 - smoothstep(${(box * .40).toFixed(1)}, ${(box * .5).toFixed(1)}, distance(at, cameraPosition.xz)));
        vec3 p = position * size;
        float roll = lift * t * (5.0 + 4.0 * seed.w) + own * 9.0 * lift, yaw = own * 11.0 + t * lift * 1.5;
        p.yz = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * vec2(p.y, p.z);
        p = vec3(p.x, p.z, p.y);
        p.xz = mat2(cos(yaw), sin(yaw), -sin(yaw), cos(yaw)) * p.xz;
        vec3 w = vec3(at.x, lie.x + 0.035 + hop, at.y) + p;
        vTone = mix(vec3(0.30, 0.095, 0.03), vec3(0.72, 0.33, 0.085), seed.w) * (0.75 + 0.35 * position.y * position.y);
        vec4 mvPosition = viewMatrix * vec4(w, 1.0);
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
  leaves.frustumCulled = false;

  const grains = lowPower ? 150 : 520, points = new THREE.BufferGeometry(), at = new Float32Array(grains * 3);
  for (let i = 0; i < grains; i++) at.set([(i * .61803 + .1) % 1, noise(i, 21.7), (i * .75488 + .3) % 1], i * 3);
  points.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const tall = { value: 700 };
  const spray = new THREE.Points(points, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...windUniforms, land: { value: map }, map: { value: dot }, tall },
    vertexShader: `
      uniform float tall;
      varying float power;
      ${carry}
      void main() {
        float own = fract(position.y * 37.0);
        vec2 at = position.xz * 30.0 + WINDWAY * clock * (5.5 + 3.0 * own) + vec2(-WINDWAY.y, WINDWAY.x) * 0.5 * sin(clock * 1.7 + own * 40.0);
        at = mod(at - cameraPosition.xz, 30.0) - 15.0 + cameraPosition.xz;
        vec2 lie = landAt(at);
        float gust = gustAt(at);
        vec4 p = viewMatrix * vec4(at.x, lie.x + 0.05 + position.y * position.y * (0.25 + 1.3 * gust), at.y, 1.0);
        float d = length(p.xyz);
        power = smoothstep(0.10, 0.65, gust) * step(0.98, lie.y) * smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(10.0, 15.0, d)) * 0.42;
        gl_Position = projectionMatrix * p;
        gl_PointSize = power <= 0.0 ? 0.0 : clamp((0.06 + 0.34 * own * own) * tall * projectionMatrix[1][1] * 0.5 / d, 1.5, 70.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      varying float power;
      void main() { gl_FragColor = vec4(1.0, 0.95, 0.95, texture2D(map, gl_PointCoord).a * power); }`
  }));
  spray.frustumCulled = false;
  spray.renderOrder = 6;
  scene.add(leaves, spray);
  return { tall, show(outside) { leaves.visible = outside; spray.visible = outside && force.value > 0; } };
}
