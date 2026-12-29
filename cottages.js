import * as THREE from './vendor/three.module.min.js';
import { shape } from './cats.js?v=15';
import { cottageFloor, cottageWalls, cottageFurniture, cottageStairs, upperFloorPanels, upperFurniture, doorwayWidth, doorwayHeight, wallHeight, upperWallHeight, wallDepth } from './village.js?v=15';
import { noise } from './noise.js';

const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 18, 12);
const boards = new THREE.MeshStandardMaterial({ color: '#cca582', roughness: .89, bumpScale: .033 });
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
  const eaves = wallHeight + upperWallHeight;
  const rise = 2.65;
  const reach = c.w / 2 + .44;
  const slope = Math.atan2(rise, reach);
  const length = Math.hypot(reach, rise);
  for (const sign of [-1, 1]) {
    const plane = new THREE.Group();
    plane.position.set(sign * reach / 2, eaves + rise / 2, 0);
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
    triangle.moveTo(-c.w / 2, eaves - .1);
    triangle.lineTo(c.w / 2, eaves - .1);
    triangle.lineTo(0, eaves + rise - .18);
    triangle.closePath();
    const loft = shape(cap, new THREE.ShapeGeometry(triangle), c.wall, 0, 0, front * c.d / 2, 1, 1, 1);
    loft.material = loft.material.clone();
    loft.material.side = THREE.DoubleSide;
    const z = front * (c.d / 2 + .05);
    beamBetween(cap, -c.w / 2, eaves, 0, eaves + rise, z, c.trim, .26);
    beamBetween(cap, c.w / 2, eaves, 0, eaves + rise, z, c.trim, .26);
    beamBetween(cap, 0, eaves, 0, eaves + rise, z, c.trim);
    for (const side of [-1, 1]) beamBetween(cap, side * c.w * .12, eaves, side * c.w * .29, eaves + .92, z, c.trim);
  }
  wood(cap, c.w * .255, eaves + 1.83, -.9, 1.05, 3.08, 1.04, '#826a60');
  for (let i = 0; i < 8; i++) wood(cap, c.w * .255, eaves + .9 + i * .24, -.9, 1.072, .036, 1.062, '#a38e82');
  wood(cap, c.w * .255, eaves + 3.32, -.9, 1.21, .21, 1.2, '#dbe5ea');
  return cap;
}

function furnishings(group, c) {
  const [hearth, bench, table, cabinet] = cottageFurniture(c);
  fireplace(group, c, hearth);

  shape(group, rounded, '#8e9e96', 0, .036, .38, 3.45, .045, 4.02);
  shape(group, rounded, '#e6d0a4', 0, .057, .38, 3.24, .018, 3.80);
  shape(group, rounded, '#aab7a4', 0, .067, .38, 3.06, .016, 3.61);
  for (const x of [-1.05, 0, 1.05]) {
    for (const z of [-.65, .38, 1.42]) {
      const tile = wood(group, x, .061, z, .39, .012, .39, '#eadabb');
      tile.rotation.y = Math.PI / 4;
    }
  }

  sofa(group, c, bench);
  shape(group, rounded, '#e3c3a2', table.x, 1.12, table.z, table.w, .16, table.d);
  wood(group, table.x, 1.21, table.z, .69, .037, table.d + .08, c.furnishing);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood(group, table.x + sx * .92, .55, table.z + sz * .77, .15, 1.07, .15, c.trim);
  for (const x of [-.73, .73]) shape(group, sphere, '#d8c9b1', table.x + x, 1.23, table.z, .24, .037, .24);
  for (const z of [-.22, .21]) wood(group, table.x, 1.37, table.z + z, .10, .30, .10, '#e6d5b0');
  shape(group, rounded, '#77958b', cabinet.x, .79, cabinet.z, cabinet.w, 1.50, cabinet.d);
  shape(group, rounded, '#d5af87', cabinet.x, 1.58, cabinet.z, cabinet.w + .14, .12, cabinet.d + .10);
  shelfPlant(group, cabinet.x + .69, 1.64, cabinet.z + .03, .79, '#ca7f65');
  for (const x of [-.62, .62]) shape(group, sphere, '#aa8052', cabinet.x + x, .92, cabinet.z + .5, .061, .061, .061);
  for (let i = 0; i < 6; i++) wood(group, cabinet.x - .63 + i * .24, 1.79, cabinet.z, .17, .34 + (i % 3) * .07, .35, [c.furnishing, '#af916d', '#535d5d'][i % 3]);
}

