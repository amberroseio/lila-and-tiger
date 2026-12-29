import { activeFork, makeTrackStamp } from './footprints.js?v=21';
import * as THREE from './vendor/three.module.min.js';
import { makeCat, shape } from './cats.js?v=15';
import { loadCatPortraits } from './cat-portraits.js?v=8';
import { christmas, cottages, floorAt, pathDistance, places, ornaments, mice, dogs, cheese, home, cottageAt, cottageFloor, cottagePoint, cottageFurniture, upstairs, onStairway, hasUpperFloor, wallHeight, houseTasks, cottageResidents, snowbanks, errands, frozenLake, lakeEdge, walkable } from './village.js?v=15';
import { courses, sampleSegment } from './runner-course.js?v=13';
import { addLanternHalos, nearChasePath, plantWinterVerge } from './winter-scenery.js?v=15';
import { noise } from './noise.js';
import { makeCottage, animateHearths } from './cottages.js?v=15';
import { plantEvergreens } from './evergreens.js?v=20';
import { addSnowClumps, landscapeHeight, makePawprints, makeSnowShade } from './winter-look.js?v=20';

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

function makeGround(scene, season, lowPower) {
  const segments = lowPower ? 104 : 190;
  const geometry = new THREE.PlaneGeometry(200, 200, segments, segments).rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const base = new THREE.Color(season.snow);
  const path = new THREE.Color(season.path);
  const shade = new THREE.Color();
  const coolSnow = new THREE.Color('#b3c6d7');
  const rock = new THREE.Color('#7b8490');
  const colors = [];
  const shadow = makeSnowShade();
  const shadowTint = new THREE.Color('#839bb7');
  // Preserve the spacing of the main game's terrain grid near cottages and the lake.
  const nearScale = 104 / 116;
  const spacing = value => {
    const abs = Math.abs(value);
    return Math.sign(value) * (abs <= 48 / nearScale ? abs * nearScale :
      48 + (abs - 48 / nearScale) * (52 / (100 - 48 / nearScale)));
  };
  for (let i = 0; i < positions.count; i++) {
    const x = lowPower ? spacing(positions.getX(i)) : positions.getX(i);
    const z = lowPower ? spacing(positions.getZ(i)) : positions.getZ(i);
    positions.setXYZ(i, x, landscapeHeight(x, z), z);
  }
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const distant = Math.max(Math.abs(x), Math.abs(z));
    const strength = distant > 40 ? 0 :
      1 - THREE.MathUtils.smoothstep(pathDistance(x, z) + (noise(x * .85, z * .85) - .5) * .55, .52, 2.6);
    const drift = noise(x * .34 + z * .13, z * .41), crust = noise(x * .86, z * .73);
    const driftShade = THREE.MathUtils.smoothstep(drift, .42, .76) * (1 - strength);
    shade.copy(base).lerp(coolSnow, .36 * driftShade).lerp(path, strength * .93)
      .multiplyScalar(.91 + .10 * drift + .08 * crust);
    if (distant > 47) {
      const slope = Math.hypot(normals.getX(i), normals.getZ(i)) / Math.max(.05, normals.getY(i));
      const exposed = THREE.MathUtils.smoothstep(slope + crust * .24, .46, .90);
      shade.lerp(rock, exposed * .85 * THREE.MathUtils.smoothstep(distant, 47, 77));
    } else if (lowPower) {
      shade.lerp(shadowTint, shadow(x, z));
    }
    colors.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const texture = makeSnowTexture();
  if (lowPower) texture.anisotropy = 2;
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .94, map: texture, bumpMap: lowPower ? null : texture, bumpScale: .13
  }));
  ground.receiveShadow = true;
  scene.add(ground);
}

function lantern(parent, x, y, z, s = 1) {
  shape(parent, box, '#473946', x, y - .18 * s, z, .38 * s, .11 * s, .38 * s);
  glow(parent, x, y, z, .14 * s);
  shape(parent, fir, '#544452', x, y + .21 * s, z, .28 * s, .24 * s, .28 * s);
}

