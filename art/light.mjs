// The last light of Christmas Eve, reckoned once and kept in the models' own colours. A tablet then has no lamp and no shadow
// to work out: the low sun, the blue of the sky, the glow of windows and hearths are already in what it draws.
import fs from 'node:fs';
import path from 'node:path';
import { Tree, unit, cross, add, mul, dot } from './vendor/sculpt.mjs';
import { KINDS, SHINES, WAYS, WINDOW, kindOf, wayOf } from '../matter-kinds.js';
const { sin, cos, abs, min, max, sqrt, hypot, PI, round, floor } = Math;

/** Towards the sun. It stands low in the west, so that shadows are long and every drift shows. */
export const SUN = unit([-0.80, 0.36, -0.48]);
export const SUN_COLOR = [2.55, 1.52, 0.86];
/** Light goes a little way round an edge of snow, blue the furthest. */
const WRAP = [0.08, 0.13, 0.21];
export const RANGE = 2;

/** What comes from a piece of sky, or of snow, in that direction. */
export function skyAt([x, y, z]) {
  if (y < -0.02) return [0.30, 0.29, 0.42];
  const up = sqrt(max(0, y)), s = max(0, (x * SUN[0] + z * SUN[2]) / hypot(SUN[0], SUN[2])) ** 2 * (1 - up);
  return [0.36 - 0.17 * up + 0.85 * s, 0.38 - 0.06 * up + 0.32 * s, 0.62 + 0.13 * up + 0.02 * s];
}
const golden = (n) => Array.from({ length: n }, (_, i) => { const r = sqrt((i + 0.5) / n), a = i * 2.39996; return [r * cos(a), sqrt(1 - r * r), r * sin(a)]; });
const FINE = golden(30), hash = (i) => { const s = sin(i * 12.9898) * 43758.5453; return s - floor(s); };
/** The light that arrives at `p` with normal `n`. `lamps`: { at, color, reach, size }. `inside`: a room, no sun and no sky. */
export function lit(tree, p, n, { lamps = [], sun = SUN, inside = null, ways = FINE, far = 12, soft = 3, seed = 0, turn = 0 } = {}) {
  const t = unit(abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, t), o = add(p, mul(n, 0.012)), sum = [0, 0, 0], ct = cos(turn), st = sin(turn);
  for (const w of ways) {
    const d = [0, 1, 2].map((k) => t[k] * w[0] + n[k] * w[1] + b[k] * w[2]), hit = tree.hits(o, d, inside ? 1.6 : far);
    let c;
    if (inside) { const k = hit ? 0.35 + 0.65 * hit / 1.6 : 1; c = inside.map((v) => v * k); }
    else if (hit) { const k = min(1, hit / 5); c = [0.075 + 0.10 * k, 0.072 + 0.10 * k, 0.10 + 0.17 * k]; }
    else c = skyAt([d[0] * ct + d[2] * st, d[1], -d[0] * st + d[2] * ct]);
    for (let k = 0; k < 3; k++) sum[k] += c[k] / ways.length;
  }
  if (!inside) {
    const s = dot(n, sun);
    if (s > -0.21) { let open = 0; for (let i = 0; i < soft; i++) { const j = [0, 1, 2].map((k) => (hash(seed * 3.1 + i * 7.7 + k) - 0.5) * 0.045); if (!tree.hits(o, unit(add(sun, j)), 90)) open++; } open /= soft; sum.open = open; for (let k = 0; k < 3; k++) sum[k] += SUN_COLOR[k] * open * max(0, (s + WRAP[k]) / (1 + WRAP[k])); }
  }
  for (const [i, l] of lamps.entries()) {
    const to = [l.at[0] - p[0], l.at[1] - p[1], l.at[2] - p[2]], d = hypot(...to); if (d > l.reach) continue;
    const dir = mul(to, 1 / d), s = max(0, dot(n, dir) * 0.85 + 0.15); if (s <= 0) continue;
    let open = 0; const many = l.size ? 4 : 1;
    for (let q = 0; q < many; q++) { const aim = l.size ? [0, 1, 2].map((k) => l.at[k] + (hash(seed * 1.7 + q * 5.3 + k * 2.9 + i) - 0.5) * l.size) : l.at, v = [aim[0] - o[0], aim[1] - o[1], aim[2] - o[2]], L = hypot(...v); if (!tree.hits(o, mul(v, 1 / L), max(0.01, L - (l.free ?? 0.18)))) open++; }
    const fall = (1 - (d / l.reach) ** 2) ** 2 / (0.35 + d * d * 0.55); for (let k = 0; k < 3; k++) sum[k] += l.color[k] * s * fall * open / many;
  }
  return sum;
}