export function makeCottage(scene, c) {
  const group = new THREE.Group();
  group.position.set(c.x, cottageFloor(c), c.z);
  group.rotation.y = c.turn;
  scene.add(group);
  const interior = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(c.w + .18, c.d + .14).rotateX(-Math.PI / 2), boards);
  floor.position.y = .025;
  floor.receiveShadow = true;
  interior.add(floor);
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
  const wreath = shape(group, wreathRing, '#739575', 0, doorwayHeight + .56, front + .22, 1, 1, 1);
  wreath.castShadow = false;
  shape(group, rounded, '#bf6561', 0, doorwayHeight + .40, front + .33, .21, .10, .08);
  for (const side of [-1, 1]) {
    shape(group, rounded, '#b87d69', side * c.w * .315, 1.18, front + .36, 1.79, .23, .42);
    for (const offset of [-.57, 0, .57]) shelfPlant(group, side * c.w * .315 + offset, 1.27, front + .45, .44, '#c3967e');
  }
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * .33;
    const trim = shape(group, sphere, '#365a4e', x, doorwayHeight + .08 - Math.abs(i - 3) * .043, front + .32, .27, .13, .12);
    trim.rotation.z = x * .35;
    shape(group, sphere, '#b04a4a', x, doorwayHeight + .02, front + .42, .067, .066, .06);
  }
  buildUpstairs(group, interior, c);
  const portrait = shape(interior, box, '#aa8b60', -c.w / 2 + .21, 2.04, -.52, .13, 1.08, 1.48);
  portrait.castShadow = false;
  wood(interior, -c.w / 2 + .29, 2.05, -.52, .03, .91, 1.30, '#766b68');
  for (let i = 0; i < 5; i++) wood(interior, -c.w / 2 + .313, 1.81 + noise(i, 47) * .45,
    -.98 + i * .23, .02, .32 + noise(i, 58) * .18, .14, i % 2 === 0 ? '#495a60' : '#a9a2a1');
  furnishings(interior, c);
  roomFinishes(interior, c);
  shape(interior, sphere, '#ecc389', .56, 2.99, .1, .22, .13, .22).material = amber;
  wood(interior, .56, 3.31, .1, .052, .83, .05, iron);
  batchStatic(group);
  const cap = roof(group, c);
  batchStatic(cap);
  group.add(interior);
  batchStatic(interior);
  return { cottage: c, interior };
}

function batchStatic(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const buckets = new Map();
  group.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.skipBatch) return;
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

const rounded = new THREE.BoxGeometry(1, 1, 1, 7, 7, 7);
const corners = rounded.attributes.position;
for (let i = 0; i < corners.count; i++) {
  const point = new THREE.Vector3().fromBufferAttribute(corners, i);
  const core = point.clone().clampScalar(-.33, .33);
  point.sub(core).normalize().multiplyScalar(.17).add(core);
  corners.setXYZ(i, point.x, point.y, point.z);
}
rounded.computeVertexNormals();
const wreathRing = new THREE.TorusGeometry(.23, .068, 6, 18);
const pottery = new THREE.CylinderGeometry(.145, .10, .23, 8);
const leafGeometry = new THREE.SphereGeometry(1, 7, 5);
const archProfile = new THREE.Shape();
archProfile.moveTo(-.5, -.57);
archProfile.lineTo(.5, -.57);
archProfile.lineTo(.5, .10);
archProfile.absarc(0, .10, .5, 0, Math.PI, false);
archProfile.lineTo(-.5, -.57);
const arch = new THREE.ShapeGeometry(archProfile);

function shelfPlant(group, x, y, z, size, color) {
  const pot = shape(group, pottery, color, x, y + .10 * size, z, size, size, size);
  pot.castShadow = false;
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.39;
    const leaf = shape(group, leafGeometry, i % 2 ? '#80a278' : '#55785a',
      x + Math.cos(angle) * size * .103, y + size * (.31 + .04 * i), z + Math.sin(angle) * size * .103,
      .059 * size, .218 * size, .038 * size);
    leaf.rotation.set(.32, angle, -.43);
    leaf.castShadow = false;
  }
}

