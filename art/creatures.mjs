// The cats, the dog and the mouse: one soft body from many ellipsoids, a skeleton, clips with feet that stand still, and
// a coat baked into pictures, with thousands of small blades of fur on top. `node art/creatures.mjs [NAME ...]`
import path from 'node:path';
import { noise, billows, clamp, ease, mix, blend, hex, unit, cross, dot, add, sub, mul, dice } from './vendor/sculpt.mjs';
import { figure, motions, png } from './glb.mjs';
import { clips } from './gaits.mjs';
const { sin, cos, abs, min, max, floor, hypot, sqrt, PI, atan2, acos, exp, round } = Math, tau = PI * 2;

// Metres of the model: +y up, the nose to -z. The game has it the same way.
// The chest hangs on the loin and the loin on the pelvis, for a running cat bends its whole back.
const TAIL = [[0, .62, .56], [0, .66, .68], [0, .73, .79], [0, .83, .87], [0, .95, .91], [0, 1.07, .91], [0, 1.18, .87]], FIRST = 14;
const isTail = (b) => b >= 4 && b < 10, isLeg = (b) => b >= FIRST, isTorso = (b) => b === 0 || b === 1 || b === 10;
/** Shoulder, elbow, wrist, toes in front; hip, knee, hock, toes behind. `high` makes them shorter, for the mouse. */
const legsOf = (high) => [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, hind], i) => {
  const line = hind ? [[.125, .53, .36], [.140, .345, .255], [.130, .175, .445], [.130, .030, .385]] : [[.110, .52, -.27], [.122, .345, -.225], [.112, .095, -.290], [.112, .028, -.325]];
  return { s, hind, at: line.map(([x, y, z]) => [x * s, y * high, z]), bone: FIRST + (i < 2 ? i * 3 : 6 + (i - 2) * 4) };
});
function rigOf(k) {
  const tail = k.mouse ? TAIL.map((_, i) => [0, .37 - i * .045, .50 + i * .15]) : TAIL, y = (v) => (k.mouse ? v * .74 : v), legs = legsOf(k.mouse ? .72 : 1);
  const bones = [['body', -1, [0, y(.56), .32]], ['chest', 10, [0, y(.59), -.12]], ['neck', 1, k.mouse ? [0, y(.68), -.34] : [0, .665, -.275]], ['head', 2, k.mouse ? [0, .60, -.42] : [0, .84, -.45]], ...tail.slice(0, 6).map((p, i) => [`tail${i + 1}`, i ? 3 + i : 0, p]),
    ['loin', 0, [0, y(.58), .10]], ['earL', 3, [-k.ear.at[0], k.ear.at[1] - .03, k.ear.at[2]]], ['earR', 3, [k.ear.at[0], k.ear.at[1] - .03, k.ear.at[2]]], ['lids', 3, [0, y(.89), -.50]]];
  for (const l of legs) { const n = `${l.hind ? 'hind' : 'front'}${l.s < 0 ? 'L' : 'R'}`; for (let j = 0; j < (l.hind ? 4 : 3); j++) bones.push([`${n}${j + 1}`, j ? l.bone + j - 1 : l.hind ? 0 : 1, l.at[j]]); }
  return { bones, legs, tail, mouse: k.mouse };
}

const CAT = {
  // a deep narrow chest, a belly that is drawn up behind it, a rounded croup; the withers stand up between the blades
  body: [[0, .562, -.13, .142, .178, .27, -.04, 1], [0, .600, .13, .130, .138, .31, .03, 0], [0, .588, .35, .146, .158, .20, -.10, 0], [0, .585, -.27, .132, .180, .17, -.22, 1], [0, .50, -.32, .100, .125, .12, 0, 1], [0, .690, -.20, .062, .062, .16, .06, 1], [0, .665, .30, .080, .080, .17, -.12, 0],
    // the fold of skin from the flank to the knee
    [-.092, .475, .225, .034, .105, .085, .35, 0], [.092, .475, .225, .034, .105, .085, .35, 0],
    [0, .690, -.335, .108, .135, .130, -.55, 2], [0, .765, -.415, .112, .125, .110, -.3, 2],
    // skull, cheeks, bridge of the nose, brows, muzzle, chin, the two pads that carry the whiskers, eyeballs
    [0, .884, -.492, .184, .158, .160, 0, 3], [-.098, .830, -.535, .098, .086, .100, 0, 3], [.098, .830, -.535, .098, .086, .100, 0, 3], [0, .815, -.580, .130, .085, .108, 0, 3], [0, .858, -.640, .034, .046, .062, .42, 3], [-.070, .938, -.585, .052, .026, .055, .15, 3], [.070, .938, -.585, .052, .026, .055, .15, 3],
    [0, .806, -.655, .074, .046, .064, 0, 3], [0, .764, -.640, .046, .028, .056, 0, 3], [-.036, .798, -.692, .043, .035, .036, 0, 3], [.036, .798, -.692, .043, .035, .036, 0, 3], [0, .817, -.709, .027, .016, .021, .25, 3], [-.092, .893, -.597, .043, .041, .043, 0, 3], [.092, .893, -.597, .043, .041, .043, 0, 3]],
  leg: [.056, .100, .038, .043, .034], tail: [.043, .040, .038, .026], toes: 4, crisp: true, ear: { at: [.116, .990, -.455], high: .190, wide: .098, lean: .30, back: .14, cup: .95, turn: .55 },
};
const KITTEN = { ...CAT, grow: 1.24, ear: { ...CAT.ear, high: .212, wide: .106 } };
const DOG = { ...CAT, toes: 3, crisp: false, grow: 1.02, body: [[0, .575, -.13, .175, .180, .30, -.05, 1], [0, .580, .14, .160, .165, .33, .02, 0], [0, .565, .36, .175, .185, .22, .02, 0], [0, .60, -.30, .150, .185, .19, -.25, 1], [0, .50, -.34, .115, .13, .13, 0, 1], [0, .72, -.38, .128, .17, .14, -.3, 2], [0, .875, -.49, .196, .172, .180, 0, 3], [0, .82, -.62, .105, .085, .13, .1, 3], [0, .81, -.74, .078, .062, .12, .1, 3], [0, .775, -.70, .066, .040, .13, .1, 3], [0, .835, -.86, .040, .032, .034, 0, 3]], leg: [.070, .11, .050, .054, .042], tail: [.046, .042, .036, .026], ear: { at: [.150, .985, -.47], high: -.21, wide: .085, lean: -.10, back: .02, cup: .25 } };
const MOUSE = { ...CAT, toes: 3, crisp: false, grow: 1.0, body: [[0, .42, -.16, .20, .20, .28, -.05, 1], [0, .42, .14, .25, .25, .34, .02, 0], [0, .43, .34, .24, .23, .24, .02, 0], [0, .52, -.32, .17, .19, .19, -.1, 2], [0, .66, -.48, .17, .155, .20, -.1, 3], [0, .62, -.64, .10, .085, .15, -.05, 3], [0, .61, -.76, .052, .045, .07, 0, 3]], leg: [.075, .10, .044, .044, .034], tail: [.028, .022, .017, .011], ear: { at: [.135, .80, -.42], high: .22, wide: .145, lean: .40, back: .06, cup: .4 } };

