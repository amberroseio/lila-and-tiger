import { cottageFloor, cottagePoint, cottages, doorwayHeight, doorwayWidth, floorAt, landingHeightAt, raiseGround, roomAt, snowbanks, upperWallHeight, wallHeight } from './village.js?v=27';


// Everything Lila can climb. Walls, trees and posts are faces she goes up and down on; roofs and other tops are height maps, read from
// the very models that the game draws, so she stands on what one sees. Strings of lights lead from roof to tree.
const { min, max, abs, hypot, sin, cos, atan2, exp, sign } = Math;
const EAVES = wallHeight + upperWallHeight, RISE = 2.65, OVER = .62, OUT = .27, PORCH = { half: 2.05, deep: 1.3, under: 3.05 };
const clamp = (v, a, b) => max(a, min(b, v)), wrap = a => atan2(sin(a), cos(a));

// --- tops -------------------------------------------------------------------------------------------------------------------------
const maps = [], fields = new Map(), FIELD = 6;
/**
 * Reads how high a thing is, dot by dot. `solid`: one cannot walk through it. `parts`: of a model, as in its file.
 * A house counts as solid only up on its roof; further down it has walls of its own.
 */
export function addTop({ parts, x, y, z, turn = 0, size = 1, cell = .06, solid = false, house = null }) {
  const s = sin(turn) * size, c = cos(turn) * size, box = [Infinity, Infinity, -Infinity, -Infinity], points = parts.map(part => {
    const k = part.scale / 32767, out = new Float32Array(part.corners * 3);
    for (let i = 0; i < part.corners; i++) {
      const px = part.position[i * 4] * k, pz = part.position[i * 4 + 2] * k, X = x + px * c + pz * s, Z = z - px * s + pz * c;
      out[i * 3] = X; out[i * 3 + 1] = y + part.position[i * 4 + 1] * k * size; out[i * 3 + 2] = Z;
      box[0] = min(box[0], X); box[1] = min(box[1], Z); box[2] = max(box[2], X); box[3] = max(box[3], Z);
    }
    return out;
  });
  const wide = Math.ceil((box[2] - box[0]) / cell) + 1, deep = Math.ceil((box[3] - box[1]) / cell) + 1, top = new Float32Array(wide * deep).fill(-Infinity);
  parts.forEach((part, n) => {
    const P = points[n];
    for (let t = 0; t < part.index.length; t += 3) {
      const [a, b, d] = [part.index[t] * 3, part.index[t + 1] * 3, part.index[t + 2] * 3];
      const ax = (P[a] - box[0]) / cell, az = (P[a + 2] - box[1]) / cell, bx = (P[b] - box[0]) / cell, bz = (P[b + 2] - box[1]) / cell, dx = (P[d] - box[0]) / cell, dz = (P[d + 2] - box[1]) / cell;
      const all = (bx - ax) * (dz - az) - (dx - ax) * (bz - az);
      if (abs(all) < 1e-7) continue;
      for (let j = Math.ceil(min(az, bz, dz)); j <= max(az, bz, dz); j++) for (let i = Math.ceil(min(ax, bx, dx)); i <= max(ax, bx, dx); i++) {
        const v = ((i - ax) * (dz - az) - (dx - ax) * (j - az)) / all, w = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / all;
        if (v < -.001 || w < -.001 || v + w > 1.001) continue;
        const h = P[a + 1] + (P[b + 1] - P[a + 1]) * v + (P[d + 1] - P[a + 1]) * w, at = j * wide + i;
        if (h > top[at]) top[at] = h;
      }
    }
  });
  const map = { x0: box[0], z0: box[1], wide, deep, cell, top, solid, floor: house ? cottageFloor(house) : 0, house };
  maps.push(map);
  for (let i = Math.floor(box[0] / FIELD); i <= Math.floor(box[2] / FIELD); i++) for (let j = Math.floor(box[1] / FIELD); j <= Math.floor(box[3] / FIELD); j++) {
    const key = i * 1000 + j;
    fields.has(key) ? fields.get(key).push(map) : fields.set(key, [map]);
  }
}
function heightIn(map, x, z) {
  const u = (x - map.x0) / map.cell, v = (z - map.z0) / map.cell, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= map.wide - 1 || j >= map.deep - 1) return -Infinity;
  const T = map.top, at = j * map.wide + i, a = T[at], b = T[at + 1], c = T[at + map.wide], d = T[at + map.wide + 1], high = max(a, b, c, d), low = min(a, b, c, d), f = u - i, g = v - j;
  // over an edge the nearest dot counts, on a slope all four
  if (high - low > .4) return T[at + (f > .5 ? 1 : 0) + (g > .5 ? map.wide : 0)];
  return (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g;
}
const here = (x, z) => fields.get(Math.floor(x / FIELD) * 1000 + Math.floor(z / FIELD)) ?? [];
/** The highest top at a place that is not above `altitude`. */
export function topAt(x, z, altitude = Infinity) {
  let best = -Infinity;
  for (const map of here(x, z)) {
    const h = heightIn(map, x, z);
    if (h <= altitude && h > best) best = h;
  }
  return best;
}
raiseGround(topAt);
/** Whether something solid stands in the way of paws at height y. */
export function blocked(x, z, y) {
  return here(x, z).some(map => (map.house ? y > map.floor + EAVES - .4 : map.solid) && heightIn(map, x, z) > y + .55);
}