function roomFinishes(room, c) {
  const wallColor = '#e5cdb5', rail = '#d5a986', front = c.d / 2;
  for (const level of [0, wallHeight]) {
    const height = level ? upperWallHeight : wallHeight;
    for (const wall of cottageWalls(c)) {
      const side = wall.w < .5;
      const x = side ? wall.x - Math.sign(wall.x) * .175 : wall.x;
      const z = side ? wall.z : wall.z - Math.sign(wall.z) * .175;
      const w = side ? .02 : wall.w - .05, d = side ? wall.d - .05 : .02;
      wood(room, x, level + height / 2, z, w, height - .29, d, wallColor);
      wood(room, x * (side ? .998 : 1), level + .89, z * (side ? 1 : .998), w + .023, .09, d + .023, rail);
    }
    for (const side of [-1, 1]) {
      if (!level) {
        const shade = new THREE.Group();
        shade.position.set(side * c.w * .315, 2.07, front - .235);
        shade.rotation.y = Math.PI;
        room.add(shade);
        shape(shade, arch, '#faf0da', 0, 0, 0, 1.52, 1.55, 1);
        shape(shade, arch, '#deb17e', 0, .02, .011, 1.35, 1.36, 1);
        for (const x of [-.50, 0, .50]) wood(shade, x, -.04, .025, .047, 1.09, .039, '#fff0d4');
        wood(shade, 0, -.25, .025, 1.46, .052, .04, '#fff0d4');
      }
    }
  }
  const back = -c.d / 2 + .22;
  for (const [x, y, tones] of [[-3.1, 1.74, ['#c78b6b', '#dad19f']], [-3.1, 2.39, ['#84a898', '#d2917a']]]) {
    shape(room, rounded, '#c49572', x, y, back + .13, 1.22, .095, .37);
    shelfPlant(room, x - .23, y + .05, back + .16, .62, tones[0]);
    shelfPlant(room, x + .24, y + .05, back + .16, .48, tones[1]);
  }
}

const logGeometry = new THREE.CylinderGeometry(.091, .106, .78, 11);
const fireTime = { value: 0 };
const flames = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: fireTime },
  vertexShader: `
    varying vec2 tex;
    void main() {
      tex = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float time;
    varying vec2 tex;
    float tongue(float x, float y, float center, float reach, float speed) {
      float wave = sin(time * speed + y * 7.0 + center * 9.0) * y * 0.16;
      float core = abs(x - center + wave) / (0.15 * (1.08 - y * 0.72));
      return (1.0 - smoothstep(0.38, 1.05, core)) * (1.0 - smoothstep(reach * 0.58, reach, y));
    }
    void main() {
      float y = tex.y;
      float a = tongue(tex.x, y, 0.30, 0.67 + sin(time * 6.3) * .10, 5.0);
      float b = tongue(tex.x, y, 0.51, 0.88 + cos(time * 5.5) * .09, 6.4);
      float c = tongue(tex.x, y, 0.68, 0.73 + sin(time * 6.8) * .12, 4.1);
      float intensity = min(1.0, a + b + c);
      vec3 orange = mix(vec3(1.0, .15, .015), vec3(1.0, .62, .16), intensity);
      vec3 bright = mix(vec3(1.0, .87, .49), orange, smoothstep(.13, .57, y));
      gl_FragColor = vec4(bright, intensity * smoothstep(0.0, 0.08, y) * .89);
      #include <colorspace_fragment>
    }`
});

export function animateHearths(time) {
  fireTime.value = time;
}

