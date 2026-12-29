import * as THREE from './vendor/three.module.min.js';
import { loadModel, geometryOf, picture, thinOf } from './models.js';
import { lightHere, litMaterial, shadowMaterial, shadeAt, SUN } from './light.js';
import { layShadow } from './shadows.js';
import { floorAt, landingHeightAt } from './village.js?v=28';

const { min, max, abs, hypot, exp, sin, cos, PI } = Math, smooth = THREE.MathUtils.smoothstep;
/** Metres of ground that go by in one round of the feet, for a cat of size 1. The clips are made for exactly this. */
const STRIDE = { Walk: .78125, Trot: 1.4737, Run: 2.7273, Climb: .742 };
/** When each paw comes down in a round: front left, front right, hind left, hind right. As in art/gaits.mjs. */
const FALLS = { Walk: [.25, .75, 0, .5], Trot: [.5, 0, .02, .52], Run: [.60, .49, .06, 0] };
const DAY = 56;
const NECK = 2, HEAD = 3, CHEST = 1, TAIL = 4;

/** Turns and places of all bones at a moment of a clip, added with a weight. */
class Mover {
  constructor(motion, bones) {
    this.motion = motion;
    this.bones = bones;
    this.width = motion.count * 4 + motion.movers.length * 3;
    this.turns = new Float32Array(motion.count * 4);
    this.places = new Float32Array(motion.movers.length * 3);
    this.clips = Object.fromEntries(motion.clips.map(c => [c.name, c]));
  }
  clear() { this.turns.fill(0); this.places.fill(0); this.total = 0; }
  add(name, at, weight, once = false) {
    if (weight < .002) return;
    const clip = this.clips[name], { keys, count, movers } = this.motion;
    const f = (once ? max(0, min(.9999, at)) : at - Math.floor(at)) * (clip.frames - 1), i = Math.floor(f), t = f - i;
    let a = clip.first + i * this.width, b = a + this.width;
    for (let q = 0; q < count * 4; q += 4, a += 4, b += 4) {
      const x = keys[a] + (keys[b] - keys[a]) * t, y = keys[a + 1] + (keys[b + 1] - keys[a + 1]) * t;
      const z = keys[a + 2] + (keys[b + 2] - keys[a + 2]) * t, w = keys[a + 3] + (keys[b + 3] - keys[a + 3]) * t, T = this.turns;
      const k = (T[q] * x + T[q + 1] * y + T[q + 2] * z + T[q + 3] * w < 0 ? -weight : weight) / 32767;
      T[q] += x * k; T[q + 1] += y * k; T[q + 2] += z * k; T[q + 3] += w * k;
    }
    for (let q = 0; q < movers.length * 3; q++, a++, b++) this.places[q] += (keys[a] + (keys[b] - keys[a]) * t) / 16384 * weight;
    this.total += weight;
  }
  apply() {
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.fromArray(this.turns, i * 4).normalize();
    this.motion.movers.forEach((b, i) => this.bones[b].position.fromArray(this.places, i * 3).divideScalar(this.total));
  }
}