// --- faces ------------------------------------------------------------------------------------------------------------------------
/** What one climbs. `wall`: flat; `round`: about a middle, with `radius(h)`; one sits on top of it at `perch`. */
const faces = [], ropes = [], perches = [];
for (const house of cottages) for (const side of ['front', 'back', 'left', 'right']) {
  const along = side === 'front' || side === 'back', way = side === 'front' || side === 'right' ? 1 : -1, turn = house.turn ? -1 : 1;
  const mid = along ? cottagePoint(house, 0, way * (house.d / 2 + .17)) : cottagePoint(house, way * (house.w / 2 + .17), 0);
  const nx = along ? 0 : way * turn, nz = along ? way * turn : 0;
  faces.push({ kind: 'wall', house, side, gable: along, x: mid.x, z: mid.z, nx, nz, half: (along ? house.w : house.d) / 2 + .1, base: cottageFloor(house) });
}
const wallTop = (face, u) => EAVES + (face.gable ? RISE * max(0, 1 - abs(u) / (face.house.w / 2 + OVER)) : 0);
/** Things about a middle: `rings` are radii every quarter of a metre, from the model. */
export function addRound({ id, x, z, perch, radius, soft = false, tall = perch }) {
  const face = { kind: 'round', id, x, z, base: floorAt(x, z), perch, tall, soft, radius };
  faces.push(face);
  perches.push({ id, x, y: face.base + perch, z, face, h: perch });
  return face;
}
/** How far a tree's boughs reach at each height. */
export function boughs(parts, size) {
  const rings = [];
  for (const part of parts) {
    const k = part.scale / 32767 * size;
    for (let i = 0; i < part.corners; i++) {
      const h = Math.floor(part.position[i * 4 + 1] * k / .5);
      if (h >= 0) (rings[h] ??= []).push(hypot(part.position[i * 4], part.position[i * 4 + 2]) * k);
    }
  }
  const reach = Array.from(rings, r => r?.length ? r.sort((a, b) => a - b)[Math.floor(r.length * .80)] : 0);
  // evenly slimmer towards the top, whatever single boughs do
  const even = reach.map((_, i) => { const near = reach.slice(max(0, i - 2), i + 3); return near.reduce((a, b) => a + b, 0) / near.length; });
  for (let i = even.length - 2; i >= 0; i--) even[i] = max(even[i], even[i + 1]);
  return h => { const f = clamp(h / .5 - .5, 0, even.length - 1.001), i = Math.floor(f); return max(.12, (even[i] + (even[i + 1] - even[i]) * (f - i)) * .92); };
}

