import fs from 'node:fs';
// The land, its firs, the ice and the hills around: what the village stands on and in.
import { floorAt, pathDistance, frozenLake, cottages, edge, villageFirs } from '../village.js';
import { jpeg } from './vendor/jpeg.mjs';
import * as K from './parts.mjs';
const { Model, block, blob, spun, tube, icicle, cap, pose, tint, snowy, hex, blend, noise, billows, dice, clamp, ease, mix, sin, cos, abs, min, max, floor, hypot, sqrt, PI, TAU, atan2, add, sub, mul, unit, cross, SNOW, SHADE } = K;
// a sheet turns its face away from its middle: far below for what one sees from above
const BELOW = [0, -999, 0], ABOVE = [0, 999, 0];
const want = process.argv.slice(2), make = (name, f) => { if (!want.length || want.includes(name)) { const m = new Model(name); f(m); } };

/** A fir of eight metres: boughs in rings that hang under their snow, each with a fringe of needles. */
function fir(m, seed, { tall = 8, rings = 11, snow = 1, dense = 1, lights = false, bark = true } = {}) {
  const R = dice(seed), g = { needle: m.stuff('needles', { rough: 0.9 }), snow: m.stuff('snow', { rough: 0.88 }) }; const wood = bark ? m.stuff('bark', { rough: 0.95 }) : null, bulbs = lights ? m.stuff('little_lamps', { glow: 1.0 }) : null, balls = lights ? m.stuff('glass_balls', { rough: 0.12, metal: 0.4 }) : null;
  if (wood) spun(wood, [[0.27, -0.3], [0.20, 0.35], [0.15, tall * 0.4], [0.03, tall * 0.93]], 0x4a3528, 9);
  const dark = hex(0x16302a), green = hex(0x2a5243), tip = hex(0x4d7a5e);
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1), y = 1.18 + (tall - 1.61) * t ** 0.94, long = (tall * 0.27) * (1 - t) ** 0.82 + 0.20, n = max(5, Math.round((10.5 - 4.5 * t) * dense)), turn = R.of(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = turn + (i + R.of(-0.22, 0.22)) / n * TAU, L = long * R.of(0.82, 1.14), y0 = y + R.of(-0.12, 0.12), droop = L * (0.34 + 0.08 * (1 - t)), wide = min(L * 0.40, TAU * L / n * 0.62), side = [-sin(a), 0, cos(a)], way = [cos(a), 0, sin(a)];
      const spine = (v) => [way[0] * L * v, y0 + 0.24 * L * v - (droop + 0.24 * L) * v ** 1.7, way[2] * L * v], half = (v) => wide * (0.28 + 1.5 * v) * (1 - v) ** 0.62 * 1.15 + 0.02;
      const top = (u, v) => { const s = u * 2 - 1, p = spine(v), h = half(v); return [p[0] + side[0] * s * h, p[1] - s * s * h * 0.55, p[2] + side[2] * s * h]; };
      g.needle.sheet(top, 2, 3, (p, u, v) => blend(blend(dark, green, v), tip, v * abs(u * 2 - 1) * 0.6), () => BELOW);
      const low = (u, v) => { const p = top(u, v); return [p[0], p[1] - 0.05 - 0.10 * L * (1 - v), p[2]]; }; g.needle.sheet(low, 1, 2, () => dark, () => ABOVE);
      // the fringe
      const m2 = max(2, Math.round(L * 2.9)); for (const s of [-1, 1]) for (let k = 0; k < m2; k++) { const v = 0.16 + 0.84 * (k + R() * 0.7) / m2, e = top(s > 0 ? 1 : 0, min(v, 0.97)), b = top(s > 0 ? 0.70 : 0.30, max(v - 0.20, 0)), c = top(s > 0 ? 0.70 : 0.30, min(v + 0.05, 1)), q = [e[0] + way[0] * 0.15 + side[0] * s * 0.13, e[1] - R.of(0.05, 0.16), e[2] + way[2] * 0.15 + side[2] * s * 0.19], N = unit([way[0] * 0.5 + side[0] * s * 0.6, 0.6, way[2] * 0.5 + side[2] * s * 0.6]), col = blend(green, tip, R()); g.needle.tri(b, c, q, col, col, tip, N); }
      if (snow && R() < 0.93 * snow) { const from = R.of(0.10, 0.30), to = R.of(0.78, 0.96), high = R.of(0.07, 0.15) * (0.6 + 0.5 * L), f = (u, v) => { const V = mix(from, to, v), s = (u * 2 - 1) * 0.80, p = top((s + 1) / 2, V), edge = max(0, 1 - (u * 2 - 1) ** 4) * max(0, 1 - (v * 2 - 1) ** 6); return [p[0], p[1] - 0.015 + (high + 0.02) * sqrt(edge) * (0.65 + 0.7 * noise(p[0] * 3, p[2] * 3, seed + r)), p[2]]; }; g.snow.sheet(f, 3, 3, (p, u, v, N) => snowy(p, N), () => BELOW); }
      if (lights) { for (const v of [0.55, 0.97]) if (R() < 0.8) { const p = top(R.of(0.2, 0.8), v), c = [[1, 0.70, 0.30], [1, 0.70, 0.30], [1, 0.25, 0.16], [0.35, 0.75, 1], [0.45, 1, 0.45]][floor(R() * 5)]; blob(bulbs, add(p, [0, -0.02, 0]), [0.042, 0.055, 0.042], c, 4, 3); } if (R() < 0.42) { const p = spine(0.94); blob(balls, add(p, [0, -0.17, 0]), [0.095, 0.10, 0.095], [0xc4202c, 0xd9a441, 0x3c78b8, 0xe6ecf5][floor(R() * 4)], 7, 5); } }
    }
  }
  if (snow) blob(g.snow, [0, tall - 0.42, 0], [0.10, 0.26, 0.10], (p) => snowy(p), 8, 6, 0.3);
  else blob(g.needle, [0, tall - 0.42, 0], [0.09, 0.40, 0.09], green, 7, 5);
}
[1, 2, 3].forEach((k) => make(`fir_${k}`, (m) => { fir(m, k * 71 + 5, { rings: 10 + (k % 2), dense: 0.92 + k * 0.05 }); const s = m.stuff('snow_foot', { rough: 0.9 }); s.sheet((u, v) => { const a = u * TAU, r = v * (1.5 + 0.5 * noise(cos(a) * 2 + k, sin(a) * 2, 1)); return [cos(a) * r, 0.30 * (1 - v) ** 1.5 - 0.07 * v, sin(a) * r]; }, 12, 3, (p, u, v, n) => snowy(p, n), () => BELOW); K.save(m, { far: 2.2, gain: 1.05, apart: ['needles'] }); }));
make('christmas_tree', (m) => {
  fir(m, 777, { tall: 8.4, rings: 13, dense: 1.18, snow: 0.45, lights: true }); const s = m.stuff('star_gold', { glow: 1.1 }), P = (i, z) => { const a = i / 10 * TAU + PI / 2, r = i % 2 ? 0.20 : 0.48; return [cos(a) * r, 8.62 + sin(a) * r, z]; };
  for (let i = 0; i < 10; i++) for (const z of [-1, 1]) { const a = P(i, 0), b = P((i + 1) % 10, 0), c = [0, 8.62, z * 0.14], n = unit(mul(cross(sub(b, a), sub(c, a)), z)); z > 0 ? s.tri(a, b, c, [1, 0.68, 0.25], [1, 0.68, 0.25], [1, 0.86, 0.5], n) : s.tri(b, a, c, [1, 0.68, 0.25], [1, 0.68, 0.25], [1, 0.86, 0.5], n); }
  // presents under it
  const box = m.stuff('paper', { rough: 0.55 }), band = m.stuff('ribbon_cloth', { rough: 0.4 }), R = dice(5); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, r = R.of(1.7, 2.35), w = R.of(0.42, 0.72), h = R.of(0.28, 0.6), at = pose([cos(a) * r, h / 2 - 0.02, sin(a) * r], R.of(0, 3)), c = [0xb3202c, 0x2c5f4a, 0xe2d3b4, 0x35557f][i % 4], b = [0xe0b45c, 0xf0e6d2, 0xb3202c, 0xe0b45c][i % 4]; block(box, [0, 0, 0], [w, h, w * 0.86], c, { at, edge: 0.012 }); block(band, [0, 0, 0], [w * 0.16, h + 0.02, w * 0.86 + 0.02], b, { at, edge: 0 }); block(band, [0, 0, 0], [w + 0.02, h + 0.02, w * 0.14], b, { at, edge: 0 }); for (const s2 of [-1, 1]) blob(band, [s2 * 0.09, h / 2 + 0.06, 0], [0.10, 0.055, 0.06], b, 8, 6, 0, at); }
  K.save(m, { far: 2.2, apart: ['needles'], lamps: [{ at: [0, 1.2, 3.2], color: [1.6, 0.9, 0.4], reach: 5 }, { at: [3.0, 2.4, 0], color: [1.6, 0.9, 0.4], reach: 5 }, { at: [0, 2.4, -3], color: [1.6, 0.9, 0.4], reach: 5 }, { at: [-3, 2.4, 0], color: [1.4, 0.8, 0.35], reach: 5 }] });
});

