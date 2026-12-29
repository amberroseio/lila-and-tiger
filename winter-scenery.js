import * as THREE from './vendor/three.module.min.js';
import { cottages, floorAt, isLakeIce, pathDistance } from './village.js?v=15';
import { courses } from './runner-course.js?v=13';
import { noise } from './noise.js';

export function nearChasePath(x, z, width) {
  return Object.values(courses).some(course => course.segments.some(segment => {
    const dx = x - segment.x, dz = z - segment.z;
    const along = -Math.sin(segment.yaw) * dx - Math.cos(segment.yaw) * dz;
    const across = Math.cos(segment.yaw) * dx - Math.sin(segment.yaw) * dz;
    return along > -.85 && along < segment.length + .85 && Math.abs(across) < width;
  }));
}

function frostedSprig() {
  const points = [], colors = [];
  const green = new THREE.Color('#547f67'), dark = new THREE.Color('#32584e'), frost = new THREE.Color('#d5e4ee');
  const triangle = (a, b, c, color) => {
    points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  };
  for (let leaf = 0; leaf < 7; leaf++) {
    const angle = leaf * 2.399;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const h = .43 + noise(leaf, 26) * .54;
    const reach = .26 + noise(leaf, 29) * .38;
    const mid = [dx * reach * .48, h * .77, dz * reach * .48];
    const tip = [dx * reach, h, dz * reach];
    const left = [mid[0] - dz * .13, mid[1] - .035, mid[2] + dx * .13];
    const right = [mid[0] + dz * .14, mid[1] - .035, mid[2] - dx * .14];
    triangle([0, 0, 0], left, mid, dark);
    triangle([0, 0, 0], mid, right, green);
    triangle(left, tip, mid, leaf % 3 === 0 ? frost : green);
    triangle(mid, tip, right, leaf % 3 === 1 ? frost : dark);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function plantWinterVerge(scene, lowPower) {
  const groups = new Map();
  for (let i = 0; i < (lowPower ? 620 : 970); i++) {
    const x = (noise(i, 31.24) - .5) * 82;
    const z = (noise(i, 53.92) - .5) * 78;
    const path = pathDistance(x, z);
    if (path < 1.8 || path > 5.1 || isLakeIce(x, z) || nearChasePath(x, z, 2.05) ||
        cottages.some(c => Math.abs(x - c.x) < c.w / 2 + 1.55 && Math.abs(z - c.z) < c.d / 2 + 1.55)) continue;
    const key = Math.floor(x / 25) + '/' + Math.floor(z / 25);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ x, z, seed: i });
  }
  const geometry = frostedSprig();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .98 });
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const group of groups.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, group.length * 3);
    for (let i = 0; i < group.length; i++) {
      const { x, z, seed } = group[i];
      for (let blade = 0; blade < 3; blade++) {
        const angle = seed * 2.399 + blade * 2.1;
        const r = blade * .25;
        const px = x + Math.sin(angle) * r, pz = z + Math.cos(angle) * r;
        const size = .20 + noise(seed, blade + 76) * .53;
        dummy.position.set(px, floorAt(px, pz) - .045, pz);
        dummy.rotation.y = angle;
        dummy.scale.set(size, size * (.77 + blade * .17), size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i * 3 + blade, dummy.matrix);
        mesh.setColorAt(i * 3 + blade, tint.set(blade === 1 ? '#becdcf' : '#ffffff'));
      }
    }
    scene.add(mesh);
  }
}

export function addLanternHalos(scene, points) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const falloff = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
  falloff.addColorStop(0, 'rgba(255,244,203,.78)');
  falloff.addColorStop(.33, 'rgba(255,186,100,.29)');
  falloff.addColorStop(1, 'rgba(245,133,74,0)');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, z]) =>
    [x, floorAt(x, z) + 1.45, z]), 3));
  const glow = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: texture, size: 1.15, transparent: true, depthWrite: false, opacity: .85, blending: THREE.AdditiveBlending
  }));
  scene.add(glow);
}
