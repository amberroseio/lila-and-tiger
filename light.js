import * as THREE from './vendor/three.module.min.js';
import { matterBaked, matterFragment, matterUniforms, matterVertex } from './matter.js';
import { clock, windShader, windUniforms } from './wind.js';
export { clock };

// The sun stands low in the west. Everything that stays in place has its light in its own colours already (see art/light.mjs);
// these numbers are the same light, for what moves.
export const SUN = new THREE.Vector3(-.80, .36, -.48).normalize();
const sunFlat = new THREE.Vector2(SUN.x, SUN.z).normalize();
const vec = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

// Air is blue on one side and full of sun on the other, and it is thickest near the snow.
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: `
    #ifdef USE_FOG
      varying float vFogDepth;
      varying vec3 vFogWay;
    #endif`,
  fog_vertex: `
    #ifdef USE_FOG
      vFogDepth = -mvPosition.z;
      vFogWay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
    #endif`,
  fog_pars_fragment: `
    #ifdef USE_FOG
      uniform vec3 fogColor;
      uniform float fogDensity;
      varying float vFogDepth;
      varying vec3 vFogWay;
    #endif`,
  fog_fragment: `
    #ifdef USE_FOG
      float fogSun = max(0.0, dot(normalize(vFogWay.xz + 0.0001), vec2(${sunFlat.x.toFixed(4)}, ${sunFlat.y.toFixed(4)})));
      vec3 fogAir = fogColor + vec3(0.70, 0.27, 0.02) * fogSun * fogSun;
      float fogThick = fogDensity * (1.0 + 0.8 * exp(-max(0.0, cameraPosition.y + vFogWay.y) * 0.30));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogAir, 1.0 - exp(-fogThick * fogThick * vFogDepth * vFogDepth));
    #endif`
});
export const AIR = new THREE.Color().setRGB(.36, .38, .60, THREE.LinearSRGBColorSpace);

const unpack = 'vec3 stored = color.rgb; vColor.rgb = stored * stored * 2.0;';
/**
 * For models that bring their light with them. `sway`: a tree whose top moves in the wind. `room`: it stands indoors. `surface`: it shows
 * what it is made of; without that its colours are all there is.
 */