function fireplace(group, c, hearth) {
  const ash = '#302825', ledge = '#817064';
  wood(group, 0, .105, hearth.z + .17, 2.88, .21, 1.30, '#716762');
  wood(group, 0, .84, hearth.z - .43, 2.58, 1.56, .26, '#594b42');
  wood(group, 0, .57, hearth.z - .28, 1.54, .95, .077, ash);
  wood(group, 0, 1.45, hearth.z, 2.53, .31, .67, ledge);
  wood(group, 0, 1.64, hearth.z, 2.87, .19, .85, '#64453b');
  wood(group, 0, 1.75, hearth.z, 2.91, .065, .88, '#a27758');
  const stones = ['#827063', '#94816f', '#a18b77', '#716358', '#907b6e'];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 6; row++) {
      const offset = row % 2 ? .058 : -.025;
      for (let column = 0; column < 2; column++) {
        const x = side * (.82 + column * .265 + offset);
        shape(group, rounded, stones[(row * 2 + column + (side > 0 ? 2 : 0)) % stones.length],
          x, .25 + .192 * row, hearth.z + .085, .31, .185, .69);
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    shape(group, rounded, stones[i % stones.length], (i - 3) * .334, 1.39, hearth.z + .34, .33, .23, .2);
  }
  for (let i = 0; i < 6; i++) {
    const log = shape(group, logGeometry, i % 2 ? '#4c372f' : '#604735',
      (i % 3 - 1) * .23, .29 + Math.floor(i / 3) * .10, hearth.z + .145 - (i % 2) * .17, 1, 1, 1);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i - 2.5) * .26;
  }
  for (let i = 0; i < 12; i++) {
    const ember = shape(group, sphere, '#f38d47', (noise(i, 12) - .5) * 1.08, .245 + noise(i, 24) * .10,
      hearth.z + noise(i, 9) * .42, .032 + noise(i, 15) * .037, .021, .034);
    ember.material = amber;
    ember.castShadow = false;
  }
  for (const twist of [-.54, .54]) {
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.17), flames);
    flame.position.set(0, .82, hearth.z + .22);
    flame.rotation.y = twist;
    flame.userData.skipBatch = true;
    group.add(flame);
  }
  for (const side of [-1, 1]) {
    wood(group, side * 1.06, 1.87, hearth.z + .095, .22, .18, .22, '#5f4438');
    wood(group, side * 1.06, 2.02, hearth.z + .095, .096, .24, .097, '#e9d7ad');
    shape(group, sphere, '#ffc26b', side * 1.06, 2.17, hearth.z + .095, .036, .075, .036).material = amber;
  }
  framePicture(group, 0, 2.31, hearth.z - .40, 1.39, .89, 0, c.trim);
  for (const [i, x] of [-.70, -.02, .66].entries()) {
    const stocking = new THREE.Group();
    stocking.position.set(x, 1.56, hearth.z + .457);
    stocking.rotation.z = (i - 1) * .11;
    group.add(stocking);
    const shade = ['#ae4e44', '#6b8167', '#9a5a54'][i];
    shape(stocking, rounded, shade, 0, -.18, 0, .20, .36, .13);
    shape(stocking, rounded, shade, .073, -.322, 0, .31, .142, .13);
    shape(stocking, rounded, '#eee1cb', 0, -.026, .005, .23, .097, .15);
  }
}

function sofa(group, c, bench) {
  const fabric = '#' + new THREE.Color(c.furnishing).lerp(new THREE.Color('#ddaa96'), .34).getHexString();
  const piping = new THREE.Color(fabric).lerp(new THREE.Color('#e5c6a5'), .24);
  const pipingHex = '#' + piping.getHexString();
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    wood(group, bench.x + side * .47, .158, bench.z + end * 1.31, .14, .29, .16, '#614737');
  }
  shape(group, rounded, fabric, bench.x, .403, bench.z, bench.w, .36, bench.d);
  shape(group, rounded, pipingHex, bench.x + .044, .58, bench.z, bench.w * .93, .104, bench.d * .908);
  for (const offset of [-1, 0, 1]) {
    shape(group, rounded, fabric, bench.x + .064, .753, bench.z + offset * .89, 1.08, .243, .88);
    const back = shape(group, rounded, pipingHex, bench.x - .475, 1.05, bench.z + offset * .93, .29, .80, .94);
    back.rotation.z = .105;
    shape(group, sphere, fabric, bench.x - .307, 1.19, bench.z + offset * .93, .033, .030, .030);
  }
  for (const sign of [-1, 1]) {
    shape(group, rounded, fabric, bench.x, .86, bench.z + sign * 1.46, 1.23, .45, .32);
    const throwPillow = shape(group, rounded, sign < 0 ? '#c8a16d' : '#ac6254',
      bench.x - .30, 1.01, bench.z + sign * 1.03, .28, .47, .50);
    throwPillow.rotation.z = .30;
    throwPillow.rotation.x = -sign * .23;
  }
  textile(group, bench.x + .17, .888, bench.z - .61, .86, .57, '#b99163', '#8a5549', Math.PI / 2);
  const blanket = textile(group, bench.x + .60, .687, bench.z - .61, .57, .45, '#b99163', '#8a5549', 0, Math.PI / 2);
  blanket.castShadow = false;
}