/** The strings of lights: from where to where. A house gives the middle of one of its edges. */
const strung = [['marley:front', 'fir-0'], ['mango:front', 'fir-11'], ['fir-11', 'fir-0'], ['east:right', 'fir-13'], ['fir-13', 'marley:front'], ['lil:right', 'fir-1'],
  ['fir-2', 'fir-9'], ['fir-9', 'scrappy:left'], ['west:right', 'fir-3'], ['fir-7', 'north:front'], ['fir-0', 'lil:front']];
export const lightStrings = ropes;

/** Whether a place is outside every tree, not counting those that `cat` is in. */
export function clearOfTrees(x, y, z, cat) {
  return faces.every(f => {
    if (!f.soft || abs(f.x - x) > 4 || abs(f.z - z) > 4 || y > f.base + f.tall) return true;
    const r = f.radius(max(0, y - f.base)) + .35;
    return hypot(f.x - x, f.z - z) > r || hypot(f.x - cat.x, f.z - cat.z) < r + .3;
  });
}

/** Called once all tops are known: puts up perches, strings and stars. */
export function finishClimbs() {
  for (const house of cottages) {
    const spot = (name, lx, lz) => {
      const p = cottagePoint(house, lx, lz);
      perches.push({ id: `${house.id}:${name}`, ...p, y: topAt(p.x, p.z), roof: true });
    };
    const F = house.d / 2;
    spot('chimney', house.w * .255, -.9);
    spot('front', 0, F + .15); spot('back', 0, -F - .15);
    spot('right', house.w / 2 + .1, 0); spot('left', -house.w / 2 - .1, 0);
    spot('porch', .5, F + .7);
  }
  for (const [from, to] of strung) {
    const a = perches.find(p => p.id === from), b = perches.find(p => p.id === to), long = hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    ropes.push({ kind: 'rope', id: `${from}>${to}`, a, b, long, sag: .25 + long * .045 });
  }
  for (const [id, at] of starSpots) {
    const rope = ropes.find(r => r.id === at), perch = perches.find(p => p.id === at), p = rope ? onRope(rope, rope.long / 2) : perch;
    stars.push({ id, x: p.x, y: p.y + .62, z: p.z, high: true });
  }
}
function onRope(rope, u) {
  const t = u / rope.long, { a, b } = rope;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 * rope.sag * t * (1 - t), z: a.z + (b.z - a.z) * t };
}
export const ropePoint = onRope;

const starSpots = [...cottages.map(c => [`star-${c.id}`, `${c.id}:chimney`]), ...[1, 3, 9, 11, 13, 16, 17].map(i => [`star-fir-${i}`, `fir-${i}`]),
  ['star-beech', 'beech-9'], ['star-lamp', 'lamp-14'], ['star-string-1', 'fir-2>fir-9'], ['star-string-2', 'fir-13>marley:front']];
/** The stars that the wind blew off the village tree. */
export const stars = [], starCount = starSpots.length;

// --- a climber --------------------------------------------------------------------------------------------------------------------
/** Where a paw is on a face, and how the body lies there: `up` away from the face, `ahead` up along it. */
function lie(face, u, h, aside = 0) {
  let dx, dz, x, z, lean = 0;
  if (face.kind === 'wall') {
    dx = face.nx; dz = face.nz;
    x = face.x + dz * u + dx * OUT; z = face.z - dx * u + dz * OUT;
  } else {
    const r = face.radius(h);
    dx = sin(u); dz = cos(u);
    lean = clamp((face.radius(h + .25) - face.radius(h - .25)) / .5, -.9, .2);
    x = face.x + dx * r; z = face.z + dz * r;
  }
  const n = hypot(1, lean), up = [dx / n, -lean / n, dz / n], rise = [dx * lean / n, 1 / n, dz * lean / n], c = cos(aside), s = sin(aside);
  return { x, y: face.base + h, z, up, ahead: [rise[0] * c + dz * s, rise[1] * c, rise[2] * c - dx * s], facing: atan2(dx, dz) };
}
const inDoor = (face, u, h, more = 0) => face.side === 'front' && abs(u) < doorwayWidth / 2 + .25 + more && h < doorwayHeight + .1;
const byPorch = (face, u, h) => face.side === 'front' && abs(u) < PORCH.half + .2 && h > PORCH.under - .95 && h < PORCH.under + .9;

