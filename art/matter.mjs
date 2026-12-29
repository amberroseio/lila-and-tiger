// The skin of all materials: `node art/matter.mjs`. Sixteen squares in the order of matter-kinds.js, each of them a tile without a seam.
//   assets/matter_n.jpg   the slope of the relief, aside and up
//   assets/matter_c.jpg   red: tone, half is the colour of the thing itself; green: roughness, half is that of its kind
import fs from 'node:fs';
import { jpeg } from './vendor/jpeg.mjs';
import { KINDS } from '../matter-kinds.js';
const { sin, cos, abs, min, max, floor, hypot, sqrt, PI, round } = Math, T = 512, SIDE = 4;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
const round_ = (v, n) => ((v % n) + n) % n;
/** Noise with `nx` by `ny` waves in the tile. */
const waves = (u, v, nx, ny, s = 0) => { const x = u * nx, y = v * ny, i = floor(x), j = floor(y), a = x - i, b = y - j, p = a * a * a * (a * (a * 6 - 15) + 10), q = b * b * b * (b * (b * 6 - 15) + 10), h = (k, l) => hash(round_(i + k, nx), round_(j + l, ny), s); return mix(mix(h(0, 0), h(1, 0), p), mix(h(0, 1), h(1, 1), p), q); };
const cloud = (u, v, nx, ny, n, s = 0) => { let t = 0, w = 0.5, all = 0; for (let i = 0; i < n; i++) { t += waves(u, v, nx, ny, s + i) * w; all += w; w *= 0.5; nx *= 2; ny *= 2; } return t / all; };
/** Distance to the nearest and the second of `n` by `n` strewn points, in cells, and the number of the nearest. */
const cells = (u, v, n, s = 0) => { const x = u * n, y = v * n, i = floor(x), j = floor(y); let a = 9, b = 9, id = 0; for (let l = -1; l <= 1; l++) for (let k = -1; k <= 1; k++) { const p = round_(i + k, n), q = round_(j + l, n), d = hypot(i + k + hash(p, q, s) - x, j + l + hash(p, q, s + 9) - y); if (d < a) { b = a; a = d; id = hash(p, q, s + 5); } else if (d < b) b = d; } return [a, b, id]; };
const ridge = (v) => 1 - abs(v * 2 - 1);

