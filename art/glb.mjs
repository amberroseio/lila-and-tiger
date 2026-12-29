// Writers for figures with a skeleton and for their clips, and a reader for plain PNG files.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { jpeg } from './vendor/jpeg.mjs';
import { write } from './light.mjs';

export function png(file) {
  const b = fs.readFileSync(file), wide = b.readUInt32BE(16), high = b.readUInt32BE(20), n = { 2: 3, 6: 4 }[b[25]];
  if (b[24] !== 8 || !n) throw Error(`${file}: only 8-bit RGB or RGBA`);
  const parts = [];
  for (let at = 8; at < b.length;) { const long = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + long)); at += long + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = wide * n, out = Buffer.alloc(row * high);
  for (let y = 0; y < high; y++) {
    const how = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= n ? out[y * row + x - n] : 0, u = y ? out[(y - 1) * row + x] : 0, c = x >= n && y ? out[(y - 1) * row + x - n] : 0;
      const p = a + u - c, pa = Math.abs(p - a), pu = Math.abs(p - u), pc = Math.abs(p - c);
      out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, u, a + u >> 1, pa <= pu && pa <= pc ? a : pu <= pc ? u : c][how];
    }
  }
  /** Soft between the points, 0 to 1 each. */
  return (x, y) => {
    x = Math.max(0, Math.min(wide - 1.001, x)); y = Math.max(0, Math.min(high - 1.001, y));
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, at = (q, r, k) => out[r * row + q * n + k] / 255;
    return [0, 1, 2].map((k) => (at(i, j, k) * (1 - fx) + at(i + 1, j, k) * fx) * (1 - fy) + (at(i, j + 1, k) * (1 - fx) + at(i + 1, j + 1, k) * fx) * fy);
  };
}

/** `bones`: { name, up, at }. Writes assets/NAME.bin and its pictures NAME.jpg (coat) and NAME_n.jpg (relief). */
export function figure(name, { pos, nor, uv, joints, weights, idx, bones, pictures: { wide, high, color, normal, surface }, small = 1 }) {
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], e = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), f = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (n.reduce((s, v, k) => s + v * (nor[a + k] + nor[b + k] + nor[c + k]), 0) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
  const half = (from) => { if (small === 1) return from; const w = wide / small, h = high / small, to = Buffer.alloc(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let t = 0; for (let j = 0; j < small; j++) for (let i = 0; i < small; i++) t += from[((y * small + j) * wide + x * small + i) * 3 + c]; to[(y * w + x) * 3 + c] = t / small / small; } return to; };
  // the third number of the relief follows from the other two: the roughness takes its place
  if (surface) for (let i = 0; i < wide * high; i++) normal[i * 3 + 2] = surface[i * 3 + 1];
  fs.writeFileSync(`assets/${name}.jpg`, jpeg(half(color), wide / small, high / small, 88)); fs.writeFileSync(`assets/${name}_n.jpg`, jpeg(half(normal), wide / small, high / small, 82));
  write(name, [{ name: 'coat', pos, nor, uv, bones: joints, weights, idx, lit: true }], { bones });
}
/** The clips: for each frame the turn of every bone and then the places of the bones that move, in 16 bits. */
export function motions(name, bones, clips) {
  const movers = [...clips[0].moves.keys()], keys = [], list = [];
  for (const c of clips) { const n = [...c.turns.values()][0].length; list.push({ name: c.name, seconds: c.seconds, frames: n, first: keys.length }); for (let f = 0; f < n; f++) { for (let b = 0; b < bones; b++) for (const v of c.turns.get(b)[f]) keys.push(Math.round(v * 32767)); for (const b of movers) for (const v of c.moves.get(b)[f]) keys.push(Math.round(v * 16384)); } }
  write(name, [], { clips: list, count: bones, movers, keys: Int16Array.from(keys) });
}
