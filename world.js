import { activeFork } from './footprints.js?v=25';
import * as THREE from './vendor/three.module.min.js';
import { christmas, cottages, floorAt, places, ornaments, mice, dogs, cheese, home, cottageAt, cottageFloor, cottagePoint, cottageFurniture, upstairs, onStairway, hasUpperFloor, wallHeight, houseTasks, cottageResidents, snowbanks, errands, isLakeIce, frozenLake, lampPosts, walkable, villageFirs } from './village.js?v=25';
import { courses, sampleSegment } from './runner-course.js?v=13';
import { AIR, bakedMaterial, clock, indoorLight, lightHere, litMaterial, loadShade, shadeAt } from './light.js';
import { noise } from './noise.js';
import { compose, geometryOf, loadModel, put, standing, thinOf } from './models.js';
import { makeDetail, range } from './detail.js';
import { castShadow, castShadows, layShadow } from './shadows.js';
import { makeSpray } from './spray.js';
import { yardThings } from './yard.js';
import { makeImprints } from './imprints.js';
import { force, gustAt } from './wind.js';
import { makeAnimal, underneath } from './animals.js';
import { addHalos, makeLandscape, makePuffs, makeSnowfall, softDot } from './landscape.js';

/** Houses that are built alike share one file. Two that share stand the same way round, so the baked sun fits both. */
const shells = { north: 'west', east: 'mango' };
const rooms = { scrappy: 'lil', north: 'west', east: 'mango' };
const { sin, cos, PI, hypot, min, max } = Math;

function at(scene, x, z) {
  const group = new THREE.Group();
  group.position.set(x, floorAt(x, z), z);
  scene.add(group);
  return group;
}

