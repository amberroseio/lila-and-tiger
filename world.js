import * as THREE from 'three';
import { makeCat, shape } from './cats.js';
import { christmas, cottages, floorAt, pathDistance, places, hedgeCells, cellSize, ornaments, mice, dogs, cheese, home, walkable } from './village.js';
import { noise } from './noise.js';

const box = new THREE.BoxGeometry();
const sphere = new THREE.SphereGeometry(1, 10, 7);
const fir = new THREE.ConeGeometry(1, 1, 9);
const trunk = new THREE.CylinderGeometry(.65, 1, 1, 7);
const amber = new THREE.MeshBasicMaterial({ color: '#ffbd65' });
const glowGeometry = new THREE.SphereGeometry(1, 8, 6);

function at(scene, x, z) {
  const group = new THREE.Group();
  group.position.set(x, floorAt(x, z), z);
  scene.add(group);
  return group;
}

function glow(parent, x, y, z, scale) {
  const mesh = new THREE.Mesh(glowGeometry, amber);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(scale);
  parent.add(mesh);
}

function makeGround(scene, season) {
  const geometry = new THREE.PlaneGeometry(200, 200, 160, 160).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const base = new THREE.Color(season.snow);
  const path = new THREE.Color(season.path);
  const shade = new THREE.Color();
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const distant = Math.max(0, Math.hypot(x, z) - 52);
    positions.setY(i, floorAt(x, z) + distant * noise(x * .035, z * .035) * .52);
    const strength = Math.max(0, 1 - pathDistance(x, z) / 2.6);
    shade.copy(base).lerp(path, strength * .9).multiplyScalar(.91 + .13 * noise(x * .31, z * .31));
    colors.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

function tree(scene, x, z, h, season, decorated = false) {
  const tree = at(scene, x, z);
  shape(tree, trunk, '#514045', 0, h * .25, 0, h * .061, h * .5, h * .061);
  for (let i = 0; i < 4; i++) {
    const w = h * (.28 - i * .047), y = h * (.38 + i * .18);
    shape(tree, fir, season.needles, 0, y, 0, w, h * .46, w);
    shape(tree, fir, '#cddfec', 0, y + h * .048, 0, w * .84, h * .387, w * .84);
  }
  if (decorated) {
    glow(tree, 0, h * 1.18, 0, .24);
    for (let i = 0; i < 47; i++) {
      const t = i / 46, angle = i * 1.02, r = h * (.264 - t * .225);
      glow(tree, Math.cos(angle) * r, h * (.25 + t * .77), Math.sin(angle) * r, .09);
    }
  }
}

function cabin(scene, c) {
  const house = at(scene, c.x, c.z);
  house.rotation.y = c.turn;
  shape(house, box, '#4b4b58', 0, .17, 0, c.w + .15, .46, c.d + .15);
  shape(house, box, c.wall, 0, 1.66, 0, c.w, 3, c.d);
  for (let band = 0; band < 10; band++) {
    shape(house, box, '#272a37', 0, .39 + band * .275, c.d / 2 + .012, c.w, .025, .028);
  }
  const roof = new THREE.CylinderGeometry(1, 1, c.d + .52, 3, 1).rotateX(Math.PI / 2);
  shape(house, roof, c.roof, 0, 3.82, 0, c.w * .61, 1.42, 1);
  shape(house, roof, '#dde7f3', 0, 3.96, 0, c.w * .64, 1.42, 1.018);
  shape(house, box, '#6e5957', c.w * .25, 4.35, -.83, .73, 1.6, .69);
  shape(house, box, '#e4eff9', c.w * .25, 5.16, -.83, .81, .14, .77);
  shape(house, box, '#344452', 0, 1.25, c.d / 2 + .052, 1.19, 2.03, .11);
  shape(house, box, '#abb7c6', 0, .22, c.d / 2 + .33, 1.47, .24, .71);
  for (const side of [-1, 1]) {
    const window = new THREE.Mesh(box, amber);
    window.position.set(side * c.w * .29, 1.78, c.d / 2 + .065);
    window.scale.set(1.19, .94, .09);
    house.add(window);
    for (const x of [-.57, 0, .57]) shape(house, box, '#55414a', side * c.w * .29 + x, 1.78, c.d / 2 + .13, .075, 1.04, .07);
    shape(house, box, '#55414a', side * c.w * .29, 1.78, c.d / 2 + .13, 1.2, .065, .07);
  }
  for (let i = 0; i < 9; i++) glow(house, (i - 4) * c.w / 9, 2.98 - .15 * Math.sin(i * .7), c.d / 2 + .15, .047);
}

function lantern(parent, x, y, z, s = 1) {
  shape(parent, box, '#473946', x, y - .18 * s, z, .38 * s, .11 * s, .38 * s);
  glow(parent, x, y, z, .14 * s);
  shape(parent, fir, '#544452', x, y + .21 * s, z, .28 * s, .24 * s, .28 * s);
}

function winterParticles(scene, enabled) {
  if (!enabled) return () => {};
  const data = new Float32Array(1050 * 3);
  for (let i = 0; i < data.length; i += 3) {
    data[i] = (noise(i, .8) - .5) * 100;
    data[i + 1] = noise(i, 7) * 16;
    data[i + 2] = (noise(i, 1.8) - .5) * 100;
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(data, 3);
  geometry.setAttribute('position', position);
  const flakes = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#f1f5ff', size: .095, opacity: .73, transparent: true, depthWrite: false }));
  scene.add(flakes);
  return (dt, time) => {
    for (let i = 0; i < data.length; i += 3) {
      data[i] += Math.sin(time + i) * dt * .16;
      data[i + 1] -= dt * (.65 + (i % 7) * .09);
      if (data[i + 1] < floorAt(data[i], data[i + 2])) data[i + 1] = 16;
    }
    position.needsUpdate = true;
  };
}

export function createWorld(host, season = christmas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(season.sky);
  scene.fog = new THREE.FogExp2(season.fog, .012);
  const camera = new THREE.PerspectiveCamera(56, 1, .045, 145);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(season.ambient, '#66768b', 2));
  const moon = new THREE.DirectionalLight(season.sun, 1.9);
  moon.position.set(-24, 39, 23);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1536, 1536);
  Object.assign(moon.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, far: 125 });
  moon.shadow.normalBias = .07;
  scene.add(moon);
  makeGround(scene, season);
  cottages.forEach(c => cabin(scene, c));
  hedgeCells.forEach(({ x, z }, i) => {
    const hedge = at(scene, x, z);
    shape(hedge, box, '#284e53', 0, 1, 0, cellSize + .035, 2.17, cellSize + .035);
    shape(hedge, box, '#d2e3ed', 0, 2.13, 0, cellSize + .045, .18, cellSize + .045);
    if (i % 4 === 0) glow(hedge, .28, 2.22, .16, .09);
  });
  for (let i = 0; i < 180; i++) {
    const x = (noise(i, 5.1) - .5) * 170, z = (noise(i, 98.2) - .5) * 170;
    if (Math.abs(x) < 34 && Math.abs(z) < 39) continue;
    tree(scene, x, z, 3.3 + noise(i, 2) * 7, season);
  }
  tree(scene, -8, 12, 6.35, season, true);
  for (const [x, z] of [[-2, 23], [3, 23], [-6, 15], [-11, 3], [-19, 2], [-1.7, -11], [1.7, -11], [13, 1], [20, -4], [23, -4], [5, 13], [16, 12], [0, -36]]) {
    const post = at(scene, x, z);
    shape(post, box, '#5b4850', 0, .7, 0, .12, 1.4, .12);
    lantern(post, 0, 1.45, 0, 1.18);
  }

  const lila = makeCat(scene, { coat: '#21232d', bib: '#f3efeb', tuxedo: true, santa: true });
  const tiger = makeCat(scene, { coat: '#756253', bib: '#c6b49d', stripe: '#362e2e', eyes: '#879a84', size: .66 });
  const girl = marley(scene);
  const mouseModels = mice.map(() => smallAnimal(scene));
  const dogModels = dogs.map(() => smallAnimal(scene, true));
  const guests = places.map((point, i) => ({
    point, guest: makeCat(scene, { ...point, size: .91 }),
    seat: { x: home.x - 2.3 + i * 1.5, z: home.z + 1.8, facing: Math.PI }
  }));
  const props = new Map(places.filter(p => p.task).map(p => {
    const group = at(scene, p.x - .95, p.z + .38);
    if (p.id === 'pepper') {
      lantern(group, 0, .34, 0, 1.7);
      const cable = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.22, .05, .1), new THREE.Vector3(-.68, .09, .35),
        new THREE.Vector3(-.45, .07, .63), new THREE.Vector3(.22, .06, .67)
      ]);
      shape(group, new THREE.TubeGeometry(cable, 16, .04, 6), '#323b4d', 0, 0, 0, 1, 1, 1);
    } else if (p.id === 'moss') {
      shape(group, trunk, '#a6564f', 0, .24, 0, .31, .49, .31);
      for (let i = 0; i < 8; i++) {
        const angle = i * 2.4;
        const leaf = shape(group, sphere, i % 3 ? '#ad2e53' : '#386956',
          Math.cos(angle) * .21, .61 + (i % 3) * .07, Math.sin(angle) * .21, .21, .055, .10);
        leaf.rotation.y = -angle;
      }
      glow(group, 0, .76, 0, .085);
    } else {
      shape(group, box, p.color, 0, .29, 0, .62, .58, .59);
      shape(group, box, '#e4c278', 0, .301, 0, .13, .61, .602);
      shape(group, box, p.color, .20, .66, -.06, .37, .22, .38);
    }
    group.traverse(child => { child.castShadow = false; });
    return [p.id, group];
  }));
  const baubles = new Map(ornaments.map(o => {
    const group = at(scene, o.x, o.z);
    shape(group, sphere, o.color, 0, .29, 0, .26, .263, .26);
    glow(group, 0, .545, 0, .079);
    group.traverse(child => { child.castShadow = false; });
    return [o.id, group];
  }));
  const table = at(scene, cheese.x, cheese.z);
  shape(table, box, '#624450', 0, .36, 0, .84, .73, .68);
  shape(table, box, '#9f354c', 0, .73, 0, .94, .09, .78);
  const cheeseWedge = shape(table, new THREE.CylinderGeometry(.32, .32, .18, 3), '#ffc861', 0, .88, 0, 1, 1, 1);
  const cover = shape(table, sphere, '#67566d', 0, .90, 0, .36, .23, .36);
  cover.castShadow = cheeseWedge.castShadow = false;
  const snow = winterParticles(scene, season.snowfall);
  const projection = new THREE.Vector3();
  let cameraReady = false;

  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = width < height ? 64 : 56;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(host);
  resize();

  return {
    render(state, time, dt, reduced) {
      const { player, kitten, yaw, pitch, invited, mischief, collected, finished, cheeseSaved } = state;
      lila.pose(player, time, player.moving, reduced);
      girl.wave.rotation.z = state.called && !finished && !reduced ? -.83 + Math.sin(time * 7) * .35 : -.15;
      mice.forEach((mouse, i) => {
        mouseModels[i].visible = !state.scared.has(mouse.id);
        poseAnimal(mouseModels[i], state.mouseActors[i], time, reduced);
      });
      dogModels.forEach((dog, i) => poseAnimal(dog, state.dogActors[i], time, reduced));
      tiger.pose(kitten, time + .6, kitten.moving, reduced);
      guests.forEach(({ point, guest, seat }, i) => {
        const actor = invited.has(point.id) ? seat : { ...point, facing: Math.PI - i * .54 };
        guest.pose({ ...actor, y: floorAt(actor.x, actor.z) }, time + i, false, reduced);
      });
      for (const [id, group] of props) group.rotation.z = mischief.has(id) && !invited.has(id) ? 1.17 : 0;
      for (const [id, group] of baubles) group.visible = !collected.has(id);
      cheeseWedge.visible = !cheeseSaved || finished;
      cover.visible = cheeseSaved && !finished;

      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      let distance = .36;
      while (distance < 4.6 && walkable(player.x + dx * (distance + .24), player.z + dz * (distance + .24), .13)) distance += .24;
      const x = player.x + dx * distance, z = player.z + dz * distance;
      const altitude = Math.max(floorAt(x, z) + 1.95, player.y + 2.04 + pitch * distance);
      const blend = cameraReady ? Math.min(1, dt * 12) : 1;
      camera.position.lerp(projection.set(x, altitude, z), blend);
      camera.lookAt(player.x - dx * 2.0, player.y + .84, player.z - dz * 2.0);
      camera.updateMatrixWorld();
      cameraReady = true;
      snow(reduced ? 0 : dt, time);
      renderer.render(scene, camera);
    },
    project(point, height = 1.66) {
      projection.set(point.x, floorAt(point.x, point.z) + height, point.z).project(camera);
      if (projection.z < -1 || projection.z > 1 || Math.abs(projection.x) > .91 || Math.abs(projection.y) > .88) return null;
      return { x: (1 + projection.x) * 50, y: (1 - projection.y) * 50 };
    }
  };
}

