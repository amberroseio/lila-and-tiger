import * as THREE from './vendor/three.module.min.js';
import { shape } from './cats.js?v=4';
import { cottageFloor, cottageWalls, cottageFurniture, doorwayWidth, doorwayHeight, wallHeight, wallDepth } from './village.js?v=2';
import { noise } from './noise.js';

const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 18, 12);
const boards = new THREE.MeshStandardMaterial({ color: '#826047', roughness: .89, bumpScale: .04 });
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 512;
const ink = canvas.getContext('2d');
ink.fillStyle = '#ba997b';
ink.fillRect(0, 0, 512, 512);
for (let row = 0; row < 12; row++) {
  const y = row * 512 / 12;
  const seam = [(row * 151) % 512, (row * 151 + 261) % 512];
  ink.fillStyle = 'rgba(37,24,21,.32)';
  ink.fillRect(0, y, 512, 2);
  seam.forEach(x => ink.fillRect(x, y, 2, 512 / 12));
  for (let i = 0; i < 35; i++) {
    const n = row * 35 + i, x = noise(n, 2) * 512;
    ink.fillStyle = i % 2 ? 'rgba(60,41,33,.14)' : 'rgba(255,224,183,.14)';
    ink.fillRect(x, y + noise(n, 5) * 40, 11 + noise(n, 9) * 111, .5 + noise(n, 3) * 1.5);
  }
}
const grain = new THREE.CanvasTexture(canvas);
grain.colorSpace = THREE.SRGBColorSpace;
grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
grain.anisotropy = 4;
boards.map = grain;
boards.bumpMap = grain;

const amber = new THREE.MeshStandardMaterial({
  color: '#ecad63', emissive: '#ff9a46', emissiveIntensity: .9, roughness: .28
});
const iron = '#413737';

function wood(group, x, y, z, w, h, d, color) {
  return shape(group, box, color, x, y, z, w, h, d);
}

function beamBetween(group, x1, y1, x2, y2, z, color, width = .18) {
  const bar = wood(group, (x1 + x2) / 2, (y1 + y2) / 2, z, width, Math.hypot(x2 - x1, y2 - y1), .13, color);
  bar.rotation.z = Math.atan2(x1 - x2, y2 - y1);
}

function window(group, x, y, z, color, side) {
  const frame = new THREE.Group();
  frame.position.set(x, y, z);
  if (side) frame.rotation.y = side * Math.PI / 2;
  group.add(frame);
  wood(frame, 0, 0, 0, 1.78, 1.66, .28, color);
  const pane = new THREE.Mesh(box, amber);
  pane.position.z = .166;
  pane.scale.set(1.53, 1.45, .1);
  frame.add(pane);
  for (const dc of [-.77, 0, .77]) wood(frame, dc, 0, .24, .074, 1.48, .055, color);
  for (const dy of [-.73, 0, .73]) wood(frame, 0, dy, .24, 1.6, .079, .055, color);
  wood(frame, 0, -.84, .27, 1.96, .14, .42, '#a0a6aa');
  wood(frame, 0, -.752, .29, 1.8, .08, .34, '#dfe7eb');
}

function roof(group, c) {
  const cap = new THREE.Group();
  group.add(cap);
  const rise = 2.65;
  const reach = c.w / 2 + .44;
  const slope = Math.atan2(rise, reach);
  const length = Math.hypot(reach, rise);
  for (const sign of [-1, 1]) {
    const plane = new THREE.Group();
    plane.position.set(sign * reach / 2, wallHeight + rise / 2, 0);
    plane.rotation.z = -sign * slope;
    cap.add(plane);
    wood(plane, 0, -.10, 0, length + .24, .30, c.d + .94, c.roof);
    wood(plane, 0, .085, 0, length + .17, .17, c.d + .89, '#bfcbdc');
    for (let row = 0; row < 13; row++) {
      const u = (row / 12 - .5) * length;
      wood(plane, u, .12, 0, .036, .033, c.d + .86, '#a7b6cc');
      if (row % 3 === 0) wood(plane, u, .163, (noise(row, c.x) - .5) * c.d, .53, .08, 1.45, '#d4e0e9');
    }
    wood(plane, sign * (length / 2 + .13), -.14, 0, .2, .31, c.d + .96, c.trim);
  }
  for (const front of [-1, 1]) {
    const triangle = new THREE.Shape();
    triangle.moveTo(-c.w / 2, wallHeight - .1);
    triangle.lineTo(c.w / 2, wallHeight - .1);
    triangle.lineTo(0, wallHeight + rise - .18);
    triangle.closePath();
    const loft = shape(cap, new THREE.ShapeGeometry(triangle), c.wall, 0, 0, front * c.d / 2, 1, 1, 1);
    loft.material = loft.material.clone();
    loft.material.side = THREE.DoubleSide;
    const z = front * (c.d / 2 + .05);
    beamBetween(cap, -c.w / 2, wallHeight, 0, wallHeight + rise, z, c.trim, .26);
    beamBetween(cap, c.w / 2, wallHeight, 0, wallHeight + rise, z, c.trim, .26);
    beamBetween(cap, 0, wallHeight, 0, wallHeight + rise, z, c.trim);
    for (const side of [-1, 1]) beamBetween(cap, side * c.w * .12, wallHeight, side * c.w * .29, wallHeight + .92, z, c.trim);
  }
  wood(cap, c.w * .255, wallHeight + 1.83, -.9, 1.05, 3.08, 1.04, '#826a60');
  for (let i = 0; i < 8; i++) wood(cap, c.w * .255, wallHeight + .9 + i * .24, -.9, 1.072, .036, 1.062, '#a38e82');
  wood(cap, c.w * .255, wallHeight + 3.32, -.9, 1.21, .21, 1.2, '#dbe5ea');
  return cap;
}