export async function createWorld(host, season = christmas) {
  const scene = new THREE.Scene();
  scene.background = AIR;
  scene.fog = new THREE.FogExp2(0xffffff, .0125);
  scene.fog.color.copy(AIR);
  const camera = new THREE.PerspectiveCamera(56, 1, .06, 270);
  const mobile = matchMedia('(pointer: coarse)').matches;
  const memory = navigator.deviceMemory;
  const lowPower = /Silk\/|\bKFR[A-Z]+WI\b/i.test(navigator.userAgent) || (mobile && memory > 0 && memory <= 4);
  const renderer = new THREE.WebGLRenderer({
    antialias: !lowPower, stencil: true,
    powerPreference: lowPower ? 'default' : 'high-performance'
  });
  let viewportRatio = 1;
  let renderScale = 1;
  // a tablet starts with shorter distances; each device then finds what it can draw
  const leastRange = lowPower ? .16 : .35;
  let mostRange = lowPower ? .6 : 1, raisedFrom = 0;
  range.value = lowPower ? .3 : 1;
  let appliedRatio = 0;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const inLight = indoorLight(), baked = bakedMaterial(), roomMaterial = Object.assign(bakedMaterial({ fog: false, room: true }), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const detail = makeDetail(), landscaping = makeLandscapeAfterShade(scene, lowPower, detail);
  const loadHouses = Promise.all(cottages.map(async c => {
    const [shell, interior] = await Promise.all([standing('house_' + (shells[c.id] ?? c.id), baked), standing('rooms_' + (rooms[c.id] ?? c.id), roomMaterial)]);
    for (const part of [shell, interior]) {
      part.position.set(c.x, cottageFloor(c), c.z);
      part.rotation.y = c.turn;
      part.updateMatrixWorld(true);
      scene.add(part);
    }
    const hearth = cottageFurniture(c)[0], fireplace = cottagePoint(c, hearth.x, hearth.z + .6);
    interior.add(makeFire(hearth));
    // a tablet never draws the finest walls
    for (const mesh of shell.children) detail.watch(mesh, { cells: [.12, .26, .5], least: lowPower ? 1 : 0 });
    for (const mesh of interior.children) mesh.userData.watched = true;
    const hall = new THREE.Group();
    for (const mesh of interior.children) if (mesh.userData.part) hall.add(new THREE.Mesh(thinOf(mesh.userData.part, lowPower ? .24 : .16), roomMaterial));
    for (const mesh of hall.children) mesh.userData.watched = true;
    hall.position.copy(interior.position);
    hall.rotation.copy(interior.rotation);
    hall.visible = false;
    scene.add(hall);
    return { cottage: c, interior, hall, door: cottagePoint(c, 0, c.d / 2), fireplace, floor: cottageFloor(c) };
  }));
  const files = Promise.all(['kit', 'person', 'table', 'cheese', 'bank', 'sign', 'star', 'log', 'plank', 'arrow', 'snowman', 'snowman_2', 'sledge', 'sledge_2', 'woodpile', 'hand_lantern', 'bauble_red', 'bauble_gold', 'bauble_blue'].filter(n => n !== 'hand_lantern').map(async n => [n, await loadModel(n)]));
  const lila = await makeAnimal(scene, 'lila', { scale: 1.12, long: true, lowPower });
  const [tiger, buildings, { trees, grass, blown }, loaded] = await Promise.all([
    makeAnimal(scene, 'tiger', { scale: .74, long: true, lowPower, seed: 1 }), loadHouses, landscaping, files
  ]);
  const model = Object.fromEntries(loaded), kit = model.kit;
  const inside_ = litMaterial(inLight), outdoors = (x, z) => {
    const light = lightHere(), here = shadeAt(x, z, {});
    light.sun.value = here.sun;
    light.lamp.value = here.lamp;
    return litMaterial(light);
  };
  /** The material for a small thing that stands there. */
  const stuff = (x, z) => cottageAt(x, z) ? inside_ : outdoors(x, z);
  const simple = (name, material = baked) => new THREE.Mesh(geometryOf(model[name].parts[0]), material);

  gardenDetails(scene, simple);
  const tracks = makeRunnerTracks(scene, simple);
  const halos = addHalos(scene, [
    ...lampPosts.map(([x, z]) => [x + .44, floorAt(x, z) + 1.62, z, 2.7]),
    ...cottages.map(c => { const p = cottagePoint(c, 0, c.d / 2 + .95); return [p.x, cottageFloor(c) + 3.15, p.z, 2.8]; }),
    [villageFirs[0].x, floorAt(villageFirs[0].x, villageFirs[0].z) + villageFirs[0].height + .1, villageFirs[0].z, 3.4]
  ]);

  const girl = marley(scene, model.person, inside_);
  const people = cottageResidents.map(resident => ({ resident, model: marley(scene, model.person, inside_, resident) }));
  const searchRing = new THREE.Mesh(new THREE.RingGeometry(.43, .50, 32).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffe198', transparent: true, opacity: .94, depthWrite: false }));
  searchRing.visible = false;
  scene.add(searchRing);
  const marleyHouse = cottageAt(home.x, home.z);
  const visibleRooms = new Set();
  const [mouseModels, runnerModel, dogModels, guests] = await Promise.all([
    Promise.all(mice.map((_, i) => makeAnimal(scene, 'mouse', { scale: .42, seat: 'Stand', long: true, lowPower, fine: false, seed: i + 2 }))),
    makeAnimal(scene, 'mouse', { scale: .53, seat: 'Stand', long: true, lowPower, fine: !lowPower, seed: 5 }),
    Promise.all(dogs.map((_, i) => makeAnimal(scene, 'dog', { scale: 1.32, seat: 'Stand', long: true, lowPower, fine: !lowPower, seed: i + 3 }))),
    Promise.all(places.map(async (point, i) => ({
      point,
      guest: await makeAnimal(scene, point.cottage ? { lil: 'lilly' }[point.cottage.id] ?? point.cottage.id : point.id,
        { scale: point.cottage ? .82 : .98, seat: i % 2 ? 'Stand' : 'Sit', long: !point.cottage, lowPower, fine: !lowPower, seed: i + 6 }),
      seat: { x: home.x - 2.4 + i * 1.6, z: home.z + 3.2, facing: .10 * i - .15 }
    })))
  ]);
  for (const { point, guest } of guests) if (point.cottage) guest.setLight(inLight);

  const props = new Map(places.filter(p => p.task).map(p => {
    const group = at(scene, p.x - .95, p.z + .38), neat = new THREE.Group(), mess = new THREE.Group();
    group.position.y = p.cottage ? cottageFloor(p.cottage) : group.position.y;
    group.add(neat, mess);
    if (p.id === 'pepper') {
      neat.add(compose(kit, [['light_set', '#fff', put(0, 0, 0, 0, .74)], ['hand_lantern', '#fff', put(-.1, 0, -.25)]], inside_));
      mess.add(compose(kit, [['light_set', '#fff', put(.1, 0, .12, 2.1, 1.25)], ['hand_lantern', '#fff', put(-.45, .16, -.2, .4, 1, 1.5)]], inside_));
    } else if (p.id === 'moss') {
      neat.add(compose(kit, [['poinsettia']], inside_));
      mess.add(compose(kit, [['poinsettia', '#fff', put(-.2, .24, 0, 0, 1, -PI / 2)], ['soil', '#fff', put(-.05, 0, 0)]], inside_));
    } else {
      neat.add(compose(kit, [['parcel_1'], ['parcel_2', '#fff', put(.03, .37, 0, .35)], ['parcel_3', '#fff', put(0, .66, .02, -.3)]], inside_));
      mess.add(compose(kit, [['parcel_1', '#fff', put(-.2, 0, -.1, .4)], ['parcel_2', '#fff', put(.52, .22, .22, 1.2, 1, 1.57)], ['parcel_3', '#fff', put(.05, 0, .62, 2.2)]], inside_));
    }
    return [p.id, { group, neat, mess, cottage: p.cottage }];
  }));
  const upstairsProps = new Map(houseTasks.map(task => [task.id, makeMischiefProp(scene, task, kit, inside_)]));
  const errandProps = new Map(errands.filter(task => task.item).map(task => [task.id, makeErrandProp(scene, task, kit, stuff)]));
  const banks = new Map(snowbanks.map(bank => {
    const mound = at(scene, bank.x, bank.z);
    mound.add(simple('bank'));
    return [bank.id, mound];
  }));
  const pawTrail = makePawTrail(scene, lowPower);
  let displayedHide = null, displayedFork = null;
  const baubles = new Map(ornaments.map(o => {
    const group = at(scene, o.x, o.z);
    const ball = simple('bauble_' + o.name.split(' ')[0].toLowerCase());
    group.add(ball);
    castShadow(ball, o.x, o.z);
    return [o.id, group];
  }));
  const table = at(scene, cheese.x, cheese.z);
  const cheeseWedge = simple('cheese'), cover = compose(kit, [['cloche']], outdoors(cheese.x, cheese.z));
  table.add(simple('table'), cheeseWedge, cover);
  cheeseWedge.position.y = cover.position.y = .785;
  cover.scale.setScalar(1.12);
  for (const thing of [cheeseWedge, cover]) castShadow(thing, cheese.x, cheese.z);
  const snowfall = makeSnowfall(scene, lowPower), puffs = makePuffs(scene), prints = makeImprints(scene, lowPower ? 150 : 320, { fade: true, fine: !lowPower });
  if (!season.snowfall) snowfall.flakes.visible = false;
  const canopySnow = makeCanopySnow(scene, lowPower);
  const iceToy = snowball();
  const toyShadow = castShadow(iceToy, frozenLake.x, frozenLake.z, true), toyLight = {};
  iceToy.visible = false;
  scene.add(iceToy);
  const spray = makeSpray(scene, lowPower);
  let lastDig = null;
  /** Snow that flies back between her legs with every stroke. */
  function digSnow(dig) {
    if (!dig || dig.start === lastDig) return;
    lastDig = dig.start;
    const s = sin(dig.facing), c = cos(dig.facing);
    for (let i = 0; i < (lowPower ? 12 : 22); i++) {
      const side = (Math.random() - .5) * .34, back = .6 + Math.random() * 2.4, out = (Math.random() - .5) * 2;
      puffs.puff(dig.x - s * .56 + c * side, dig.y + .10, dig.z - c * .56 - s * side, { vx: s * back + c * out, vy: 1.7 + Math.random() * 2.6, vz: c * back - s * out, fall: 9,
        size: .10 + Math.random() * .10, grow: .22, life: .62, alpha: .85, color: [.95, .97, 1] });
    }
  }
  const projection = new THREE.Vector3();
  const picking = new THREE.Raycaster();
  const clickPoint = new THREE.Vector2();
  const hitBall = new THREE.Sphere();
  const hitPoint = new THREE.Vector3();
  let portraitScene;
  const faceLight = portraitLight();
  let showingPortrait = false;
  const portraitCamera = new THREE.PerspectiveCamera(32, 1, .04, 20);
  let cameraReady = false;
  let smoke = 0, breath = 0;
  const chimneys = cottages.map(c => { const p = cottagePoint(c, 0, -c.d / 2 + .55); return { ...p, y: cottageFloor(c) + chimneyTop }; });
  let runnerBlend = 0, groomBlend = 0;
  let samplingTime = 0;
  let sampleCount = 0;
  let fastWindows = 0;

  const drawn = new THREE.Vector2();
  host.replaceChildren(renderer.domElement);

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
    renderer.getDrawingBufferSize(drawn);
    for (const tall of [snowfall.tall, puffs.tall, spray.tall, blown.tall, halos.material.uniforms.tall]) tall.value = drawn.y;
  }
  /** Prints where a paw comes down, a little snow behind quick feet, and a ring of it where a cat lands. */
  function leaveMarks(actor, step, size, dt) {
    const { x, z, y } = actor;
    const ground = floorAt(x, z), snowy = !cottageAt(x, z) && !isLakeIce(x, z);
    if (!snowy) return;
    if (step.landed) for (let i = 0; i < 14; i++) {
      const a = i / 14 * PI * 2;
      puffs.puff(x + sin(a) * .2, ground + .08, z + cos(a) * .2, { vx: sin(a) * 1.5, vy: .9 + Math.random() * .7, vz: cos(a) * 1.5, fall: 4.5, size: .13, grow: .25, life: .6, alpha: .62 });
    }
    if (y - ground > .15) return;
    const s = sin(step.heading), c = cos(step.heading);
    for (const { x: px, z: pz } of step.fell) {
      prints.press('cat', px, pz, step.heading + (Math.random() - .5) * .2, size * 1.75);
      if (step.speed > 5.5) for (let i = 0; i < 2; i++) puffs.puff(px, ground + .05, pz, { vx: s * (1.4 + Math.random()), vy: 1.2 + Math.random(), vz: c * (1.4 + Math.random()), fall: 5, size: .10, grow: .22, life: .5, alpha: .55 });
    }
  }
  scene.updateMatrixWorld(true);
  detail.watchAll(scene, material => material === inside_ || material === roomMaterial);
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
      if (frameInterval < .22) {
        samplingTime += frameInterval;
        if (++sampleCount >= 45) {
          const average = samplingTime / sampleCount;
          const slow = mobile || lowPower ? .040 : .026, fast = mobile || lowPower ? .025 : .019;
          if (average > slow) {
            // first less detail far away, and only then a coarser picture
            if (range.value > leastRange) {
              // a step up that made it slow is not tried again; a short hitch costs nothing for good
              if (raisedFrom) mostRange = raisedFrom;
              range.value = Math.max(leastRange, raisedFrom || range.value * .78);
              raisedFrom = 0;
            } else renderScale = Math.max(.68, renderScale * .88);
            fastWindows = 0;
          } else if (average < fast) {
            // the last step up is good
            if (++fastWindows === 1) raisedFrom = 0;
            if (fastWindows >= 3) {
              if (renderScale < 1) renderScale = Math.min(1, renderScale + .06);
              else {
                raisedFrom = range.value < mostRange ? range.value : 0;
                range.value = Math.min(mostRange, range.value * 1.2);
              }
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
      for (const { cottage, interior, hall, door } of buildings) {
        const open = !inside && Math.hypot(player.x - door.x, player.z - door.z) < Math.max(10, 26 * range.value);
        // through the door the light copy of the room will do
        interior.visible = cottage === inside;
        hall.visible = open;
        if (interior.visible || open) visibleRooms.add(cottage);
      }
      const upper = upstairs(inside, player.y);
      const stairs = onStairway(inside, player.x, player.z);
      const hide = state.snowHide;
      const iceChase = state.chase?.point.icePrank ? state.chase.focus : null;
      iceToy.visible = Boolean(iceChase);
      if (iceChase) {
        const dx = iceChase.x - kitten.x, dz = iceChase.z - kitten.z, stretch = Math.min(1, .95 / Math.max(.01, Math.hypot(dx, dz)));
        iceToy.position.set(kitten.x + dx * stretch, frozenLake.y + .23, kitten.z + dz * stretch);
        iceToy.rotation.set(iceToy.position.z * 4.5, 0, -iceToy.position.x * 4.5);
        layShadow(toyShadow.material, iceToy.position.x, iceToy.position.z, shadeAt(iceToy.position.x, iceToy.position.z, toyLight).sun, frozenLake.y);
      }
      clock.value = reduced ? 0 : time;
      force.value = reduced ? 0 : 1;
      const flicker = reduced ? 0 : sin(time * 13) * .022 + sin(time * 43) * .012;
      roomMaterial.color.setScalar(1 + flicker);
      inLight.lamp.value = .62 * (1 + flicker * 2);
      const groomAge = state.groom?.age ?? null;
      for (const [cat, actor] of [[lila, player], [tiger, kitten]]) cat.setLight(cottageAt(actor.x, actor.z) ? inLight : cat.light);
      const seenMice = [...mouseModels.map((m, n) => m.root.visible && state.mouseActors[n]), runnerModel.root.visible && state.gardenMouseActor].filter(Boolean);
      const preyOf = cat => state.run ? null : seenMice.reduce((best, m) => (!best || Math.hypot(m.x - cat.x, m.z - cat.z) < Math.hypot(best.x - cat.x, best.z - cat.z) ? m : best), null);
      const strides = [
        [lila, player, lila.pose(player, time, { reduced, prey: preyOf(player), groomAge, digAge: state.digSnow ? time - state.digSnow.start : null, indoors: Boolean(inside), watch: state.run ? null : { x: kitten.x, y: kitten.y, z: kitten.z, tall: .55 }, gaze: state.lookedAt > time - 2.5 && !state.run ? yaw : null }), .13],
        [tiger, kitten, tiger.pose(kitten, time + .6, { reduced, prey: preyOf(kitten), groomAge, indoors: Boolean(cottageAt(kitten.x, kitten.z)), watch: { x: player.x, y: player.y, z: player.z, tall: .95 } }), .085]
      ];
      girl.root.visible = visibleRooms.has(marleyHouse);
      girl.wave.rotation.z = state.called && !finished && !reduced ? 2.35 + sin(time * 7) * .30 : .10;
      girl.root.rotation.y = girl.turn + (reduced ? 0 : sin(time * .5) * .05);
      for (const { resident, model } of people) {
        model.root.visible = visibleRooms.has(resident.cottage);
        if (!model.root.visible) continue;
        const person = state.residentActors[resident.cottage.id];
        const stride = reduced || !person.moving ? 0 : sin(person.steps * 6.4) * .41;
        model.root.position.set(person.x, person.y + Math.abs(stride) * .08, person.z);
        model.root.rotation.y = person.facing;
        model.wave.rotation.z = state.houseEscort?.resident === resident ? 1.9 + stride * .41 : .10;
        model.wave.rotation.x = -stride * .7;
        model.legs.forEach((leg, index) => { leg.rotation.x = index === 0 ? stride : -stride; });
      }
      const near = { x: player.x, y: player.y, z: player.z, tall: .9 };
      mice.forEach((mouse, i) => {
        mouseModels[i].root.visible = !state.scared.has(mouse.id);
        if (mouseModels[i].root.visible) mouseModels[i].pose(state.mouseActors[i], time, { reduced, watch: near });
      });
      runnerModel.root.visible = state.gardenEntered && !state.gardenMouseChased && !state.finished;
      if (runnerModel.root.visible) runnerModel.pose(state.gardenMouseActor, time, { reduced, watch: near });
      dogModels.forEach((dog, i) => dog.pose(state.dogActors[i], time, { reduced, watch: near }));
      tiger.root.visible = !hide?.hidden;
      for (const [cat, actor, step, size] of strides) if (cat.root.visible && !reduced) leaveMarks(actor, step, size, dt);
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
        guest.pose({ ...actor, y: house ? cottageFloor(house) : floorAt(actor.x, actor.z) }, time + i, { reduced, indoors: Boolean(house), watch: near });
        if (atHome && !point.cottage) guest.setLight(inLight);
      });
      for (const [id, { group, neat, mess, cottage }] of props) {
        group.visible = visibleRooms.has(cottage);
        mess.visible = mischief.has(id) && !invited.has(id) && !state.houseDone.has(id);
        neat.visible = !mess.visible;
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
        if (run && !reduced) for (const star of track.stars) star.mesh.rotation.y = time * 2.2 + star.distance;
      }
      const chaseView = state.run && !inside ? 1 : 0;
      runnerBlend = reduced ? chaseView : THREE.MathUtils.lerp(runnerBlend, chaseView, Math.min(1, dt * 5.4));
      const boom = THREE.MathUtils.lerp(inside ? (stairs ? 2.05 : 3.23) : 4.15 + runnerBlend * 1.16, 2.96, groomBlend);
      while (distance < boom && walkable(centerX + dx * (distance + .24), centerZ + dz * (distance + .24), .13, player.y + 1.2)) distance += .24;
      const x = centerX + dx * distance, z = centerZ + dz * distance;
      let altitude = Math.max(floorAt(x, z) + 1.54, viewHeight + (inside ? 1.56 : 1.86) +
        Math.max(-.24, pitch) * distance + runnerBlend * 1.75);
      if (inside && !upper && hasUpperFloor(inside, x, z)) {
        altitude = Math.min(altitude, cottageFloor(inside) + wallHeight - .31);
      }
      const blend = cameraReady && !reduced ? Math.min(1, dt * 16) : 1;
      camera.position.lerp(projection.set(x, altitude, z), blend);
      const ahead = (1.6 + runnerBlend * 2.28) * (1 - groomBlend);
      camera.lookAt(centerX - dx * ahead, viewHeight + .89 - pitch * .72 + Math.max(0, -.24 - pitch) * 9 + runnerBlend * .22 - groomBlend * .26, centerZ - dz * ahead);
      camera.updateMatrixWorld();
      cameraReady = true;
      snowfall.time.value += reduced ? 0 : dt;
      const gust = gustAt(camera.position.x, camera.position.z);
      snowfall.blown.value.x += gust * 6.0 * dt;
      snowfall.blown.value.y += gust * 3.6 * dt;
      blown.show(!inside);
      grass.update(camera, [player, kitten]);
      detail.update(camera, drawn.y);
      snowfall.flakes.visible = season.snowfall && !inside;
      canopySnow(state.treeSnow, time, reduced);
      digSnow(state.digSnow);
      trees(camera, drawn.y, state.treeSnow, time, reduced);
      if (!reduced && dt) {
        if ((smoke -= dt) < 0) {
          smoke = lowPower ? .34 : .2;
          const from = chimneys[Math.floor(Math.random() * chimneys.length)];
          const windy = gustAt(from.x, from.z);
          puffs.puff(from.x, from.y, from.z, { vx: .5 + 2.6 * windy, vy: 1.2 - .5 * windy, vz: .35 + 1.5 * windy, size: .5, grow: .38, life: 5.5, alpha: .26, color: [.86, .72, .74] });
        }
        if ((breath -= dt) < 0 && !inside) {
          breath = player.moving ? 1.1 : 2.6;
          const way = player.facing;
          puffs.puff(player.x - sin(way) * .78, player.y + .92, player.z - cos(way) * .78, { vx: -sin(way) * .5, vy: .16, vz: -cos(way) * .5, size: .07, grow: .26, life: 1.1, alpha: .22 });
        }
        for (const [id, mound] of banks) spray.heights.set(id, mound.scale.y);
        spray.move([player, kitten], dt, hide);
        puffs.move(dt);
      }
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
      if (!portraitScene) portraitScene = portraitRoom();
      if (!showingPortrait) {
        portraitScene.add(lila.root, tiger.root);
        for (const cat of [lila, tiger]) detail.finest(cat.mesh);
        showingPortrait = true;
        applyResolution(true);
      }
      const both = choice === 'both';
      lila.root.visible = both || choice === 'lila';
      tiger.root.visible = both || choice === 'tiger';
      const pose = { z: 0, facing: 0, steps: 0, portrait: true };
      const motion = reduced ? 0 : time;
      for (const cat of [lila, tiger]) cat.setLight(faceLight);
      lila.pose({ ...pose, x: both ? .39 : 0, y: 0 }, motion, { reduced });
      tiger.pose({ ...pose, x: both ? -.39 : 0, y: both ? .34 : .31 }, motion * .92, { reduced });
      const aspect = portraitCamera.aspect;
      if (both && aspect < .76) {
        lila.pose({ ...pose, x: .19, y: .36 }, motion, { reduced });
        tiger.pose({ ...pose, x: -.19, y: .04, z: -.18 }, motion * .92, { reduced });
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

const chimneyTop = 9.1;

async function makeLandscapeAfterShade(scene, lowPower, detail) {
  await loadShade();
  return makeLandscape(scene, lowPower, detail);
}

/** Flames in the hearth: two sheets across each other, each with three tongues. */
let fireMaterial;
function makeFire(hearth) {
  fireMaterial ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { clock },
    vertexShader: `
      varying vec2 tex;
      void main() { tex = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float clock;
      varying vec2 tex;
      float tongue(float center, float reach, float speed) {
        float wave = sin(clock * speed + tex.y * 7.0 + center * 9.0) * tex.y * 0.16;
        float core = abs(tex.x - center + wave) / (0.15 * (1.08 - tex.y * 0.72));
        return (1.0 - smoothstep(0.3, 1.05, core)) * (1.0 - smoothstep(reach * 0.5, reach, tex.y));
      }
      void main() {
        float power = min(1.0, tongue(0.30, 0.67 + sin(clock * 6.3) * 0.10, 5.0) + tongue(0.51, 0.90 + cos(clock * 5.5) * 0.09, 6.4) + tongue(0.70, 0.73 + sin(clock * 6.8) * 0.12, 4.1));
        vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.6, 0.95, 0.35), power * (1.0 - tex.y * 0.7));
        gl_FragColor = vec4(c * power * smoothstep(0.0, 0.08, tex.y), 1.0);
      }`
  });
  const fire = new THREE.Group();
  for (const [turn, z] of [[0, .10], [.5, .02], [-.5, .02]]) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .85), fireMaterial);
    sheet.position.set(hearth.x, .62, hearth.z + .12 + z);
    sheet.rotation.y = turn;
    fire.add(sheet);
  }
  return fire;
}