const FACES = png(path.join(import.meta.dirname, 'faces.png'));
const EYES = { lila: [269, 291, 85, 390], tiger: [777, 301, 77, 396], mango: [1280, 297, 78, 386], lilly: [265, 803, 76, 899], snowdrop: [770, 792, 87, 889], scrappy: [1281, 808, 76, 898] };
const ALL = {
  lila: { chin: true, tail: [.056, .062, .062, .046], tailfur: .060, eyes: [0x9aa055, 0x5a6a2c], lug: [[72, 18], [58, 190], [178, 98]], pads: 0x9a6a66, ...CAT, ear: { ...CAT.ear, at: [.132, .980, -.452], high: .184 }, fine: 0.0180, blades: 7600, small: 1, coat: 0x15151b, under: 0xf4efe8, tuxedo: true, hat: true, ears: [0x1c1a20, 0x9a6f72] },
  tiger: { eyes: [0x6d8782, 0x34504e], lug: [[572, 20], [568, 195], [700, 108]], ...KITTEN, fine: 0.0190, blades: 5600, small: 1, coat: 0x75624e, dark: 0x1c1613, under: 0xe4d9c8, ears: [0x5d4733, 0xb98d7c] },
  mango: { eyes: [0xa59c60, 0x6c7043], lug: [[1068, 18], [1060, 195], [1198, 100]], pads: 0xc98a78, ...KITTEN, coat: 0xd08442, dark: 0x9c4b1d, under: 0xf3d9b4, ears: [0xc27a3c, 0xdda592] },
  lilly: { eyes: [0x9db06d, 0x5c7a47], lug: [[55, 533], [52, 705], [180, 612]], ...KITTEN, coat: 0x8b8580, dark: 0x3e3b3b, under: 0xd8cfc4, ears: [0x67605b, 0xb7948a] },
  snowdrop: { eyes: [0x98b6d6, 0x567aa8], lug: [[570, 528], [560, 705], [688, 612]], pads: 0xe0a196, ...CAT, coat: 0xefebe4, under: 0xfffaf2, ears: [0xeae4dc, 0xe7b3a4] },
  scrappy: { eyes: [0xb8954f, 0x765a2c], lug: [[1080, 527], [1076, 705], [1205, 612]], ...KITTEN, coat: 0x6e5238, dark: 0x1d1613, under: 0xbfa27e, ears: [0x4a3626, 0xa67c6c] },
  dog: { ...DOG, coat: 0xa8713f, dark: 0x4a2c1a, under: 0xf0dcc0, saddle: true, plainface: true, ears: [0x5b3620, 0x8a5b46] },
  mouse: { ...MOUSE, coat: 0x8a7a6c, under: 0xd9cabb, plainface: true, mouse: true, ears: [0x8a7468, 0xe0a49a] },
};

/** How deep a place on the front of the muzzle lies in the mouth or in a nostril, 0 to 1. */
function crease(x, y) {
  const side = abs(x), line = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((side - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return hypot(side - ax - dx * t, y - ay - dy * t); };
  const mouth = min(line(0, .800, 0, .781), line(0, .781, .018, .7745), line(.018, .7745, .044, .782)), nostril = hypot((side - .0125) * .8, y - .8125 - (side - .0125) * .5);
  return max(exp(-((mouth / .0036) ** 2)) * .8, exp(-((nostril / .0042) ** 2)));
}

/** Splits the triangles whose sides lie in a place that needs more detail. Both neighbours split a side alike, so nothing gapes. */
function refine(pos, tris, wanted) {
  const near = pos.map(wanted), halves = new Map(), out = [];
  const half = (a, b) => { if (!near[a] || !near[b]) return -1; const key = min(a, b) * 1e6 + max(a, b); if (!halves.has(key)) { halves.set(key, pos.length); pos.push(mul(add(pos[a], pos[b]), .5)); } return halves.get(key); };
  for (const t of tris) {
    const h = [half(t[0], t[1]), half(t[1], t[2]), half(t[2], t[0])], n = h.filter((v) => v >= 0).length;
    if (n === 3) out.push([t[0], h[0], h[2]], [h[0], t[1], h[1]], [h[2], h[1], t[2]], h);
    else if (n === 1) { const i = h.findIndex((v) => v >= 0), a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3]; out.push([a, h[i], c], [h[i], b, c]); }
    else out.push(t);
  }
  return out;
}

/** The way fur lies: from the nose back, down the legs, along the tail. */
function flow(p, bone) {
  if (bone === 3) return unit([p[0] * 1.6, (p[1] - 0.80) * 1.4, p[2] + 0.78]);
  if (isTail(bone)) return unit(sub(TAIL[bone - 3], TAIL[bone - 4]));
  if (isLeg(bone)) return unit([p[0] * 0.2, -1, 0.18]);
  return unit([p[0] * 0.3, bone === 2 || bone === 1 ? -0.75 : -0.30, 1]);
}