function winterParticles(scene, enabled, lowPower) {
  if (!enabled) return () => {};
  const data = new Float32Array((lowPower ? 360 : 1050) * 3);
  for (let i = 0; i < data.length; i += 3) {
    data[i] = (noise(i, .8) - .5) * 100;
    data[i + 1] = noise(i, 7) * 16;
    data[i + 2] = (noise(i, 1.8) - .5) * 100;
    if (cottageAt(data[i], data[i + 2])) data[i] += data[i] < 0 ? -13 : 13;
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const flakes = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#f1f5ff', size: .095, opacity: .73, transparent: true, depthWrite: false }));
  scene.add(flakes);
  let pending = 0;
  return (dt, time) => {
    if (!dt) return;
    pending += dt;
    if (lowPower && pending < .05) return;
    dt = pending;
    pending = 0;
    for (let i = 0; i < data.length; i += 3) {
      data[i] += Math.sin(time + i) * dt * .16;
      data[i + 1] -= dt * (.65 + (i % 7) * .09);
      if (data[i + 1] < .4) data[i + 1] = 16;
    }
    position.needsUpdate = true;
  };
}

export async function createWorld(host, season = christmas) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(season.sky);
  scene.fog = new THREE.FogExp2('#a6bacd', .0118);
  twilight(scene, season);
  const camera = new THREE.PerspectiveCamera(56, 1, .045, 145);
  const mobile = matchMedia('(pointer: coarse)').matches;
  const memory = navigator.deviceMemory;
  const lowPower = /Silk\/|\bKFR[A-Z]+WI\b/i.test(navigator.userAgent) || (mobile && memory > 0 && memory <= 4);
  const loadingPortraits = loadCatPortraits(lowPower);
  const renderer = new THREE.WebGLRenderer({
    antialias: !lowPower,
    powerPreference: lowPower ? 'default' : 'high-performance'
  });
  let viewportRatio = 1;
  let renderScale = 1;
  let appliedRatio = 0;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight('#c9dafa', '#64778c', 1.48));
  const moon = new THREE.DirectionalLight('#ffe3bb', 1.43);
  moon.position.set(-33, 28, 21);
  moon.castShadow = !lowPower;
  moon.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  Object.assign(moon.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, far: 125 });
  moon.shadow.normalBias = .046;
  moon.shadow.bias = -.00019;
  scene.add(moon);
  makeGround(scene, season, lowPower);
  makeFrozenLake(scene, lowPower);
  addSnowClumps(scene, lowPower);
  const pawprints = makePawprints(scene, lowPower);
  const buildings = cottages.map(c => {
    const { interior } = makeCottage(scene, c);
    const door = cottagePoint(c, 0, c.d / 2);
    const hearth = cottageFurniture(c)[0];
    const fireplace = cottagePoint(c, hearth.x, hearth.z + .6);
    return { cottage: c, interior, door, fireplace, floor: cottageFloor(c) };
  });
  const roomLight = new THREE.PointLight('#ffe3be', 45, 12.5, 2);
  roomLight.position.set(0, -20, 0);
  const hearthLight = new THREE.PointLight('#ff8b46', 0, 6.1, 2);
  hearthLight.position.set(0, -20, 0);
  scene.add(roomLight, hearthLight);
  const updateFirDetail = plantEvergreens(scene, mobile || lowPower, lowPower);
  gardenDetails(scene);
  plantWinterVerge(scene, lowPower);
  const tracks = makeRunnerTracks(scene);
  const lampPosts = [[-2, 23], [3, 23], [-6, 15], [-11, 3], [-19, 2], [-2.7, -13], [1.1, -14.3], [-3, -20], [-10, -29], [6, -34], [10, -22], [13, 1], [20, -4], [23, -4], [4, 15.6], [16, 12]];
  for (const [x, z] of lampPosts) {
    const post = at(scene, x, z);
    shape(post, box, '#5b4850', 0, .7, 0, .12, 1.4, .12);
    lantern(post, 0, 1.45, 0, 1.18);
  }
  addLanternHalos(scene, lampPosts);

  await loadingPortraits;
  const lila = makeCat(scene, { portrait: 'lila', coat: '#21232d', bib: '#f3efeb', tuxedo: true, santa: true });
  const tiger = makeCat(scene, { portrait: 'tiger', coat: '#756253', bib: '#c6b49d', stripe: '#362e2e', eyes: '#879a84', size: .66 });
  const girl = marley(scene);
  const people = cottageResidents.map(resident => ({ resident, model: marley(scene, resident) }));
  const searchRing = new THREE.Mesh(new THREE.RingGeometry(.43, .50, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffe198', transparent: true, opacity: .94, depthWrite: false }));
  searchRing.visible = false;
  scene.add(searchRing);
  const marleyHouse = cottageAt(home.x, home.z);
  const visibleRooms = new Set();
  const mouseModels = mice.map(() => smallAnimal(scene));
  const runnerModel = smallAnimal(scene);
  runnerModel.scale.setScalar(.70);
  const dogModels = dogs.map(() => smallAnimal(scene, true));
  const guests = places.map((point, i) => ({
    point, guest: makeCat(scene, { ...point, portrait: point.cottage?.id ?? point.id, size: point.cottage ? .73 : .88 }),
    seat: { x: home.x - 2.4 + i * 1.6, z: home.z + 3.2, facing: .10 * i - .15 }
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
    return [p.id, { group, cottage: p.cottage }];
  }));
  const upstairsProps = new Map(houseTasks.map(task => [task.id, makeMischiefProp(scene, task)]));
  const errandProps = new Map(errands.filter(task => task.item).map(task => [task.id, makeErrandProp(scene, task)]));
  const banks = new Map(snowbanks.map(bank => [bank.id, makeSnowbank(scene, bank)]));
  const pawTrail = makePawTrail(scene);
  let displayedHide = null, displayedFork = null;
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
  const snow = winterParticles(scene, season.snowfall, lowPower);
  const canopySnow = makeCanopySnow(scene, lowPower);
  const iceToy = shape(scene, sphere, '#f2f6fa', frozenLake.x, frozenLake.y + .24, frozenLake.z, .22, .20, .22);
  iceToy.visible = false;
  iceToy.castShadow = false;
  const digSnow = makeDigSnow(scene, lowPower);
  const projection = new THREE.Vector3();
  const picking = new THREE.Raycaster();
  const clickPoint = new THREE.Vector2();
  const hitBall = new THREE.Sphere();
  const hitPoint = new THREE.Vector3();
  let portraitScene;
  let showingPortrait = false;
  const portraitCamera = new THREE.PerspectiveCamera(32, 1, .04, 20);
  let cameraReady = false;
  let indoorLightIntensity = 0;
  let runnerBlend = 0, groomBlend = 0;
  let samplingTime = 0;
  let sampleCount = 0;
  let fastWindows = 0;

  function applyResolution(portrait = false) {
    const ratio = portrait && lowPower ? Math.min(devicePixelRatio, 1, viewportRatio * 1.2) : viewportRatio * renderScale;
    if (ratio !== appliedRatio) {
      appliedRatio = ratio;
      renderer.setPixelRatio(ratio);
    }
  }

  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = width < height ? 64 : 56;
    portraitCamera.aspect = camera.aspect;
    portraitCamera.updateProjectionMatrix();
    camera.updateProjectionMatrix();
    const maxRatio = lowPower ? .95 : mobile ? 1.05 : 1.48;
    viewportRatio = Math.min(devicePixelRatio, maxRatio, lowPower ? Math.sqrt(565000 / (width * height)) : Infinity);
    applyResolution(showingPortrait);
    renderer.setSize(width, height, false);
  }
  new ResizeObserver(resize).observe(host);
  resize();

  return {
    render(state, time, dt, reduced, frameInterval = dt) {
      if (showingPortrait) {
        scene.add(lila.root, tiger.root);
        lila.root.visible = tiger.root.visible = true;
        showingPortrait = false;
        applyResolution();
      }
      if ((mobile || lowPower) && frameInterval < .22) {
        samplingTime += frameInterval;
        if (++sampleCount >= 45) {
          const average = samplingTime / sampleCount;
          if (average > .040) {
            renderScale = Math.max(.68, renderScale * .88);
            fastWindows = 0;
          } else if (average < .025) {
            if (++fastWindows >= 4) {
              renderScale = Math.min(1, renderScale + .06);
              fastWindows = 0;
            }
          } else {
            fastWindows = 0;
          }
          applyResolution();
          samplingTime = 0;
          sampleCount = 0;
        }
      }
      const { player, kitten, yaw, pitch, invited, mischief, collected, finished, cheeseSaved } = state;
      const inside = cottageAt(player.x, player.z);
      visibleRooms.clear();
      for (const { cottage, interior, door } of buildings) {
        interior.visible = cottage === inside || (!inside &&
          Math.abs(player.x - door.x) < 8 && Math.abs(player.z - door.z) < 10);
        if (interior.visible) visibleRooms.add(cottage);
      }
      const upper = upstairs(inside, player.y);
      const stairs = onStairway(inside, player.x, player.z);
      const hide = state.snowHide;
      const iceChase = state.chase?.point.icePrank ? state.chase.focus : null;
      iceToy.visible = Boolean(iceChase);
      if (iceChase) {
        const dx = iceChase.x - kitten.x, dz = iceChase.z - kitten.z;
        const stretch = Math.min(1, .95 / Math.max(.01, Math.hypot(dx, dz)));
        iceToy.position.set(kitten.x + dx * stretch, frozenLake.y + .23, kitten.z + dz * stretch);
      }
      indoorLightIntensity = THREE.MathUtils.lerp(indoorLightIntensity, inside ? 45 : 0, Math.min(1, dt * 8));
      roomLight.intensity = indoorLightIntensity;
      animateHearths(reduced ? 0 : time);
      if (inside) {
        const building = buildings.find(({ cottage }) => cottage === inside);
        const base = building.floor;
        const height = upper ? wallHeight : stairs ? Math.max(0, player.y - base - .55) : 0;
        roomLight.position.set(inside.x + (upper ? -1.1 : 0), base + height + 2.66, inside.z);
        hearthLight.position.set(building.fireplace.x, base + .82, building.fireplace.z);
      }
      const flicker = reduced ? 0 : Math.sin(time * 13) * 1.7 + Math.sin(time * 43) * .9;
      hearthLight.intensity = inside && !upper ? 9.7 + flicker : 0;
      lila.pose(player, time, player.moving, reduced, state.groom?.age ?? null, state.digSnow ? time - state.digSnow.start : null);
      girl.root.visible = visibleRooms.has(marleyHouse);
      girl.wave.rotation.z = state.called && !finished && !reduced ? -.83 + Math.sin(time * 7) * .35 : -.15;
      for (const { resident, model } of people) {
        model.root.visible = visibleRooms.has(resident.cottage);
        if (!model.root.visible) continue;
        const person = state.residentActors[resident.cottage.id];
        const stride = reduced || !person.moving ? 0 : Math.sin(person.steps * 6.4) * .41;
        model.root.position.set(person.x, person.y + Math.abs(stride) * .16, person.z);
        model.root.rotation.y = person.facing;
        model.wave.rotation.z = state.houseEscort?.resident === resident ? -.98 + stride * .41 : -.16;
        model.legs.forEach((leg, index) => { leg.rotation.x = index === 0 ? stride : -stride; });
      }
      mice.forEach((mouse, i) => {
        mouseModels[i].visible = !state.scared.has(mouse.id);
        poseAnimal(mouseModels[i], state.mouseActors[i], time, reduced);
      });
      runnerModel.visible = state.gardenEntered && !state.gardenMouseChased && !state.finished;
      if (runnerModel.visible) poseAnimal(runnerModel, state.gardenMouseActor, time, reduced);
      dogModels.forEach((dog, i) => poseAnimal(dog, state.dogActors[i], time, reduced));
      tiger.root.visible = !hide?.hidden;
      tiger.pose(kitten, time + .6, kitten.moving, reduced, state.groom?.age ?? null);
      const fork = activeFork(hide);
      if (hide !== displayedHide || fork !== displayedFork) {
        displayedHide = hide;
        displayedFork = fork;
        if (hide) pawTrail.place(hide, fork);
      }
      pawTrail.root.visible = Boolean(hide?.hidden);
      for (const [id, mound] of banks) {
        mound.scale.y = hide?.bank.id === id ? 1 - hide.scoops * .17 : state.snowRescued.has(id) ? .68 : 1;
      }
      guests.forEach(({ point, guest, seat }, i) => {
        const atHome = invited.has(point.id);
        const house = atHome ? marleyHouse : point.cottage;
        guest.root.visible = !house || visibleRooms.has(house);
        if (!guest.root.visible) return;
        const actor = atHome ? seat : { ...point, facing: Math.PI - i * .54 };
        guest.pose({ ...actor, y: floorAt(actor.x, actor.z) }, time + i, false, reduced);
      });
      for (const [id, { group, cottage }] of props) {
        group.visible = visibleRooms.has(cottage);
        if (group.visible) group.rotation.z = mischief.has(id) && !invited.has(id) && !state.houseDone.has(id) ? 1.17 : 0;
      }
      for (const [id, prop] of errandProps) {
        prop.start.visible = !state.errands[id] && (!prop.pickupHouse || visibleRooms.has(prop.pickupHouse));
        prop.end.visible = state.errands[id] === 2 && (!prop.deliveryHouse || visibleRooms.has(prop.deliveryHouse));
      }
      for (const [id, pile] of upstairsProps) {
        pile.root.visible = visibleRooms.has(pile.cottage);
        if (!pile.root.visible) continue;
        const messy = mischief.has(id) && !state.houseDone.has(id);
        pile.neat.visible = !messy;
        pile.mess.visible = messy;
      }
      for (const [id, group] of baubles) group.visible = !collected.has(id);
      cheeseWedge.visible = !cheeseSaved || finished;
      cover.visible = cheeseSaved && !finished;

      groomBlend = reduced ? Number(Boolean(state.groom)) :
        THREE.MathUtils.lerp(groomBlend, Number(Boolean(state.groom)), Math.min(1, dt * 7));
      const viewYaw = state.groom?.yaw ?? yaw;
      const dx = Math.sin(viewYaw), dz = Math.cos(viewYaw);
      const centerX = THREE.MathUtils.lerp(player.x, (player.x + kitten.x) / 2, groomBlend);
      const centerZ = THREE.MathUtils.lerp(player.z, (player.z + kitten.z) / 2, groomBlend);
      const viewHeight = state.run ? floorAt(player.x, player.z) : player.y;
      let distance = .36;
      for (const [id, track] of tracks) {
        const run = state.run?.course.id === id ? state.run : null;
        track.root.visible = Boolean(run);
        if (run && track.reached !== run.reached) {
          track.reached = run.reached;
          for (const star of track.stars) star.mesh.visible = star.distance > run.reached;
        }
      }
      const chaseView = state.run && !inside ? 1 : 0;
      runnerBlend = reduced ? chaseView : THREE.MathUtils.lerp(runnerBlend, chaseView, Math.min(1, dt * 5.4));
      const boom = THREE.MathUtils.lerp(inside ? (stairs ? 2.05 : 3.23) : 4.15 + runnerBlend * 1.16, 2.96, groomBlend);
      while (distance < boom && walkable(centerX + dx * (distance + .24), centerZ + dz * (distance + .24), .13, player.y + 1.2)) distance += .24;
      const x = centerX + dx * distance, z = centerZ + dz * distance;
      let altitude = Math.max(floorAt(x, z) + 1.54, viewHeight + (inside ? 1.56 : 1.86) +
        pitch * distance + runnerBlend * 1.75);
      if (inside && !upper && hasUpperFloor(inside, x, z)) {
        altitude = Math.min(altitude, cottageFloor(inside) + wallHeight - .31);
      }
      const blend = cameraReady && !reduced ? Math.min(1, dt * 16) : 1;
      camera.position.lerp(projection.set(x, altitude, z), blend);
      const ahead = (1.6 + runnerBlend * 2.28) * (1 - groomBlend);
      camera.lookAt(centerX - dx * ahead, viewHeight + .89 - pitch * .72 + runnerBlend * .22 - groomBlend * .26, centerZ - dz * ahead);
      camera.updateMatrixWorld();
      cameraReady = true;
      updateFirDetail(camera.position);
      pawprints(player, kitten);
      snow(reduced ? 0 : dt, time);
      canopySnow(state.treeSnow, time, reduced);
      digSnow(state.digSnow, time, reduced);
      renderer.render(scene, camera);
    },
    setSearchHighlight(point) {
      searchRing.visible = Boolean(point);
      if (point) searchRing.position.set(point.x, (point.y ?? floorAt(point.x, point.z)) + .047, point.z);
    },
    pickCat(x, y) {
      clickPoint.set(x * 2 - 1, 1 - y * 2);
      picking.setFromCamera(clickPoint, camera);
      let closest = Infinity;
      let selected;
      for (const [id, model, height, radius] of [['lila', lila, .83, .48], ['tiger', tiger, .52, .35]]) {
        if (!model.root.visible) continue;
        const { position } = model.root;
        hitBall.center.set(position.x, position.y + height, position.z);
        hitBall.radius = radius;
        if (!picking.ray.intersectSphere(hitBall, hitPoint)) continue;
        const length = picking.ray.origin.distanceTo(hitPoint);
        if (length < closest) {
          closest = length;
          selected = id;
        }
      }
      return selected;
    },
    portrait(choice, time, reduced) {
      if (!portraitScene) portraitScene = portraitLighting();
      if (!showingPortrait) {
        portraitScene.add(lila.root, tiger.root);
        showingPortrait = true;
        applyResolution(true);
      }
      const both = choice === 'both';
      lila.root.visible = both || choice === 'lila';
      tiger.root.visible = both || choice === 'tiger';
      const pose = { z: 0, facing: 0, steps: 0, portrait: true };
      const motion = reduced ? 0 : time;
      lila.pose({ ...pose, x: both ? .39 : 0, y: 0 }, motion, false, reduced);
      tiger.pose({ ...pose, x: both ? -.39 : 0, y: both ? .34 : .31 }, motion * .92, false, reduced);
      const aspect = portraitCamera.aspect;
      if (both && aspect < .76) {
        lila.pose({ ...pose, x: .19, y: .36 }, motion, false, reduced);
        tiger.pose({ ...pose, x: -.19, y: .04, z: -.18 }, motion * .92, false, reduced);
      }
      const width = both ? (aspect < .76 ? .86 : 1.65) : .79;
      const height = both && aspect < .76 ? 1.06 : .94;
      const verticalSpan = Math.max(height, width / aspect);
      const distance = verticalSpan / (2 * Math.tan(THREE.MathUtils.degToRad(portraitCamera.fov / 2)));
      const aim = both && aspect < .76 ? 1.02 : choice === 'tiger' ? 1.03 : 1.11;
      portraitCamera.position.set(0, aim + .035, -.69 - distance);
      portraitCamera.lookAt(0, aim, -.71);
      renderer.render(portraitScene, portraitCamera);
    },
    project(point, height = 1.66) {
      projection.set(point.x, (point.y ?? floorAt(point.x, point.z)) + height, point.z).project(camera);
      if (projection.z < -1 || projection.z > 1 || Math.abs(projection.x) > .91 || Math.abs(projection.y) > .88) return null;
      return { x: (1 + projection.x) * 50, y: (1 - projection.y) * 50 };
    }
  };
}

