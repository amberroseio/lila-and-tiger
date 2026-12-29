// How a cat moves. Paws are led along the ground and the legs are reckoned from them, so a paw that stands doesn't slide.
// The order of the feet is a real cat's: a walk goes hind left, front left, hind right, front right; a trot goes on
// diagonals; a gallop has one flight with the back stretched and one with it bent.
import { clamp, ease, mix, unit, add, sub, mul, cross, dot } from './vendor/sculpt.mjs';
const { sin, cos, asin, acos, atan2, hypot, abs, max, min, PI } = Math, tau = PI * 2;

const qx = (a) => [sin(a / 2), 0, 0, cos(a / 2)], qy = (a) => [0, sin(a / 2), 0, cos(a / 2)], qz = (a) => [0, 0, sin(a / 2), cos(a / 2)];
const times = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const back = ([x, y, z, w]) => [-x, -y, -z, w];
const apply = (q, v) => { const u = q.slice(0, 3), t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const spin = ([y, z], a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
/** A bump that repeats with the clip: 1 at `at`, 0 further than `wide` from it. */
const bump = (f, at, wide) => { const d = abs(((f - at + 1.5) % 1) - .5) / wide; return d < 1 ? (1 + cos(d * PI)) / 2 : 0; };
/** There, stays, and back again, softly. */
const hold = (f, from, to, soft = .04) => ease(from, from + soft, f) * (1 - ease(to - soft, to, f));

/**
 * A pose: `y`, `z` of the pelvis; `pitch` lifts the front; `loin` and `chest` bend the back on top of it; `roll`, `sway` (yaw of the pelvis, the
 * chest goes against it); `neck`, `nose` pitch against the horizon; `look` left; `tilt` of the head; `tail`: for each piece how high it points against the horizon, and which way (0 back, positive to the right);
 * `ears` [left, right] turned out; `lids` 0 to 1; `blades`: how far each shoulder blade is up and ahead; `paws`: `z` (ahead is less), `x`, `y`, `a` heel up, `t` toes.
 */
function solver({ bones, legs }) {
  const B = bones.map((b) => b[2]), tails = [4, 5, 6, 7, 8, 9].map((b, i) => (i < 5 ? sub(B[b + 1], B[b]) : sub(B[b], B[b - 1]))).map((d) => atan2(d[1], d[2]));
  return (p) => {
    const turn = bones.map(() => [0, 0, 0, 1]), move = new Map(), sway = p.sway ?? 0, at0 = add(B[0], [p.x ?? 0, p.y ?? 0, p.z ?? 0]);
    const loin = p.loin ?? 0, chest = p.chest ?? 0, pitch = p.pitch ?? 0;
    turn[0] = times(qy(sway), times(qz(p.roll ?? 0), qx(pitch)));
    turn[10] = times(qy(-sway * .9 + (p.bend ?? 0)), qx(loin)); turn[1] = times(qy(-sway * .9 + (p.bend ?? 0)), times(qz(-(p.roll ?? 0) * 1.6), qx(chest)));
    const world = [turn[0]], place = [at0]; for (const j of [10, 1]) { const up = bones[j][1]; world[j] = times(world[up], turn[j]); place[j] = add(place[up], apply(world[up], sub(B[j], B[up]))); }
    const all = pitch + loin + chest, neck = p.neck ?? 0, nose = p.nose ?? 0, look = p.look ?? 0;
    turn[2] = times(qy(look * .4 + sway * .8), qx(neck - all)); turn[3] = times(qy(look * .6), times(qz(p.tilt ?? 0), qx(nose - neck)));
    // the tail is held against the horizon, not against the croup that rolls under it
    let held = world[0]; for (let i = 0; i < 6; i++) { const [up, side] = p.tail?.[i] ?? [0, 0], goal = times(qy(side), qx(tails[i] - up)); turn[4 + i] = times(back(held), goal); held = goal; }
    const [el, er] = p.ears ?? [0, 0]; turn[11] = times(qy(el), qz(el * .35)); turn[12] = times(qy(-er), qz(-er * .35));
    move.set(0, at0); move.set(13, add(sub(B[13], B[3]), [0, 0, -.065 * (p.lids ?? 0)]));
    legs.forEach((l, i) => {
      const up = l.hind ? 0 : 1, w = p.paws?.[i] ?? {}, blade = l.hind ? [0, 0] : p.blades?.[i] ?? [0, 0], [hip, knee, hock, toe] = l.at, pitchUp = l.hind ? pitch : all;
      const off = add(sub(hip, B[up]), [0, blade[0], -blade[1]]); if (!l.hind) move.set(l.bone, off);
      const from = add(place[up], apply(world[up], off)), a = -(w.a ?? 0), heel = spin([hock[1] - toe[1], hock[2] - toe[2]], a);
      const goal = [toe[0] + (w.x ?? 0), toe[1] + (w.y ?? 0) + heel[0], toe[2] + (w.z ?? 0) + heel[1]], g = apply(back(world[up]), sub(goal, from));
      const wide = hypot(g[0], g[1]), out = atan2(g[0], -g[1]) - asin(clamp((hock[0] - hip[0]) / wide, -1, 1)), G = apply(qz(-out), g);
      const d1 = [knee[1] - hip[1], knee[2] - hip[2]], d2 = [hock[1] - knee[1], hock[2] - knee[2]], L1 = hypot(...d1), L2 = hypot(...d2), far = clamp(hypot(G[1], G[2]), abs(L1 - L2) + .03, (L1 + L2) * .995), dir = atan2(G[2], G[1]);
      const open = acos(clamp((L1 * L1 + far * far - L2 * L2) / (2 * L1 * far), -1, 1)), t1 = dir + (l.hind ? 1 : -1) * open, k = [cos(t1) * L1, sin(t1) * L1], f = [cos(dir) * far, sin(dir) * far], t2 = atan2(f[1] - k[1], f[0] - k[0]);
      const r1 = t1 - atan2(d1[1], d1[0]), r2 = t2 - atan2(d2[1], d2[0]);
      turn[l.bone] = times(qz(out), qx(r1)); turn[l.bone + 1] = qx(r2 - r1); turn[l.bone + 2] = qx(a - pitchUp - r2);
      if (l.hind) turn[l.bone + 3] = qx(-(w.t ?? 0) - a);
    });
    return { turn, move };
  };
}

/** Where a paw is. `c`: when it comes down; `duty`: how long it stands; `T`: metres it goes back under the body meanwhile. */
function step(f, c, { duty, T, lift, mid = 0, fold = 1, hind, line = 0, s: side = 1 }) {
  const inward = side * line;
  const q = (((f - c) % 1) + 1) % 1;
  if (q < duty) { const s = q / duty; return { x: inward, z: mid + T * (s - .5), y: 0, a: .60 * ease(.62, 1, s) + (hind ? -.10 : .0) * (1 - ease(0, .3, s)), t: 0, s, down: true }; }
  const s = (q - duty) / (1 - duty), v = T / duty * (1 - duty) * .55, s2 = s * s, s3 = s2 * s;
  // it leaves and meets the ground as fast as the ground goes by
  const z = (2 * s3 - 3 * s2 + 1) * .5 * T + (s3 - 2 * s2 + s) * v + (-2 * s3 + 3 * s2) * -.5 * T + (s3 - s2) * v;
  const bent = fold * (hind ? .75 : 1.35) * sin(PI * clamp(s * 1.25) ** .8);
  // a paw that swings goes round the one that stands
  return { x: inward - side * (.016 + line * .35) * sin(PI * s), z: mid + z, y: lift * sin(PI * s ** .85) ** 1.2, a: mix(.60, hind ? -.10 : 0, ease(0, .75, s)) + bent, t: (hind ? .5 : 0) * bent, s, down: false };
}
const blade = (q, much = 1) => (q.down ? [.034 * much * sin(PI * q.s), .050 * (.5 - q.s) * 2] : [-.016 * much * sin(PI * q.s), .050 * -cos(PI * q.s)]);
/** Each piece follows the one before it a little later, as a rope does. */
const waving = (t, { up = [0, 0, 0, 0, 0, 0], side = 0, lift = 0, lag = .55, turns = 1 }) => up.map((u, i) => [u + lift * sin(t * turns - i * lag) * (.5 + i * .12), side * sin(t * turns - i * lag) * (.4 + i * .16)]);

export function clips(rig) {
  const solve = solver(rig), turned = (v) => v, sideOf = (i) => (i % 2 ? -1 : 1);
  // a mouse's tail trails, whatever a cat would do with its own
  const tail = (t, o) => waving(t, rig.mouse ? { ...o, up: [-.30, -.12, -.04, 0, 0, 0], lift: 0 } : o);
  const clip = (name, seconds, n, pose) => {
    const all = Array.from({ length: n + 1 }, (_, i) => solve(pose(i / n * tau, i / n))), turns = new Map(), moves = new Map();
    for (const j of all[0].move.keys()) moves.set(j, all.map((a) => turned(a.move.get(j))));
    rig.bones.forEach((_, b) => { let was = null; turns.set(b, all.map((a) => { let [x, y, z, w] = a.turn[b], r = [x, y, z, w]; if (was && r.reduce((s, v, i) => s + v * was[i], 0) < 0) r = r.map((v) => -v); return was = r; })); });
    return { name, seconds, turns, moves };
  };
  const walk = (f) => [.25, .75, 0, .5].map((c, i) => step(f, c, { duty: .64, T: .50, lift: i < 2 ? .075 : .050, mid: i < 2 ? .02 : -.085, hind: i > 1, line: i < 2 ? .068 : .060, s: sideOf(i), fold: 1.1 }));
  const trot = (f) => [.5, 0, .02, .52].map((c, i) => step(f, c, { duty: .38, T: .56, lift: i < 2 ? .090 : .070, mid: i < 2 ? -.03 : -.05, hind: i > 1, line: .070, s: sideOf(i) }));
  const gallop = (f) => [.60, .49, .06, 0].map((c, i) => step(f, c, { duty: .22, T: .60, lift: i < 2 ? .15 : .13, mid: i < 2 ? -.05 : -.10, hind: i > 1, fold: 1.1, line: i < 2 ? .050 : .025, s: sideOf(i) }));
  // up a wall: opposite paws reach together, wide apart, and the claws hold for most of the round
  const scale = (f) => [.5, 0, .04, .54].map((c, i) => step(f, c, { duty: .62, T: .46, lift: i < 2 ? .10 : .07, mid: i < 2 ? -.10 : -.02, hind: i > 1, line: i < 2 ? -.050 : -.060, s: sideOf(i), fold: .7 }));
  // it sits on its hocks, the front paws close together, the tail laid round the haunch
  const round = [[-.85, .55], [-.10, 1.45], [-.02, 1.95], [0, 2.35], [0, 2.75], [.06, 3.05]];
  const sitting = { y: -.292, z: -.03, pitch: .66, loin: .10, chest: -.06, neck: .12, blades: [[-.05, 0], [-.05, 0]], tail: rig.mouse ? tail(0, {}) : round, paws: [{ z: .085, x: .055 }, { z: .085, x: -.055 }, { z: -.215, x: -.045, a: -.80 }, { z: -.215, x: .045, a: -.80 }] };
  // up, with a hook at the end: how a cat greets one it likes
  const greet = [.55, 1.05, 1.35, 1.45, 1.25, .70], low = [.10, -.02, .06, .32, .66, .95];
  return [
    // breath, a glance to each side, weight from hip to hip, an ear that turns by itself, a slow blink
    clip('Stand', 8, 64, (t, f) => { const l = hold(f, .12, .34, .03), r = hold(f, .55, .80, .03), breath = sin(t * 3); return { x: .014 * (l - r), y: -.030 + .003 * breath, roll: .040 * (l - r), bend: .05 * (l - r), chest: .008 * breath, look: .55 * l - .46 * r, tilt: .06 * l - .10 * r, neck: -.16 + .02 * breath + .10 * r, nose: .02 - .08 * l, ears: [.5 * bump(f, .47, .02) + .35 * r, .5 * bump(f, .90, .02) + .35 * l], lids: max(bump(f, .10, .012), bump(f, .53, .025), bump(f, .86, .012)), blades: [[.020 * l, 0], [.020 * r, 0]], tail: tail(t, { up: greet.map((u, i) => u + .12 * sin(t - i * .5)), side: .20, turns: 2, lag: .7 }), paws: [{ z: .015, x: .045 }, { z: -.045, x: -.045 }, { z: .035, x: .030 }, { z: -.040, x: -.030 }] }; }),
    // One paw before the other on a single line, the hind one into the print of the front one. The body glides, the blades rise by turns
    // above the back, the spine swings, and the head stays level in front.
    clip('Walk', 1, 40, (t, f) => { const paws = walk(f); return { x: .012 * cos(t), y: -.062 + .005 * cos(t * 2 - .6), roll: .070 * cos(t - .7), sway: .105 * sin(t - .4), bend: .05 * sin(t - 1.3), loin: .015 * sin(t * 2), chest: -.05, neck: -.42 + .022 * sin(t * 2), nose: -.02 + .01 * sin(t * 2 + 1), ears: [.05, .05], tail: tail(t, { up: greet.map((u, i) => u * .92 - .06 * i / 5), side: .20, lift: .04 }), blades: paws.slice(0, 2).map((q) => blade(q, 1.35)), paws }; }),
    // low and even: a cat hardly bounces
    clip('Trot', 1, 40, (t, f) => { const paws = trot(f); return { y: -.088 + .011 * cos(t * 2 - tau * .42 * 2), roll: .040 * cos(t), sway: .070 * sin(t), bend: .03 * sin(t - 1), loin: .035 * sin(t * 2), chest: -.04 - .025 * sin(t * 2 + .4), neck: -.50 - .015 * sin(t * 2), nose: -.02 + .012 * sin(t * 2), ears: [.10, .10], tail: tail(t, { up: low, side: .15, lift: .05 }), blades: paws.slice(0, 2).map((q) => blade(q, 1.15)), paws }; }),
    // the back bends like a bow and opens again: that is where the speed comes from
    clip('Run', 1, 44, (t, f) => { const paws = gallop(f), bent = cos(t - tau * .86); return { y: -.090 + .040 * cos(t * 2 - tau * .70), z: -.03 * bent, pitch: .27 * bent - .02 + .07 * sin(t - .4), loin: -.31 * bent, chest: -.26 * bent - .02, neck: -.52 + .10 * bent, nose: -.03 + .025 * sin(t), ears: [.55, .55], tail: tail(t, { up: [-.10, -.02, .08, .16, .22, .28], lift: -.20, side: .06, lag: .6 }), blades: paws.slice(0, 2).map((q) => blade(q)).map(([a, b]) => [a, b * 1.4]), paws }; }),
    // the face is the ground here: belly close to it, the back works from side to side, the tail hangs
    clip('Climb', 1, 40, (t, f) => { const paws = scale(f); return { y: -.150 + .012 * cos(t * 2), z: .02 * sin(t * 2), roll: .05 * cos(t), sway: .16 * sin(t), bend: .10 * sin(t - .6), loin: .04 * sin(t * 2), chest: .05, neck: .10 + .03 * sin(t * 2), nose: .12, ears: [.30, .30], tail: tail(t, { up: [-.10, -.05, 0, .04, .08, .12], side: .22, lift: .05 }), blades: paws.slice(0, 2).map((q) => blade(q, 1.6)), paws }; }),
    // the hind legs throw it up, everything is drawn in, then the front paws reach for the ground
    clip('Jump', .92, 28, (t, f) => { const push = 1 - ease(.04, .26, f), reach = ease(.50, .88, f), tuck = 1 - max(push, reach); return { y: -.01, pitch: .42 * push + .10 * tuck - .30 * reach, loin: -.22 * tuck + .10 * push + .05 * reach, chest: -.18 * tuck + .08 * push, neck: .10 * push - .15 * reach, nose: -.18 * reach, ears: [.2, .2], tail: tail(f * 4, { up: [0, 1, 2, 3, 4, 5].map((i) => mix(-.35 - i * .02, .75 + i * .06, reach)), lift: .10 }), paws: [0, 1, 2, 3].map((i) => (i < 2 ? { z: -.10 * push + .04 * tuck - .15 * reach + i * .025, y: .23 * push + .20 * tuck + .02 * reach, a: 1.5 * max(push * .8, tuck) } : { z: .25 * push - .16 * tuck - .16 * reach + (i - 2) * .03, y: .0 * push + .19 * tuck + .15 * reach, a: .85 * push + .5 * tuck + .2 * reach, t: .7 * push + .3 * tuck })) }; }),
    clip('Land', .42, 20, (t, f) => { const dip = sin(PI * f ** .55), rear = 1 - ease(0, .42, f); return { y: -.03 - .105 * dip + .05 * rear, pitch: -.20 * rear + .05 * dip, loin: -.16 * dip * (1 - rear), chest: -.10 * dip, neck: -.18 * dip, nose: -.05 * rear, ears: [.2 * dip, .2 * dip], tail: tail(f * 3, { up: [0, 1, 2, 3, 4, 5].map((i) => .15 + .65 * rear + i * .10), lift: .08 }), blades: [[.05 * dip, 0], [.05 * dip, 0]], paws: [{ z: -.08 * (1 - f) }, { z: -.05 * (1 - f) }, { z: -.13 * (1 - f), y: .09 * rear }, { z: -.10 * (1 - f), y: .09 * rear }] }; }),
    // legs braced, one hind paw that keeps losing its hold, the tail for balance
    clip('Slide', 1.2, 28, (t) => ({ y: -.115 + .008 * sin(t * 2), pitch: .07, loin: -.05, x: .012 * sin(t), roll: .06 * sin(t), sway: .05 * sin(t + .6), neck: .05, nose: 0, ears: [.4, .4], tail: tail(t, { up: [.25, .45, .60, .70, .75, .75], side: .42, turns: 1 }), paws: [{ z: -.13 + .012 * sin(t * 2), x: -.035 }, { z: -.10 - .012 * sin(t * 2), x: .035 }, { z: -.02 + .03 * sin(t * 3), x: -.045 }, { z: .035 + .02 * sin(t * 2), x: .045 }] })),
    clip('Sit', 8, 64, (t, f) => { const l = hold(f, .10, .36, .05), r = hold(f, .56, .78, .05), breath = sin(t * 3); return { ...sitting, y: sitting.y + .002 * breath, chest: sitting.chest + .010 * breath, look: .60 * l - .5 * r, tilt: .14 * hold(f, .60, .76), nose: .05 - .06 * l, ears: [.5 * bump(f, .44, .018) + .3 * r, .5 * bump(f, .88, .018) + .3 * l], lids: max(bump(f, .08, .012), bump(f, .50, .05), bump(f, .82, .012)), tail: sitting.tail.map(([a, b], i) => [a + (i > 3 ? (i - 3) * .28 * max(0, sin(t * 4)) ** 3 : 0), b + (i > 3 ? .16 * sin(t * 2) : 0)]) }; }),
    clip('Sniff', 2, 40, (t) => ({ y: -.055, pitch: -.10, loin: -.02, chest: -.12, neck: -1.15 + .04 * sin(t * 2), nose: -.55 + .05 * sin(t * 6), look: .22 * sin(t), ears: [.05 * sin(t * 3), -.05 * sin(t * 3)], tail: tail(t, { up: low.map((u) => u + .15), side: .26 }), paws: [{ z: -.06, a: .2 }, { z: .03 }, { z: -.02 }, { z: .02 }] })),
    // licks a paw four times, then draws it over its ear twice
    clip('Groom', 4, 80, (t, f) => { const lick = hold(f, .02, .50, .06), wipe = hold(f, .50, .98, .06), l = sin(f * tau * 8), w = sin(f * tau * 4); return { ...sitting, look: -.18 * lick - .10 * wipe, tilt: .16 * lick - .24 * wipe, neck: .10 - .30 * lick - .20 * wipe, nose: -.42 * lick + .10 * lick * l - .34 * wipe + .08 * wipe * w, lids: max(lick, wipe) * .95, ears: [0, .55 * wipe * (.5 + .5 * w)], blades: [[-.08, 0], [-.02, .05]], paws: [sitting.paws[0], { z: .10 - .09 * lick - .07 * wipe, x: -.055 * lick - .02 * wipe, y: .30 * lick + (.36 + .06 * w) * wipe, a: .5 * lick + .3 * wipe }, ...sitting.paws.slice(2)] }; }),
    // front down and out, rump up, toes spread, a long shake of the back
    clip('Stretch', 3, 60, (t, f) => { const s = hold(f, .02, .98, .28), k = s * sin(f * tau * 6) * .012; return { y: -.01 + .01 * s, z: .05 * s, pitch: -.40 * s + k, loin: .10 * s, chest: .06 * s, neck: .10 * s, nose: .16 * s, lids: s, ears: [.4 * s, .4 * s], tail: tail(t, { up: greet.map((c) => c + .18 * s), side: .05 }), blades: [[.05 * s, .06 * s], [.05 * s, .06 * s]], paws: [{ z: -.30 * s }, { z: -.27 * s }, { z: .02 }, { z: -.01 }] }; }),
    // nose down, both front paws scrape the snow back one after the other
    clip('Dig', .42, 20, (t, f) => { const on = sin(PI * f), paw = (o) => { const q = clamp((f - o) / .62), up = sin(PI * clamp(q * 2)), back = ease(.35, 1, q); return { z: -.20 * up + .22 * back * on, y: .15 * up, a: .7 * up + .9 * back * on }; }; return { y: -.055 - .05 * on, pitch: -.14 * on, chest: -.06 * on, neck: -.55 * on, nose: -.30 * on, roll: .05 * sin(t), ears: [.15, .15], tail: tail(t, { up: low.map((u) => u + .3), side: .24 }), blades: [[.03 * on, 0], [.03 * on, 0]], paws: [paw(0), paw(.30), { z: .02 }, { z: -.04 }] }; }),
    // low, with a hunter's wriggle, before it leaps after something
    clip('Crouch', 1, 24, (t) => ({ y: -.215, x: .014 * sin(t * 2), pitch: -.10, loin: .03, chest: .05, roll: .05 * sin(t * 2), sway: .06 * sin(t * 2), neck: -.72, nose: .02, ears: [-.12, -.12], tail: tail(t, { up: [-.62, -.28, -.04, 0, .04, .12], side: .34, turns: 1 }), blades: [[.075, .01], [.075, -.01]], paws: [{ z: -.10 }, { z: -.03 }, { z: -.06 + .012 * sin(t * 2) }, { z: -.02 - .012 * sin(t * 2) }] })),
    // paws folded under the chest, everything round, eyes that keep falling shut
    clip('Loaf', 9, 72, (t, f) => { const breath = sin(t * 3), l = hold(f, .30, .46, .03), nap = max(hold(f, .02, .24, .06) * .8, hold(f, .58, .94, .08)); return { y: -.352 + .004 * breath, pitch: -.02, loin: .03, chest: .02 + .012 * breath, neck: -.14 - .16 * nap, nose: -.03 - .14 * nap, look: .50 * l, tilt: .05 * nap, ears: [.4 * bump(f, .40, .015) + .10 * nap, .4 * bump(f, .80, .015) + .10 * nap], lids: max(nap, bump(f, .52, .012)), blades: [[.03, 0], [.03, 0]], tail: rig.mouse ? tail(t, {}) : round.map(([a, b], i) => [i ? a * .4 : -.60, b + (i > 4 ? .22 * max(0, sin(t * 3)) : 0)]), paws: [{ z: .10, x: .03, y: .012, a: 1.35 }, { z: .10, x: -.03, y: .012, a: 1.35 }, { z: -.17, x: -.035, a: -.95 }, { z: -.17, x: .035, a: -.95 }] }; }),
  ];
}