/** The face right before a cat that looks along dx, dz. */
export function faceAhead(cat, dx, dz, reach = .95) {
  let best = null;
  for (const face of faces) {
    const ex = cat.x - face.x, ez = cat.z - face.z;
    if (abs(ex) > 9 || abs(ez) > 9) continue;
    const h = cat.y - face.base;
    let gap, u, towards;
    if (face.kind === 'wall') {
      gap = ex * face.nx + ez * face.nz;
      u = ex * face.nz - ez * face.nx;
      towards = -(dx * face.nx + dz * face.nz);
      if (gap < -.05 || abs(u) > face.half - .15 || h < -.8 || h > wallTop(face, u) - 1.15 || inDoor(face, u, h) || byPorch(face, u, h)) continue;
    } else {
      const far = hypot(ex, ez);
      if (h < -.8 || h > face.perch - .7) continue;
      gap = far - face.radius(h + .5);
      if (far < .05) continue;
      u = atan2(ex, ez);
      towards = -(dx * ex + dz * ez) / far;
      if (gap < -1.2) continue;
    }
    if (gap > reach || towards < (face.kind === 'wall' ? .45 : .6)) continue;
    const worth = towards - gap * .5;
    if (!best || worth > best.worth) best = { face, u, h: max(.3, h), worth };
  }
  return best;
}
const settle = cat => { cat.up = cat.ahead = null; };

/** Sends a cat through the air along a bow. `by`: a place it goes past instead. `then`: what holds it at the end. */
function send(cat, to, then, { seconds, bow = .5, by = null } = {}) {
  const from = { x: cat.x, y: cat.y, z: cat.z }, far = hypot(to.x - from.x, to.z - from.z);
  cat.climb = null;
  cat.grounded = false;
  cat.jumpVelocity = 0;
  cat.leap = { from, to: { x: to.x, y: to.y, z: to.z }, by, then, bow, age: 0, seconds: seconds ?? .34 + far * .075 + max(0, from.y - to.y) * .035 };
  if (far > .3 && !by) { cat.facing = atan2(from.x - to.x, from.z - to.z); settle(cat); }
}
/** Claws into a face. */
export function grab(cat, { face, u, h }) {
  const up = clamp(h + .55, .45, face.kind === 'wall' ? wallTop(face, u) - 1.15 : face.perch - .5);
  send(cat, lie(face, u, up), { face, u, h: up }, { seconds: .24, bow: .10 });
  cat.facing = lie(face, u, up).facing;
}
/** From the top of a tree or a post onto its side. */
export function offPerch(cat, u) {
  const { face } = cat.climb, h = face.perch - .75;
  send(cat, lie(face, u, h), { face, u, h }, { seconds: .3, bow: .05 });
  cat.facing = u;
}
const perchOn = (cat, face) => { cat.climb = { face, u: 0, h: face.perch, aside: 0, perched: true }; };

/** The best place to leap to in the direction of the view, or null. */
export function leapAhead(cat, yaw) {
  const dx = -sin(yaw), dz = -cos(yaw), on = cat.climb, low = !cat.aloft;
  let best = null;
  // she cannot leap through the wall she hangs on
  if (on && !on.perched && on.face.kind !== 'rope' && on.face.kind === 'wall' && dx * on.face.nx + dz * on.face.nz < .25) return null;
  const consider = (p, extra) => {
    const ex = p.x - cat.x, ez = p.z - cat.z, far = hypot(ex, ez), drop = cat.y - p.y;
    if (far < 1.15 || drop < -3.3 || on?.perched && on.face === p.face) return;
    if (far > (extra ? 3 + drop * .9 : low ? 3.0 : clamp(5.9 + drop * .32 , 3.2, 8.5))) return;
    const ahead = (ex * dx + ez * dz) / far;
    if (ahead < .86) return;
    const worth = ahead * 3 - far * .10 + (extra ? .4 : 0);
    if (best && worth <= best.worth) return;
    for (let t = .15; t < .9; t += .15) {
      const x = cat.x + ex * t, z = cat.z + ez * t, y = cat.y - drop * t + 2.4 * t * (1 - t);
      if (here(x, z).some(map => map.house && heightIn(map, x, z) > y + .25)) return;
    }
    best = { ...p, worth, faith: Boolean(extra), far };
  };
  for (const p of perches) if (!low || p.face) consider(p);
  if (!low) for (const b of snowbanks) { const y = floorAt(b.x, b.z); if (cat.y - y > 2.6) consider({ ...b, y: y + .15 }, true); }
  return best;
}
export function leapTo(cat, target) {
  send(cat, target, target.faith ? { bank: target } : target.face ? { perch: target.face } : { ground: true }, { bow: target.faith ? 1.1 : max(.45, .28 + (target.y - cat.y) * .35) });
}