function marley(scene, resident) {
  const group = at(scene, resident?.x ?? .30, resident?.z ?? 32.75);
  const jumper = resident?.sweater ?? '#792840', skirt = resident ? '#565661' : '#454751';
  const hair = resident?.hair ?? '#c89562', skin = resident?.skin ?? '#edb896';
  const legs = [-1, 1].map(side => {
    const pivot = new THREE.Group();
    pivot.position.set(side * .15, .64, 0);
    group.add(pivot);
    shape(pivot, sphere, '#66758a', 0, -.30, 0, .12, .33, .11);
    shape(pivot, sphere, '#3f2d39', 0, -.51, -.11, .135, .125, .22);
    return pivot;
  });
  shape(group, trunk, skirt, 0, .76, 0, .36, .54, .25);
  shape(group, sphere, jumper, 0, 1.23, 0, .33, .41, .25);
  shape(group, sphere, '#e7dcc8', 0, 1.57, 0, .17, .08, .17);
  shape(group, sphere, hair, 0, 1.88, .045, .29, .34, .28);
  shape(group, sphere, skin, 0, 1.81, -.09, .251, .275, .24);
  shape(group, sphere, hair, -.095, 2.00, -.13, .207, .106, .186).rotation.z = -.24;
  for (const side of [-1, 1]) {
    if (!resident || resident.cottage.id === 'lil') shape(group, sphere, hair, side * .225, 1.73, .035, .103, .20, .14);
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
  if (resident) {
    group.scale.setScalar(1.15);
    group.traverse(child => { child.castShadow = false; });
  } else {
    wave.traverse(child => { child.castShadow = false; });
  }
  return { root: group, wave, legs };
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

function makeSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tile = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const i = (y * 128 + x) * 4;
    const drift = noise(x * .093 + y * .044, y * .24);
    const crust = noise(x * .37, y * .51);
    const tone = 209 + drift * 26 + crust * 13 + noise(x, y) * 7;
    tile.data.set([tone, tone, tone, 255], i);
  }
  ctx.putImageData(tile, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(36, 36);
  texture.anisotropy = 4;
  return texture;
}

function twilight(scene, season) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { zenith: { value: new THREE.Color('#536f94') }, horizon: { value: new THREE.Color('#b4c4d4') } },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith;
      uniform vec3 horizon;
      void main() {
        vec3 ray = normalize(direction);
        float height = smoothstep(-0.04, 0.63, ray.y);
        float wisps = sin(ray.y * 41.0 + 3.0 * sin(ray.x * 4.3) + ray.z * 4.0)
                    * sin(ray.y * 16.0 + ray.z * 3.0);
        vec3 glow = vec3(0.14, 0.080, 0.078) * (smoothstep(0.04, 0.37, ray.x) * (1.0 - height));
        vec3 sky = mix(horizon * 1.26 + glow, zenith, height);
        sky += vec3(0.031, 0.025, 0.034) * wisps * (1.0 - smoothstep(0.1, 0.62, ray.y));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  dome.renderOrder = -20;
  scene.add(dome);
  const stars = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i++) {
    const angle = noise(i, 82) * Math.PI * 2;
    const y = .28 + noise(i, 50) * .67;
    const r = Math.sqrt(1 - y * y) * 118;
    stars.set([Math.cos(angle) * r, y * 118, Math.sin(angle) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#e7e5f0', size: .22, fog: false, transparent: true, opacity: .69, depthWrite: false })));
}

function makeRunnerTracks(scene) {
  const wood = new THREE.CylinderGeometry(1, 1, 1, 10);
  const star = new THREE.OctahedronGeometry(.22);
  const starMaterial = new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#c4732e', emissiveIntensity: .64 });
  const plankMaterial = new THREE.MeshStandardMaterial({ color: '#fff' });
  const markerMaterial = new THREE.MeshBasicMaterial({ color: '#ffda8a' });
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  return Object.entries(courses).map(([id, course]) => {
    const root = new THREE.Group();
    const stars = [];
    const planks = new THREE.InstancedMesh(box, plankMaterial,
      course.segments.reduce((sum, item) => sum + Math.ceil(item.length / .65), 0));
    let index = 0;
    const finish = course.segments[course.segments.length - 1];
    for (const segment of course.segments) {
      const paving = Math.ceil(segment.length / .65);
      for (let i = 0; i < paving; i++) {
        const length = segment.length / paving;
        const pt = sampleSegment(segment, length * (i + .5));
        dummy.position.set(pt.x, floorAt(pt.x, pt.z) + .026, pt.z);
        dummy.rotation.set(0, segment.yaw, 0);
        dummy.scale.set(2.48, .055, length + .008);
        dummy.updateMatrix();
        planks.setMatrixAt(index, dummy.matrix);
        planks.setColorAt(index++, tint.set(i % 3 === 0 ? '#8c8685' : '#aaa6a1'));
      }
      if (segment.hurdle !== null) {
        const point = sampleSegment(segment, segment.hurdle);
        const log = at(root, point.x, point.z);
        log.rotation.y = segment.yaw;
        shape(log, wood, '#74503b', 0, .26, 0, .26, 2.62, .26).rotation.z = Math.PI / 2;
        shape(log, sphere, '#e1eff6', 0, .43, 0, 1.27, .136, .225);
        for (const side of [-1, 1]) {
          shape(log, wood, '#bd9368', side * 1.318, .26, 0, .21, .025, .21).rotation.z = Math.PI / 2;
        }
      }
      for (const distance of segment.stars) {
        const point = sampleSegment(segment, distance);
        const mesh = new THREE.Mesh(star, starMaterial);
        mesh.position.set(point.x, floorAt(point.x, point.z) + .64, point.z);
        mesh.scale.set(.88, 1.2, .88);
        root.add(mesh);
        stars.push({ mesh, distance: segment.offset + distance });
      }
      if (segment.turn || segment === finish) {
        const signPoint = sampleSegment(segment, segment.length + .70);
        const sign = at(root, signPoint.x, signPoint.z);
        sign.rotation.y = segment.yaw;
        for (const x of [-1.21, 1.21]) {
          shape(sign, box, '#456579', x, .64, 0, .15, 1.28, .16);
          shape(sign, box, '#dbeaf4', x, 1.31, 0, .19, .11, .20);
        }
        shape(sign, box, '#173949', 0, 1.17, -.12, 1.84, .61, .14);
        const arrow = new THREE.Shape();
        if (segment.turn) {
          const dir = -segment.turn;
          arrow.moveTo(-.49 * dir, -.08);
          arrow.lineTo(.14 * dir, -.08);
          arrow.lineTo(.14 * dir, -.24);
          arrow.lineTo(.49 * dir, 0);
          arrow.lineTo(.14 * dir, .24);
          arrow.lineTo(.14 * dir, .08);
          arrow.lineTo(-.49 * dir, .08);
          arrow.closePath();
        } else {
          arrow.moveTo(0, .25);
          arrow.lineTo(.24, 0);
          arrow.lineTo(0, -.25);
          arrow.lineTo(-.24, 0);
          arrow.closePath();
        }
        const glyph = new THREE.Mesh(new THREE.ShapeGeometry(arrow), markerMaterial);
        glyph.position.set(0, 1.17, -.04);
        sign.add(glyph);
      }
    }
    root.add(planks);
    root.visible = false;
    scene.add(root);
    return [id, { root, stars, reached: -1 }];
  });
}

function gardenDetails(scene) {
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: .98 }), 134);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < rocks.count; i++) {
    const ring = i / (rocks.count - 1) * Math.PI * 4;
    const radius = 5 + noise(i, 31) * 13;
    const x = Math.cos(ring) * radius, z = -25 + Math.sin(ring) * radius * .53;
    dummy.position.set(x, floorAt(x, z) + .03, z);
    const onTrack = nearChasePath(x, z, 1.68);
    const size = onTrack ? 0 : (pathDistance(x, z) > 1.4 ? .34 : .11) + noise(i, 42) * .18;
    dummy.rotation.set(noise(i, 3), i * 2.4, noise(i, 5));
    dummy.scale.set(size * 1.48, size * .59, size);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, tint.set(i % 4 ? '#85939b' : '#c5d1da'));
  }
  rocks.receiveShadow = true;
  scene.add(rocks);

  const post = at(scene, 1.8, -14.8);
  const plaque = new THREE.Group();
  plaque.position.set(0, 1.61, 0);
  plaque.rotation.y = -.23;
  post.add(plaque);
  shape(post, box, '#67504a', 0, .84, 0, .14, 1.68, .16);
  shape(plaque, box, '#74554a', 0, 0, 0, 1.84, .48, .15);
  shape(plaque, box, '#d3dee6', 0, .25, -.01, 1.87, .09, .18);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 55px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fae8c4';
  ctx.fillText('Snowdrop’s Garden', 256, 65, 473);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.82, .453),
    new THREE.MeshBasicMaterial({ transparent: true, map: texture, side: THREE.DoubleSide }));
  sign.position.z = .084;
  plaque.add(sign);
}