const textileMaterials = new Map();
function tartan(main, stripe) {
  const key = main + stripe;
  if (textileMaterials.has(key)) return textileMaterials.get(key);
  const cloth = document.createElement('canvas');
  cloth.width = cloth.height = 128;
  const ctx = cloth.getContext('2d');
  ctx.fillStyle = main;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripe;
  ctx.globalAlpha = .57;
  for (let i = 0; i < 128; i += 32) {
    ctx.fillRect(i, 0, 10, 128);
    ctx.fillRect(0, i, 128, 10);
  }
  ctx.fillStyle = '#eddcc5';
  ctx.globalAlpha = .31;
  for (let i = 14; i < 128; i += 32) {
    ctx.fillRect(i, 0, 1, 128);
    ctx.fillRect(0, i, 128, 1);
  }
  const texture = new THREE.CanvasTexture(cloth);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: .98, side: THREE.DoubleSide });
  textileMaterials.set(key, material);
  return material;
}

const fabricPlane = new THREE.PlaneGeometry(1, 1);
function textile(group, x, y, z, w, h, color, stripe, pitch, yaw = 0) {
  const cloth = new THREE.Mesh(fabricPlane, tartan(color, stripe));
  cloth.position.set(x, y, z);
  cloth.rotation.set(-pitch, yaw, 0);
  cloth.scale.set(w, h, 1);
  cloth.receiveShadow = true;
  group.add(cloth);
  return cloth;
}

function framePicture(group, x, y, z, w, h, turn, trim) {
  const picture = new THREE.Group();
  picture.position.set(x, y, z);
  picture.rotation.y = turn;
  group.add(picture);
  wood(picture, 0, 0, 0, w, h, .12, trim);
  wood(picture, 0, 0, .067, w * .90, h * .86, .035, '#e1ceb6');
  wood(picture, 0, 0, .091, w * .75, h * .69, .025, '#8b9a9c');
  for (let i = 0; i < 4; i++) {
    const hill = shape(picture, rounded, ['#798b84', '#586b65', '#62736c', '#aab2a5'][i], (i - 1.5) * w * .123,
      -h * .14 + noise(i, 31) * h * .12, .11 + i * .012, w * .37, h * .26, .013);
    hill.rotation.z = (i % 2 ? -1 : 1) * .20;
  }
  shape(picture, sphere, '#ead1a4', w * .22, h * .19, .113, h * .065, h * .065, .008);
}

function buildUpstairs(group, interior, c) {
  const stair = cottageStairs(c);
  const front = c.d / 2;
  for (const wall of cottageWalls(c)) {
    wood(group, wall.x, wallHeight + upperWallHeight / 2, wall.z, wall.w, upperWallHeight, wall.d, c.wall);
    wood(group, wall.x, wallHeight + .105, wall.z, wall.w + .05, .20, wall.d + .06, c.trim);
    wood(group, wall.x, wallHeight + upperWallHeight - .08, wall.z, wall.w + .09, .17, wall.d + .09, c.trim);
  }
  wood(group, 0, wallHeight + upperWallHeight / 2, front, doorwayWidth + .08, upperWallHeight, wallDepth, c.wall);
  wood(group, 0, wallHeight - .052, front + .075, c.w + .26, .28, .54, c.trim);
  wood(group, 0, wallHeight + upperWallHeight - .015, 0, c.w, .18, c.d, '#705745');
  for (const side of [-1, 1]) {
    const windowX = side * c.w * .27;
    window(group, windowX, wallHeight + 1.68, front + .123, c.trim, 0);
    window(interior, windowX, wallHeight + 1.68, front - .179, c.trim, 2);
    window(group, side * (c.w / 2 + .123), wallHeight + 1.72, -.46, c.trim, side);
    wood(group, side * (c.w / 2), wallHeight + upperWallHeight / 2, front + .09, .25, upperWallHeight, .43, c.trim);
    beamBetween(group, side * c.w * .46, wallHeight + .17, side * c.w * .36, wallHeight + .91, front + .211, c.trim, .19);
  }
  for (const deck of upperFloorPanels(c)) {
    wood(interior, deck.x, wallHeight - .117, deck.z, deck.w, .23, deck.d, '#795844');
    const planks = new THREE.Mesh(fabricPlane, boards);
    planks.rotation.x = -Math.PI / 2;
    planks.position.set(deck.x, wallHeight + .007, deck.z);
    planks.scale.set(deck.w, deck.d, 1);
    planks.receiveShadow = true;
    interior.add(planks);
  }
  const risers = 19;
  const depth = (stair.bottom - stair.top) / risers;
  const rise = wallHeight / risers;
  for (let i = 0; i < risers; i++) {
    const y = (i + .5) * rise, z = stair.bottom - (i + .50) * depth;
    wood(interior, stair.x, y, z, stair.w, rise, depth + .01, '#82604b');
    wood(interior, stair.x, y + rise / 2 + .007, z + .014, stair.w + .031, .049, depth + .058, '#aa815d');
  }
  const railX = stair.left - .055;
  const railGap = stair.bottom - stair.top;
  const diagonal = wood(interior, railX, wallHeight * .5 + .84, (stair.top + stair.bottom) / 2,
    .13, .13, Math.hypot(railGap, wallHeight), c.trim);
  diagonal.rotation.x = Math.atan2(wallHeight, railGap);
  for (let i = 0; i < 10; i++) {
    const fraction = i / 9, y = wallHeight * fraction;
    wood(interior, railX, y + .42, stair.bottom - fraction * railGap, .099, .84, .095, c.trim);
    wood(interior, railX, wallHeight + .47, stair.bottom - fraction * railGap, .101, .94, .094, c.trim);
  }
  wood(interior, railX, wallHeight + .97, (stair.top + stair.bottom) / 2, .14, .13, railGap, c.trim);
  wood(interior, stair.x, wallHeight + .97, stair.bottom + .061, stair.w, .11, .14, c.trim);
  for (const side of [-.81, 0, .81]) wood(interior, stair.x + side, wallHeight + .49, stair.bottom + .061, .095, .96, .095, c.trim);
  upperRooms(interior, c);
}

