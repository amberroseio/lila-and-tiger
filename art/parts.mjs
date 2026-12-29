// What the village's models share: their colours, blocks with worn edges, icicles, snow that lies on things, windows with light in them.
import { bake } from './light.mjs';
import { Model, ball, lathe, loft, noise, billows, clamp, ease, mix, blend, hex, unit, cross, add, sub, mul, dice } from './vendor/sculpt.mjs';
export * from './vendor/sculpt.mjs';
export const { sin, cos, abs, min, max, floor, hypot, sqrt, PI, atan2 } = Math, TAU = PI * 2;
export const SNOW = [0.90, 0.94, 1.0], SHADE = [0.66, 0.75, 0.92];
export const tint = (h, p, much = 0.22, f = 3) => { const c = typeof h === 'number' ? hex(h) : h, k = 1 - much / 2 + much * billows(p[0] * f, p[1] * f, p[2] * f, 3); return c.map((v) => clamp(v * k)); };
export const snowy = (p, n = [0, 1, 0]) => { const k = billows(p[0] * 1.3, p[1] * 1.3, p[2] * 1.3, 3); return blend(SHADE, SNOW, clamp(0.35 + n[1] * 0.5 + (k - 0.5) * 0.5)); };

/** Turned by three angles, about z, then x, then y, and put somewhere. */
export const pose = ([x, y, z] = [0, 0, 0], ry = 0, rx = 0, rz = 0) => (p) => {
  let [a, b, c] = p; [a, b] = [a * cos(rz) - b * sin(rz), a * sin(rz) + b * cos(rz)]; [b, c] = [b * cos(rx) - c * sin(rx), b * sin(rx) + c * cos(rx)]; [a, c] = [a * cos(ry) + c * sin(ry), -a * sin(ry) + c * cos(ry)];
  return [a + x, b + y, c + z];
};
export const both = (f, g) => (p) => f(g(p));
const id = (p) => p;
/** A block with worn edges. `rough`: how far its corners are out of true. */
export function block(s, [x, y, z], [w, h, d], col, { at = id, edge = 0, rough = 0, much = 0.25, bevel = false, only = null } = {}) {
  if (!bevel) edge = 0;
  const e = min(edge, w * 0.3, h * 0.3, d * 0.3), half = [w / 2, h / 2, d / 2];
  const corner = (i, j, k) => { const q = [x + i * half[0], y + j * half[1], z + k * half[2]]; return rough ? add(q, [0, 1, 2].map((a) => (noise(q[0] * 7 + a * 9, q[1] * 7, q[2] * 7) - 0.5) * rough)) : q; };
  const put = (i, j, k, a) => { const c = corner(i, j, k), sg = [i, j, k]; return at(c.map((v, q) => (q === a ? v : v - sg[q] * e))); };
  const paint = (p) => tint(col, p, much), mid = at([x, y, z]);
  const face = (pts) => { let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); const c = mul(pts.reduce(add), 1 / pts.length); if (n[0] * (c[0] - mid[0]) + n[1] * (c[1] - mid[1]) + n[2] * (c[2] - mid[2]) < 0) { pts = [...pts].reverse(); n = mul(n, -1); } if (only && !only(n)) return; for (let i = 1; i + 1 < pts.length; i++) s.tri(pts[0], pts[i], pts[i + 1], paint(pts[0]), paint(pts[i]), paint(pts[i + 1]), n); };
  const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const q of [-1, 1]) { face(S.map(([a, b]) => put(q, a, b, 0))); face(S.map(([a, b]) => put(a, q, b, 1))); face(S.map(([a, b]) => put(a, b, q, 2))); }
  if (edge > 0) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      face([put(a, b, -1, 0), put(a, b, 1, 0), put(a, b, 1, 1), put(a, b, -1, 1)]); face([put(a, -1, b, 0), put(a, 1, b, 0), put(a, 1, b, 2), put(a, -1, b, 2)]); face([put(-1, a, b, 1), put(1, a, b, 1), put(1, a, b, 2), put(-1, a, b, 2)]);
      for (const c of [-1, 1]) face([put(a, b, c, 0), put(a, b, c, 1), put(a, b, c, 2)]);
    }
  }
}
/** A beam between two places in a plane at `z`. */
export const beam = (s, [x1, y1], [x2, y2], z, wide, deep, col, more = {}) => block(s, [0, 0, 0], [wide, hypot(x2 - x1, y2 - y1), deep], col, { ...more, at: both(more.at ?? id, pose([(x1 + x2) / 2, (y1 + y2) / 2, z], 0, 0, atan2(x1 - x2, y2 - y1))) });
export const blob = (s, c, r, col, nu = 12, nv = 8, bumpy = 0, at = id) => { const b = ball([0, 0, 0], 1), f = (u, v) => { const q = b(u, v), k = 1 + (noise(q[0] * 2.3 + c[0], q[1] * 2.3 + c[1], q[2] * 2.3 + c[2]) - 0.5) * bumpy; return at([c[0] + q[0] * r[0] * k, c[1] + q[1] * r[1] * k, c[2] + q[2] * r[2] * k]); }; f.middle = () => at(c); s.sheet(f, nu, nv, typeof col === 'function' ? col : (p) => tint(col, p)); };
export const spun = (s, rows, col, sides = 14, at = id, smooth = false) => { const l = lathe(rows, smooth), f = (u, v) => at(l(u, v)), ys = rows.map((r) => r[1]); f.middle = () => at([0, (min(...ys) + max(...ys)) / 2, 0]); s.sheet(f, sides, (rows.length - 1) * (smooth ? 2 : 1), typeof col === 'function' ? col : (p) => tint(col, p)); };
export const tube = (s, pts, r, col, sides = 6, at = id) => { const n = pts.length - 1; const spot = (v) => { const q = min(floor(v * n), n - 1), k = v * n - q, a = pts[max(q - 1, 0)], b = pts[q], c = pts[q + 1], d = pts[min(q + 2, n)]; return b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * k + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * k * k + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * k ** 3)); }; const f = (u, v) => { const w = unit(sub(spot(min(v + 0.02, 1)), spot(max(v - 0.02, 0)))), a = unit(cross(w, abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(w, a), R = typeof r === 'function' ? r(v) : r; return at(add(spot(v), add(mul(a, cos(u * TAU) * R), mul(b, sin(u * TAU) * R)))); }; s.sheet(f, sides, n * 2, typeof col === 'function' ? col : (p) => tint(col, p), (p, u, v) => sub(p, at(spot(v ?? 0.5)))); };
export const icicle = (s, [x, y, z], long, wide = 0.022) => { const n = 5, c = [0.75, 0.88, 1.0]; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2, N = unit([cos(m), -0.1, sin(m)]); s.tri([x + cos(b) * wide, y, z + sin(b) * wide], [x + cos(a) * wide, y, z + sin(a) * wide], [x, y - long, z], c, c, [0.95, 0.98, 1], N); } };
/** Snow that lies on a flat top, thickest in the middle, over its edges a little. */
export const cap = (s, [x, y, z], [w, h, d], at = id, nu = 6, nv = 6) => { const f = (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, r = max(0, 1 - a ** 6) * max(0, 1 - b ** 6), X = x + a * w / 2, Z = z + b * d / 2; return at([X, y - h * 0.35 + h * 1.35 * r ** 0.45 * (0.72 + 0.56 * noise(X * 2.1, Z * 2.1, x)), Z]); }; s.sheet(f, nu, nv, (p, u, v, n) => snowy(p, n), () => { const a = at([x, y, z]), b = at([x, y + 1, z]); return sub(b, a); }); };
/** Takes out triangles without area, turns those that run against their normals, and gives a corner without a normal that of its faces. */
function tidy(s) {
  const at = (i) => s.pos.slice(i * 3, i * 3 + 3), own = new Map(), idx = [];
  for (let k = 0; k < s.idx.length; k += 3) {
    const t = [s.idx[k], s.idx[k + 1], s.idx[k + 2]], [a, b, c] = t.map(at), f = cross(sub(b, a), sub(c, a)), big = hypot(...f); if (!(big > 2e-7)) continue;
    let sum = 0; for (const i of t) { const n = s.nor.slice(i * 3, i * 3 + 3), d = n[0] * f[0] + n[1] * f[1] + n[2] * f[2]; if (Number.isFinite(d)) sum += d; }
    const g = sum < 0 ? mul(f, -1) : f; idx.push(...(sum < 0 ? [t[0], t[2], t[1]] : t)); for (const i of t) own.set(i, add(own.get(i) ?? [0, 0, 0], g));
  }
  s.idx = idx; for (const [i, f] of own) { const n = s.nor.slice(i * 3, i * 3 + 3), l = hypot(...n), u = unit(f); if (!(l > 0.5 && l < 1.5) || n[0] * u[0] + n[1] * u[1] + n[2] * u[2] < 0) for (let k = 0; k < 3; k++) s.nor[i * 3 + k] = u[k]; }
  for (let i = 0; i < s.nor.length; i += 3) if (!(hypot(s.nor[i], s.nor[i + 1], s.nor[i + 2]) > 0.5)) { s.nor[i] = 0; s.nor[i + 1] = 1; s.nor[i + 2] = 0; }
  for (let i = 0; i < s.col.length; i++) if (!Number.isFinite(s.col[i])) s.col[i] = 0.5;
}
/** Lights the model, and writes it for the game. */
export const save = (m, opts = {}) => { m.stuffs.forEach(tidy); return bake(m, opts); };
export { Model, dice, noise, billows };