function marley(scene) {
  const group = at(scene, -.15, 28.92);
  const jumper = '#792840', skirt = '#454751', hair = '#c89562', skin = '#edb896';
  for (const side of [-1, 1]) {
    shape(group, sphere, '#66758a', side * .15, .34, 0, .12, .33, .11);
    shape(group, sphere, '#3f2d39', side * .15, .13, -.11, .135, .125, .22);
  }
  shape(group, trunk, skirt, 0, .76, 0, .36, .54, .25);
  shape(group, sphere, jumper, 0, 1.23, 0, .33, .41, .25);
  shape(group, sphere, '#c3cadf', 0, 1.57, 0, .17, .08, .17);
  shape(group, sphere, hair, 0, 1.88, .045, .29, .34, .28);
  shape(group, sphere, skin, 0, 1.81, -.09, .251, .275, .24);
  shape(group, sphere, hair, -.095, 2.00, -.13, .207, .106, .186).rotation.z = -.24;
  for (const side of [-1, 1]) {
    shape(group, sphere, hair, side * .225, 1.73, .035, .103, .20, .14);
    shape(group, sphere, '#4b3b48', side * .085, 1.85, -.304, .034, .04, .019);
    shape(group, sphere, '#d18a83', side * .132, 1.78, -.297, .036, .02, .017);
  }
  shape(group, sphere, '#975c60', 0, 1.724, -.307, .06, .019, .02);
  const wave = new THREE.Group();
  wave.position.set(.28, 1.44, 0);
  group.add(wave);
  shape(wave, sphere, jumper, 0, -.20, 0, .118, .24, .106);
  shape(wave, sphere, skin, 0, -.42, 0, .089, .109, .08);
  shape(group, sphere, jumper, -.32, 1.24, 0, .118, .25, .106).rotation.z = -.18;
  shape(group, sphere, skin, -.36, 1.02, 0, .08, .10, .08);
  wave.traverse(child => { child.castShadow = false; });
  return { wave };
}