/** The way down from the edge of a roof she looks over. */
export function edgeAhead(cat, dx, dz) {
  if (cat.climb || cat.leap || !cat.grounded) return null;
  for (const face of faces) {
    if (face.kind !== 'wall') continue;
    const ex = cat.x - face.x, ez = cat.z - face.z, out = ex * face.nx + ez * face.nz, u = ex * face.nz - ez * face.nx, h = cat.y - face.base;
    if (abs(u) > face.half - .5 || out < -1.1 || out > 1.1 || h < EAVES - .4 || dx * face.nx + dz * face.nz < .5) continue;
    if (abs(h - wallTop(face, u)) > 1.4) continue;
    return { face, u, h: wallTop(face, u) - 1.3 };
  }
  return null;
}
const past = (face, u, y) => ({ x: face.x + face.nz * u + face.nx * (OVER + .95), y, z: face.z - face.nx * u + face.nz * (OVER + .95) });
export function climbDown(cat, { face, u, h }) {
  const to = lie(face, u, h);
  send(cat, to, { face, u, h }, { seconds: .62, by: past(face, u, face.base + wallTop(face, u) - .1) });
  cat.facing = to.facing;
}

/** The string of lights that begins where the cat stands and leads the way it wants to go. */
function boarding(cat, wx, wz) {
  for (const rope of ropes) for (const [end, other] of [[rope.a, rope.b], [rope.b, rope.a]]) {
    if (hypot(cat.x - end.x, cat.z - end.z) > .95 || abs(cat.y - end.y) > .8) continue;
    const ex = other.x - end.x, ez = other.z - end.z;
    if ((ex * wx + ez * wz) / hypot(ex, ez) > .72) return { rope, u: end === rope.a ? .3 : rope.long - .3 };
  }
  return null;
}
export function board(cat, wx, wz) {
  const way = boarding(cat, wx, wz);
  if (!way) return false;
  cat.climb = { face: way.rope, u: way.u, h: 0, aside: 0, perched: false };
  cat.grounded = false;
  settle(cat);
  return true;
}

/**
 * One moment on a face, on a string or in a leap. `front`, `side`: what the player asks for, `yaw`: where the view looks from.
 * Gives back what happened: 'top', 'ground', 'bank', 'held', or nothing.
 */