/** For each kind: height, tone and roughness at u (across the grain) and v (along it). Heights are in tenths of the tile's width, roughly. */
const LOOKS = {
  none: () => [0, 0.5, 0.5],
  snow: (u, v) => { const soft = cloud(u, v, 5, 5, 4, 1), grain = waves(u, v, 128, 128, 2), crumb = max(0, 1 - cells(u, v, 34, 3)[0] * 2.2); return [soft * 0.13 + grain * 0.005 + crumb * 0.008, 0.40 + soft * 0.2 + (grain - 0.5) * 0.12, 0.35 + grain * 0.45]; },
  wood: (u, v) => {
    const sway = (cloud(u, v, 3, 1, 3, 4) - 0.5) * 0.22, k = u + sway; let knot = 0, bend = 0;
    for (const [x, y, r] of [[0.27, 0.31, 0.035], [0.76, 0.74, 0.026]]) { const d = hypot((u - x) * 1.0, (v - y) * 0.45) / r; knot = max(knot, ease(1.2, 0.5, d)); bend += Math.exp(-d * d * 0.10) * 0.05 * Math.sign(u - x || 1); }
    const rings = ridge(((k + bend) * 11 % 1 + 1) % 1), fibre = cloud(k, v, 96, 3, 2, 6), pore = ease(0.70, 0.86, waves(k, v, 150, 9, 8)), crack = ease(0.94, 0.99, ridge(waves(k, v, 9, 1, 11))) * ease(0.5, 0.75, waves(u, v, 5, 3, 12));
    return [rings * 0.010 + fibre * 0.020 - pore * 0.016 - crack * 0.055 - knot * 0.02, 0.52 + (rings - 0.5) * 0.20 + (fibre - 0.5) * 0.42 - pore * 0.15 - crack * 0.42 - knot * 0.26, 0.55 - rings * 0.15 + pore * 0.3 + crack * 0.3];
  },
  stone: (u, v) => { const lump = cloud(u, v, 4, 4, 6, 20), [a, b] = cells(u + lump * 0.06, v, 7, 21), chip = ease(0.02, 0.22, b - a), crack = ease(0.965, 0.995, ridge(cloud(u, v, 3, 3, 4, 25))), pit = ease(0.66, 0.8, waves(u, v, 60, 60, 24)); return [lump * 0.11 + chip * 0.014 - pit * 0.012 - crack * 0.045, 0.34 + lump * 0.34 + (waves(u, v, 110, 110, 26) - 0.5) * 0.16 - pit * 0.14 - crack * 0.25, 0.35 + lump * 0.3 + pit * 0.2]; },
  plaster: (u, v) => { const swirl = cloud(u + 0.05 * sin(v * 2 * PI), v, 3, 6, 3, 30), stroke = cloud(u + (cloud(u, v, 3, 3, 2, 34) - 0.5) * 0.3, v, 28, 5, 2, 31), sand = waves(u, v, 170, 170, 32), hole = ease(0.80, 0.9, waves(u, v, 46, 46, 33)); return [swirl * 0.12 + stroke * 0.022 + sand * 0.006 - hole * 0.012, 0.38 + swirl * 0.24 + (stroke - 0.5) * 0.14 - hole * 0.18, 0.4 + sand * 0.25]; },
  clay: (u, v) => { const lump = cloud(u, v, 6, 6, 5, 40), pit = ease(0.68, 0.82, waves(u, v, 72, 72, 41)); return [lump * 0.10 - pit * 0.016, 0.33 + lump * 0.36 - pit * 0.18, 0.4 + lump * 0.3]; },
  bark: (u, v) => { const k = u + (cloud(u, v, 4, 3, 3, 50) - 0.5) * 0.16, plate = ridge(cloud(k, v, 10, 2, 2, 51)), split = ease(0.55, 0.95, plate), flake = cloud(u, v, 26, 12, 3, 53); return [-split * 0.085 + flake * 0.045, 0.66 - split * 0.42 + (flake - 0.5) * 0.30, 0.5 + split * 0.2]; },
  cloth: (u, v) => { const n = 40, x = u * n, y = v * n, over = (floor(x) + floor(y)) % 2, a = sqrt(max(0, sin((x % 1) * PI))), b = sqrt(max(0, sin((y % 1) * PI))), h = over ? a * (0.65 + 0.35 * b) : b * (0.65 + 0.35 * a), twist = 0.5 + 0.5 * sin((over ? y * 5 + x * 3 : x * 5 + y * 3) * 2 * PI), fuzz = waves(u, v, 200, 200, 60); return [h * 0.012 + twist * 0.0016 + fuzz * 0.002, 0.26 + h * 0.30 + (fuzz - 0.5) * 0.16, 0.4 + fuzz * 0.3]; },
  iron: (u, v) => { const [a] = cells(u, v, 9, 70), dent = min(1, a * a * 1.3), rust = ease(0.52, 0.72, cloud(u, v, 5, 5, 5, 71)), g = waves(u, v, 140, 140, 73); return [dent * 0.030 + rust * g * 0.008, 0.52 - rust * 0.2 + (g - 0.5) * 0.08, 0.32 + rust * 0.6]; },
  brass: (u, v) => { const scratch = ease(0.90, 0.99, waves(u, v, 180, 5, 80)) + ease(0.92, 0.99, waves(u + 0, v, 6, 160, 81)), dull = cloud(u, v, 5, 5, 4, 82); return [dull * 0.03 - scratch * 0.003, 0.36 + dull * 0.28 - scratch * 0.08, 0.15 + dull * 0.6 + scratch * 0.15]; },
  glass: (u, v) => { const flow = cloud(u, v, 3, 3, 3, 90), smear = ease(0.5, 0.8, cloud(u, v, 5, 5, 5, 92)); return [flow * 0.10, 0.5 + (smear - 0.3) * 0.2, 0.2 + smear * 0.7]; },
  leaves: (u, v) => { const [a, b] = cells(u, v, 16, 100), strand = cloud(u + (waves(u, v, 7, 7, 103) - 0.5) * 0.12, v, 60, 12, 2, 102); return [ease(0, 0.5, b - a) * 0.022 + strand * 0.030, 0.26 + ease(0, 0.5, b - a) * 0.18 + strand * 0.34, 0.3 + strand * 0.4]; },
  paint: (u, v) => { const brush = cloud(u, v, 70, 3, 2, 110), wear = ease(0.66, 0.78, cloud(u, v, 6, 4, 5, 112)), run = cloud(u, v, 5, 3, 3, 113); return [brush * 0.012 - wear * 0.012 + run * 0.025, 0.50 + (brush - 0.5) * 0.18 - wear * 0.22, 0.30 + brush * 0.2 + wear * 0.6]; },
  straw: (u, v) => { const k = u + (cloud(u, v, 6, 4, 2, 120) - 0.5) * 0.07, s = cloud(k, v, 64, 3, 2, 121), lock = cloud(k, v, 14, 2, 2, 123); return [s * 0.026 + lock * 0.035, 0.24 + s * 0.34 + lock * 0.18, 0.3 + s * 0.4]; },
  wax: (u, v) => { const [a] = cells(u, v, 40, 130), soft = cloud(u, v, 5, 5, 3, 131); return [soft * 0.05 + min(1, a * 1.4) * 0.004, 0.42 + soft * 0.16, 0.35 + soft * 0.3]; },
  paper: (u, v) => { const f = cloud(u + v, v - u, 48, 48, 2, 140), fold = cloud(u, v, 4, 4, 3, 142); return [f * 0.005 + fold * 0.05, 0.42 + f * 0.10 + fold * 0.06, 0.35 + f * 0.3]; }
};

