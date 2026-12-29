import * as THREE from './vendor/three.module.min.js';
import { villageFirs } from './village.js?v=15';
import { landscapeHeight } from './winter-look.js?v=20';
import { noise } from './noise.js';

const up = new THREE.Vector3(0, 1, 0);
const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#695444', roughness: 1 });
const crownMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .94 });
const pineTrunk = new THREE.CylinderGeometry(.30, 1, 1, 7);
const needles = ['#263f39', '#314c3d', '#405a48', '#4b6553', '#3d594a'].map(tint => new THREE.Color(tint));
const snow = ['#a9bbc9', '#d1dde1', '#f0eee5'].map(tint => new THREE.Color(tint));

function crownGeometry(seed, detailed, lightweight, lowPower) {
  const vertices = [], colors = [];
  function triangle(a, b, c, color, light = 1) {
    vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r * light, color.g * light, color.b * light);
  }

  const levels = detailed ? (lowPower ? 9 : lightweight ? 11 : 13) : (lowPower ? 6 : lightweight ? 8 : 10);
  for (let level = 0; level < levels; level++) {
    const t = level / levels;
    const whorl = (detailed ? 10 : lowPower ? 6 : 7) - Math.floor(t * (lowPower ? 3 : 4));
    const y = .18 + t * .80;
    const width = (.267 * (1 - t) ** .8 + .007) * (1 + .21 * Math.sin(level * 6.18 + seed));
    for (let branch = 0; branch < whorl; branch++) {
      const n = seed + level * 79 + branch * 11;
      const length = width * (.78 + noise(n, 8.9) * .38);
      const theta = branch / whorl * Math.PI * 2 + level * 2.17 + noise(n, 1.3) * .44;
      const dx = Math.sin(theta), dz = Math.cos(theta);
      const droop = -.021 - (1 - t) * .056;
      const tips = detailed ? (lowPower ? 8 : lightweight ? 11 : 16) : (lowPower ? 3 : lightweight ? 5 : 8);
      const start = [-dx * .012, y - .016, -dz * .012];
      const end = [dx * length, y + droop + .034, dz * length];
      const wide = length * .12;
      const mid = [dx * length * .45, y + droop * .8, dz * length * .45];
      triangle(start, [mid[0] + dz * wide, mid[1], mid[2] - dx * wide], end, needles[(level + branch) % needles.length], .86);
      triangle(start, [mid[0] - dz * wide, mid[1] + .016, mid[2] + dx * wide], end, needles[(level + branch + 2) % needles.length]);
      for (let twig = 1; twig <= tips; twig++) {
        const f = twig / (tips + 1);
        const wing = twig % 2 ? 1 : -1;
        const fuzz = .8 + noise(n + twig, 13) * .40;
        const shoot = length * (.37 * (1 - f) + .055) * fuzz;
        const side = shoot * wing;
        const center = [dx * length * f, y + droop * Math.sin(f * 2.2) + .019 * f * f, dz * length * f];
        const tip = [center[0] + dx * shoot * .92 + dz * side, center[1] + shoot * .21, center[2] + dz * shoot * .92 - dx * side];
        const ridge = [(center[0] + tip[0]) * .5, center[1] + shoot * .34, (center[2] + tip[2]) * .5];
        const tint = needles[(twig + branch + level) % needles.length];
        triangle(center, [ridge[0] - dz * side * .25, ridge[1] - shoot * .38, ridge[2] + dx * side * .25], tip, tint, .92);
        triangle(center, [ridge[0] + dz * side * .16, ridge[1], ridge[2] - dx * side * .16], tip, tint, 1.19);
        if ((twig + branch * 3 + level) % 7 < (detailed ? 4 : 3)) {
          const crust = snow[(twig + branch) % snow.length];
          const peak = [ridge[0], ridge[1] + shoot * .075, ridge[2]];
          const far = [tip[0] * .91 + center[0] * .09, tip[1] + .002, tip[2] * .91 + center[2] * .09];
          triangle([center[0], center[1] + .016, center[2]], peak, far, crust);
          triangle(peak, [ridge[0] + dz * side * .155, ridge[1] - .008, ridge[2] - dx * side * .155], far, crust, .87);
        }
        if (detailed && !lightweight) {
          const twigBase = [ridge[0] * .68 + center[0] * .32, center[1] + shoot * .13, ridge[2] * .68 + center[2] * .32];
          for (let needle = 0; needle < 3; needle++) {
            const off = (needle - 1) * shoot * .21;
            triangle(twigBase, [tip[0] + dx * off, tip[1] + off * .65, tip[2] + dz * off],
              [ridge[0] + dz * off, ridge[1] - .002, ridge[2] - dx * off], tint, .94 + needle * .11);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function plantEvergreens(scene, lightweight, lowPower) {
  const distant = [];
  for (let i = 0; i < (lightweight ? 142 : 205); i++) {
    const x = (noise(i + 15, 5.1) - .5) * 185;
    const z = (noise(i + 15, 98.2) - .5) * 185;
    if (Math.abs(x) < 43 && Math.abs(z) < 44) continue;
    distant.push({ x, z, height: 4 + noise(i, 2) * 8, seed: i });
  }
  const nearby = villageFirs.map((tree, seed) => ({ ...tree, seed }));
  const all = [...nearby, ...distant];
  const dummy = new THREE.Object3D();
  const trunks = new THREE.InstancedMesh(pineTrunk, trunkMaterial, all.length);
  all.forEach((tree, i) => {
    const { x, z, height } = tree;
    const ground = landscapeHeight(x, z);
    tree.ground = ground;
    dummy.position.set(x, ground + height * .43, z);
    dummy.scale.set(height * .025, height * .86, height * .025);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  scene.add(trunks);

  const writeInstance = (tree, mesh, index) => {
    const { x, z, height, seed, ground } = tree;
    const width = height * (.89 + noise(seed + 29, 1.4) * .22);
    dummy.position.set(x, ground, z);
    dummy.scale.set(width, height, width);
    dummy.rotation.set(0, seed * 2.399, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  for (const [trees, detailed] of (lowPower ? [[distant, false]] : [[nearby, true], [distant, false]])) {
    const count = lowPower && !detailed ? 1 : 3;
    for (let variant = 0; variant < count; variant++) {
      const groups = new Map();
      trees.forEach((tree, i) => {
        if (i % count !== variant) return;
        // Small batches let the camera skip the forest behind it.
        const key = lowPower && !detailed ? Math.floor(tree.x / 46) + ':' + Math.floor(tree.z / 46) : '';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(tree);
      });
      const geometry = crownGeometry(variant * 379 + 16, detailed, lightweight, lowPower);
      for (const group of groups.values()) {
        const mesh = new THREE.InstancedMesh(geometry, crownMaterial, group.length);
        group.forEach((tree, i) => writeInstance(tree, mesh, i));
        mesh.castShadow = detailed && !lowPower;
        mesh.receiveShadow = !lowPower;
        scene.add(mesh);
      }
    }
  }

  let updateDetail = () => {};
  if (lowPower) {
    // Keep the full snowy crown beside Lila; distant village firs use the simpler forest crown.
    const detail = new THREE.InstancedMesh(crownGeometry(16, true, true, true), crownMaterial, nearby.length);
    const mid = new THREE.InstancedMesh(crownGeometry(16, false, true, true), crownMaterial, nearby.length);
    detail.frustumCulled = mid.frustumCulled = false;
    detail.count = mid.count = 0;
    scene.add(detail, mid);
    let lastX = Infinity, lastZ = Infinity;
    updateDetail = ({ x, z }) => {
      if (Math.hypot(x - lastX, z - lastZ) < 2) return;
      lastX = x;
      lastZ = z;
      detail.count = mid.count = 0;
      for (const tree of nearby) {
        const mesh = Math.hypot(tree.x - x, tree.z - z) < 20 ? detail : mid;
        writeInstance(tree, mesh, mesh.count++);
      }
      detail.instanceMatrix.needsUpdate = true;
      mid.instanceMatrix.needsUpdate = true;
    };
  }

  const decorated = nearby[0];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 84);
  const palette = ['#ffd37a', '#ffd183', '#fee199', '#ee8584', '#ffd78f', '#9bd7d3'];
  for (let i = 0; i < bulbs.count; i++) {
    const t = i / (bulbs.count - 1), angle = i * 1.39;
    const radius = decorated.height * (.224 * (1 - t) ** .79 + .011);
    dummy.position.set(decorated.x + Math.cos(angle) * radius, decorated.ground + decorated.height * (.23 + t * .72),
      decorated.z + Math.sin(angle) * radius);
    dummy.scale.setScalar(i === bulbs.count - 1 ? .17 : .077);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
    bulbs.setColorAt(i, new THREE.Color(palette[i % palette.length]));
  }
  scene.add(bulbs);

  const topper = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI * .5 + i * Math.PI / 5, r = i % 2 ? .13 : .31;
    if (i) topper.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else topper.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  topper.closePath();
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(topper, { depth: .065, bevelEnabled: false }),
    new THREE.MeshBasicMaterial({ color: '#ffdf9d', side: THREE.DoubleSide }));
  star.position.set(decorated.x, decorated.ground + decorated.height * .996, decorated.z);
  star.quaternion.setFromUnitVectors(up, new THREE.Vector3(.08, 1, 0).normalize());
  scene.add(star);
  return updateDetail;
}