function portraitLighting() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#222c38');
  scene.add(new THREE.HemisphereLight('#e1e8fa', '#8b7974', 2.05));
  const key = new THREE.DirectionalLight('#ffe4cb', 1.72);
  key.position.set(-3.2, 5, -5);
  const fill = new THREE.DirectionalLight('#cbdcff', .74);
  fill.position.set(4, 1.4, -3);
  const rim = new THREE.DirectionalLight('#f2c5a5', 1.02);
  rim.position.set(.9, 3, 3);
  scene.add(key, fill, rim);
  return scene;
}

function makeMischiefProp(scene, task) {
  const ribbon = task.decoration === 'ribbon';
  const stand = at(scene, task.x, task.z);
  stand.position.y = task.y;
  const neat = new THREE.Group(), mess = new THREE.Group();
  stand.add(neat, mess);
  mess.visible = false;
  const thread = '#c65d6b';
  if (task.decoration === 'plant') {
    for (const group of [neat, mess]) {
      const urn = new THREE.Group();
      group.add(urn);
      const tipped = group === mess;
      if (tipped) {
        urn.rotation.z = -Math.PI / 2;
        urn.position.set(-.22, .24, 0);
        for (let i = 0; i < 7; i++) shape(group, sphere, '#735044',
          .27 + noise(i, 37) * .52, .038, (noise(i, 31) - .5) * .62, .06, .038, .062);
      }
      shape(urn, trunk, task.pot, 0, .20, 0, .30, .4, .30).rotation.z = Math.PI;
      shape(urn, sphere, '#6d4d3f', 0, .39, 0, .26, .045, .26);
      for (let i = 0; i < 6; i++) {
        const angle = i * 2.4;
        const leaf = shape(urn, sphere, i % 2 ? '#7d9b73' : '#496c56',
          Math.cos(angle) * .16, .54 + .055 * (i % 3), Math.sin(angle) * .16, .095, .29, .045);
        leaf.rotation.set(.40, angle, -.38);
      }
    }
  } else if (ribbon) {
    const roll = new THREE.TorusGeometry(.23, .083, 8, 20);
    const strip = new THREE.BoxGeometry();
    for (const group of [neat, mess]) {
      const sheet = shape(group, strip, '#e3c6a3', 0, .035, 0, .92, .034, .65);
      sheet.rotation.y = -.18;
      const coil = shape(group, roll, '#c12441', -.10, .158, .02, 1, 1, 1);
      coil.rotation.x = Math.PI / 2;
      const tail = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.07,.115,.07), new THREE.Vector3(.28,.091,.19),
        new THREE.Vector3(.47,.078,.03), new THREE.Vector3(.74,.078,.31),
        new THREE.Vector3(.91,.066,.42)
      ]);
      const length = group === mess ? 1 : .60;
      shape(group, new THREE.TubeGeometry(tail, 16, .046, 5), '#ef4f5b', 0, 0, 0, length, 1, length);
    }
  } else if (task.decoration === 'cushions') {
    const cushions = ['#ac705d', '#c9a87f', '#697d74'];
    for (let i = 0; i < cushions.length; i++) {
      const pillow = shape(neat, sphere, cushions[i], 0, .12 + .136 * i, 0, .36 - .025 * i, .112, .275);
      pillow.rotation.y = .21 * i;
      const scattered = shape(mess, sphere, cushions[i], .83 * Math.cos(i * 2.12), .128, .68 * Math.sin(i * 2.12), .36, .111, .276);
      scattered.rotation.y = i * 1.16;
    }
  } else {
    const basket = task.decoration === 'yarn' ? '#967253' : '#4b685f';
    for (const group of [neat, mess]) {
      const container = shape(group, task.decoration === 'yarn' ? trunk : box, basket, 0, .17, 0, .51, .34, .49);
      if (group === mess) container.rotation.z = -.57;
    }
    for (let i = 0; i < 3; i++) {
      const radius = i === 1 ? .236 : .134;
      const yarn = shape(neat, sphere, ['#c3aa7d',thread,'#82a394'][i], (i - 1) * .145, .34 + i * .058, (i % 2) * .16 - .08, radius, radius, radius);
      yarn.rotation.z = .41 * i;
    }
    const trail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-.19,.14,.02), new THREE.Vector3(-.48,.043,.18),
      new THREE.Vector3(-.88,.047,.18), new THREE.Vector3(-.71,.043,.55),
      new THREE.Vector3(-.10,.035,.44), new THREE.Vector3(.36,.041,.77),
      new THREE.Vector3(.74,.043,.43), new THREE.Vector3(.73,.033,.07)
    ]);
    shape(mess, new THREE.TubeGeometry(trail, 27, .019, 7), thread, 0, 0, 0, 1, 1, 1);
    shape(mess, sphere, thread, .73, .129, .07, .129, .129, .129);
  }
  stand.traverse(child => { child.castShadow = false; });
  return { root: stand, cottage: task.cottage, neat, mess };
}