/** Marley, or someone who lives in one of the houses. */
function marley(scene, person, material, resident) {
  const group = at(scene, resident?.x ?? .30, resident?.z ?? 32.75), house = cottageAt(group.position.x, group.position.z);
  if (house) group.position.y = cottageFloor(house);
  const wool = resident?.sweater ?? '#a02c40', skirt = resident ? '#5d6270' : '#3f4c6b', hair = resident?.hair ?? '#b98552', skin = resident?.skin ?? '#edb896';
  const long = !resident || resident.cottage.id === 'lil' || resident.cottage.id === 'west';
  group.add(compose(person, [['sweater', wool], ['skirt', skirt], ['skin', skin], ['hair', hair], ['face'], ['cream', '#efe4d0'],
    ...(long ? [['longhair', hair]] : []), ['sleeve_still', wool], ['hand_still', skin]], material));
  const legs = [-1, 1].map(side => {
    const leg = compose(person, [['sock', '#d9c9b4'], ['boot', '#5a3b2c']], material);
    leg.position.set(side * .125, .64, 0);
    group.add(leg);
    return leg;
  });
  const wave = new THREE.Group();
  wave.position.set(.265, 1.44, 0);
  wave.add(compose(person, [['sleeve_wave', wool], ['hand_wave', skin]], material));
  group.add(wave);
  group.scale.setScalar(resident ? 1.12 : 1.02);
  return { root: group, wave, legs, turn: 0 };
}