function furnishings(group, c) {
  const [hearth, bench, table, cabinet] = cottageFurniture(c);
  wood(group, hearth.x, .15, hearth.z + .06, 2.85, .29, 1.21, '#797570');
  wood(group, hearth.x, .78, hearth.z - .41, 2.73, 1.53, .32, '#7f6c62');
  for (const side of [-1, 1]) wood(group, side * .94, .75, hearth.z, .65, 1.49, .86, '#79645a');
  wood(group, 0, 1.55, hearth.z, 2.6, .25, 1.06, '#604743');
  wood(group, 0, .60, hearth.z - .20, 1.38, .98, .1, '#30282c');
  for (let i = 0; i < 3; i++) {
    const flame = shape(group, sphere, '#f1a155', (i - 1) * .27, .39, hearth.z + .19, .13, .29 - i * .051, .14);
    flame.material = amber;
    flame.castShadow = false;
  }

  wood(group, 0, .012, .38, 3.25, .04, 4.0, '#593844');
  wood(group, 0, .036, .38, 3.00, .025, 3.74, '#9c6355');
  wood(group, 0, .051, .38, 2.70, .016, 3.45, '#694750');
  for (const x of [-1.05, 0, 1.05]) {
    for (const z of [-.65, .38, 1.42]) {
      const tile = wood(group, x, .061, z, .39, .012, .39, '#a98b71');
      tile.rotation.y = Math.PI / 4;
    }
  }

  wood(group, bench.x, .47, bench.z, bench.w, .34, bench.d, c.trim);
  wood(group, bench.x, .76, bench.z, bench.w * .96, .23, bench.d * .95, c.furnishing);
  wood(group, bench.x - .49, 1.04, bench.z, .22, .82, bench.d, c.furnishing);
  for (const sign of [-1, 1]) {
    wood(group, bench.x, .98, bench.z + sign * 1.41, bench.w, .29, .25, c.furnishing);
    const cushion = shape(group, sphere, '#c2a38c', bench.x - .25, 1.03, bench.z + sign * 1.05, .22, .29, .37);
    cushion.rotation.x = sign * .22;
  }
  wood(group, table.x, 1.12, table.z, table.w, .16, table.d, '#906b51');
  wood(group, table.x, 1.21, table.z, .69, .037, table.d + .08, c.furnishing);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood(group, table.x + sx * .92, .55, table.z + sz * .77, .15, 1.07, .15, c.trim);
  for (const x of [-.73, .73]) shape(group, sphere, '#d8c9b1', table.x + x, 1.23, table.z, .24, .037, .24);
  for (const z of [-.22, .21]) wood(group, table.x, 1.37, table.z + z, .10, .30, .10, '#e6d5b0');
  wood(group, cabinet.x, .79, cabinet.z, cabinet.w, 1.50, cabinet.d, '#725243');
  wood(group, cabinet.x, 1.58, cabinet.z, cabinet.w + .14, .12, cabinet.d + .10, c.trim);
  for (const x of [-.62, .62]) shape(group, sphere, '#aa8052', cabinet.x + x, .92, cabinet.z + .5, .061, .061, .061);
  for (let i = 0; i < 6; i++) wood(group, cabinet.x - .63 + i * .24, 1.79, cabinet.z, .17, .34 + (i % 3) * .07, .35, [c.furnishing, '#af916d', '#535d5d'][i % 3]);
}