function makeSnowbank(scene, bank) {
  const group = at(scene, bank.x, bank.z);
  for (const [i, [x, y, z, sx, sy, sz]] of [
    [0,.12,0,1.68,.58,1.26], [-.54,.25,.15,1.06,.56,.91], [.57,.37,-.14,.97,.69,1.00],
    [.41,.52,-.25,.90,.56,.81], [-.24,.41,-.19,1.02,.66,.92], [.03,.35,.58,1.21,.44,.72]
  ].entries()) {
    const lump = shape(group, sphere, ['#becfdf','#c6d7e6','#d5e2ec'][i % 3], x, y, z, sx, sy, sz);
    lump.castShadow = false;
  }
  return group;
}

function makePawTrail(scene) {
  const root = new THREE.Group();
  scene.add(root);
  root.visible = false;
  const geometry = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
  const marks = new Map();
  for (const mark of ['cat', 'dog', 'bird', 'boot']) {
    const map = new THREE.CanvasTexture(makeTrackStamp(mark));
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({
      map, transparent: true, opacity: .77, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
    });
    const stamps = new THREE.InstancedMesh(geometry, material, 10);
    stamps.frustumCulled = false;
    stamps.count = 0;
    root.add(stamps);
    marks.set(mark, stamps);
  }
  const dummy = new THREE.Object3D();
  function stamp(mark, x, z, angle, size) {
    if (!walkable(x, z, .1)) return;
    const stamps = marks.get(mark);
    dummy.position.set(x, floorAt(x, z) + .032, z);
    dummy.rotation.y = angle + Math.PI;
    dummy.scale.set(size, 1, size);
    dummy.updateMatrix();
    stamps.setMatrixAt(stamps.count++, dummy.matrix);
  }
  return { root, place({ bank, from, forks }, fork) {
    for (const stamps of marks.values()) stamps.count = 0;
    if (fork) {
      for (const option of fork.options) {
        const sin = Math.sin(option.angle), cos = Math.cos(option.angle);
        for (let i = 0; i < 4; i++) {
          const step = .50 + i * .43;
          const side = (i % 2 ? .12 : -.12);
          stamp(option.mark, fork.x + sin * step + cos * side, fork.z + cos * step - sin * side,
            option.angle, option.mark === 'cat' ? .30 : .48);
        }
      }
    } else {
      const previous = forks?.[forks.length - 1] ?? from;
      const length = Math.hypot(previous.x - bank.x, previous.z - bank.z) || 1;
      const dx = (previous.x - bank.x) / length, dz = (previous.z - bank.z) / length;
      for (let i = 0; i < 8; i++) {
        const radius = 1.35 + i * .27, side = i % 2 ? .12 : -.12;
        stamp('cat', bank.x + dx * radius + dz * side, bank.z + dz * radius - dx * side, Math.atan2(-dx, -dz), .32);
      }
    }
    for (const stamps of marks.values()) stamps.instanceMatrix.needsUpdate = true;
  } };
}