export function advanceClimb(cat, { front, side, yaw, run }, dt) {
  const was = { x: cat.x, y: cat.y, z: cat.z };
  if (cat.leap) {
    const leap = cat.leap, { from, to, by, then } = leap;
    leap.age += dt;
    const t = min(1, leap.age / leap.seconds), k = by ? t * t * (3 - 2 * t) : t;
    for (const a of ['x', 'y', 'z']) {
      if (by) { const mid = 2 * by[a] - (from[a] + to[a]) / 2; cat[a] = (1 - k) * (1 - k) * from[a] + 2 * k * (1 - k) * mid + k * k * to[a]; }
      else cat[a] = from[a] + (to[a] - from[a]) * k;
    }
    if (!by) cat.y += 4 * leap.bow * k * (1 - k);
    cat.moving = true;
    if (then.face && t > .45) Object.assign(cat, { up: lie(then.face, then.u, then.h).up, ahead: lie(then.face, then.u, then.h).ahead });
    if (!then.face && by && t > .5) settle(cat);
    if (t < 1) return;
    cat.leap = null;
    cat.vx = cat.vz = 0;
    if (then.face) { cat.climb = { face: then.face, u: then.u, h: then.h, aside: 0, perched: false }; return 'held'; }
    settle(cat);
    if (then.perch) { perchOn(cat, then.perch); return 'top'; }
    cat.grounded = true;
    return then.bank ? 'bank' : 'top';
  }
  const on = cat.climb, { face } = on, wx = side * cos(yaw) - front * sin(yaw), wz = -side * sin(yaw) - front * cos(yaw), asked = hypot(wx, wz);
  if (face.kind === 'rope') {
    const { a, b, long } = face, ex = (b.x - a.x) / long, ez = (b.z - a.z) / long, along = (wx * ex + wz * ez) / hypot(ex, ez), pace = abs(along) < .25 ? 0 : clamp(along, -1, 1) * (run ? 4.6 : 2.7);
    on.speed = (on.speed ?? 0) + (pace - (on.speed ?? 0)) * (1 - exp(-dt * 9));
    on.u += on.speed * dt;
    if (on.u <= 0 || on.u >= long) {
      const end = on.u <= 0 ? a : b;
      cat.climb = null;
      Object.assign(cat, { x: end.x, y: end.y, z: end.z });
      if (end.face) perchOn(cat, end.face);
      else cat.grounded = true;
      return 'top';
    }
    Object.assign(cat, onRope(face, on.u));
    cat.y += .03;
    cat.moving = abs(on.speed) > .15;
    if (cat.moving) turnTo(cat, atan2(-ex * sign(on.speed), -ez * sign(on.speed)), dt);
    cat.steps += hypot(cat.x - was.x, cat.z - was.z);
    return;
  }
  if (on.perched) {
    Object.assign(cat, { x: face.x, y: face.base + face.perch, z: face.z, moving: false });
    settle(cat);
    if (asked > .3) {
      if (board(cat, wx / asked, wz / asked)) return;
      // back means down again, on the side one looks from
      if (front < -.5) return offPerch(cat, yaw);
      turnTo(cat, atan2(-wx, -wz), dt);
    }
    return;
  }
  // claws up is quick, sideways slower; a jump gives a burst
  const burst = on.burst > 0 ? 2.1 : 1;
  on.burst = max(0, (on.burst ?? 0) - dt);
  const pace = (run ? 3.6 : 2.4) * burst, up = burst > 1 ? 1 : clamp(front, -1, 1), across = clamp(side, -1, 1);
  on.rate = (on.rate ?? 0) + (up * pace - (on.rate ?? 0)) * (1 - exp(-dt * 12));
  on.slide = (on.slide ?? 0) + (across * pace * .72 - (on.slide ?? 0)) * (1 - exp(-dt * 12));
  let h = on.h + on.rate * dt, u = on.u + (face.kind === 'wall' ? on.slide * dt : on.slide * dt / max(.35, face.radius(on.h)));
  if (face.kind === 'wall') {
    u = clamp(u, -face.half + .25, face.half - .25);
    // round the porch and the door
    if (inDoor(face, u, h) || byPorch(face, u, h) && !byPorch(face, on.u, on.h)) {
      if (abs(on.u) >= doorwayWidth / 2 + .25 && !byPorch(face, on.u, h)) u = on.u;
      else if (h > on.h && h < PORCH.under) return pullUp(cat, face, on.u, true);
      else if (h < on.h) return standOnPorch(cat, face, on.u);
      else { h = on.h; u = on.u; }
    }
    if (h >= wallTop(face, u) - 1.0 && on.rate > 0) return pullUp(cat, face, u, false);
    h = min(h, wallTop(face, u) - .98);
  } else if (h >= face.perch - .55 && on.rate > 0) {
    send(cat, { x: face.x, y: face.base + face.perch, z: face.z }, { perch: face }, { seconds: .3, bow: .22 });
    return;
  }
  const place = lie(face, u, h, on.aside);
  if (on.rate < 0 && place.y <= floorAt(place.x, place.z) + .12) {
    cat.climb = null;
    settle(cat);
    const away = face.kind === 'wall' ? .35 : .15;
    Object.assign(cat, { x: place.x + sin(place.facing) * away, z: place.z + cos(place.facing) * away, facing: place.facing, grounded: true, moving: false });
    cat.y = floorAt(cat.x, cat.z);
    return 'ground';
  }
  on.h = h;
  on.u = u;
  const goal = abs(on.slide) > .3 ? atan2(on.slide, max(.3, abs(on.rate))) * .8 : 0;
  on.aside += (goal - on.aside) * (1 - exp(-dt * 9));
  const { x, y, z, up: back, ahead, facing } = lie(face, u, h, on.aside), went = hypot(x - was.x, y - was.y, z - was.z);
  Object.assign(cat, { x, y, z, up: back, ahead, facing, moving: went > .002, backwards: on.rate < -.1 });
  cat.steps += went;
}
function turnTo(cat, way, dt) { cat.facing += wrap(way - cat.facing) * (1 - exp(-dt * 11)); }
function pullUp(cat, face, u, porch) {
  const inward = porch ? -.72 : .55, to = { x: face.x + face.nz * u - face.nx * inward, z: face.z - face.nx * u - face.nz * inward };
  if (porch) { const k = clamp(u, -1.6, 1.6) - u; to.x += face.nz * k; to.z -= face.nx * k; }
  to.y = topAt(to.x, to.z, face.base + (porch ? 4.6 : Infinity));
  const by = past(face, u, 0);
  if (porch) { by.x += face.nx * .5 + face.nz * sign(u) * .7; by.z += face.nz * .5 - face.nx * sign(u) * .7; }
  by.y = to.y - .35;
  send(cat, to, { ground: true }, { seconds: .62, by });
  return 'pull';
}
function standOnPorch(cat, face, u) {
  const to = { x: face.x + face.nz * u + face.nx * .7, z: face.z - face.nx * u + face.nz * .7 };
  to.y = topAt(to.x, to.z, face.base + 4.6);
  send(cat, to, { ground: true }, { seconds: .3, bow: .1 });
}
/** Lets go and springs away from the face. */
export function letGo(cat, push = 0) {
  const face = cat.climb?.face;
  if (!face) return;
  const way = cat.climb.perched || face.kind === 'rope' ? [-sin(cat.facing), -cos(cat.facing)] : [sin(cat.facing), cos(cat.facing)];
  cat.climb = null;
  settle(cat);
  cat.vx = way[0] * push; cat.vz = way[1] * push;
  cat.jumpVelocity = push ? 5.2 : 0;
  cat.grounded = false;
}
/** A quick scramble up. */
export function scramble(cat) { if (cat.climb) cat.climb.burst = .30; }