function makeRunnerTracks(scene, simple) {
  const dummy = new THREE.Object3D(), here = {}, tint = new THREE.Color(), baked = bakedMaterial();
  return Object.entries(courses).map(([id, course]) => {
    const root = new THREE.Group(), stars = [], boards = [];
    const finish = course.segments[course.segments.length - 1];
    for (const segment of course.segments) {
      const count = Math.ceil(segment.length / 1.95);
      for (let i = 0; i < count; i++) boards.push({ ...sampleSegment(segment, segment.length / count * (i + .5)), yaw: segment.yaw, long: segment.length / count / 1.95 });
      const place = (name, distance) => {
        const point = sampleSegment(segment, distance), mesh = simple(name), group = at(root, point.x, point.z);
        group.rotation.y = segment.yaw;
        group.add(mesh);
        castShadow(mesh, point.x, point.z);
        return group;
      };
      if (segment.hurdle !== null) place('log', segment.hurdle);
      for (const distance of segment.stars) {
        const mesh = place('star', distance);
        mesh.position.y += .64;
        mesh.scale.setScalar(1.25);
        stars.push({ mesh, distance: segment.offset + distance });
      }
      if (segment.turn) {
        const sign = place('arrow', segment.length + .70);
        sign.children[0].rotation.y = segment.turn > 0 ? PI : 0;
      } else if (segment === finish) {
        const star = place('star', segment.length + .70);
        star.position.y += 1.5;
        star.scale.setScalar(3.2);
      }
    }
    const planks = new THREE.InstancedMesh(simple('plank').geometry, baked, boards.length);
    boards.forEach(({ x, z, yaw, long }, i) => {
      const e = .8, dx = -sin(yaw) * e, dz = -cos(yaw) * e;
      dummy.position.set(x, floorAt(x, z) + .02, z);
      dummy.rotation.set(Math.atan2(floorAt(x + dx, z + dz) - floorAt(x - dx, z - dz), 2 * e), yaw, 0, 'YXZ');
      dummy.scale.set(1, 1, long);
      dummy.updateMatrix();
      planks.setMatrixAt(i, dummy.matrix);
      const { sun, lamp } = shadeAt(x, z, here);
      planks.setColorAt(i, tint.setRGB(.5 + .5 * sun + .4 * lamp, .6 + .4 * sun + .2 * lamp, .85 + .15 * sun));
    });
    root.add(planks);
    castShadows(planks);
    root.visible = false;
    scene.add(root);
    return [id, { root, stars, reached: -1 }];
  });
}

