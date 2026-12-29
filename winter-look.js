import * as THREE from './vendor/three.module.min.js';
import { floorAt, isLakeIce, villageFirs } from './village.js?v=15';
import { noise } from './noise.js';

// Keep the whole playable village on its existing ground. Only the distant hills change height.
export function landscapeHeight(x, z) {
  const distance = Math.max(Math.abs(x), Math.abs(z));
  const fringe = THREE.MathUtils.smoothstep(distance, 46, 91);
  if (!fringe) return floorAt(x, z);
  const hills = noise(x * .033 + 4.8, z * .031 + 1.2) ** 1.75;
  const ridge = (1 - Math.abs(noise(x * .049 + 19.1, z * .039 + 7.3) * 2 - 1)) ** 3;
  const ledges = noise(x * .112 + 6.4, z * .095) - .5;
  return floorAt(x, z) + fringe * (hills * 20 + ridge * 5 + ledges * 2.8);
}

export function addTreeShadows(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(48, 48, 0, 48, 48, 46);
  fade.addColorStop(0, 'rgba(68,102,142,.32)');
  fade.addColorStop(.30, 'rgba(75,110,149,.24)');
  fade.addColorStop(.67, 'rgba(85,118,156,.12)');
  fade.addColorStop(1, 'rgba(111,141,171,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 96, 96);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  const trees = villageFirs.filter(fir => !isLakeIce(fir.x + 1.8, fir.z - .6));
  const patches = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), material, trees.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < trees.length; i++) {
    const { x, z, height } = trees[i];
    const px = x + height * .25, pz = z - height * .14;
    dummy.position.set(px, floorAt(px, pz) + .036, pz);
    dummy.rotation.y = -.52;
    dummy.scale.set(height * .89, 1, height * .38);
    dummy.updateMatrix();
    patches.setMatrixAt(i, dummy.matrix);
  }
  scene.add(patches);
}