/** High up: on a face, in a leap, or on top of something. */
export function isAloft(cat) {
  if (cat.climb || cat.leap) return true;
  const over = cat.y - floorAt(cat.x, cat.z);
  // also while she falls past the eaves, or a chase would pluck her from the air
  return !roomAt(cat) && (over > 2 || over > (cat.aloft ? .5 : .8) && topAt(cat.x, cat.z, cat.y + .3) > cat.y - (cat.grounded ? .4 : 3));
}
/** Keeps a cat out of chimneys, also at their corners. Under a roof there is no way back up, so it is put on top. */
export function keepOut(cat, x, z) {
  if (!blocked(cat.x, cat.z, cat.y)) return;
  if (!blocked(x, z, cat.y)) { cat.x = x; cat.z = z; }
  else { cat.y = topAt(cat.x, cat.z); cat.grounded = true; cat.jumpVelocity = 0; }
}
/** Whether she may step there on a roof: not into a chimney, and not over the edge unless she runs. */
export function mayStep(cat, x, z, run) {
  if (blocked(x, z, cat.y) && !blocked(cat.x, cat.z, cat.y)) return false;
  if (!cat.aloft || run || !cat.grounded) return true;
  // down from a chimney onto the roof is a hop
  return landingHeightAt(x, z, cat.y, .5) > cat.y - 2.6;
}