function gardenDetails(scene, simple) {
  const post = at(scene, 1.8, -14.8);
  post.add(simple('sign'));
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40,20,12,.8)';
  ctx.fillText('Snowdrop’s Garden', 257, 67, 440);
  ctx.fillStyle = '#ffeccb';
  ctx.fillText('Snowdrop’s Garden', 256, 65, 440);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const words = new THREE.Mesh(new THREE.PlaneGeometry(1.56, .39), new THREE.MeshBasicMaterial({ transparent: true, map: texture }));
  words.position.set(-.027, 1.615, .116).applyAxisAngle(new THREE.Vector3(0, 1, 0), -.23);
  words.rotation.y = -.23;
  post.add(words);
  const under = underneath();
  for (const { model: name, x, z, turn } of yardThings) {
    const group = at(scene, x, z);
    group.rotation.y = turn;
    group.add(simple(name));
    // in the shade of a house it has no long shadow, but it still keeps the light from the snow it stands on
    const [wide, deep] = { snowman: [1.7, 1.7], sledge: [2.1, 1.2], woodpile: [2.5, 1.2] }[name.split('_')[0]];
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-PI / 2), under);
    dark.position.y = .04;
    group.add(dark);
  }
}

function portraitLight() {
  const light = lightHere();
  light.sun.value = 0;
  light.lamp.value = .85;
  light.lampWay.value.set(-.45, .45, -.78).normalize();
  light.above.value.setRGB(.80, .86, 1.12, THREE.LinearSRGBColorSpace);
  light.below.value.setRGB(.55, .40, .34, THREE.LinearSRGBColorSpace);
  return light;
}