function sculpt(k) {
  const parts = k.body.map(([x, y, z, a, b, c, slope, bone]) => ({ x, y, z, a, b, c, slope, bone }));
  const pill = (p, q, r, s, bone) => parts.push({ p, q, r, s, bone });
  const [thigh, haunch, shin, foot, toe] = k.leg, { legs, tail } = k.rig, low = k.mouse ? .72 : 1;
  for (const l of legs) {
    const [hip, knee, hock, paw] = l.at, b = l.bone;
    if (l.hind) {
      parts.push({ x: hip[0], y: hip[1] - .035, z: hip[2] - .03, a: haunch * .84, b: haunch * 1.45 * low, c: haunch * 1.30, slope: .35, bone: b });
      pill(hip, knee, thigh * 1.0, shin * (k.crisp ? 1.22 : 1.45), b); pill(knee, hock, shin * (k.crisp ? 1.24 : 1.40), shin * (k.crisp ? .62 : .72), b + 1); pill(hock, [paw[0], paw[1] + .012, paw[2] + .01], shin * (k.crisp ? .66 : .78), shin * .72, b + 2);
    } else {
      parts.push({ x: hip[0] * .86, y: hip[1] + .075 * low, z: hip[2] + .06, a: .062, b: .145 * low, c: .100, slope: -.3, bone: b });
      pill(hip, knee, thigh * .98, shin * 1.35, b); pill(knee, hock, shin * 1.22, shin * .86, b + 1); pill(hock, [paw[0], paw[1] + .010, paw[2] + .01], shin * .90, shin * .86, b + 2);
    }
    const last = b + (l.hind ? 3 : 2);
    parts.push({ x: paw[0], y: .037, z: paw[2] - .008, a: foot * 1.02, b: .038, c: foot * 1.35, slope: 0, bone: last });
    if (k.toes === 4) for (const t of [-1.5, -.5, .5, 1.5]) parts.push({ x: paw[0] + t * toe * .67, y: .027, z: paw[2] - .060 + (abs(t) - .5) * .022, a: toe * .355, b: .027, c: toe * .86, slope: 0, bone: last, toe: true });
    else for (const t of [-1, 0, 1]) parts.push({ x: paw[0] + t * toe * .74, y: .029, z: paw[2] - .055 + abs(t) * .014, a: toe * .56, b: .028, c: toe * .85, slope: 0, bone: last });
    if (k.toes === 4) {
      // the heel bone behind the hock with its sinew, the forearm's muscle in front
      if (l.hind) { pill([hock[0], hock[1] + .012, hock[2] + .012], [knee[0] * .96, knee[1] - .02, knee[2] + .085], shin * .42, shin * .50, b + 1); parts.push({ x: hip[0] * .92, y: hip[1] - .085, z: hip[2] - .055, a: .064, b: .125, c: .078, slope: .5, bone: b }); }
      else parts.push({ x: knee[0], y: knee[1] - .045, z: knee[2] + .004, a: shin * 1.22, b: .085, c: shin * 1.45, slope: 0, bone: b + 1 });
    }
  }
  for (let i = 0; i < 6; i++) { const thick = (q) => { const f = q / 6 * 3; return mix(k.tail[floor(min(f, 2.99))], k.tail[floor(min(f, 2.99)) + 1], f - floor(min(f, 2.99))); }; pill(tail[i], tail[i + 1], thick(i), thick(i + 1), 4 + i); }
  const away = (s, x, y, z) => {
    if (s.p) { const d = sub(s.q, s.p), t = clamp(((x - s.p[0]) * d[0] + (y - s.p[1]) * d[1] + (z - s.p[2]) * d[2]) / dot(d, d)); return hypot(x - s.p[0] - d[0] * t, y - s.p[1] - d[1] * t, z - s.p[2] - d[2] * t) - mix(s.r, s.s, t); }
    const c = z - s.z; return (hypot((x - s.x) / s.a, (y - s.y - c * s.slope) / s.b, c / s.c) - 1) * min(s.a, s.b, s.c);
  };
  const field = (x, y, z) => { let f = 1; for (const s of parts) { const d = away(s, x, y, z), w = s.toe ? 0.0045 : isLeg(s.bone) && s.y < 0.05 ? 0.018 : s.bone === 3 ? (k.crisp ? 0.030 : 0.045) : isTail(s.bone) ? 0.012 : 0.075, b = max(w - abs(d - f), 0) / w; f = min(f, d) - b * b * w * 0.25; } return k.crisp && z < -.62 && y > .74 && y < .85 && abs(x) < .09 ? f + crease(x, y) * .0075 : f; };
  // surface nets, as the classic game had them, on a finer grid
  const H = k.fine ?? 0.030, O = [-0.36, -0.03, -0.98], grid = (from, to, tight) => { const a = [from]; while (a.at(-1) < to) a.push(a.at(-1) + H * (k.crisp && k.fine && tight(a.at(-1)) ? 0.70 : 1)); return a; },
    // the head and the paws get closer lines than the body
    X = grid(O[0], .37, (v) => abs(v) < .17), Y = grid(O[1], 1.39, (v) => v < .07 || v > .74 && v < .97), Z = grid(O[2], 1.17, (v) => v > -.76 && v < -.52), nx = X.length, ny = Y.length, nz = Z.length, at = (x, y, z) => (z * ny + y) * nx + x;
  const f = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], quads = [];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) f[at(x, y, z)] = field(X[x], Y[y], Z[z]);
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = C.map((c) => f[at(x + c[0], y + c[1], z + c[2])]); if (v.every((d) => d >= 0) || v.every((d) => d < 0)) continue;
    let n = 0, s = [0, 0, 0]; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); s = add(s, [0, 1, 2].map((q) => mix(C[a][q], C[b][q], t))); n++; }
    cell[at(x, y, z)] = pos.length; pos.push([[X, x], [Y, y], [Z, z]].map(([A, i], q) => mix(A[i], A[i + 1], s[q] / n)));
  }
  const q = (a, b, c, d, turn) => { if (min(a, b, c, d) >= 0) quads.push(turn ? [a, d, c, b] : [a, b, c, d]); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = f[at(x, y, z)] < 0, a = cell[at(x, y, z)], g = (X, Y, Z) => cell[at(X, Y, Z)];
    if (i !== f[at(x + 1, y, z)] < 0) q(a, g(x, y - 1, z), g(x, y - 1, z - 1), g(x, y, z - 1), !i);
    if (i !== f[at(x, y + 1, z)] < 0) q(a, g(x, y, z - 1), g(x - 1, y, z - 1), g(x - 1, y, z), !i);
    if (i !== f[at(x, y, z + 1)] < 0) q(a, g(x - 1, y, z), g(x - 1, y - 1, z), g(x, y - 1, z), !i);
  }
  const e = 0.006, slope = ([x, y, z]) => unit([field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)]);
  let tris = [];
  for (const [a, b, c, d] of quads) tris.push([a, b, c], [a, c, d]);
  if (k.crisp) {
    const toes = parts.filter((s) => s.toe), onToe = (p, far) => p[1] < .062 && toes.some((s) => abs(p[0] - s.x) < .020 && abs(p[2] - s.z) < far);
    tris = refine(pos, tris, (p) => p[2] < -.575 && p[1] > .74 && p[1] < .96 || onToe(p, .045));
    tris = refine(pos, tris, (p) => p[2] < -.655 && p[1] > .755 && p[1] < .840 && abs(p[0]) < .062 || onToe(p, .034));
  }
  // each corner exactly onto the surface, else one sees the grid
  for (const p of pos) for (let r = 0; r < 2; r++) { const n = slope(p), d = field(...p); for (let c = 0; c < 3; c++) p[c] -= n[c] * d; }
  const nor = pos.map(slope), bind = (p) => {
    const near = new Map(); for (const s of parts) near.set(s.bone, min(near.get(s.bone) ?? 9, away(s, ...p)));
    const l = [...near].sort((a, b) => a[1] - b[1]).slice(0, 4), w = l.map(([, d]) => exp((l[0][1] - d) * 34)), t = w.reduce((a, b) => a + b);
    const all = new Map(l.map(([b], i) => [b, w[i] / t])), torso = [0, 1, 10].reduce((s, b) => s + (all.get(b) ?? 0), 0);
    if (torso > 0) { for (const b of [0, 1, 10]) all.delete(b); const front = ease(.10, -.16, p[2]), rear = ease(.08, .32, p[2]); for (const [b, v] of [[1, front], [0, rear], [10, max(0, 1 - front - rear)]]) if (v > .001) all.set(b, v * torso); }
    const top = [...all].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, v]) => s + v, 0);
    return [top.map(([b]) => b), top.map(([, v]) => v / sum)];
  };
  return { pos, nor, tris, bind, field, away, parts };
}

