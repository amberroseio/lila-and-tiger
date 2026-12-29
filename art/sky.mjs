// The sky of the last quarter of an hour of sun, all round: `node art/sky.mjs`. Rows go from a little below the horizon to straight up.
import fs from 'node:fs';
import { clamp, ease, billows, noise } from './vendor/sculpt.mjs';
import { jpeg } from './vendor/jpeg.mjs';
import { SUN, skyAt } from './light.mjs';
const { sin, cos, max, sqrt, hypot, PI, round, exp } = Math, W = 2048, H = 512, out = Buffer.alloc(W * H * 3), flat = hypot(SUN[0], SUN[2]);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const v = 1 - (j + 0.5) / H, e = -0.10 + (PI / 2 + 0.10) * v ** 1.5, a = (i + 0.5) / W * 2 * PI, d = [cos(a) * cos(e), sin(e), sin(a) * cos(e)], up = max(0, d[1]);
  const c = skyAt([d[0], max(0, d[1]), d[2]]), sunny = max(0, (d[0] * SUN[0] + d[2] * SUN[2]) / flat / max(0.05, cos(e))), near = max(0, d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2]);
  // a band of rose above the blue shade of the earth, on the side away from the sun
  const rose = exp(-(((e - 0.20) / 0.13) ** 2)) * (1 - sunny) * 0.9; c[0] += 0.24 * rose; c[1] += 0.06 * rose; c[2] += 0.05 * rose;
  for (const [f, k] of [[900, 6], [60, 0.8], [9, 0.28]]) { const g = near ** f * k; c[0] += g; c[1] += g * 0.70; c[2] += g * 0.38; }
  // long combed clouds, high up; the low sun colours them from below
  const x = d[0] / (up + 0.16), z = d[2] / (up + 0.16), l = x * 0.80 + z * 0.60, q = -x * 0.60 + z * 0.80, bend = billows(l * 0.5, q * 0.6, 4, 3);
  const veil = ease(0.50, 0.80, billows(l * 0.42 + bend, q * 1.5 + bend * 2.2, 1, 5)) * (0.45 + 0.55 * billows(l * 1.3, q * 9 + bend * 8, 8, 3)) * ease(0.02, 0.22, up) * 0.95, body = ease(0.55, 0.85, billows(l * 0.8 + 9, q * 2.2 + bend * 3, 3, 5)) * ease(0.03, 0.12, up) * ease(0.65, 0.25, up);
  const warm = 0.35 + 0.65 * sunny, col = [0.62 + 0.75 * warm, 0.40 + 0.34 * warm, 0.50 + 0.10 * warm], low = [0.36 + 0.55 * warm, 0.29 + 0.18 * warm, 0.47];
  for (let k = 0; k < 3; k++) { let t = c[k]; t += (low[k] - t) * body * 0.62; t += (col[k] - t) * veil * 0.72; out[(j * W + i) * 3 + k] = round(clamp(sqrt(max(0, t) / 2) + (noise(i * 0.97, j * 0.93, k * 5) - 0.5) * 0.006) * 255); }
}
fs.writeFileSync('assets/sky.jpg', jpeg(out, W, H, 84));