export const soup = (stuffs) => { const t = []; for (const s of stuffs) if (!s.glow && !s.open) for (const i of s.idx) t.push(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); return t; };
/** Long triangles have too few corners to hold a shadow: they are cut in half until none is longer than `most`. */
function cut(s, most) {
  const { pos, nor, col } = s, out = [], mids = new Map(), stack = []; for (let i = 0; i < s.idx.length; i += 3) stack.push([s.idx[i], s.idx[i + 1], s.idx[i + 2]]);
  const d = (a, b) => hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  const mid = (a, b) => { const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (!mids.has(key)) { for (const v of [pos, col]) for (let k = 0; k < 3; k++) v.push((v[a * 3 + k] + v[b * 3 + k]) / 2); const n = unit([0, 1, 2].map((k) => nor[a * 3 + k] + nor[b * 3 + k])); nor.push(...n); mids.set(key, pos.length / 3 - 1); } return mids.get(key); };
  while (stack.length) { const [a, b, c] = stack.pop(), l = [d(a, b), d(b, c), d(c, a)], m = max(...l); if (m <= most) { out.push(a, b, c); continue; } const [x, y, z] = m === l[0] ? [a, b, c] : m === l[1] ? [b, c, a] : [c, a, b], q = mid(x, y); stack.push([x, q, z], [q, y, z]); }
  s.idx = out;
}

/** For every corner what its piece is made of, which way the grain runs in it, and a number of the piece: 4, 4 and 8 bits. */
function matterOf(s) {
  const k = kindOf(s.name) === 9 && s.glow ? 10 : kindOf(s.name), n = s.pos.length / 3, out = new Uint16Array(n).fill(k); if (s.glow && !KINDS[k].grain) return out.fill(k + 16 * (/window/.test(s.name) ? WINDOW : SHINES)); if (!KINDS[k].grain) return out;
  // corners in one place belong together, and so do those of one triangle: that makes a board
  const own = new Map(), top = new Int32Array(n), up = (i) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
  for (let i = 0; i < n; i++) { const key = [0, 1, 2].map((a) => round(s.pos[i * 3 + a] * 2000)).join(); if (!own.has(key)) own.set(key, i); top[i] = own.get(key); }
  for (let i = 0; i < s.idx.length; i += 3) { const a = up(s.idx[i]); top[up(s.idx[i + 1])] = a; top[up(s.idx[i + 2])] = a; }
  const pieces = new Map(); for (const i of new Set(s.idx)) { const t = up(i); if (!pieces.has(t)) pieces.set(t, []); pieces.get(t).push(i); }
  let number = 0;
  for (const list of pieces.values()) {
    const mid = [0, 1, 2].map((a) => list.reduce((t, i) => t + s.pos[i * 3 + a], 0) / list.length); let best = [0, 1, 0], long = -1;
    for (const w of WAYS) { let low = 1e9, high = -1e9; for (const i of list) { const d = [0, 1, 2].reduce((t, a) => t + (s.pos[i * 3 + a] - mid[a]) * w[a], 0); low = min(low, d); high = max(high, d); } if (high - low > long * 1.02) { long = high - low; best = w; } }
    // a slanting beam is longest from corner to corner: the mean of its squares tells the way better
    let v = best; for (let r = 0; r < 24; r++) { const t = [0, 0, 0]; for (const i of list) { const q = [0, 1, 2].map((a) => s.pos[i * 3 + a] - mid[a]), d = dot(q, v); for (let a = 0; a < 3; a++) t[a] += q[a] * d; } if (!(hypot(...t) > 1e-9)) break; v = unit(t); }
    const code = k + 16 * wayOf(v) + 256 * (number++ * 37 % 256); for (const i of list) out[i] = code;
  }
  return out;
}