function makeErrandProp(scene, task) {
  const groups = [task.pickup, task.delivery].map(spot => {
    const pile = at(scene, spot.x, spot.z);
    pile.position.y = spot.y + .028;
    if (task.item === 'card') {
      const card = shape(pile, box, '#f7e5c3', 0, .014, 0, .41, .035, .31);
      card.rotation.y = -.24;
      const ribbon = shape(pile, box, '#a94950', 0, .037, 0, .08, .019, .32);
      ribbon.rotation.y = -.24;
    } else if (task.item === 'spool') {
      shape(pile, trunk, '#b65c4f', 0, .12, 0, .16, .24, .16).rotation.z = .42;
      shape(pile, sphere, '#d4aa76', 0, .234, 0, .176, .037, .176);
      shape(pile, sphere, '#d4aa76', 0, .027, 0, .176, .038, .176);
    } else if (task.item === 'stocking') {
      shape(pile, sphere, '#af454d', 0, .055, 0, .18, .072, .29).rotation.y = .36;
      shape(pile, sphere, '#ebd8c1', -.062, .068, -.178, .141, .068, .075).rotation.y = .36;
      shape(pile, sphere, '#af454d', .11, .059, .16, .143, .068, .15);
    } else if (task.item === 'lantern') {
      lantern(pile, 0, .24, 0, 1.16);
    } else if (task.item === 'bell') {
      shape(pile, trunk, '#cca05c', 0, .145, 0, .187, .275, .187);
      shape(pile, sphere, '#e9c480', 0, .294, 0, .064, .057, .063);
    } else {
      for (let i = 0; i < 6; i++) {
        const cone = shape(pile, sphere, i % 2 ? '#705137' : '#7f644d',
          Math.cos(i * 2.4) * .19, .09, Math.sin(i * 2.4) * .22, .068, .074, .13);
        cone.rotation.y = i * 2.4;
      }
    }
    pile.traverse(child => { child.castShadow = false; });
    return pile;
  });
  groups[1].visible = false;
  return { start: groups[0], end: groups[1], pickupHouse: task.pickup.cottage, deliveryHouse: task.delivery.cottage };
}

