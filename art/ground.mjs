// The snow of the village from above, with its light: `node art/ground.mjs`. Needs the houses, firs and things built first.
//   assets/snow.jpg    96.8 m square: drifts, trodden paths, the long shadows, and pools of lamplight
//   assets/grain.jpg   a small tile of wind-blown snow that the game lays over it for the eye that comes near
//   assets/shade.bin   how much sun and how much lamplight there is at each half metre, for whoever walks there
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Tree, unit, clamp, ease, blend, billows, noise } from './vendor/sculpt.mjs';
import { jpeg } from './vendor/jpeg.mjs';
import { readModel } from '../model-file.js';
import { SUN, SUN_COLOR, skyAt } from './light.mjs';
import { cottages, cottageFloor, cottagePoint, floorAt, pathDistance, villageFirs, villageBeeches, hollies, lampPosts, snowbanks, isLakeIce, wallHeight } from '../village.js';
import { stones, tableAt, yardThings } from '../yard.js';
const { sin, cos, abs, min, max, sqrt, hypot, floor, round, PI } = Math;
const SIZE = 1536, WIDE = 96.8, CELL = WIDE / SIZE, SOFT = 384, PROBE = 194;
const place = (i, n) => (i + 0.5) / n * WIDE - WIDE / 2;

/** `all`: with what stands about too. Whoever walks there takes no notice of that, and it must not shade itself. */
function world(all_) {
  const all = [];
  const put = (name, x, y, z, turn = 0, size = 1) => { const b = fs.readFileSync(`assets/${name}.bin`), m = readModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), c = cos(turn), s = sin(turn); for (const p of m.parts) { const k = p.scale / 32767 * size, q = (i) => { const a = p.position[i * 4] * k, h = p.position[i * 4 + 1] * k, d = p.position[i * 4 + 2] * k; return [x + a * c + d * s, y + h, z - a * s + d * c]; }; for (const i of p.index) all.push(...q(i)); } };
  const shell = { north: 'west', east: 'mango' };
  for (const c of cottages) put(`house_${shell[c.id] ?? c.id}`, c.x, cottageFloor(c), c.z, c.turn);
  villageFirs.forEach((t, i) => put(i ? `fir_${i % 3 + 1}` : 'christmas_tree', t.x, floorAt(t.x, t.z), t.z, 0, i ? t.height / 8 : 1));
  villageBeeches.forEach((t, i) => put(`beech_${i % 2 + 1}`, t.x, floorAt(t.x, t.z), t.z, 0, t.height / 8));
  for (const t of hollies) put('holly', t.x, floorAt(t.x, t.z), t.z, 0, t.size);
  for (const [x, z] of lampPosts) put('lantern', x, floorAt(x, z), z);
  for (const b of snowbanks) put('bank', b.x, floorAt(b.x, b.z), b.z);
  put('rim', 0, 0, 0); put('sign', 1.8, floorAt(1.8, -14.8), -14.8);
  if (all_) {
    for (const { model, x, z, turn } of [...yardThings, tableAt]) put(model, x, floorAt(x, z), z, turn);
    for (const { x, y, z, size, turn, kind } of stones) put(`rock_${kind + 1}`, x, y, z, turn, size);
  }
  return new Tree(Float32Array.from(all));
}
const lamps = [];
for (const [x, z] of lampPosts) lamps.push([x + 0.44, z, floorAt(x, z) + 1.6, 5.2, 1]);
for (const c of cottages) { const F = c.d / 2, add = (x, z, r, k) => { const p = cottagePoint(c, x, z); lamps.push([p.x, p.z, cottageFloor(c) + 1.7, r, k]); }; add(0, F + 1.5, 6, 1.1); for (const s of [-1, 1]) { add(s * c.w * 0.315, F + 1.2, 4.2, 0.75); add(s * (c.w / 2 + 1.2), 1.19, 4.2, 0.75); add(s * c.w * 0.26, -F - 1.2, 4.2, 0.75); } }
lamps.push([villageFirs[0].x, villageFirs[0].z, floorAt(villageFirs[0].x, villageFirs[0].z) + 1.6, 6.5, 0.9]);
const lampAt = (x, z, y) => { let t = 0; for (const [X, Z, Y, R, k] of lamps) { const d = hypot(x - X, z - Z); if (d < R) { const h = max(0.3, Y - y); t += k * (1 - (d / R) ** 2) ** 2 * h / (h * h + d * d) ** 0.75 * 1.25; } } return t; };