function smallAnimal(scene, dog = false) {
  const group = new THREE.Group();
  scene.add(group);
  const fur = dog ? '#a67b63' : '#605b67';
  const light = dog ? '#e3baa1' : '#92838d';
  shape(group, sphere, fur, 0, .36, .08, .24, .232, .44);
  shape(group, sphere, fur, 0, .48, -.27, .23, .228, .23);
  shape(group, sphere, light, 0, .41, -.42, .15, .12, .16);
  shape(group, sphere, '#292330', 0, .44, -.554, .065, .048, .043);
  shape(group, sphere, light, 0, .41, .54, .064, .058, .27).rotation.x = .33;
  for (const side of [-1, 1]) {
    shape(group, sphere, light, side * .19, dog ? .50 : .67, -.23, .083, dog ? .16 : .094, .103);
    shape(group, sphere, '#231e29', side * .11, .52, -.445, .035, .036, .03);
    for (const z of [-.19, .3]) shape(group, sphere, fur, side * .145, .16, z, .073, .18, .082);
  }
  group.scale.setScalar(dog ? 1.95 : .55);
  group.traverse(child => { child.castShadow = false; });
  return group;
}

function poseAnimal(model, actor, time, reduced) {
  model.position.set(actor.x, actor.y + (actor.moving && !reduced ? Math.abs(Math.sin(time * 20)) * .078 : 0), actor.z);
  model.rotation.y = actor.facing;
}