/** A beech of eight metres: limbs that fork four times, snow along them, and at every twig's end a clump of copper leaves. */
function beech(m, seed) {
  const R = dice(seed), wood = m.stuff('bark', { rough: 0.9 }), leaf = m.stuff('leaves', { rough: 0.8 }), snow = m.stuff('snow', { rough: 0.9 }), tones = [0x6e3418, 0x8f4a20, 0xb4672c, 0xc98a45].map(hex);
  const clump = (p, big) => { for (let k = 0; k < 4; k++) { const a = R.of(0, TAU), N = unit([cos(a), R.of(0.1, 0.9), sin(a)]), A = unit(cross(N, [0.1, 1, 0.2])), B = cross(N, A), c = add(p, mul(N, big * 0.35)), n = 5, col = blend(tones[floor(R() * 4)], tones[floor(R() * 4)], R()), ring = Array.from({ length: n }, (_, i) => { const b = (i + R.of(-0.3, 0.3)) / n * TAU, r = big * R.of(0.55, 1.1); return add(c, add(mul(A, cos(b) * r), add(mul(B, sin(b) * r * 0.8), mul(N, -r * 0.25)))); }); for (let i = 0; i < n; i++) leaf.tri(c, ring[i], ring[(i + 1) % n], blend(col, [1, 0.8, 0.5], 0.1), mul(col, 0.8), mul(col, 0.8), N); } };
  const grow = (from, way, long, r, deep) => {
    const side = unit([R.of(-1, 1), R.of(-0.2, 0.5), R.of(-1, 1)]), mid = add(from, add(mul(way, long * 0.5), mul(side, long * 0.09))), end = add(from, add(mul(way, long), [0, deep < 2 ? long * 0.10 : -long * 0.04, 0]));
    tube(wood, [from, mid, end], (v) => mix(r, r * 0.60, v), (p) => tint(blend(hex(0x6d6660), hex(0x4a3f3c), deep / 4), p, 0.4, 3), [9, 6, 4, 3, 3][deep]);
    if (deep > 0 && deep < 4 && way[1] < 0.88) { const w = r * 0.95, side2 = unit(cross(way, [0, 1, 0])), on = (v, s) => { const q = v < 0.5 ? add(from, mul(sub(mid, from), v * 2)) : add(mid, mul(sub(end, mid), v * 2 - 1)), rr = mix(r, r * 0.6, v) * 0.8 + 0.008; return add(q, add(mul(side2, s * w * 0.95), [0, rr + (1 - s * s) * (0.025 + rr * 0.5), 0])); }; snow.sheet((u, v) => on(mix(0.08, 0.94, v), u * 2 - 1), 2, 4, (p, u, v, n) => snowy(p, n), () => BELOW); }
    if (deep >= 3) clump(end, R.of(0.30, 0.46)); if (deep === 4) return;
    const n = deep === 0 ? 7 : deep === 3 ? 2 : 3, turn = R.of(0, TAU);
    for (let i = 0; i < n; i++) { const a = turn + i / n * TAU + R.of(-0.35, 0.35), v = deep === 0 ? mix(0.42, 1, i / (n - 1)) : R.of(0.55, 1), out = deep === 0 ? mix(1.15, 0.35, v) : R.of(0.55, 0.95), A = unit(cross(way, [0.3, 0.2, 1])), B = cross(way, A), w = unit(add(way, add(mul(A, cos(a) * out), add(mul(B, sin(a) * out), [0, 0.12, 0])))), p = v < 0.5 ? add(from, mul(sub(mid, from), v * 2)) : add(mid, mul(sub(end, mid), v * 2 - 1)); grow(p, w, long * (deep === 0 ? 0.52 : 0.62) * R.of(0.85, 1.15), r * (deep === 0 ? 0.42 : 0.55), deep + 1); }
  };
  grow([0, -0.25, 0], unit([0.03, 1, -0.02]), 4.7, 0.21, 0);
  snow.sheet((u, v) => { const a = u * TAU, r = v * (1.1 + 0.4 * noise(cos(a) * 2 + seed, sin(a) * 2, 1)); return [cos(a) * r, 0.24 * (1 - v) ** 1.5 - 0.07 * v, sin(a) * r]; }, 12, 3, (p, u, v, n) => snowy(p, n), () => BELOW);
}
[1, 2].forEach((k) => make(`beech_${k}`, (m) => { beech(m, k * 37 + 4); K.save(m, { far: 2.0, gain: 1.1, apart: ['leaves'] }); }));
make('holly', (m) => {
  const R = dice(88), leaf = m.stuff('leaves', { rough: 0.4 }), berry = m.stuff('berries', { rough: 0.3 }), snow = m.stuff('snow', { rough: 0.9 }), lumps = [[0, 0.55, 0, 0.52], [0.34, 0.42, 0.12, 0.40], [-0.30, 0.40, 0.20, 0.42], [0.05, 0.38, -0.36, 0.40], [0.02, 0.88, 0.02, 0.36]];
  for (const [x, y, z, r] of lumps) { blob(leaf, [x, y, z], [r, r * 0.95, r], (p) => tint(blend(hex(0x14301f), hex(0x2c5a34), clamp(p[1])), p, 0.5, 6), 11, 7, 0.55); if (y > 0.4) blob(snow, [x, y + r * 0.76, z], [r * 0.72, r * 0.26, r * 0.72], (p, u, v, n) => snowy(p, n), 10, 5, 0.5); }
  for (let i = 0; i < 26; i++) { const [x, y, z, r] = lumps[i % 5], a = R.of(0, TAU), b = R.of(-0.2, 0.75), q = [x + cos(a) * cos(b) * r * 1.06, y + sin(b) * r * 1.02, z + sin(a) * cos(b) * r * 1.06]; for (let k = 0; k < 3; k++) blob(berry, add(q, [R.of(-0.035, 0.035), R.of(-0.03, 0.03), R.of(-0.035, 0.035)]), [0.022, 0.022, 0.022], hex(0xc81f24), 5, 3); }
  K.save(m, { far: 1.6, gain: 1.15, apart: ['leaves'] });
});