/** What the coat is like at a place: colour, roughness, relief. */
function coatOf(name, k) {
  const main = hex(k.coat), dark = hex(k.dark ?? k.coat), under = hex(k.under), eye = EYES[name];
  return (p, n, bone) => {
    const [x, y, z] = p, side = abs(x), w = flow(p, bone), across = unit(cross(n, w)), along = unit(cross(across, n));
    // space is pressed together along the way the fur lies, so that every grain of the noise becomes a strand
    const lie = dot(p, w), q = [0, 1, 2].map((i) => p[i] - w[i] * lie * 0.91);
    // strands: long and thin along the way the fur lies, in three sizes
    const bend = billows(x * 9, y * 9, z * 9, 2) * 0.03, at = (k, o) => noise((q[0] + bend) * k + o, (q[1] + bend) * k, (q[2] - bend) * k), s1 = at(210, 0), s2 = at(400, 7), tuft = at(60, 3);
    const strand = s1 * 0.5 + s2 * 0.3 + tuft * 0.35, big = billows(x * 6 + 4, y * 6, z * 6, 3);
    let c = main;
    if (k.dark && !k.saddle) {
      const wave = billows(x * 5, y * 7, z * 7, 2) * 2.6, edge = (strand - 0.55) * 0.9;
      const leg = isLeg(bone), tail = isTail(bone);
      let s = leg ? sin(y * 78 + wave) : tail ? sin((y + z) * 44 + wave) : sin(mix(z, y, ease(-.35, -.80, n[2])) * 62 + wave * 1.3 + side * 9 - y * 7);
      // no two stripes are alike: each swells, thins out and breaks up
      const torn = billows(x * 13 + 2, y * 9, z * 15, 2);
      s = ease(0.10, 0.80, s + edge * 1.5 + (torn - 0.5) * 1.3) * (leg ? 0.8 * mix(0.45, 1, ease(-0.5, 0.4, n[0] * Math.sign(x))) : 1);
      if (!leg && !tail) s = max(s * ease(0.36, 0.50, y), ease(0.045, 0.015, side + edge * 0.02) * ease(0.6, 0.68, y) * ease(0.1, 0.5, n[1]));
      if (tail) s = max(s, ease(1.05, 1.12, y));
      // over the crown and round the cheeks the stripes run back from the face
      if (bone === 3) s = max(ease(0.15, 0.80, sin(atan2(side, y - 0.80) * 11 + wave * 0.8) + edge) * 0.85, ease(0.35, 0.9, sin(z * 58 + side * 14 + wave) + edge) * 0.7 * ease(0.90, 0.80, y));
      if (leg) s *= ease(0.05, 0.11, y);
      // the hairs between the stripes have dark tips of their own
      c = blend(c, dark, max(s * 0.92, ease(0.50, 0.80, noise(q[0] * 130 + 9, q[1] * 130, q[2] * 130)) * 0.42));
    }
    if (k.saddle) c = blend(c, dark, ease(0.60, 0.72, y + (big - 0.5) * 0.18) * ease(-0.42, -0.30, z) * (isTorso(bone) || bone === 4 ? 0.85 : 0));
    const jag = (strand - 0.5) * 0.06;
    if (k.tuxedo) {
      const sock = isLeg(bone) ? 1 - ease(0.10, 0.145, y + jag) : 0, wide = mix(.012, .135, ease(.40, .74, y)), bib = isTorso(bone) || bone === 2 || bone === 3 ? ease(wide + .022, wide - .022, side + jag) * ease(-.20, -.30, z) * (1 - ease(.80, .83, y)) * ease(.10, -.30, n[2]) : 0,
        groin = (isTorso(bone) || isLeg(bone) && y > .25) ? ease(.075, .045, side + jag) * ease(.05, .18, z) * ease(.54, .48, y) : 0;
      const chin = bone === 3 ? (1 - ease(0.785, 0.825, y + side * 0.30 + jag)) * ease(-0.46, -0.54, z) : 0;
      c = blend(c, under, max(sock, bib, groin, chin));
    } else {
      const belly = isTorso(bone) || bone === 2 ? (1 - ease(0.42, 0.50, y + jag)) * (1 - ease(0.10, 0.17, side)) : 0, chest = bone === 1 || bone === 2 ? ease(-0.28, -0.40, z + side * 0.8 + jag) * ease(.05, -.45, n[2]) * (1 - ease(0.76, 0.81, y)) * 0.72 : 0;
      const sock = isLeg(bone) ? (1 - ease(0.045, 0.10, y + jag)) * (k.saddle ? 1 : 0.45) : 0, chin = bone === 3 ? (1 - ease(0.765, 0.80, y + jag)) * 0.8 : 0, muzzle = k.saddle && bone === 3 ? ease(0.05, 0.03, side + (y > 0.86 ? 0.004 : -0.03) + jag * 0.5) * ease(-0.55, -0.62, z) : 0;
      c = blend(c, under, max(belly, chest, sock, chin, muzzle));
    }
    let gloss = 0, flat = 0;
    if (k.crisp && isLeg(bone) && y < 0.075) {
      const paw = k.rig.legs.map((l) => l.at[3]).reduce((a, b) => (hypot(b[0] - x, b[2] - z) < hypot(a[0] - x, a[2] - z) ? b : a)), t = (x - paw[0]) / (k.leg[4] * .67), gap = min(abs(t), abs(abs(t) - 1));
      // dark between the toes, and soft pads below
      c = c.map((v) => v * (1 - 0.62 * ease(0.17, 0.02, gap) * ease(paw[2] - .040, paw[2] - .062, z) * ease(0.060, 0.040, y)));
      const pad = ease(-0.55, -0.85, n[1]) * max(ease(0.034, 0.026, hypot(x - paw[0], z - paw[2] + .004)), ease(0.42, 0.30, abs(abs(abs(t) - 1) - .5)) * ease(paw[2] - .052, paw[2] - .060, z));
      c = blend(c, hex(k.pads ?? 0x6b4a44), pad); flat = pad * 0.8;
    }
    if (k.mouse && isTail(bone)) { c = blend(hex(0xd99a90), hex(0xb0766e), noise(z * 90)); flat = 0.7; }
    if (k.mouse && isLeg(bone) && y < 0.10) { c = hex(0xdd9f94); flat = 0.6; }
    if (eye && bone === 3) {
      const [mid, ey, half, ny] = eye, [px, py] = [side / 0.092 * half, (0.893 - y) / 0.082 * (ny - ey)];
      // round the head the picture is stretched less than flat, so that the cheeks keep their fur
      const sx = Math.sign(x) * (px < half * 1.3 ? px : half * 1.3 + (px - half * 1.3) * 0.75), photo = FACES(mid + sx, ey + clamp(py, -145, 175) * (py < 0 ? 0.95 : 1));
      const front = ease(-0.50, -0.60, z) * ease(0.02, -0.38, n[2]), rim = 1 - ease(0.66, 1.08, hypot(x / 0.185, (y - 0.855) / 0.165) + (strand - 0.5) * 0.35), much = front * rim;
      c = blend(c, photo.map((v) => clamp(v ** 1.06 * 1.02)), much);
      // Lila's own mark: a black spot below the mouth
      if (k.chin) c = blend(c, main, ease(1.12, .88, hypot(x / .026, (y - .757) / .0165) + (strand - .5) * .25) * ease(-.55, -.60, z));
      if (z < -.62) c = c.map((v) => v * (1 - 0.72 * crease(x, y)));
      const e = hypot(side - 0.092, (y - 0.893) * 1.08); gloss = ease(0.043, 0.034, e) * much; flat = max(gloss, much * 0.55, ease(0.03, 0.02, hypot(x, (y - 0.812) * 1.3)) * much);
    }
    if (k.plainface && bone === 3) {
      const [ex, ey2, ez] = k.mouse ? [0.112, 0.70, -0.575] : [0.082, 0.905, -0.625], e = hypot(side - ex, y - ey2, (z - ez) * 0.8), r = k.mouse ? 0.040 : 0.030;
      const rim = ease(r * 1.5, r * 1.1, e); c = blend(c, hex(0x120c0a), rim); gloss = ease(r * 1.1, r * 0.9, e); if (!k.mouse) c = blend(c, hex(0x5a3216), ease(r, r * 0.8, e) * ease(r * 0.45, r * 0.6, e));
      c = blend(c, [1, 1, 1], ease(0.010, 0.006, hypot(side - ex - 0.004, y - ey2 - r * 0.42)) * gloss);
      const nose = ease(k.mouse ? -0.795 : -0.872, k.mouse ? -0.81 : -0.882, z); c = blend(c, hex(k.mouse ? 0xe28f8a : 0x17110f), nose); gloss = max(gloss, nose * 0.7); flat = max(flat, gloss);
    }
    const tone = 1 + ((strand - 0.55) * 0.62 + (big - 0.5) * 0.22) * (1 - flat);
    // black fur is never quite black: the strands on top catch the light
    const sheen = (1 - flat) * ease(0.62, 0.85, strand) * 0.055;
    return { c: c.map((v) => clamp(v * tone + sheen)), r: mix(0.60 + 0.22 * s1, 0.06, gloss), h: (strand * 0.0052) * (1 - flat) };
  };
}