function makeFrozenLake(scene, lowPower) {
  const lake = frozenLake;
  const size = lowPower ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.scale(size / 512, size / 512);
  const ice = ctx.createLinearGradient(20, 480, 490, 25);
  ice.addColorStop(0, '#6b98ba');
  ice.addColorStop(.48, '#c6e6ef');
  ice.addColorStop(.71, '#82aec5');
  ice.addColorStop(1, '#a8c5d9');
  ctx.fillStyle = ice;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 65; i++) {
    const x = noise(i, 12) * 512, y = noise(i, 18) * 512, size = 30 + noise(i, 23) * 75;
    const frost = ctx.createRadialGradient(x, y, 0, x, y, size);
    frost.addColorStop(0, i % 3 ? '#e1f1f251' : '#437fa53c');
    frost.addColorStop(1, '#ffffff00');
    ctx.fillStyle = frost;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  for (let i = 0; i < 18; i++) {
    let x = 32 + noise(i, 31) * 448, y = 22 + noise(i, 37) * 468;
    const angle = noise(i, 49) * Math.PI * 2;
    ctx.strokeStyle = i % 2 ? '#e4f6fb98' : '#47758d70';
    ctx.lineWidth = i % 2 ? 1.13 : .96;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 7; step++) {
      const bend = angle + (noise(i, step * 2 + 8) - .5) * 1.35;
      x += Math.cos(bend) * (11 + noise(step, i + 50) * 14);
      y += Math.sin(bend) * (11 + noise(step, i + 50) * 14);
      ctx.lineTo(x, y);
      if (step === 2 || step === 5) {
        ctx.lineTo(x + Math.cos(bend + 1.1) * 17, y + Math.sin(bend + 1.1) * 17);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  // One textured mesh, including the rim, keeps the lake inexpensive on tablets.
  const segments = 96;
  const points = [lake.x, lake.y + .052, lake.z], uvs = [.5,.5], indices = [];
  const colors = [1, 1, 1];
  const rim = new THREE.Color('#d2edf5');
  for (const ring of [.90, 1]) {
    for (let i = 0; i < segments; i++) {
      const edge = lakeEdge(i * 2 * Math.PI / segments);
      const dx = (edge.x - lake.x) * ring, dz = (edge.z - lake.z) * ring;
      points.push(lake.x + dx, lake.y + (ring === 1 ? .027 : .050), lake.z + dz);
      uvs.push(.5 + dx / (lake.rx * 2.23), .5 - dz / (lake.rz * 2.23));
      colors.push(...(ring === 1 ? [rim.r, rim.g, rim.b] : [1, 1, 1]));
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = 1 + i, b = 1 + (i + 1) % segments;
    indices.push(0, b, a, a, b, a + segments, b, b + segments, a + segments);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = lowPower ? 2 : 4;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map: texture, vertexColors: true, roughness: .36, metalness: .09
  }));
  mesh.receiveShadow = !lowPower;
  scene.add(mesh);
}

function makeCanopySnow(scene, lowPower) {
  const count = lowPower ? 28 : 58;
  const points = new Float32Array(count * 3);
  const attribute = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute);
  const material = new THREE.PointsMaterial({ color: '#e8f3fc', size: .115, transparent: true, depthWrite: false });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.visible = false;
  scene.add(cloud);
  return (burst, now, reduced) => {
    const age = burst ? now - burst.start : Infinity;
    cloud.visible = age >= 0 && age < 1.65;
    if (!cloud.visible) return;
    const { x, z, height } = burst.tree;
    const floor = floorAt(x, z);
    const length = reduced ? Math.ceil(count / 2) : count;
    geometry.setDrawRange(0, length);
    material.opacity = 1 - Math.max(0, age - 1.05) / .60;
    for (let i = 0; i < length; i++) {
      const angle = noise(i, 72) * Math.PI * 2;
      const radius = .35 + noise(i, 45) * Math.min(1.3, height * .19);
      const spread = radius + age * (.15 + noise(i, 51) * .70);
      const drop = Math.max(0, age - noise(i, 84) * .26);
      points[i * 3] = x + Math.cos(angle) * spread;
      points[i * 3 + 1] = floor + Math.max(.075, height * (.34 + noise(i, 58) * .36) - drop * (1.35 + drop * 2.8));
      points[i * 3 + 2] = z + Math.sin(angle) * spread;
    }
    attribute.needsUpdate = true;
  };
}

