import * as THREE from './vendor/three.module.min.js';
import { cottageAt, floorAt, frozenLake, isLakeIce, lakeEdge, pathDistance, villageFirs } from './village.js?v=15';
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

export function addSnowClumps(scene, lowPower) {
  const count = lowPower ? 24 : 42;
  const geometry = new THREE.DodecahedronGeometry(1, 1);
  const vertices = geometry.attributes.position;
  const colors = [];
  const rock = new THREE.Color('#677887'), snow = new THREE.Color('#e4eaf0');
  const tint = new THREE.Color();
  for (let i = 0; i < vertices.count; i++) {
    tint.copy(rock).lerp(snow, THREE.MathUtils.smoothstep(vertices.getY(i) + vertices.getX(i) * .16, .0, .29));
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), count);
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < count * 2 && placed < count; i++) {
    const { x: shoreX, z: shoreZ } = lakeEdge(i * 2.39996);
    const padding = 1.11 + noise(i, 41.2) * .28;
    const x = frozenLake.x + (shoreX - frozenLake.x) * padding;
    const z = frozenLake.z + (shoreZ - frozenLake.z) * padding;
    if (pathDistance(x, z) < 1.45 || cottageAt(x, z)) continue;
    const size = .13 + noise(i, 32) ** 2 * .41;
    dummy.position.set(x, floorAt(x, z) - .045, z);
    dummy.rotation.set(.12, i * 2.39996, .09);
    dummy.scale.set(size * 1.60, size * .79, size * .85);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed++, dummy.matrix);
  }
  mesh.count = placed;
  mesh.receiveShadow = !lowPower;
  scene.add(mesh);
}

export function makePawprints(scene, lowPower) {
  const count = lowPower ? 46 : 78;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (const [x, y, w, h] of [[32,36,14,12],[17,23,5,6],[26,15,5,6],[38,15,5,6],[47,23,5,6]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#55758d78';
    ctx.fill();
    ctx.strokeStyle = '#eff7f89a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), count);
  const dummy = new THREE.Object3D();
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const lastSteps = [null, null];
  let next = 0;
  return (player, kitten) => {
    for (const [i, animal] of [player, kitten].entries()) {
      if (!animal.moving || animal.grounded === false || cottageAt(animal.x, animal.z) ||
          isLakeIce(animal.x, animal.z) || Math.abs(animal.y - floorAt(animal.x, animal.z)) > .19) continue;
      const prior = lastSteps[i];
      if (prior && Math.hypot(prior.x - animal.x, prior.z - animal.z) < (i ? .53 : .66)) continue;
      const side = !prior || prior.side < 0 ? 1 : -1;
      lastSteps[i] = { x: animal.x, z: animal.z, side };
      const size = i ? .15 : .22;
      const x = animal.x + Math.cos(animal.facing) * side * size * .55;
      const z = animal.z - Math.sin(animal.facing) * side * size * .55;
      dummy.position.set(x, floorAt(x, z) + .036, z);
      dummy.rotation.y = animal.facing;
      dummy.scale.set(size, 1, size * 1.17);
      dummy.updateMatrix();
      mesh.setMatrixAt(next, dummy.matrix);
      next = (next + 1) % count;
      mesh.count = Math.min(mesh.count + 1, count);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