/** Cuts the surface into flat patches by the side they face, and lays them into one square picture. */
function unwrap(mesh, size) {
  const { pos, tris } = mesh, face = tris.map((t) => unit(cross(sub(pos[t[1]], pos[t[0]]), sub(pos[t[2]], pos[t[0]])))), edges = new Map();
  tris.forEach((t, i) => { for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], key = min(a, b) * 1e6 + max(a, b); (edges.get(key) ?? edges.set(key, []).get(key)).push(i); } });
  const next = tris.map((t, i) => [0, 1, 2].flatMap((e) => { const a = t[e], b = t[(e + 1) % 3]; return edges.get(min(a, b) * 1e6 + max(a, b)).filter((j) => j !== i); }));
  const DIRS = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], side = face.map((n) => DIRS.reduce((b, d, i) => (dot(n, d) > dot(n, DIRS[b]) + 0.02 ? i : b), 0));
  let own = new Int32Array(tris.length).fill(-1), charts = [];
  const gather = () => { own.fill(-1); charts = []; tris.forEach((_, i) => { if (own[i] >= 0) return; const list = [i], me = charts.length; own[i] = me; for (let k = 0; k < list.length; k++) for (const j of next[list[k]]) if (own[j] < 0 && side[j] === side[i]) { own[j] = me; list.push(j); } charts.push(list); }); };
  // small ones go to whichever neighbour they touch most
  for (let r = 0; r < 6; r++) { gather(); let moved = 0; for (const c of charts) if (c.length < 40) { const n = new Map(); for (const i of c) for (const j of next[i]) if (own[j] !== own[i] && dot(face[i], DIRS[side[j]]) > 0.12) n.set(side[j], (n.get(side[j]) ?? 0) + 1); const best = [...n].sort((a, b) => b[1] - a[1])[0]; if (best) { for (const i of c) side[i] = best[0]; moved++; } } if (!moved) break; }
  gather();
  const list = charts.map((c) => {
    const d = DIRS[side[c[0]]], right = abs(d[1]) > 0.5 ? [1, 0, 0] : cross([0, 1, 0], d), up = cross(d, right), ids = [...new Set(c.flatMap((i) => tris[i]))];
    const head = ids.reduce((s, i) => s + (pos[i][1] > 0.72 && pos[i][2] < -0.5 ? 1 : 0), 0) / ids.length > 0.35 && side[c[0]] === 0, u = ids.map((i) => dot(pos[i], right)), v = ids.map((i) => dot(pos[i], up));
    return { c, d, right, up, ids, more: head ? 1.75 : 1, lo: [min(...u), min(...v)], hi: [max(...u), max(...v)] };
  });
  const GAP = 5; let scale = 900;
  for (; ; scale *= 0.97) {
    let x = 0, y = 0, row = 0, fits = true;
    for (const c of [...list].sort((a, b) => (b.hi[1] - b.lo[1]) * b.more - (a.hi[1] - a.lo[1]) * a.more)) {
      const w = Math.ceil((c.hi[0] - c.lo[0]) * scale * c.more) + GAP * 2, h = Math.ceil((c.hi[1] - c.lo[1]) * scale * c.more) + GAP * 2;
      if (x + w > size || y + h > size - 250 && x + w > size - 250) { x = 0; y += row; row = 0; } if (w > size || y + h > size || y + h > size - 250 && x + w > size - 250) { fits = false; break; }
      Object.assign(c, { x, y, w, h, s: scale * c.more }); x += w; row = max(row, h);
    }
    if (fits) break;
  }
  const seat = (c, p) => [c.x + GAP + (dot(p, c.right) - c.lo[0]) * c.s, c.y + c.h - GAP - (dot(p, c.up) - c.lo[1]) * c.s];
  return { list, seat };
}