function makeDigSnow(scene, lowPower) {
  const perPuff = lowPower ? 19 : 32;
  const positions = new Float32Array(perPuff * 6 * 3);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const edge = ctx.createRadialGradient(15, 15, 3, 16, 16, 15);
  edge.addColorStop(0, '#ffffff');
  edge.addColorStop(.57, '#ffffffd9');
  edge.addColorStop(1, '#ffffff00');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 32, 32);
  const map = new THREE.CanvasTexture(canvas);
  const material = new THREE.PointsMaterial({ color: '#f6fcff', map, size: .18, opacity: .93, transparent: true, depthWrite: false });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.visible = false;
  scene.add(cloud);
  return (burst, time, reduced) => {
    cloud.visible = Boolean(burst && time - burst.start < .65);
    if (!cloud.visible) return;
    const length = reduced ? 8 : perPuff;
    let count = 0;
    for (const puff of burst.puffs) {
      const age = time - puff.start;
      if (age < 0 || age >= .65) continue;
      const sin = Math.sin(puff.facing), cos = Math.cos(puff.facing);
      for (let i = 0; i < length; i++) {
        const seed = i + Math.round(puff.start * 54);
        const spread = (noise(seed, 42) - .5) * (.34 + age * 3.4);
        const forward = .56 - age * (.38 + noise(seed, 56) * 2.9);
        const y = .08 + age * (1.6 + noise(seed, 61) * 4.1) - 8.3 * age * age;
        if (y < .026) continue;
        positions[count * 3] = puff.x + spread * cos - forward * sin;
        positions[count * 3 + 1] = puff.y + y;
        positions[count * 3 + 2] = puff.z - spread * sin - forward * cos;
        count++;
      }
    }
    geometry.setDrawRange(0, count);
    position.needsUpdate = true;
  };
}