export function makeCottage(scene, c) {
  const group = new THREE.Group();
  group.position.set(c.x, cottageFloor(c), c.z);
  group.rotation.y = c.turn;
  scene.add(group);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(c.w + .18, c.d + .14).rotateX(-Math.PI / 2), boards);
  floor.position.y = .025;
  floor.receiveShadow = true;
  group.add(floor);
  for (const wall of cottageWalls(c)) {
    wood(group, wall.x, wallHeight / 2, wall.z, wall.w, wallHeight, wall.d, c.wall);
    wood(group, wall.x, .155, wall.z, wall.w + .03, .31, wall.d + .042, '#82746d');
    wood(group, wall.x, .55, wall.z, wall.w + .09, .14, wall.d + .1, c.trim);
    wood(group, wall.x, 3.69, wall.z, wall.w + .1, .23, wall.d + .1, c.trim);
  }
  const front = c.d / 2;
  wood(group, 0, (wallHeight + doorwayHeight) / 2, front, doorwayWidth, wallHeight - doorwayHeight, wallDepth, c.wall);
  wood(group, 0, doorwayHeight, front + .08, doorwayWidth + .22, .15, .49, c.trim);
  for (const side of [-1, 1]) {
    const x = side * (doorwayWidth / 2 + .06);
    wood(group, x, doorwayHeight / 2, front + .07, .17, doorwayHeight, .45, c.trim);
    wood(group, side * c.w / 2, 1.96, front + .07, .25, 3.77, .46, c.trim);
    window(group, side * c.w * .315, 2.15, front + .125, c.trim, 0);
    window(group, side * (c.w / 2 + .13), 2.08, 1.19, c.trim, side);
    beamBetween(group, side * c.w * .47, .62, side * c.w * .40, 1.22, front + .205, c.trim, .13);
    beamBetween(group, side * c.w * .15, .62, side * c.w * .23, 1.22, front + .205, c.trim, .13);
  }
  const door = new THREE.Group();
  door.position.set(-doorwayWidth / 2, 0, front - .15);
  door.rotation.y = Math.PI * .42;
  group.add(door);
  wood(door, .56, 1.40, 0, 1.12, 2.77, .108, '#5c4c46');
  for (const h of [.36, 1.86, 2.56]) wood(door, .56, h, .07, 1.14, .105, .07, '#775b4a');
  shape(door, sphere, '#b69557', 1.02, 1.22, .11, .052, .052, .052);
  wood(group, 0, .022, front + .38, doorwayWidth + .22, .13, .88, '#b6bac0');
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * .33;
    const trim = shape(group, sphere, '#365a4e', x, doorwayHeight + .08 - Math.abs(i - 3) * .043, front + .32, .27, .13, .12);
    trim.rotation.z = x * .35;
    shape(group, sphere, '#b04a4a', x, doorwayHeight + .02, front + .42, .067, .066, .06);
  }
  wood(group, 0, wallHeight - .015, 0, c.w, .18, c.d, '#705745');
  for (let i = 0; i < 6; i++) {
    const z = (i - 2.5) * c.d / 6;
    wood(group, 0, wallHeight - .22, z, c.w, .23, .24, c.trim);
  }
  const portrait = shape(group, box, '#aa8b60', -c.w / 2 + .21, 2.04, -.52, .13, 1.08, 1.48);
  portrait.castShadow = false;
  wood(group, -c.w / 2 + .29, 2.05, -.52, .03, .91, 1.30, '#766b68');
  for (let i = 0; i < 5; i++) wood(group, -c.w / 2 + .313, 1.81 + noise(i, 47) * .45,
    -.98 + i * .23, .02, .32 + noise(i, 58) * .18, .14, i % 2 === 0 ? '#495a60' : '#a9a2a1');
  furnishings(group, c);
  shape(group, sphere, '#ecc389', .8, 2.99, .1, .22, .13, .22).material = amber;
  wood(group, .80, 3.44, .1, .052, .83, .05, iron);
  batchStatic(group);
  const cap = roof(group, c);
  batchStatic(cap);
}

function batchStatic(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map();
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const key = [mesh.geometry.id, mesh.material.id, mesh.castShadow, mesh.receiveShadow].join('/');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  });
  for (const meshes of buckets.values()) {
    if (meshes.length < 3) continue;
    const example = meshes[0];
    const instance = new THREE.InstancedMesh(example.geometry, example.material, meshes.length);
    instance.castShadow = example.castShadow;
    instance.receiveShadow = example.receiveShadow;
    meshes.forEach((mesh, index) => {
      instance.setMatrixAt(index, inverse.clone().multiply(mesh.matrixWorld));
      mesh.removeFromParent();
    });
    group.add(instance);
  }
}