// Wind comes from the north-west and combs the snow. Feet and sledge runners have been along the paths.
const W = [0.78, 0.62];
function height(x, z) {
  const a = x * W[0] + z * W[1], b = -x * W[1] + z * W[0], bend = 1.3 * billows(x * 0.16, z * 0.16, 3, 2);
  const path = pathDistance(x, z) + (noise(x * 0.8, z * 0.8, 2) - 0.5) * 0.7, trod = ease(1.75, 0.75, path);
  let h = 0.42 * billows(x * 0.17, z * 0.17, 1, 3) + 0.15 * (1 - abs(2 * billows(a * 0.22, b * 0.95 + bend, 5, 3) - 1)) + 0.028 * (1 - abs(2 * billows(a * 0.9, b * 4.2 + bend * 4, 7, 2) - 1));
  h = h * (1 - 0.86 * trod) - 0.13 * trod + 0.05 * ease(1.35, 1.75, path) * ease(2.5, 1.8, path);
  if (trod > 0.05) { h -= 0.035 * trod * (ease(0.09, 0.03, abs(path - 0.42))); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const u = floor(x / 0.42) + i, v = floor(z / 0.42) + j, q = hash(u, v); if (q > 0.62) continue; const X = (u + 0.2 + 0.6 * hash(u + 9, v)) * 0.42, Z = (v + 0.2 + 0.6 * hash(u, v + 9)) * 0.42, t = hash(u + 3, v + 5) * 6.28, dx = x - X, dz = z - Z, l = (dx * cos(t) + dz * sin(t)) / 0.15, w = (-dx * sin(t) + dz * cos(t)) / 0.075; h -= 0.05 * trod * ease(1.15, 0.7, hypot(l, w)); } }
  return h;
}
function hash(x, y) { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); }
const rays = Array.from({ length: 22 }, (_, i) => { const r = sqrt((i + 0.5) / 22), a = i * 2.39996; return [r * cos(a), sqrt(1 - r * r), r * sin(a)]; });