const BONE_HEAD = (k) => k.rig.bones[3][2];
/** Middle of the skull, and the way the hat stands on it. */
const HAT = { at: [0, .884, -.485], up: unit([-.50, .84, .16]) };
const earWidth = ({ ear: E, mouse }, v) => E.wide * (mouse ? sqrt(max(0, 1 - (v * 1.9 - 0.9) ** 2)) * 0.9 + 0.1 * (1 - v) : (1 - v ** 2.1) ** 0.86 * (1 - 0.22 * v) * mix(0.70, 1, ease(0, 0.28, v)) + 0.003);
function make(name) {
  const k = { ...ALL[name] }; k.rig = rigOf(k); const size = 1024, m = sculpt(k), coat = coatOf(name, k), chance = dice(name.length * 977 + name.charCodeAt(0));
  const color = Buffer.alloc(size * size * 3), normal = Buffer.alloc(size * size * 3), surface = Buffer.alloc(size * size * 3), byte = (v) => max(0, min(255, round(v * 255))), full = new Uint8Array(size * size);
  let list, seat;
  const out = { pos: [], nor: [], uv: [], joints: [], weights: [], idx: [] }, base = hex(k.coat);
  for (let i = 0; i < size * size; i++) { for (let c = 0; c < 3; c++) color[i * 3 + c] = byte(base[c]); normal.set([128, 128, 255], i * 3); surface.set([255, 190, 0], i * 3); }
  const put = (p, n, uv, bind) => { out.pos.push(p); out.nor.push(n); out.uv.push(uv[0] / size, uv[1] / size); out.joints.push(...bind[0], ...Array(4 - bind[0].length).fill(0)); out.weights.push(...bind[1], ...Array(4 - bind[1].length).fill(0)); return out.pos.length - 1; };
  // where the ball of the eye sits: a pointed inner corner, the outer one a little higher
  const EYE = { x: .092, y: .893, r: .0425 }, eyed = !k.plainface, reach = (t) => EYE.r * (1 + .20 * max(0, cos(t - PI - .30)) ** 7 + .07 * max(0, cos(t - .30)) ** 5) * (1 - (sin(t) > 0 ? .34 : .20) * abs(sin(t - .22)));
  if (eyed) m.tris = m.tris.filter((t) => !t.every((i) => { const [x, y, z] = m.pos[i], a = abs(x) - EYE.x, b = y - EYE.y; return z < -.5 && hypot(a, b) < reach(atan2(b, a)) * .86; }));
  const front = (x, y) => { let a = -.80; while (a < -.40 && m.field(x, y, a) > .004) a += .004; let b = a + .010; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (m.field(x, y, c) > 0) a = c; else b = c; } return a; };
  ({ list, seat } = unwrap(m, size));
  const binds = m.pos.map(m.bind), strong = (b) => b[0][0];
  // how closed in a place is: how soon the surface comes back when one goes away from it
  const open = m.pos.map((p, i) => { let s = 0; for (const d of [0.03, 0.07, 0.13]) s += clamp(m.field(...add(p, mul(m.nor[i], d))) / d); return clamp(s / 3 * 1.05) * mix(0.72, 1, ease(-0.9, 0.2, m.nor[i][1])); });
  const paint = (t, l, o, texel, right, up, height) => {
    const h0 = height(0, 0), dx = (height(1, 0) - h0) / texel, dy = (height(0, 1) - h0) / texel, n = unit([-dx, -dy, 1]);
    for (let c = 0; c < 3; c++) { color[t * 3 + c] = byte(l.c[c] * (0.55 + 0.45 * o)); normal[t * 3 + c] = byte(n[c] * 0.498 + 0.502); }
    surface[t * 3] = byte(o); surface[t * 3 + 1] = byte(l.r); surface[t * 3 + 2] = 0; full[t] = 1;
  };
  const tri = (uvs, each) => {
    const [[ax, ay], [bx, by], [cx, cy]] = uvs, det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (abs(det) < 1e-9) return;
    for (let y = floor(min(ay, by, cy) - 1); y <= max(ay, by, cy) + 1; y++) for (let x = floor(min(ax, bx, cx) - 1); x <= max(ax, bx, cx) + 1; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const u = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / det, v = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / det, w = 1 - u - v;
      if (min(u, v, w) < -0.001) continue; each(y * size + x, u, v, w);
    }
  };
  for (const c of list) {
    const map = new Map(c.ids.map((i) => [i, put(m.pos[i], m.nor[i], seat(c, m.pos[i]), binds[i])]));
    for (const i of c.c) {
      const t = m.tris[i]; out.idx.push(...t.map((v) => map.get(v)));
      tri(t.map((v) => seat(c, m.pos[v])), (at, u, v, w) => {
        const mixed = (a) => [0, 1, 2].map((q) => a[t[0]][q] * u + a[t[1]][q] * v + a[t[2]][q] * w), p = mixed(m.pos), n = unit(mixed(m.nor)), bone = strong(binds[t[u > v ? (u > w ? 0 : 2) : v > w ? 1 : 2]]), o = open[t[0]] * u + open[t[1]] * v + open[t[2]] * w, e = 1 / c.s;
        const l = coat(p, n, bone);
        paint(at, l, o, e, c.right, c.up, (a, b) => (a || b ? coat(add(p, add(mul(c.right, a * e), mul(c.up, b * e))), n, bone).h : l.h));
      });
    }
  }
  // the pictures run on a little beyond their patches, else a seam shows from far away
  for (let r = 0; r < 5; r++) { const was = Uint8Array.from(full); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const t = y * size + x; if (was[t]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, q = Y * size + X; if (X >= 0 && Y >= 0 && X < size && Y < size && was[q]) { for (const buf of [color, normal, surface]) for (let c = 0; c < 3; c++) buf[t * 3 + c] = buf[q * 3 + c]; full[t] = 1; break; } } } }
  // Small own patches in the lower right corner for ears, hat and whiskers: flat colours with a little grain
  const SW = 40, swatch = (n, fn) => { const X = size - SW * (n % 6 + 1), Y = size - SW * (floor(n / 6) + 1); for (let y = 0; y < SW; y++) for (let x = 0; x < SW; x++) { const t = (Y + y) * size + X + x, [c, r] = fn(x / SW, y / SW); for (let q = 0; q < 3; q++) color[t * 3 + q] = byte(c[q]); normal.set([128, 128, 255], t * 3); surface.set([255, byte(r), 0], t * 3); } return (u, v) => [X + 2 + u * (SW - 4), Y + 2 + v * (SW - 4)]; };
  const grain = (c, much = 0.35, f = 30) => (u, v) => [c.map((q) => clamp(q * (1 - much / 2 + much * noise(u * f, v * 5, q)))), 0.8];
  const back = swatch(0, grain(hex(k.ears[0]))), inner = swatch(1, (u, v) => [blend(hex(k.ears[1]), hex(k.ears[0]), ease(0.62, 1, abs(u * 2 - 1) + v * 0.2)).map((q) => q * (0.85 + 0.25 * noise(u * 25, v * 4))), 0.7]), white = swatch(2, grain([0.93, 0.92, 0.90], 0.12)), red = swatch(3, grain(hex(0xa3182c), 0.4, 14)), wool = swatch(4, grain([0.95, 0.94, 0.92], 0.2, 18)), tuftc = swatch(5, grain(hex(k.under), 0.2));
  const patch = (X0, Y0, S, fn) => { const X = size - X0, Y = size - Y0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const t = (Y + y) * size + X + x, c = fn((x + .5) / S, (y + .5) / S); for (let q = 0; q < 3; q++) color[t * 3 + q] = byte(c[q]); normal.set([128, 128, 255], t * 3); } return (u, v) => [X + 2 + u * (S - 4), Y + 2 + v * (S - 4)]; };
  const iris = k.eyes && patch(120, 240, 116, (u, v) => {
    const x = (u - .5) * 2.4, y = (.5 - v) * 2.4, d = hypot(x, y), a = atan2(y, x), [near, far] = k.eyes.map(hex), fibre = noise(cos(a) * 13 + 20, sin(a) * 13 + 20, d * 1.6) * .6 + noise(cos(a) * 30 + 40, sin(a) * 30 + 40, d * 3) * .4;
    let c = blend(near, far, ease(.35, .88, d + (fibre - .5) * .35)).map((q) => q * (.62 + .76 * fibre));
    c = c.map((q) => q * mix(1.22, .68, ease(-.55, .75, y))); // the upper lid shades it
    c = blend(c, [.05, .04, .035], ease(.80, .96, d));
    c = blend(c, [.012, .012, .016], ease(1.05, .93, hypot(x / .46, y / .62)));
    c = blend(c, [1, 1, 1], ease(.17, .12, hypot(x + .24, (y - .34) * .9)));
    return blend(c, [.75, .85, 1], ease(.12, .04, hypot(x - .26, y + .34)) * .45);
  });
  const lug = k.lug && patch(240, 240, 116, (u, v) => { const [tip, outer, inner] = k.lug, wide = earWidth(k, 1 - v) / k.ear.wide * .47, a = 2 * u - 1; return FACES(...[0, 1].map((q) => mix((outer[q] + inner[q]) / 2, tip[q], (1 - v) * .97) + (outer[q] - inner[q]) * a * wide)); });
  const HEAD = [[3], [1]], sheet = (fn, nu, nv, uv, bind, flip) => {
    const first = [], e = 0.004; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, a = fn(min(u + e, 1), v), b = fn(max(u - e, 0), v), c = fn(u, min(v + e, 1)), d = fn(u, max(v - e, 0)); first.push(put(fn(u, v), mul(unit(cross(sub(a, b), sub(c, d))), flip ? -1 : 1), uv(u, v), bind)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first[j * (nu + 1) + i], b = a + 1, c = a + nu + 1, d = c + 1; out.idx.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  };
  const edges = [];
  for (const s of [-1, 1]) {
    const E = k.ear, width = (v) => earWidth(k, v);
    const ear = (thick) => (u, v) => { const a = (u * 2 - 1), w = width(v), x = a * w, y = v * E.high, z = E.cup * w * (a * a - 0.8) * (1 - v * 0.5) * -1 + thick * (1 - abs(a) ** 4) * (1 - v * 0.6); const q = [E.at[0] + x * 0.94 + y * E.lean, E.at[1] - 0.045 + y + x * -0.32, E.at[2] + x * (E.turn ?? -0.42) + z + y * E.back]; return [q[0] * s, q[1], q[2]]; };
    const mine = [[s < 0 ? 11 : 12], [1]], covered = k.hat && s < 0; if (!covered) { sheet(ear(0.022), 12, 10, back, mine, s < 0); sheet(ear(-0.004), 12, 10, lug ? (u, v) => lug(u, 1 - v) : inner, mine, s > 0); }
    // short fur along the edge and over the back, so that the outline is soft
    if (!k.mouse && !covered) edges.push(() => { const f = ear(0.010); for (let i = 0; i < 90; i++) { const u = i < 60 ? (i % 2 ? 0.015 : 0.985) : chance.of(0.1, 0.9), v = i < 60 ? 0.04 + 0.93 * i / 60 : chance.of(0.02, 0.8), p = f(u, v), up = unit(sub(f(u, min(v + 0.05, 1)), p)), out = unit(sub(p, f(0.5, v))), way = unit(add(up, mul(out, i < 60 ? 0.55 : 0.1))); blade(p, i < 60 ? [0, 0, -1] : [0, 0.2, 1], way, chance.of(0.016, 0.030), 0.0075, back(chance(), chance()), mine, 0.1); } });
    if (!k.mouse) { const lid = (u, v) => { const x = s * (.092 + (u - .5) * .124), y = .893 + (v - .5) * .104; return [x, y, front(x, y) - .013 + .065 + .012 * (2 * hypot(u - .5, v - .5)) ** 4]; }; sheet(lid, 8, 8, back, [[13], [1]], s > 0); }
    if (iris) {
      const spot = (u, v) => { const t = u * tau, q = reach(t) * mix(.03, 1, v); return [cos(t) * q, sin(t) * q]; };
      sheet((u, v) => { const [a, b] = spot(u, v), x = s * (EYE.x + a), y = EYE.y + b; return [x, y, front(x, y) - .0015 - .0085 * (1 - v * v)]; }, 24, 6, (u, v) => { const [a, b] = spot(u, v); return iris(.5 - s * a / .0905, .5 - (b - .001) / .0905); }, HEAD, s < 0);
    }
  }
  const blade = (p, n, way, long, wide, uv, bind, droop = 0.25) => {
    const side = unit(cross(way, n)), q = add(add(p, mul(way, long)), mul(n, -droop * long * 0.4)), at = typeof uv === 'function' ? uv(.5, .5) : uv, a = put(add(p, mul(side, wide / 2)), n, at, bind), b = put(add(p, mul(side, -wide / 2)), n, at, bind), c = put(q, unit(add(n, mul(way, 0.3))), at, bind); out.idx.push(a, b, c);
  };
  for (const f of edges) f();
  for (const s of [-1, 1]) for (let i = 0; i < 16 && !k.mouse; i++) { const E = k.ear; if (E.high < 0 || k.hat && s < 0) break; const f = i / 15, p = [(E.at[0] - 0.045 + f * 0.05) * s, E.at[1] + 0.005 + chance.of(0, 0.05), E.at[2] - 0.035 + f * 0.01]; blade(p, [0, 0, -1], unit([s * chance.of(0.0, 0.7), 1, -0.25]), chance.of(0.045, 0.095), 0.0024, tuftc(chance(), chance()), [[s < 0 ? 11 : 12], [1]]); }
  if (!k.saddle) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const root = [s * (0.052 + i % 3 * 0.012), 0.806 - floor(i / 3) * 0.014, -0.700 + i % 3 * 0.012]; if (k.mouse) { root[1] -= 0.18; root[2] -= 0.02; }
    let p = root; const way = unit([s, 0.10 * (1 - i / 4), 0.18 + noise(i * 3.1) * 0.25]); for (let q = 0; q < 4; q++) { const w = unit(add(way, [0, 0.12 - q * 0.12, q * 0.09])), l = 0.050 + noise(i, 5) * 0.022; const e = add(p, mul(w, l)), t = 0.0019 * (1 - q * 0.24), a = put(add(p, [0, t, 0]), [0, 0, -1], white(0.5, 0.5), HEAD), b = put(add(p, [0, -t, 0]), [0, 0, -1], white(0.5, 0.5), HEAD), c = put(e, [0, 0, -1], white(0.5, 0.5), HEAD); out.idx.push(a, b, c); p = e; }
  }
  if (iris) for (const s of [-1, 1]) for (let i = 0; i < 3 && !(k.hat && s < 0); i++) { const x = s * (.078 + i * .014), p = [x, .952, front(x, .952)]; blade(p, [0, 0, -1], unit([s * (.25 + i * .25), 1, -.35]), .070 + i * .008, .0019, white, HEAD, .3); }
  if (k.hat) {
    // a woollen hat, pulled down over one ear, that falls to that side with its bobble beside the cheek; rim and bobble are fluffy
    const line = [[...add(HAT.at, mul(HAT.up, .080)), .147], [...add(HAT.at, mul(HAT.up, .150)), .143], [-.130, 1.074, -.445, .118], [-.212, 1.062, -.420, .088], [-.266, .978, -.405, .066], [-.290, .905, -.400, .046], [-.294, .845, -.400, .030]];
    const spot = (v) => { const f = clamp(v) * (line.length - 1), i = min(floor(f), line.length - 2), t = f - i, a = line[max(i - 1, 0)], b = line[i], c = line[i + 1], d = line[min(i + 2, line.length - 1)]; return b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)); };
    const round_ = (fat, wave) => (u, v) => { const p = spot(v), q = spot(min(v + 0.02, 1)), o = spot(max(v - 0.02, 0)), w = unit(sub(q.slice(0, 3), o.slice(0, 3))), a = unit(cross(w, [0, 0, 1])), b = cross(w, a), r = p[3] * fat * (1 + wave * sin(v * 26 + sin(u * tau) * 1.4) * v), t = u * tau; return add(p.slice(0, 3), add(mul(a, cos(t) * r), mul(b, sin(t) * r * 0.96))); };
    sheet(round_(1, 0.10), 22, 22, red, HEAD, false);
    const U = unit(cross(HAT.up, [0, 0, 1])), V = cross(HAT.up, U);
    const rim = (u, v) => { const t = u * tau, r = .151 + .040 * cos(v * tau) + .003 * sin(t * 9); return add(add(HAT.at, mul(HAT.up, .088 + .046 * sin(v * tau) + .004 * sin(t * 5))), add(mul(U, cos(t) * r), mul(V, sin(t) * r))); };
    sheet(rim, 40, 10, wool, HEAD, false);
    const bob = [-.296, .795, -.400], ball_ = (u, v) => { const a = u * tau, b = mix(0.05, PI - 0.05, v); return add(bob, [cos(a) * sin(b) * 0.062, cos(b) * 0.062, sin(a) * sin(b) * 0.062]); };
    sheet(ball_, 12, 8, wool, HEAD, false);
    for (let i = 0; i < 1500; i++) { const u = chance(), v = chance(), t = u * tau, q = v * tau, n = add(mul(add(mul(U, cos(t)), mul(V, sin(t))), cos(q)), mul(HAT.up, sin(q))); blade(rim(u, v), n, unit(add(n, [chance.of(-.6, .6), chance.of(-.6, .4), chance.of(-.6, .6)])), chance.of(0.012, 0.024), 0.0050, wool(chance(), chance()), HEAD); }
    for (let i = 0; i < 700; i++) { const n = unit([chance.of(-1, 1), chance.of(-1, 1), chance.of(-1, 1)]); blade(add(bob, mul(n, 0.056)), n, unit(add(n, [chance.of(-.4, .4), chance.of(-.4, .4), chance.of(-.4, .4)])), chance.of(0.016, 0.030), 0.0055, wool(chance(), chance()), HEAD); }
  }
  // fur that stands off the outline
  const area = m.tris.map((t) => hypot(...cross(sub(m.pos[t[1]], m.pos[t[0]]), sub(m.pos[t[2]], m.pos[t[0]])))), sums = []; area.reduce((s, a, i) => sums[i] = s + a, 0);
  const home = new Map(); list.forEach((c) => c.c.forEach((i) => home.set(i, c)));
  for (let i = 0, made = 0; made < (k.blades ?? (k.mouse ? 500 : 1300)) && i < 30000; i++) {
    const r = chance() * sums.at(-1); let lo = 0, hi = sums.length - 1; while (lo < hi) { const q = lo + hi >> 1; if (sums[q] < r) lo = q + 1; else hi = q; }
    const t = m.tris[lo], u = sqrt(chance()), v = chance(), W = [1 - u, u * (1 - v), u * v], p = [0, 1, 2].map((q) => t.reduce((s, x, j) => s + m.pos[x][q] * W[j], 0)), n = unit([0, 1, 2].map((q) => t.reduce((s, x, j) => s + m.nor[x][q] * W[j], 0))), b = binds[t[0]], bone = strong(b);
    if (k.mouse && ((isTail(bone)) || (isLeg(bone) && p[1] < 0.12))) continue;
    let long = bone === 3 ? 0.022 : isLeg(bone) ? 0.026 : isTail(bone) ? (k.tailfur ?? (k.crisp ? 0.040 : 0.050)) : k.fine ? 0.046 : 0.036;
    if ((bone === 1 || bone === 2) && p[2] < -0.36 && p[1] < 0.80) long = 0.062;
    if (bone === 3) { const face = ease(-0.54, -0.62, p[2]); if (face > 0.4) continue; if (p[1] < 0.88 && abs(p[0]) > 0.12) long = 0.040; }
    if (p[1] < 0.05 || k.hat && bone === 3 && dot(sub(p, HAT.at), HAT.up) > .070) continue;
    const w = flow(p, bone), way = unit(add(add(sub(w, mul(n, dot(w, n))), mul(n, chance.of(0.12, 0.42))), [chance.of(-.22, .22), chance.of(-.22, .22), chance.of(-.22, .22)]));
    blade(p, n, way, long * chance.of(0.7, 1.35), long * (long > 0.05 ? 0.11 : k.fine ? 0.14 : 0.26), seat(home.get(lo), p), b); made++;
  }
  // a kitten's head is larger
  if (k.grow !== 1 && k.grow) out.pos.forEach((p, i) => { let w = 0; for (let q = 0; q < 4; q++) if ([3, 11, 12, 13].includes(out.joints[i * 4 + q])) w += out.weights[i * 4 + q]; const c = BONE_HEAD(k), s = mix(1, k.grow, ease(0.2, 1, w)); out.pos[i] = add(c, mul(sub(p, c), s)); });
  for (const j of [11, 12]) k.rig.bones[j][2] = add(BONE_HEAD(k), mul(sub(k.rig.bones[j][2], BONE_HEAD(k)), k.grow ?? 1));
  const bones = k.rig.bones.map(([n, up, at]) => ({ name: n, up, at }));
  figure(name, { ...out, pos: out.pos.flat(), nor: out.nor.flat(), bones, small: k.small ?? 2, pictures: { wide: size, high: size, color, normal, surface } });
  if (name === 'lila' || k.mouse) motions(k.mouse ? 'mouse_moves' : 'cat_moves', bones.length, clips(k.rig));
}

const wanted = process.argv.slice(2);
for (const name of wanted.length ? wanted : Object.keys(ALL)) make(name);