const wide = T * SIDE, slopes = Buffer.alloc(wide * wide * 3, 128), looks = Buffer.alloc(wide * wide * 3, 128), byte = (v) => round(clamp(v) * 255);
KINDS.forEach(({ name }, k) => {
  const look = LOOKS[name], high = new Float32Array(T * T), tone = new Float32Array(T * T), rough = new Float32Array(T * T), X0 = (k % SIDE) * T, Y0 = floor(k / SIDE) * T;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) [high[y * T + x], tone[y * T + x], rough[y * T + x]] = look(x / T, y / T);
  // the mean of the tone is one half, so that a thing keeps the colour it was given
  const shift = 0.5 - tone.reduce((a, v) => a + v, 0) / tone.length, even = 0.5 - rough.reduce((a, v) => a + v, 0) / rough.length, h = (x, y) => high[round_(y, T) * T + round_(x, T)];
  let steep = 0;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // heights are parts of the tile's width
    const gx = (h(x - 1, y) - h(x + 1, y)) * T / 2, gy = (h(x, y - 1) - h(x, y + 1)) * T / 2, l = hypot(gx, gy, 1), at = ((Y0 + y) * wide + X0 + x) * 3;
    steep += hypot(gx, gy);
    slopes[at] = byte(0.5 + gx / l / 2); slopes[at + 1] = byte(0.5 + gy / l / 2); slopes[at + 2] = 255;
    looks[at] = byte(tone[y * T + x] + shift); looks[at + 1] = byte(rough[y * T + x] + even); looks[at + 2] = 128;
  }
  console.log(name.padEnd(9), 'mean slope', (steep / T / T).toFixed(2));
});
fs.writeFileSync('assets/matter_n.jpg', jpeg(slopes, wide, wide, 86)); fs.writeFileSync('assets/matter_c.jpg', jpeg(looks, wide, wide, 80));
for (const f of ['n', 'c']) console.log(`matter_${f}.jpg`, round(fs.statSync(`assets/matter_${f}.jpg`).size / 1024), 'KB');