if (!isMainThread) {
  const { part, parts } = workerData, tree = world(true), bare = world(false), from = floor(part * SIZE / parts), to = floor((part + 1) * SIZE / parts), sun = new Float32Array((to - from) * SIZE);
  for (let j = from; j < to; j++) for (let i = 0; i < SIZE; i++) { const x = place(i, SIZE), z = place(j, SIZE); let n = 0; for (let k = 0; k < 3; k++) { const d = unit([SUN[0] + (hash(i + k * 7, j) - 0.5) * 0.035, SUN[1] + (hash(i, j + k * 7) - 0.5) * 0.035, SUN[2] + (hash(i + 5 * k, j + 3) - 0.5) * 0.035]); if (!tree.hits([x, floorAt(x, z) + 0.06, z], d, 90)) n++; } sun[(j - from) * SIZE + i] = n / 3; }
  const a = floor(part * SOFT / parts), b = floor((part + 1) * SOFT / parts), sky = new Float32Array((b - a) * SOFT * 3);
  for (let j = a; j < b; j++) for (let i = 0; i < SOFT; i++) { const x = place(i, SOFT), z = place(j, SOFT), o = [x, floorAt(x, z) + 0.12, z], at = ((j - a) * SOFT + i) * 3; for (const d of rays) { const hit = tree.hits(o, d, 9), c = hit ? [0.10, 0.10, 0.17].map((v) => v * (0.6 + 0.6 * min(1, hit / 5))) : skyAt(d); for (let k = 0; k < 3; k++) sky[at + k] += c[k] / rays.length; } }
  const g = floor(part * PROBE / parts), e = floor((part + 1) * PROBE / parts), high = new Float32Array((e - g) * PROBE);
  for (let j = g; j < e; j++) for (let i = 0; i < PROBE; i++) { const x = place(i, PROBE), z = place(j, PROBE); let n = 0; for (const y of [0.35, 0.75, 1.1]) if (!bare.hits([x, floorAt(x, z) + y, z], SUN, 90)) n++; high[(j - g) * PROBE + i] = n / 3; }
  parentPort.postMessage({ part, sun, sky, high });
} else {
  const parts = 4, got = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((yes, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { part, parts } }); w.on('message', yes); w.on('error', no); })));
  const join = (k, n) => { const a = new Float32Array(n); let at = 0; for (const g of got) { a.set(g[k], at); at += g[k].length; } return a; };
  const sun = join('sun', SIZE * SIZE), sky = join('sky', SOFT * SOFT * 3), high = join('high', PROBE * PROBE), rgb = Buffer.alloc(SIZE * SIZE * 3);
  const skyIn = (i, j, k) => { const x = clamp((i + 0.5) / SIZE * SOFT - 0.5, 0, SOFT - 1.001), y = clamp((j + 0.5) / SIZE * SOFT - 0.5, 0, SOFT - 1.001), a = floor(x), b = floor(y), u = x - a, v = y - b, q = (i, j) => sky[(j * SOFT + i) * 3 + k]; return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; };
  const row = new Float32Array((SIZE + 1) * (SIZE + 1)); for (let j = 0; j <= SIZE; j++) for (let i = 0; i <= SIZE; i++) { const x = place(i, SIZE), z = place(j, SIZE); row[j * (SIZE + 1) + i] = height(x, z) + floorAt(x, z); }
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = place(i, SIZE), z = place(j, SIZE), at = j * (SIZE + 1) + i, h = row[at], n = unit([clamp((h - row[at + 1]) / CELL, -0.8, 0.8), 1, clamp((h - row[at + SIZE + 1]) / CELL, -0.8, 0.8)]);
    const trod = ease(1.7, 0.8, pathDistance(x, z)), face = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2], glow = lampAt(x, z, floorAt(x, z)), o = sun[j * SIZE + i], tilt = clamp(1 + (n[1] - 1) * 1.4 - (n[0] * 0.10 - n[2] * 0.12), 0.4, 1.2);
    const base = blend([0.90, 0.93, 0.97], [0.74, 0.71, 0.74], trod * 0.8), warm = [2.0, 1.0, 0.36], wrap = [0.05, 0.09, 0.16];
    for (let k = 0; k < 3; k++) { const l = skyIn(i, j, k) * tilt + SUN_COLOR[k] * o * max(0, (face + wrap[k]) / (1 + wrap[k])) + warm[k] * glow; rgb[(j * SIZE + i) * 3 + k] = round(255 * clamp(sqrt(base[k] * l / 2))); }
  }
  fs.writeFileSync('assets/snow.jpg', jpeg(rgb, SIZE, SIZE, 82));
  const probe = Buffer.alloc(PROBE * PROBE * 2); for (let j = 0; j < PROBE; j++) for (let i = 0; i < PROBE; i++) { const x = place(i, PROBE), z = place(j, PROBE); probe[(j * PROBE + i) * 2] = round(255 * high[j * PROBE + i]); probe[(j * PROBE + i) * 2 + 1] = round(255 * min(1, lampAt(x, z, floorAt(x, z)) / 1.5)); } fs.writeFileSync('assets/shade.bin', probe);
  // the tile: everything in it comes round again at its edges
  const T = 256, wave = (x, y, kx, ky, s) => sin((x * kx + y * ky) / T * 2 * PI + s), lump = (x, y) => { let h = 0; for (let k = 0; k < 9; k++) { const a = k * 1.7; h += wave(x, y, round(5 * cos(a * 0.6 + 1)) + 1, 6 + k * 2, a + 1.6 * wave(x, y, 1 + k % 3, 1 + k % 2, k)) / (3 + k); } return h; }, tile = Buffer.alloc(T * T * 3), grain = (x, y) => hash((x + T) % T, (y + T) % T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const h = lump(x, y) * 1.5 + 0.35 * grain(x, y) + 0.45 * grain(x >> 1, (y >> 1) + 300), k = h - (lump(x + 1.5, y + 1) * 1.5 + 0.35 * grain(x + 1, y + 1) + 0.45 * grain(((x + 2) % T) >> 1, (((y + 2) % T) >> 1) + 300)), v = round(clamp(0.5 + k * 0.20, 0, 1) * 255); tile[(y * T + x) * 3] = tile[(y * T + x) * 3 + 1] = tile[(y * T + x) * 3 + 2] = v; }
  fs.writeFileSync('assets/grain.jpg', jpeg(tile, T, T, 84));
}