const turned = new THREE.Quaternion(), euler = new THREE.Euler();
function nudge(bone, x, y, z) { bone.quaternion.premultiply(turned.setFromEuler(euler.set(x, y, z, 'YXZ'))); }
const basis = new THREE.Matrix4(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3(), laid = new THREE.Quaternion(), upright = new THREE.Vector3(0, 1, 0);
const wrap = a => Math.atan2(sin(a), cos(a));

let roundShadow;
export function underneath() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'), dark = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  dark.addColorStop(0, 'rgba(10,18,48,.78)');
  dark.addColorStop(.45, 'rgba(12,22,56,.42)');
  dark.addColorStop(1, 'rgba(14,26,64,0)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 });
}

const coats = new Map();
function coat(name, lowPower) {
  if (!coats.has(name)) coats.set(name, Promise.all([
    picture(`${name}.jpg`, { color: true, smooth: lowPower ? 2 : 4 }), lowPower ? null : picture(`${name}_n.jpg`)
  ]).catch(error => { coats.delete(name); throw error; }));
  return coats.get(name);
}

/**
 * A cat, a dog or a mouse. `scale`: its size. `seat`: 'Sit' or 'Stand' when it has nothing to do; without it, it stands and after a while sits
 * down, looks about and washes. `long`: it throws a long shadow when the sun reaches it.
 */
export async function makeAnimal(scene, name, { scale = 1.12, seat = null, long = false, lowPower = false, seed = 0, light = lightHere(), fine = true } = {}) {
  const mouse = name === 'mouse';
  const [model, motion, [map, relief]] = await Promise.all([loadModel(name), loadModel(mouse ? 'mouse_moves' : 'cat_moves'), coat(name, lowPower)]);
  const root = new THREE.Group(), body = new THREE.Group(), geometry = fine ? geometryOf(model.parts[0]) : thinOf(model.parts[0], mouse ? .05 : .04);
  const material = litMaterial(light, { map, relief, fur: name === 'lila' ? 1.0 : .75 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  const bones = model.bones.map(b => Object.assign(new THREE.Bone(), { name: b.name }));
  model.bones.forEach((b, i) => {
    const from = b.up < 0 ? [0, 0, 0] : model.bones[b.up].at;
    bones[i].position.set(b.at[0] - from[0], b.at[1] - from[1], b.at[2] - from[2]);
    (b.up < 0 ? mesh : bones[b.up]).add(bones[i]);
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .6, 0), 1.35);
  body.add(mesh);
  root.add(body);
  root.scale.setScalar(scale);
  scene.add(root);
  roundShadow ??= underneath();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), roundShadow);
  blob.scale.set(.80, 1, 1.45);
  root.add(blob);
  let cast = null;
  if (long) {
    cast = new THREE.SkinnedMesh(thinOf(model.parts[0], .06), shadowMaterial());
    cast.bind(mesh.skeleton, mesh.bindMatrix);
    cast.frustumCulled = false;
    cast.renderOrder = 1;
    body.add(cast);
  }
  let tongue = null;
  if (name === 'lila') {
    tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicMaterial({ color: '#c96f80' }));
    tongue.scale.set(.024, .010, .050);
    tongue.visible = false;
    bones[HEAD].add(tongue);
  }

  const mover = new Mover(motion, bones), weights = { Stand: 1 }, here = { sun: 1, lamp: 0 }, was = { x: 0, y: 0, z: 0 };
  let last = null, speed = 0, rise = 0, phase = seed * .37, idle = seed * 3, landed = 9, wasDown = true, spin = 0, look = 0, nod = 0, lean = 0, restless = 0, heading = null, swing = 0, gait = 'Walk', quicken = 0, wasSpeed = 0, rock = 0, rocking = 0, tilt = 0, glance = 0, tipped = 0;
  // the tail follows as a rope does: each piece turns after the one before it
  const rope = [0, 0, 0, 0, 0, 0], drop = [0, 0, 0, 0, 0, 0];
  const steps = { phase: 0, speed: 0, down: true, landed: false, running: false, fell: [] };
  const paws = ['frontL3', 'frontR3', 'hindL4', 'hindR4'].map(n => bones.find(b => b.name === n)), paw = new THREE.Vector3();

  function pose(actor, time, { reduced = false, groomAge = null, digAge = null, watch = null, gaze = null, prey = null, indoors = false, washed = false } = {}) {
    const dt = last === null ? 0 : max(0, min(.1, time - last)), clung = Boolean(actor.up), moved = last === null ? 0 : hypot(actor.x - was.x, actor.z - was.z, clung || tipped > .1 ? actor.y - was.y : 0);
    const still = reduced && !actor.moving;
    last = time;
    // speed comes from the ground that really went by, so the paws fit it whatever moves the cat
    if (moved > 1.5) speed = 0;
    else if (dt > 0) speed += (moved / dt - speed) * (1 - exp(-dt * 16));
    if (!actor.moving && speed < .25) speed = 0;
    const held = Boolean(actor.climb || actor.held), down = actor.grounded !== false || held;
    if (dt > 0) rise += ((actor.y - was.y) / dt - rise) * (1 - exp(-dt * 26));
    // the game may turn an animal at once; its body needs time for it, and more of it when it has to step round on the spot
    if (heading === null || moved > 1.5 || actor.portrait || dt === 0) { heading = actor.facing; swing = 0; }
    const going = speed > .12 && moved < 1.5, most = groomAge !== null ? 14 : going ? 5 + speed * .55 : 3.6;
    const asked = max(-most, min(most, wrap(actor.facing - heading) * (groomAge !== null ? 20 : going ? 13 : 7)));
    swing += (asked - swing) * (1 - exp(-dt * 18));
    heading = wrap(heading + swing * dt);
    spin += (max(-7, min(7, swing)) - spin) * (1 - exp(-dt * 12));
    Object.assign(was, { x: actor.x, y: actor.y, z: actor.z });
    quicken += ((dt > 0 ? (speed - wasSpeed) / dt : 0) - quicken) * (1 - exp(-dt * 12));
    wasSpeed = speed;
    steps.landed = down && !wasDown;
    landed = down ? (wasDown ? landed + dt : 0) : 9;
    wasDown = down;

    // which way of going: a slow walk, a trot, or a gallop as soon as a trot would need its feet too fast
    const perTrot = speed / (STRIDE.Trot * scale), perWalk = speed / (STRIDE.Walk * scale);
    // (it keeps to its gait a little beyond the border, so that it doesn't change feet all the time)
    if (clung) gait = 'Climb';
    else if (perWalk < (gait === 'Walk' ? 2.3 : 1.8)) gait = 'Walk';
    else gait = perTrot < (gait === 'Run' ? 2.9 : 3.4) && !(actor.running && perTrot > 1.8) ? 'Trot' : 'Run';
    const moving = going, pivot = !moving && down && !still && !actor.skidding && !actor.portrait && groomAge === null ? smooth(abs(swing), .25, 1.4) : 0;
    const before = phase;
    if (moving && down) phase += moved / (STRIDE[gait] * scale) * (clung && actor.backwards ? -1 : 1);
    // small steps to turn round on the spot; and the last step before a stop is finished, not dropped
    else if (down) phase += dt * max(abs(swing) * .55, 1.3 * ((weights.Walk ?? 0) + (weights.Trot ?? 0) + (weights.Run ?? 0)));
    idle = moving || pivot > .5 || !down || digAge !== null && digAge < 1 || groomAge !== null || actor.sniff ? 0 : idle + dt;
    // it has seen a mouse and nobody hurries it: down, and wait
    const hunting = prey && idle > .5 && !indoors && hypot(prey.x - actor.x, prey.z - actor.z) < 6.5;
    let want = 'Stand', stretch = 0;
    const digs = digAge !== null && digAge >= 0 && digAge < .42 && down;
    if (!down) want = 'Jump';
    else if (clung) want = 'Climb';
    else if (digs && !still) want = 'Dig';
    else if (landed < .36 && !moving) want = 'Land';
    else if (actor.skidding) want = 'Slide';
    else if (moving) want = gait;
    else if (pivot > .15) want = 'Turn';
    else if (actor.sniff) want = 'Sniff';
    else if (actor.portrait) want = 'Stand';
    else if (groomAge !== null) want = name === 'lila' ? 'Stand' : 'Sit';
    else if (washed) want = 'Sit';
    else if (hunting) want = 'Crouch';
    else if (mouse && seat) want = seat === 'Sit' && (idle + seed * 5) % 34 > 27 ? 'Groom' : seat;
    else if (seat === 'Sit' || !seat && name !== 'dog' && idle > 3) {
      // a cat's day: sit, wash, sit, lie down with its paws under it, get up and stretch, and begin again
      const at = (seat ? idle + seed * 13 : idle - 3) % DAY;
      want = at < 9 ? 'Sit' : at < 17 ? 'Groom' : at < 24 ? 'Sit' : at < 50 ? 'Loaf' : at < 53 ? 'Stretch' : 'Stand';
      stretch = (at - 50) / 3;
    } else if (seat) want = seat;
    if (still && want !== 'Jump') want = seat ?? 'Stand';
    const quick = want === 'Jump' || want === 'Dig' ? 26 : want === 'Land' || landed < .4 ? 20 : moving ? 12 : want === 'Loaf' || weights.Loaf > .05 ? 2.4 : want === 'Sit' || weights.Sit > .05 ? 3.4 : 7;
    const share = last === null || dt === 0 ? (dt === 0 && restless === 0 ? 1 : 0) : 1 - exp(-dt * quick);
    restless = 1;
    weights[want] ??= 0;
    let sum = 0;
    for (const k in weights) { weights[k] += ((k === want ? 1 : 0) - weights[k]) * share; if (weights[k] < .002 && k !== want) weights[k] = 0; sum += weights[k]; }

    const slow = still ? 0 : time + seed * 2.3;
    mover.clear();
    for (const k in weights) {
      const w = weights[k] / sum;
      if (k === 'Walk' || k === 'Trot' || k === 'Run' || k === 'Climb') mover.add(k, phase, w);
      else if (k === 'Turn') { mover.add('Walk', phase, w * .6); mover.add('Stand', slow / mover.clips.Stand.seconds, w * .4); }
      else if (k === 'Jump') mover.add(k, max(.06, min(.94, .5 - rise / 11)), w, true);
      else if (k === 'Land') mover.add(k, landed / .42, w, true);
      else if (k === 'Dig') mover.add(k, (digAge ?? 0) / .42, w, true);
      else if (k === 'Stretch') mover.add(k, stretch, w, true);
      else mover.add(k, slow / mover.clips[k].seconds, w);
    }
    mover.apply();

    // on top of the clips: it leans into a turn, looks where it goes, and looks at whom it knows
    const run = min(1, speed / 6);
    lean += ((moving ? spin * .05 * (.4 + run) : spin * .05) - lean) * (1 - exp(-dt * 8));
    // the head turns first, the body comes after it
    const ahead = wrap(actor.facing - heading);
    let aim = moving || pivot > .1 ? max(-.75, min(.75, spin * .09 + ahead * .7)) : 0, dip = 0;
    if (clung) aim = 0;
    else if (gaze !== null && !moving && groomAge === null) aim = max(-1.1, min(1.1, wrap(gaze - heading)));
    else if ((hunting ? watch = prey : watch) && !moving && pivot < .1 && groomAge === null && !actor.portrait) {
      const dx = watch.x - actor.x, dz = watch.z - actor.z, far = hypot(dx, dz), off = wrap(Math.atan2(-dx, -dz) - heading);
      if (far < 7 && far > .3 && abs(off) < 1.9) {
        aim = max(-1.05, min(1.05, off));
        dip = max(-.3, min(.35, ((watch.y ?? actor.y) + (watch.tall ?? .9) - actor.y - .85 * scale) / far));
      }
    }
    // a cat doesn't pan: its eyes and head go there at once and then hold still
    if (moving || gaze !== null || abs(aim - glance) > .16 || aim === 0) glance = aim;
    look += (glance - look) * (1 - exp(-dt * (moving ? 7 : 11)));
    nod += (dip - nod) * (1 - exp(-dt * 4.5));
    if (groomAge !== null && groomAge > .2) {
      const nuzzle = smooth(groomAge, 1.52, 1.90) * (1 - smooth(groomAge, 2.35, 2.65)), close = smooth(groomAge, .22, .55) * (1 - smooth(groomAge, 2.4, 2.66));
      if (name === 'lila') {
        const age = groomAge - .43, lick = age > 0 && age < 1.05 ? max(0, sin(age * PI * 5.7)) : 0;
        nudge(bones[NECK], -close * .30, 0, 0);
        nudge(bones[HEAD], -close * .10 + lick * .24, nuzzle * .30, -.30 * nuzzle);
        tongue.visible = lick > .2;
        tongue.position.set(0, -.086, -.262 - lick * .045);
        tongue.rotation.x = .3 - lick * .5;
      } else {
        nudge(bones[NECK], close * .10, -close * .22, 0);
        nudge(bones[HEAD], .10 * close + .10 * nuzzle, -.18 * close - nuzzle * .32, .24 * nuzzle + .10 * close);
        bones[13].position.z -= .065 * close;
      }
    } else {
      if (tongue) tongue.visible = false;
      nudge(bones[NECK], nod * .4, look * .45, 0);
      nudge(bones[HEAD], nod * .6, look * .55, -look * .06);
    }
    nudge(bones[CHEST], 0, lean, 0);
    const loose = min(1, dt * 60), rate = 1 - exp(-dt * 15), high = max(-.5, min(.5, -rise * .05 - quicken * .010));
    for (let i = 0; i < 6; i++) {
      const before = i ? rope[i - 1] : -spin * .10, above = i ? drop[i - 1] : high;
      rope[i] += (before - rope[i]) * (i ? rate : 1 - exp(-dt * 9)) * loose;
      drop[i] += (above - drop[i]) * (i ? rate : 1 - exp(-dt * 9)) * loose;
      if (!still) nudge(bones[TAIL + i], -drop[i] * .45, rope[i] * (.55 + i * .10), 0);
    }

    root.position.set(actor.x, actor.y, actor.z);
    tipped += ((clung ? 1 : 0) - tipped) * (dt ? 1 - exp(-dt * 11) : 1);
    if (clung || tipped > .02 && !actor.portrait) {
      // on a wall its feet are towards the wall and its head is up; it turns there and back within a moment
      if (clung) {
        axisZ.fromArray(actor.ahead).negate();
        axisY.fromArray(actor.up);
        axisX.crossVectors(axisY, axisZ).normalize();
        laid.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
      } else laid.setFromAxisAngle(upright, heading);
      root.quaternion.slerp(laid, dt ? 1 - exp(-dt * 13) : 1);
    } else root.rotation.set(0, heading, 0);
    let slopeX = 0, slopeZ = 0;
    const outside = !indoors && !actor.portrait, floor = actor.aloft ? (x, z) => landingHeightAt(x, z, actor.y + .35) : floorAt;
    if (outside && !clung && !(actor.climb || actor.held)) {
      const e = .45 * scale;
      slopeX = (floor(actor.x + e, actor.z) - floor(actor.x - e, actor.z)) / (2 * e);
      slopeZ = (floor(actor.x, actor.z + e) - floor(actor.x, actor.z - e)) / (2 * e);
      if (abs(slopeX) > .6 || abs(slopeZ) > .6) slopeX = slopeZ = 0;
    }
    const s = sin(heading), c = cos(heading), climb = -(slopeX * s + slopeZ * c), side = slopeX * c - slopeZ * s;
    const flat = down ? 1 : 0, settle = dt ? 1 - exp(-dt * 10) : 1;
    // it rises a little in front as it sets off and dips as it stops, and swings back once
    const soft = min(dt, .03);
    rocking += ((down && !still ? max(-.05, min(.05, quicken * .0022)) : 0) - rock) * 190 * soft - rocking * 15 * soft;
    rock += rocking * soft;
    tilt += (Math.atan(climb) * flat - tilt) * settle;
    body.rotation.x = tilt + rock;
    body.rotation.z += ((Math.atan(side) * flat * .7 - lean * .55) - body.rotation.z) * settle;
    const ground = outside && !clung && !held ? floor(actor.x, actor.z) : actor.y;
    blob.visible = !actor.portrait && (outside || down);
    const above = max(0, actor.y - ground);
    blob.position.y = (ground - actor.y) / scale + .035;
    blob.rotation.set(Math.atan(climb), 0, Math.atan(side), 'YXZ');
    blob.scale.set(.80 * (1 - .3 * min(1, above)), 1, (weights.Sit > .5 ? 1.05 : 1.45) * (1 - .3 * min(1, above)));

    if (outside) {
      shadeAt(actor.x, actor.z, here);
      if (actor.aloft) {
        // the shade of houses and trees stays below
        const up = smooth(actor.y - floorAt(actor.x, actor.z), 2, 6);
        here.sun += (1 - here.sun) * up;
        here.lamp *= 1 - up;
      }
      light.sun.value += (here.sun - light.sun.value) * (dt ? 1 - exp(-dt * 9) : 1);
      light.lamp.value += (here.lamp * .8 - light.lamp.value) * (dt ? 1 - exp(-dt * 9) : 1);
    }
    if (cast) {
      cast.visible = outside && light.sun.value > .04 && !clung && !held && tipped < .3;
      if (cast.visible) {
        layShadow(cast.material, actor.x, actor.z, light.sun.value, ground, actor.aloft ? floor : undefined);
      }
    }
    steps.fell.length = 0;
    if (long && down && !clung && (moving || pivot > .4)) (FALLS[moving ? gait : 'Walk'] ?? FALLS.Walk).forEach((at, i) => {
      // a moment after it touched, when it carries weight
      if (!paws[i] || Math.floor(phase - at - .03) === Math.floor(before - at - .03)) return;
      if (!steps.fell.length) root.updateWorldMatrix(true, true);
      paw.setFromMatrixPosition(paws[i].matrixWorld);
      steps.fell.push({ x: paw.x - (i < 2 ? sin(heading) * .05 * scale : 0), z: paw.z - (i < 2 ? cos(heading) * .05 * scale : 0) });
    });
    Object.assign(steps, { phase, speed, down, heading, running: gait === 'Run' });
    return steps;
  }
  return { root, mesh, pose, light, scale, steps, setLight(next) { for (const k of ['sun', 'lamp', 'above', 'below', 'lampWay']) material.uniforms[k] = next[k]; } };
}