function upperRooms(group, c) {
  const room = new THREE.Group();
  room.position.y = wallHeight;
  group.add(room);
  const [bed, wardrobe, chest, seat] = upperFurniture(c);
  shape(room, rounded, '#826148', bed.x, .37, bed.z, bed.w, .43, bed.d);
  shape(room, rounded, '#dac5a9', bed.x, .63, bed.z, bed.w * .954, .199, bed.d * .935);
  wood(room, bed.x, .70, bed.z - 1.25, bed.w * .95, 1.21, .14, c.trim);
  textile(room, bed.x, .745, bed.z + .19, bed.w * .94, 1.80, c.furnishing, '#d0ac7d', Math.PI / 2);
  for (const side of [-1, 1]) shape(room, rounded, '#f0e1ce', bed.x + side * .43, .79, bed.z - .84, .73, .19, .46);
  shape(room, rounded, '#94ad9d', wardrobe.x, 1.02, wardrobe.z, wardrobe.w, 2.03, wardrobe.d);
  for (const side of [-1, 1]) {
    wood(room, wardrobe.x + side * .39, 1.04, wardrobe.z + .485, .731, 1.62, .088, '#b3c4aa');
    wood(room, wardrobe.x + side * .39, 1.04, wardrobe.z + .534, .555, 1.38, .035, '#9db49f');
    shape(room, sphere, '#d6a86b', wardrobe.x + side * .15, 1.02, wardrobe.z + .61, .048, .048, .048);
  }
  shape(room, rounded, '#765343', chest.x, .38, chest.z, chest.w, .76, chest.d);
  for (const offset of [-.29, .29]) wood(room, chest.x, .37 + offset * .20, chest.z + .50, chest.w * .88, .026, .064, '#aa8560');
  shape(room, rounded, c.furnishing, seat.x, .40, seat.z, seat.w, .60, seat.d);
  shape(room, rounded, '#bd926c', seat.x, .63, seat.z, seat.w * .95, .14, seat.d * .95);
  textile(room, -.72, .023, .49, 3.3, 3.21, '#896459', c.furnishing, Math.PI / 2);
  shape(room, rounded, '#ab916e', -2.64, .11, 1.50, 1.19, .24, .94);
  shape(room, rounded, c.furnishing, -2.64, .215, 1.50, 1.016, .17, .74);
  framePicture(room, -c.w / 2 + .194, 1.96, .29, 1.37, .91, Math.PI / 2, c.trim);
  framePicture(room, .45, 1.91, c.d / 2 - .209, 1.22, .82, Math.PI, c.trim);
  const lampX = -1.47, lampZ = -c.d / 2 + .46;
  shape(room, rounded, '#795443', lampX, .38, lampZ, .73, .75, .67);
  wood(room, lampX, 1.00, lampZ, .086, .52, .085, '#b4875b');
  const shade = new THREE.CylinderGeometry(.19, .31, .39, 20);
  shape(room, shade, '#e9b887', lampX, 1.29, lampZ, 1, 1, 1).material = amber;
}