// --- Tiger comes after her --------------------------------------------------------------------------------------------------------
/** He goes where she went: the same walls, the same leaps, a little later. */
export function makeTrail() {
  let points = [], at = 0, open = false;
  const gap = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  return {
    get busy() { return points.length > 1; },
    get start() { return points[0]; },
    clear() { points = []; at = 0; open = false; },
    /** Notes where she is while she is high up, and where she comes down. */
    note(cat, kitten) {
      const now = { x: cat.x, y: cat.y, z: cat.z, up: cat.up, ahead: cat.ahead, facing: cat.facing, air: !cat.grounded && !cat.climb, held: Boolean(cat.climb) };
      if (!cat.aloft && cat.grounded) {
        if (open) { points.push(now); open = false; }
        else if (!points.length) this.last = now;
        return;
      }
      if (!open && !points.length) { if (!cat.climb && !cat.leap && !cat.aloft) return; points = [this.last ?? { ...now, y: floorAt(cat.x, cat.z), air: false, up: null }]; at = 0; }
      open = true;
      const end = points[points.length - 1];
      if (gap(end, now) > 2.5) {
        // the game set her down somewhere else: he is with her at once
        points = [now, now];
        at = 0;
        if (kitten.onTrail) Object.assign(kitten, { x: now.x, y: now.y, z: now.z });
        return;
      }
      if (gap(end, now) < .14 && end.air === now.air) return;
      // where she crosses her own way he saves himself the loop
      if (!now.air) for (let i = Math.ceil(at) + 2; i < points.length - 14; i++) if (!points[i].air && gap(points[i], now) < .3) { points.length = i + 1; break; }
      points.push(now);
    },
    /** Moves him along it. False when he is not on it. */
    follow(kitten, cat, dt) {
      if (points.length < 2 || !kitten.onTrail) return false;
      const last = points.length - 1;
      // a place to wait: near her, but not in the middle of a leap
      let goal = last, room = open || cat.aloft ? 1.35 : 0, far = 0;
      while (goal > 0 && (far < room || points[goal].air)) { far += gap(points[goal], points[goal - 1]); goal--; }
      goal = max(goal, at);
      let left = 0;
      for (let i = Math.floor(at); i < goal; i++) left += gap(points[i], points[i + 1]);
      const from = { x: kitten.x, y: kitten.y, z: kitten.z }, flying = points[Math.min(last, Math.ceil(at))].air;
      let way = min(left, dt * (flying ? 8.5 : clamp(2.2 + left * 1.5, 2.2, 7.5)));
      while (way > 1e-4 && at < last) {
        const i = Math.floor(at), step = max(1e-4, gap(points[i], points[i + 1])), rest = (i + 1 - at) * step;
        if (way < rest) { at += way / step; way = 0; } else { at = i + 1; way -= rest; }
      }
      const i = Math.min(last, Math.floor(at)), a = points[i], b = points[Math.min(last, i + 1)], f = at - i, near = f > .5 ? b : a;
      kitten.x = a.x + (b.x - a.x) * f; kitten.y = a.y + (b.y - a.y) * f; kitten.z = a.z + (b.z - a.z) * f;
      const went = gap(from, kitten), flat = hypot(kitten.x - from.x, kitten.z - from.z);
      Object.assign(kitten, { up: near.up ?? null, ahead: near.ahead ?? null, held: near.held, grounded: !near.air && !near.held, moving: went > .002, aloft: true, steps: kitten.steps + went });
      if (near.up) kitten.facing = near.facing;
      else if (flat > .004) turnTo(kitten, atan2(from.x - kitten.x, from.z - kitten.z), dt);
      if (!open && !cat.aloft && at >= last - .001) {
        Object.assign(kitten, { up: null, ahead: null, held: false, grounded: true, aloft: false, onTrail: false, y: landingHeightAt(kitten.x, kitten.z, kitten.y + .1) });
        this.clear();
      }
      return true;
    }
  };
}
export const climbPlaces = { faces, perches, ropes };