/**
 * Lights every corner and writes assets/NAME.bin: a line of JSON, then numbers. A part has places in 16 bits and colours in 8 (their
 * root, so that the dark keeps its steps). In the fourth number of each lie its material, the number of its piece and how much sun it gets. Parts named in `keep` stay unlit and get normals: the game lights them. Those in `apart` are lit,
 * but stay parts of their own: the game grows leaves or needles from them.
 */
export function bake(m, { turn = 0, lamps = [], inside = null, most = 0, ground = 0, far, ways, gain = 1, keep = [], split = null, drop = true, apart = [] } = {}) {
  const c = cos(-turn), s0 = sin(-turn), sun = [SUN[0] * c + SUN[2] * s0, SUN[1], -SUN[0] * s0 + SUN[2] * c], parts = [];
  if (most) m.stuffs.forEach((s) => { if (!s.glow && s.idx.length) cut(s, most); });
  const tris = soup(m.stuffs); if (ground !== null) for (const q of [[-60, 60, 60, 60, 60, -60], [-60, 60, 60, -60, -60, -60]]) tris.push(q[0], ground, q[1], q[2], ground, q[3], q[4], ground, q[5]);
  const tree = new Tree(Float32Array.from(tris));
  for (const s of m.stuffs) {
    if (!s.idx.length) continue; const n = s.pos.length / 3, light = !s.glow && !keep.includes(s.name), col = new Float32Array(n * 3), kinds = matterOf(s), sunny = new Uint8Array(n), dead = new Uint8Array(n), used = new Set(s.idx);
    for (const i of used) { const p = s.pos.slice(i * 3, i * 3 + 3), nn = s.nor.slice(i * 3, i * 3 + 3); let l = [1, 1, 1]; if (s.glow) sunny[i] = 127 * (lit(tree, p, nn, { sun, inside, ways: [] }).open ?? 0); if (light) { l = lit(tree, p, nn, { lamps, sun, inside, far, ways, seed: i % 977, turn }); sunny[i] = 127 * (l.open ?? 0); if (max(...l) < 0.012 || (ground !== null && p[1] < ground - 0.3)) dead[i] = 1; } for (let k = 0; k < 3; k++) col[i * 3 + k] = s.col[i * 3 + k] * s.color[k] * (light ? l[k] * gain : s.glow ? s.glow * 1.5 : 1); }
    const idx = []; for (let i = 0; i < s.idx.length; i += 3) if (!drop || !(dead[s.idx[i]] && dead[s.idx[i + 1]] && dead[s.idx[i + 2]])) idx.push(s.idx[i], s.idx[i + 1], s.idx[i + 2]);
    const kind = apart.includes(s.name) ? s.name : light || s.glow ? 'baked' : s.name; let part = parts.find((q) => q.name === kind); if (!part) parts.push(part = { name: kind, pos: [], col: [], nor: [], kind: [], sunny: [], idx: [], lit: !light && !s.glow });
    const first = part.pos.length / 3; for (const v of s.pos) part.pos.push(v); for (const v of col) part.col.push(v); for (const v of s.nor) part.nor.push(v); for (const v of kinds) part.kind.push(v); for (const v of sunny) part.sunny.push(v); for (const i of idx) part.idx.push(i + first);
  }
  return write(m.name, split ? parts.flatMap((p) => cutUp(p, split)) : parts);
}
/** One part for each `n`th of the circle, so that the camera can leave out what is behind it. */
function cutUp(p, n) {
  const out = Array.from({ length: n }, (_, i) => ({ ...p, name: `${p.name}_${i}`, idx: [] }));
  for (let t = 0; t < p.idx.length; t += 3) { const i = p.idx[t] * 3; out[floor((Math.atan2(p.pos[i + 2], p.pos[i]) / PI / 2 + 0.5) * n) % n].idx.push(p.idx[t], p.idx[t + 1], p.idx[t + 2]); }
  return out.filter((q) => q.idx.length);
}
/** `parts`: { name, pos, col, nor?, uv?, idx, lit? }, colours as light. */
export function write(name, parts, more = {}) {
  const { keys, ...others } = more, head = { parts: [], ...others }, chunks = []; let size = 0, count = 0;
  const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = size, pad = -b.length & 3; chunks.push(b, Buffer.alloc(pad)); size += b.length + pad; return at; };
  for (const p of parts) {
    const big = p.pos.reduce((a, v) => max(a, abs(v)), 0.001), seen = new Map(), order = [], idx = [];
    for (let t = 0; t < p.idx.length; t += 3) {
      const tri = [0, 1, 2].map((k) => { const i = p.idx[t + k], q = [0, 1, 2].map((a) => round(p.pos[i * 3 + a] / big * 32767)), cc = p.col ? [0, 1, 2].map((a) => max(0, min(255, round(sqrt(max(0, p.col[i * 3 + a]) / RANGE) * 255)))) : [], nn = p.nor ? [0, 1, 2].map((a) => round(p.nor[i * 3 + a] * 127)) : [], more = p.kind ? [p.kind[i], p.sunny[i]] : [0, 0], uv = p.uv ? [round(p.uv[i * 2] * 65535), round(p.uv[i * 2 + 1] * 65535)] : [], bw = p.bones ? [p.bones.slice(i * 4, i * 4 + 4), p.weights.slice(i * 4, i * 4 + 4)] : null, key = [...q, ...cc.map((v) => v >> 1), ...nn.map((v) => v >> 3), more[0], more[1] >> 4, ...uv, ...(bw ? bw[0] : [])].join(); let at = seen.get(key); if (at === undefined) { at = order.length; seen.set(key, at); order.push([q, cc, nn, uv, bw, more]); } return at; });
      if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(...tri);
    }
    const n = order.length, P = new Int16Array(n * 4), C = new Uint8Array(n * 4), N = p.nor ? new Int8Array(n * 4) : null, U = p.uv ? new Uint16Array(n * 2) : null, B = p.bones ? new Uint8Array(n * 4) : null, G = p.bones ? new Uint8Array(n * 4) : null;
    order.forEach(([q, c, nn, uv, bw, more], i) => { if (bw) { B.set(bw[0], i * 4); const w = bw[1].map((v) => round(v * 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; G.set(w, i * 4); } P.set(q, i * 4); C.set(c, i * 4); N?.set(nn, i * 4); if (p.kind) { C[i * 4 + 3] = more[0] & 255; P[i * 4 + 3] = more[0] >> 8; N[i * 4 + 3] = more[1]; } U?.set(uv, i * 2); });
    head.parts.push({ name: p.name, scale: big, corners: n, count: idx.length, wide: n > 65535, pos: put(P), col: put(C), ...(N && { nor: put(N) }), ...(U && { uv: put(U) }), ...(B && { bones: put(B), weights: put(G) }), idx: put(n > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx)) }); count += idx.length / 3;
  }
  if (keys) head.motion = { at: put(keys), count: keys.length };
  let json = JSON.stringify(head); json += ' '.repeat(-(json.length + 4) & 3); const size4 = Buffer.alloc(4); size4.writeUInt32LE(json.length);
  const all = Buffer.concat([size4, Buffer.from(json), ...chunks]); fs.mkdirSync('assets', { recursive: true }); fs.writeFileSync(path.join('assets', `${name}.bin`), all);
  console.log(name.padEnd(16), String(count).padStart(6), 'triangles', String(round(all.length / 1024)).padStart(5), 'KB', head.parts.map((p) => p.name).join(' '));
}