/** Behind the faces: evening blue, with lamps far out of focus. */
function portraitRoom() {
  const scene = new THREE.Scene(), canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d'), sky = ctx.createLinearGradient(0, 0, 0, 640);
  sky.addColorStop(0, '#1b2a55');
  sky.addColorStop(.55, '#58548a');
  sky.addColorStop(.8, '#b57f84');
  sky.addColorStop(1, '#8f7f9c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 640);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const x = (i * 397) % 1024, y = 90 + (i * 211) % 470, r = 10 + (i * 53) % 38, warm = i % 5 ? '255,176,92' : i % 2 ? '255,110,96' : '150,190,255';
    ctx.fillStyle = `rgba(${warm},${.06 + (i % 4) * .035})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  scene.background = new THREE.CanvasTexture(canvas);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  return scene;
}

function makeMischiefProp(scene, task, kit, material) {
  const stand = at(scene, task.x, task.z);
  stand.position.y = task.y;
  const lists = {
    plant: [[['pot', task.pot], ['plant']], [['pot', task.pot, put(-.20, .28, 0, 0, 1, -PI / 2)], ['plant', '#fff', put(-.20, .28, 0, 0, 1, -PI / 2)], ['soil']]],
    ribbon: [[['giftbox'], ['ribbon']], [['giftbox', '#fff', put(-.1, 0, -.1, .5)], ['loose_ribbon']]],
    cushions: [[['cushion_1'], ['cushion_2', '#fff', put(0, .21, 0, .21)], ['cushion_3', '#fff', put(0, .42, 0, .42)]],
      [0, 1, 2].map(i => [`cushion_${i + 1}`, '#fff', put(.83 * cos(i * 2.12), 0, .68 * sin(i * 2.12), i * 1.16)])],
    yarn: [[['basket'], ['yarn']], [['basket', '#fff', put(-.1, .30, 0, 0, 1, 1.45)], ['thread']]]
  }[task.decoration];
  const [neat, mess] = lists.map(list => compose(kit, list, material));
  stand.add(neat, mess);
  mess.visible = false;
  return { root: stand, cottage: task.cottage, neat, mess };
}

function makePawTrail(scene, lowPower) {
  const root = new THREE.Group(), marks = makeImprints(root, 24, { fine: !lowPower });
  scene.add(root);
  root.visible = false;
  const stamp = (mark, x, z, angle, size) => { if (walkable(x, z, .1)) marks.press(mark, x, z, angle + Math.PI, size * 1.3); };
  return { root, place({ bank, from, forks }, fork) {
    marks.clear();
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
  } };
}

function makeErrandProp(scene, task, kit, stuff) {
  const name = { lantern: 'hand_lantern', pinecones: 'cones' }[task.item] ?? task.item;
  const groups = [task.pickup, task.delivery].map(spot => {
    const pile = at(scene, spot.x, spot.z);
    pile.position.y = spot.y + .012;
    const item = compose(kit, [[name]], stuff(spot.x, spot.z));
    pile.add(item);
    if (!spot.cottage) castShadow(item, spot.x, spot.z);
    if (task.item === 'lantern') {
      const shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#ffa552', blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8 }));
      shine.position.y = .22;
      shine.scale.setScalar(.8);
      pile.add(shine);
    }
    return pile;
  });
  groups[1].visible = false;
  return { start: groups[0], end: groups[1], pickupHouse: task.pickup.cottage, deliveryHouse: task.delivery.cottage };
}

/** The ball of snow that Tiger pushes over the ice. */
function snowball() {
  const geometry = new THREE.IcosahedronGeometry(.21, 4), at = geometry.attributes.position, colors = [], p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    p.multiplyScalar(.93 + .12 * noise(p.x * 14 + 3, p.y * 14 + p.z * 9));
    at.setXYZ(i, p.x, p.y, p.z);
    c.set('#9fb0de').lerp(new THREE.Color('#fff6ea'), THREE.MathUtils.smoothstep(noise(p.x * 11, p.z * 11 + p.y * 7), .1, .8));
    // stored as in the models: the root of half the light
    colors.push(Math.sqrt(c.r / 2), Math.sqrt(c.g / 2), Math.sqrt(c.b / 2));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('kind', new THREE.Float32BufferAttribute(new Float32Array(at.count).fill(1), 1));
  geometry.setAttribute('open', new THREE.Float32BufferAttribute(new Float32Array(at.count).fill(.4), 1));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, bakedMaterial());
}

function makeCanopySnow(scene, lowPower) {
  const count = lowPower ? 40 : 110;
  const points = new Float32Array(count * 3);
  const attribute = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute);
  const material = new THREE.PointsMaterial({ color: '#f4f0f6', size: .17, map: softDot(), transparent: true, depthWrite: false });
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