const lakeEdge = (a) => 1 + 0.055 * cos(a * 3 + 0.9) + 0.038 * sin(a * 5);
const lakeFar = (x, z) => { const dx = (x - frozenLake.x) / frozenLake.rx, dz = (z - frozenLake.z) / frozenLake.rz; return hypot(dx, dz) / lakeEdge(atan2(dz, dx)); };
/** Outside of where one can go the land rises to hills and then to mountains. */
function landAt(x, z) {
  const out = max(abs(x), abs(z)) - edge; let y = floorAt(x, z); if (out > 0) { const k = ease(0, 26, out), far = ease(16, 110, out); y += k * (3.2 + 5 * billows(x * 0.045, z * 0.045, 2, 4)) + far * (10 + 46 * (1 - abs(2 * billows(x * 0.0125 + 7, z * 0.0125, 5, 5) - 1)) ** 2.2); }
  return y;
}
make('hills', (m) => {
  // rings of squares round the village: fine where one stands near them, wide far out
  const s = m.stuff('snow_land'), line = [-205, -180, -158, -140, -125, -112, -100, -90, -81, -73, -66, -60, -55, -51, -48.4]; line.push(...Array.from({ length: 23 }, (_, i) => -44 + i * 4)); for (let i = 14; i >= 0; i--) line.push(-line[i]);
  const n = line.length, ids = new Map(), hole = (a, b) => max(abs(a), abs(b)) <= 48.4;
  const corner = (i, j) => { const k = i * 1000 + j; if (!ids.has(k)) { const x = line[i], z = line[j], out = max(abs(x), abs(z)), h = landAt(x, z) - (out < 49 ? 0.12 : 0), e = out > 90 ? 3 : 1, nn = unit([(landAt(x - e, z) - landAt(x + e, z)), 2 * e, (landAt(x, z - e) - landAt(x, z + e))]); let c = blend(SHADE, SNOW, clamp(0.35 + 0.65 * billows(x * 0.12, z * 0.12, 3, 4))); const steep = ease(0.86, 0.62, nn[1] + (noise(x * 0.09, z * 0.09, 9) - 0.5) * 0.16); c = blend(c, blend(hex(0x4a4c60), hex(0x7a7484), noise(x * 0.2, z * 0.2, 9)), steep * 0.95); ids.set(k, s.corner([x, h, z], nn, c)); } return ids.get(k); };
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) { if (hole(line[i], line[j]) && hole(line[i + 1], line[j + 1])) continue; const a = corner(i, j), b = corner(i + 1, j), c = corner(i + 1, j + 1), d = corner(i, j + 1); (i + j) % 2 ? s.s.idx.push(a, d, b, b, d, c) : s.s.idx.push(a, d, c, a, c, b); }
  K.save(m, { ground: null, far: 14 });
});
make('ice', (m) => {
  const R = dice(909), cracks = []; for (let i = 0; i < 26; i++) { let x = R.of(-8, 8), z = R.of(-7, 7), a = R.of(0, TAU); const w = i < 9 ? 1.4 : 0.7; for (let j = 0; j < 5 + R() * 8; j++) { const l = R.of(0.5, 1.3), X = x + cos(a) * l, Z = z + sin(a) * l; cracks.push([x, z, X, Z, w * (1 - j * 0.07)]); if (R() < 0.35) { const b = a + R.of(0.6, 1.2) * (R() < 0.5 ? -1 : 1); cracks.push([X, Z, X + cos(b) * l * 0.8, Z + sin(b) * l * 0.8, w * 0.5]); } a += R.of(-0.55, 0.55); x = X; z = Z; } }
  const skates = Array.from({ length: 22 }, () => [R.of(-6, 6), R.of(-5, 5), R.of(1.5, 5), R.of(0, TAU), R.of(0.8, 2.6)]);
  const cell = Array.from({ length: 64 }, () => []), slot = (x) => min(7, max(0, floor((x + 10) / 2.5))); cracks.forEach((c) => { const a0 = slot(min(c[0], c[2]) - 0.1), a1 = slot(max(c[0], c[2]) + 0.1), b0 = slot(min(c[1], c[3]) - 0.1), b1 = slot(max(c[1], c[3]) + 0.1); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) cell[a * 8 + b].push(c); });
  // a picture from above: colour, and how frosted it is (the shine goes where the frost is not)
  const size = 768, rgb = Buffer.alloc(size * size * 3);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const p = [frozenLake.x + (i / size - 0.5) * 20, 0, frozenLake.z + (j / size - 0.5) * 20];
    const x = p[0] - frozenLake.x, z = p[2] - frozenLake.z, r = lakeFar(p[0], p[2]), deep = billows(x * 0.22, z * 0.22, 3, 4), frost = ease(0.50, 0.72, billows(x * 0.55 + 4, z * 0.55, 8, 5)) * 0.75, rim = ease(0.80, 1.0, r + (noise(x * 1.7, z * 1.7, 3) - 0.5) * 0.16);
    let c = blend(hex(0x17415f), hex(0x4d8fae), deep), h = 0, rough = 0.07 + 0.05 * noise(x * 6, z * 6, 1); let line = 0; for (const [ax, az, bx, bz, w] of cell[slot(x) * 8 + slot(z)]) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = hypot(x - ax - dx * t, z - az - dz * t) + (noise(x * 9, z * 9, 2) - 0.5) * 0.02; line = max(line, ease(0.030 * w + 0.012, 0.004, d), 0.30 * ease(0.20 * w, 0, d)); }
    let cut = 0; for (const [cx, cz, rr, a0, span] of skates) { const d = abs(hypot(x - cx, z - cz) - rr), a = ((atan2(z - cz, x - cx) - a0) % TAU + TAU) % TAU; if (d < 0.02 && a < span) cut = max(cut, 0.4 * ease(0.018, 0.004, d)); }
    c = blend(c, hex(0xd9eef8), clamp(line * 0.8)); c = blend(c, hex(0xe6f1f8), cut); c = blend(c, SNOW, clamp(frost * 0.42 + rim * 0.95)); rough = mix(rough, 0.85, clamp(frost * 0.45 + rim + line * 0.3 + cut * 0.6)); h = -line * 0.004 + rim * 0.01 + frost * 0.002; 
    const dull = clamp((rough - 0.08) / 0.7), g = (v) => max(0, min(255, Math.round(255 * clamp(v) ** (1 / 2.2)))); let q = blend(c, c.map((v) => v * 1.0), 0); q = [q[0], q[1], q[2]].map((v) => v * v); // the picture is seen as light
    const light = [1.05, 0.88, 0.92]; rgb[(j * size + i) * 3] = g(q[0] * light[0]); rgb[(j * size + i) * 3 + 1] = g(q[1] * light[1]); rgb[(j * size + i) * 3 + 2] = g(q[2] * light[2]); void dull; void h;
  }
  fs.writeFileSync('assets/ice.jpg', jpeg(rgb, size, size, 84));
  // ridges of snow that the wind has left on its rim
  const s = m.stuff('snow', { rough: 0.9 }), D = dice(3); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU + D.of(-0.05, 0.05), e = lakeEdge(a) * D.of(0.985, 1.05), x = frozenLake.x + cos(a) * frozenLake.rx * e, z = frozenLake.z + sin(a) * frozenLake.rz * e; blob(s, [0, 0, 0], [D.of(0.45, 0.95), D.of(0.07, 0.16), D.of(0.22, 0.42)], (p, u, v, n) => snowy(p, n), 8, 5, 0.5, pose([x, frozenLake.y + 0.01, z], -atan2(sin(a) * frozenLake.rz, cos(a) * frozenLake.rx) + PI / 2)); }
  m.name = 'shore'; K.save(m, { ground: frozenLake.y - 0.02 });
});
// One light pine, for the hills all round; where each stands is written into the game.
make('pine', (m) => {
  const R = dice(1234), g = m.stuff('needles', { rough: 0.9 }), s = m.stuff('snow', { rough: 0.9 }), sides = 6, tall = 8;
  for (let t = 0; t < 5; t++) { const y0 = tall * (0.07 + 0.80 * t / 5), h = tall * (0.34 - 0.02 * t), r = tall * 0.225 * (1 - t / 5) ** 0.9 + 0.10, up = [0, y0 + h, 0], e = []; for (let k = 0; k < sides * 2; k++) { const b = t * 1.3 + k / sides / 2 * TAU, rr = r * (k % 2 ? 0.80 : 1.05) * R.of(0.84, 1.16); e.push([cos(b) * rr, y0 - (k % 2 ? r * 0.05 : r * 0.24) + R.of(-0.10, 0.10), sin(b) * rr]); }
    for (let k = 0; k < sides * 2; k++) { const A = e[k], B = e[(k + 1) % e.length], cover = R.of(0.50, 0.80), mid = (P) => add(mul(P, cover), mul(up, 1 - cover)), nn = unit([(A[0] + B[0]) / 2, r * 0.8, (A[2] + B[2]) / 2]), d = hex(0x1b3731), l = hex(0x33584a), c = blend(SHADE, SNOW, R.of(0.4, 1)); g.tri(B, A, mid(A), d, d, l, nn); g.tri(B, mid(A), mid(B), d, l, l, nn); s.tri(mid(B), mid(A), up, c, c, c, unit([nn[0], 1.2, nn[2]])); } }
  K.save(m, { far: 3, gain: 1.05 });
});
// the same tree for the far hills: three tiers of five sides
make('pine_far', (m) => {
  const R = dice(77), g = m.stuff('needles', { rough: 0.9 }), s = m.stuff('snow', { rough: 0.9 }), tall = 8;
  for (let t = 0; t < 3; t++) { const y0 = tall * (0.07 + 0.80 * t / 3), h = tall * (0.44 - 0.03 * t), r = tall * 0.215 * (1 - t / 3) ** 0.9 + 0.12, up = [0, y0 + h, 0], e = Array.from({ length: 5 }, (_, k) => { const b = t * 1.3 + k / 5 * TAU, rr = r * R.of(0.88, 1.12); return [cos(b) * rr, y0 - r * 0.15 + R.of(-0.1, 0.1), sin(b) * rr]; });
    for (let k = 0; k < 5; k++) { const A = e[k], B = e[(k + 1) % 5], cover = 0.64, low = (P) => add(mul(P, cover), mul(up, 1 - cover)), nn = unit([(A[0] + B[0]) / 2, r * 0.8, (A[2] + B[2]) / 2]), d = hex(0x1b3731), l = hex(0x33584a), c = blend(SHADE, SNOW, 0.7); g.tri(B, A, low(A), d, d, l, nn); g.tri(B, low(A), low(B), d, l, l, nn); s.tri(low(B), low(A), up, c, c, c, unit([nn[0], 1.2, nn[2]])); } }
  K.save(m, { far: 3, gain: 1.05 });
});
if (!want.length || want.includes('pine')) {
  const R = dice(4321), rows = []; for (let i = 0; i < 4000 && rows.length < 300; i++) { const a = R.of(0, TAU), far = 48.8 + 52 * R() ** 1.4, q = max(abs(cos(a)), abs(sin(a))), x = cos(a) / q * far, z = sin(a) / q * far; if (billows(x * 0.06, z * 0.06, 6, 3) < 0.42 || rows.some(([X, , Z]) => hypot(X - x, Z - z) < 2.6)) continue; rows.push([x, landAt(x, z) - 0.3, z, R.of(0.72, 1.5), R.of(0, TAU)]); }
  fs.writeFileSync('forest.js', `// Where the pines on the hills stand: x, y, z, size, turn. Written by art/nature.mjs from the same land.\nexport const pines = [\n${rows.map((r) => `  [${r.map((v) => +v.toFixed(2)).join(', ')}]`).join(',\n')}\n];\n`);
}
make('rim', (m) => {
  const R = dice(55), g = m.stuff('stone_dry_wall', { rough: 0.95 }), s = m.stuff('snow', { rough: 0.9 }), E = edge + 0.55;
  for (let q = 0; q < 4; q++) { const put = (a, y, o) => { const p = [[a, E], [E, -a], [-a, -E], [-E, a]][q], w = [[0, 1], [1, 0], [0, -1], [-1, 0]][q], x = p[0] + w[0] * o, z = p[1] + w[1] * o; return [x, floorAt(x, z) + y, z]; }, ry = q * PI / 2;
    for (let a = -E; a < E; a += 0.86) for (let r = 1; r < 3; r++) if (R() < 0.9) block(g, [0, 0, 0], [R.of(0.74, 0.96), 0.31, R.of(0.34, 0.5) - r * 0.05], blend(hex(0x5c6272), hex(0x98a0ae), R()), { at: pose(put(a + (r % 2) * 0.31, 0.10 + r * 0.27, R.of(-0.04, 0.04)), ry + R.of(-0.06, 0.06), 0, R.of(-0.05, 0.05)), edge: 0, rough: 0.13 });
    for (const [o, wide, high] of [[0, 0.42, 0.98], [-0.75, 0.9, 0.42], [0.9, 1.1, 0.75]]) s.sheet((u, v) => { const a = mix(-E - 0.3, E + 0.3, u), b = v * 2 - 1, k = 0.55 + 0.75 * billows(a * 0.55 + q * 9, o, 4, 3), p = put(a, 0, o + b * wide * (0.8 + 0.4 * noise(a, o, 5))); return [p[0], p[1] - 0.08 + (o === 0 ? (0.80 + 0.17 * k) * (abs(b) > 0.93 ? 0.93 : 1) + 0.10 * sqrt(max(0, 1 - b * b)) : high * k * max(0, 1 - b * b) ** 0.8), p[2]]; }, 90, 4, (p, u, v, n) => snowy(p, n), () => BELOW);
  }
  K.save(m, { ground: null, far: 2, split: 8 });
});
