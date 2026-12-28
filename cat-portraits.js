import * as THREE from './vendor/three.module.min.js';

let atlas;
let portraitMaterial;

export async function loadCatPortraits() {
  try {
    const faceMap = await new THREE.TextureLoader().loadAsync(new URL('./cat-faces.jpg', import.meta.url).href);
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
  tiger: [777, 310, 77, 406],
  mango: [1280, 302, 78, 389],
  lil: [265, 813, 76, 905],
  snowdrop: [770, 798, 87, 897],
  scrappy: [1281, 818, 76, 909]
};

export function applyCatPortrait(geometry, material, key) {
  if (!atlas || !features[key]) return null;
  const { width, height } = atlas.image;
  const [center, eyeY, eyeHalfSpan, noseY] = features[key];
  const vertices = geometry.attributes.position;
  const uvs = [], weights = [];
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const dx = x / .129 * eyeHalfSpan;
    const dy = (.898 - y) / .100 * (noseY - eyeY);
    uvs.push((center + dx) / width, 1 - (eyeY + dy) / height);
    const front = smooth(-z, .527, .658);
    const radius = Math.hypot(x / .242, (y - .865) / .192);
    const boundary = (1 - smooth(radius, .77, 1.055));
    const jaw = smooth(y, .700, .747), brow = 1 - smooth(y, .992, 1.072);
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