export function bakedMaterial({ fog = true, sway = false, air = 1, room = false, surface = true } = {}) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, windUniforms, surface && matterUniforms);
    // hills far away keep more of their own colour, else their trees seem to hang in the air
    if (air !== 1) shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('= fogDensity *', `= ${air.toFixed(3)} * fogDensity *`));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${sway ? windShader : ''}`)
      .replace('#include <color_vertex>', `vColor = vec3(1.0); ${unpack}
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= instanceColor.rgb;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `
          vec4 rootAt = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            rootAt = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          #endif
          float bend = max(0.0, position.y) * max(0.0, position.y) * 0.0011;
          float gust = gustAt(rootAt.xz);
          transformed.xz += bend * (WINDWAY * (0.5 * sin(clock * 1.1 + rootAt.x * 0.3 + rootAt.z * 0.2) + 5.5 * gust) + vec2(0.35, -0.35) * (1.0 + 2.0 * gust) * sin(clock * 2.7 + rootAt.z)) * windForce;
          transformed.y += (0.014 + 0.035 * gust) * length(position.xz) * sin(clock * (2.1 + step(0.5, windForce) * 0.9) + position.x * 1.7 + position.z * 1.3 + rootAt.x) * windForce;` : ''}`);
    if (!surface) return;
    const passed = 'varying vec3 vAtO, vNormalO, vSunO, vLookO;\nvarying vec2 vTurn;\nvarying float vOpen;\n';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float open;\n${passed}${matterVertex}`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        readKind();
        mat4 stands = modelMatrix;
        vOpen = open;
        #ifdef USE_INSTANCING
          stands = modelMatrix * instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vOpen *= smoothstep(0.44, 0.95, instanceColor.r);
        #endif
        mat3 turned = mat3(stands);
        vAtO = position;
        vNormalO = normal;
        vSunO = normalize(${vec(SUN)} * turned);
        vLookO = (cameraPosition - (stands * vec4(transformed, 1.0)).xyz) * turned / length(turned[0]);
        vTurn = normalize(vec2(turned[0].x, -turned[0].z));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${passed}varying float vKind, vPiece, vShines;\nvarying vec3 vWay;\n${matterFragment()}\n${matterBaked(room)}`)
      .replace('#include <opaque_fragment>', `outgoingLight = matterLight(outgoingLight, vAtO, vNormalO, vWay, vKind, vPiece, vShines, vOpen, vSunO, vLookO, vTurn, length(vLookO));
        #include <opaque_fragment>
        // for post.js: lamps glow, and so does whatever throws back more light than the picture can hold
        float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
        gl_FragColor.a = 1.0 - (vShines > 1.5 ? ${room ? '0.0' : '0.20'} : vShines > 0.5 ? 0.62 : clamp((most - 2.6) * 0.12, 0.0, 0.45));`);
  };
  material.customProgramCacheKey = () => `baked${sway}${air}${room}${surface}`;
  return material;
}

/** What falls on something that moves. Several materials can share one. */
export function lightHere() {
  return {
    sun: { value: 1 }, lamp: { value: 0 },
    above: { value: new THREE.Color().setRGB(.30, .37, .70, THREE.LinearSRGBColorSpace) },
    below: { value: new THREE.Color().setRGB(.40, .36, .46, THREE.LinearSRGBColorSpace) },
    lampWay: { value: new THREE.Vector3(.2, .6, .3).normalize() }
  };
}
export function indoorLight() {
  const light = lightHere();
  light.sun.value = 0;
  light.lamp.value = .62;
  light.above.value.setRGB(.86, .66, .50, THREE.LinearSRGBColorSpace);
  light.below.value.setRGB(.46, .33, .24, THREE.LinearSRGBColorSpace);
  return light;
}

/** Fur, wool and small things. `map` and `relief` are the pictures of a coat; without them the corners bring the colour. */
export function litMaterial(light, { map = null, relief = null, fur = 0, tint = '#ffffff' } = {}) {
  return new THREE.ShaderMaterial({
    fog: true,
    vertexColors: !map,
    defines: map ? { COAT: 1, ...(relief && { RELIEF: 1 }) } : { MATTER: 1 },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...light,
      ...matterUniforms, map: { value: map }, relief: { value: relief }, fur: { value: fur }, tint: { value: new THREE.Color(tint) }
    },
    vertexShader: `
      varying vec3 vN, vW, vTone;
      varying vec2 vAt;
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      #ifdef MATTER
        varying vec3 vAtO, vNormalO;
        ${matterVertex}
      #endif
      void main() {
        #ifdef MATTER
          readKind();
          vAtO = position;
          vNormalO = normal;
        #endif
        vec3 objectNormal = normal;
        vec3 transformed = position;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 placed = modelMatrix * vec4(transformed, 1.0);
        vW = placed.xyz;
        vN = mat3(modelMatrix) * objectNormal;
        vAt = uv;
        vTone = vec3(1.0);
        #ifdef USE_COLOR
          vTone = color.rgb * color.rgb * 2.0;
        #endif
        vec4 mvPosition = viewMatrix * placed;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vN, vW, vTone;
      varying vec2 vAt;
      uniform sampler2D map, relief;
      uniform float fur, sun, lamp;
      uniform vec3 tint, above, below, lampWay;
      #include <common>
      #include <fog_pars_fragment>
      ${matterFragment()}
      #ifdef MATTER
        uniform mat4 modelMatrix;
        varying vec3 vAtO, vNormalO, vWay;
        varying float vKind, vPiece;
      #endif
      const vec3 SUNWAY = ${vec(SUN)};
      void main() {
        float rough = 0.85, shine = 0.04, metal = 0.0;
        vec3 n = normalize(vN), look = normalize(cameraPosition - vW), base = vTone * tint;
        #ifdef COAT
          base *= texture2D(map, vAt).rgb;
        #endif
        vec3 wide = n;
        #ifdef RELIEF
          vec3 dx = dFdx(vW), dy = dFdy(vW);
          vec2 sx = dFdx(vAt), sy = dFdy(vAt);
          vec3 a = cross(dy, n), b = cross(n, dx);
          vec3 t = a * sx.x + b * sy.x, u = a * sx.y + b * sy.y;
          float most = max(dot(t, t), dot(u, u));
          vec3 seen = texture2D(relief, vAt).xyz, r = vec3(seen.xy * 2.0 - 1.004, 0.0);
          r.z = sqrt(max(0.05, 1.0 - dot(r.xy, r.xy)));
          rough = max(0.08, seen.z);
          if (most > 0.0) n = normalize((t * r.x - u * r.y) * inversesqrt(most) + n * r.z);
        #endif
        #ifdef MATTER
          int k = int(vKind + 0.5);
          if (k > 0) {
            vec3 plain = normalize(vNormalO), bent = plain;
            vec2 made = carve(k, vAtO, bent, vWay, vPiece, 1.0 - smoothstep(6.0, 14.0, length(cameraPosition - vW)));
            mat3 stands = mat3(modelMatrix);
            n = normalize(n + stands * (bent - plain) / length(stands[0]));
            base *= 1.0 + (made.x - 0.5) * 2.0 * LOOK[k].z;
            rough = roughOf(k, made.y);
            shine = BODY[k].y;
            metal = BODY[k].z;
          }
        #endif
        float facing = dot(n, SUNWAY);
        vec3 light = mix(below, above, n.y * 0.5 + 0.5);
        light += vec3(2.55, 1.52, 0.86) * sun * max(vec3(0.0), (facing + vec3(0.18, 0.16, 0.16)) / 1.17);
        light += vec3(1.9, 1.0, 0.42) * lamp * (0.42 + 0.58 * max(0.0, dot(n, lampWay)));
        // hairs at the edge catch what comes from behind
        float edge = pow(1.0 - max(0.0, dot(wide, look)), 3.0) * fur;
        vec3 behind = above * 0.55 + vec3(2.3, 1.35, 0.75) * sun * (0.25 + 0.75 * max(0.0, dot(-look, SUNWAY))) + vec3(1.3, 0.7, 0.3) * lamp;
        vec3 lit = base * light + (base * 0.6 + 0.060) * behind * edge;
        // the ends of the hairs scatter a little of the sky, so that black fur keeps its shape in the shade
        lit += light * fur * 0.030 * (0.25 + 0.75 * pow(1.0 - max(0.0, dot(n, look)), 1.5)) * (0.5 + 0.5 * n.y);
        float gloss = pow(max(0.0, dot(n, normalize(look + SUNWAY))), 22.0) * sun + pow(max(0.0, dot(n, normalize(look + lampWay))), 18.0) * lamp * 0.6;
        lit += vec3(1.0, 0.72, 0.48) * gloss * 0.10 * fur;
        // what the surface itself sends back; where the relief is finer than the picture it is duller, else it would flicker
        vec3 nx = dFdx(n), ny = dFdy(n);
        rough = sqrt(rough * rough + min(0.5, 0.7 * (dot(nx, nx) + dot(ny, ny))));
        vec3 way = reflect(-look, n), hue = mix(vec3(1.0), base / max(0.02, max(base.r, max(base.g, base.b))), metal);
        vec3 around = mix(below, above, smoothstep(-0.5, 0.7, way.y)) + vec3(1.9, 1.0, 0.42) * lamp * pow(max(0.0, dot(way, lampWay)), mix(24.0, 2.0, rough)) * (1.0 - 0.7 * rough);
        lit *= 1.0 - 0.62 * metal;
        lit += hue * (around * mirror(max(0.0, dot(n, look)), rough, shine) * (1.0 - 0.75 * fur * smoothstep(0.4, 0.7, rough))
          + vec3(2.55, 1.52, 0.86) * sun * glint(n, look, SUNWAY, max(0.12, rough), shine) + vec3(1.9, 1.0, 0.42) * lamp * glint(n, look, lampWay, max(0.14, rough), shine));
        gl_FragColor = vec4(lit, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

/** The long shadow of something that moves: the thing itself, laid flat on the snow away from the sun. */
export function shadowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    uniforms: { ground: { value: 0 }, slope: { value: new THREE.Vector2() }, center: { value: new THREE.Vector2() }, much: { value: 1 } },
    vertexShader: `
      uniform float ground;
      uniform vec2 slope, center;
      varying float vHigh, vSunny;
      #ifdef USE_INSTANCING
        attribute float sunny;
      #endif
      #include <common>
      #include <skinning_pars_vertex>
      void main() {
        vec3 transformed = position;
        #include <skinbase_vertex>
        #include <skinning_vertex>
        vec3 way = ${vec(SUN)};
        #ifdef USE_INSTANCING
          vec4 p = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vec3 lie = normalize(instanceMatrix[2].xyz);
          float here = instanceMatrix[3].y - 0.02 + dot(p.xz - instanceMatrix[3].xz, lie.xz) * lie.y / max(0.1, dot(lie.xz, lie.xz));
          vSunny = sunny;
        #else
          vec4 p = modelMatrix * vec4(transformed, 1.0);
          float here = ground + dot(slope, p.xz - center);
          vSunny = 1.0;
        #endif
        float far = max(0.0, p.y - here) / (way.y - dot(slope, way.xz));
        vHigh = far;
        p.xyz -= way * far;
        p.y += 0.035;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform float much;
      varying float vHigh, vSunny;
      void main() { gl_FragColor = vec4(0.045, 0.085, 0.24, much * vSunny * 0.60 * (1.0 - smoothstep(1.2, 4.2, vHigh))); }`
  });
}

/** How much sun and how much lamplight there is at a place, from assets/shade.bin. */
let shade = null;
const cells = 194, wide = 96.8;
export async function loadShade() {
  const answer = await fetch(new URL('./assets/shade.bin', import.meta.url));
  if (!answer.ok) throw new Error('shade.bin: ' + answer.status);
  shade = new Uint8Array(await answer.arrayBuffer());
}
export function shadeAt(x, z, into) {
  const u = Math.max(0, Math.min(cells - 1.001, (x / wide + .5) * cells - .5)), v = Math.max(0, Math.min(cells - 1.001, (z / wide + .5) * cells - .5));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const read = k => {
    const q = (x, y) => shade[(y * cells + x) * 2 + k] / 255;
    return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
  };
  into.sun = read(0);
  into.lamp = read(1) * 1.5;
  return into;
}
