import * as THREE from './vendor/three.module.min.js';

let atlas;
let portraitMaterial;

export async function loadCatPortraits(lowPower = false) {
  try {
    const asset = lowPower ? './cat-faces-compact.jpg' : './cat-faces-v2.jpg?v=8';
    const faceMap = await new THREE.TextureLoader().loadAsync(new URL(asset, import.meta.url).href);
    faceMap.colorSpace = THREE.SRGBColorSpace;
    faceMap.anisotropy = 4;
    atlas = faceMap;
  } catch {
    // The procedural facial features are available while the texture is offline.
  }
}

// Eye centers and nose height on the six-cell atlas, in pixels.
const features = {
  lila: [269, 291, 85, 390],
  tiger: [777, 301, 77, 396],
  mango: [1280, 297, 78, 386],
  lil: [265, 803, 76, 899],
  snowdrop: [770, 792, 87, 889],
  scrappy: [1281, 808, 76, 898]
};

export function applyCatPortrait(geometry, material, key) {
  if (!atlas || !features[key]) return null;
  const width = 1536, height = 1024; // Coordinates refer to the source atlas, including its compact export.
  const [center, eyeY, eyeHalfSpan, noseY] = features[key];
  const vertices = geometry.attributes.position;
  const uvs = [], weights = [];
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const dx = x / .129 * eyeHalfSpan;
    const heightFromEyes = (.898 - y) / .100;
    const stretch = .71 + .29 * Math.min(1, Math.abs(heightFromEyes));
    const dy = heightFromEyes * stretch * (noseY - eyeY);
    uvs.push((center + dx) / width, 1 - (eyeY + dy) / height);
    const front = smooth(-z, .527, .658);
    const radius = Math.hypot(x / .242, (y - .865) / .192);
    const boundary = (1 - smooth(radius, .77, 1.055));
    const jaw = smooth(y, .700, .747), brow = 1 - smooth(y, .979, 1.047);
    weights.push(front * boundary * jaw * brow);
  }
  geometry.setAttribute('portraitUV', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('portraitWeight', new THREE.Float32BufferAttribute(weights, 1));

  if (!portraitMaterial) {
    portraitMaterial = material.clone();
    portraitMaterial.onBeforeCompile = shader => {
      shader.uniforms.portraitAtlas = { value: atlas };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 portraitUV;
          attribute float portraitWeight;
          varying vec2 faceUV;
          varying float faceWeight;
        `)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          faceUV = portraitUV;
          faceWeight = portraitWeight;
        `);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D portraitAtlas;
          varying vec2 faceUV;
          varying float faceWeight;
        `)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 photoFur = texture2D(portraitAtlas, faceUV).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, photoFur, faceWeight);
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += photoFur * faceWeight * 0.075;
        `);
    };
  }
  return portraitMaterial;
}
