import * as THREE from './vendor/three.module.min.js';
import { readModel } from './model-file.js';
import { KINDS, WAYS, wayOf } from './matter-kinds.js';

const files = new Map();
/** One file from assets/, read once however often it is asked for. */
export function loadModel(name) {
  if (!files.has(name)) files.set(name, fetch(new URL(`./assets/${name}.bin`, import.meta.url)).then(answer => {
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.arrayBuffer();
  }).then(readModel).catch(error => {
    // so that "Try again" asks for it again
    files.delete(name);
    throw error;
  }));
  return files.get(name);
}

export const kindAt = (part, i) => part.color[i * 4 + 3] + 256 * part.position[i * 4 + 3];

export function geometryOf(part) {
  if (part.geometry) return part.geometry;
  const geometry = new THREE.BufferGeometry(), points = new Float32Array(part.corners * 3), k = part.scale / 32767;
  for (let i = 0; i < part.corners; i++) for (let a = 0; a < 3; a++) points[i * 3 + a] = part.position[i * 4 + a] * k;
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  // three numbers in every four bytes
  const threes = array => new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(array, 4), 3, 0, true);
  geometry.setAttribute('color', threes(part.color));
  if (part.normal) geometry.setAttribute('normal', threes(part.normal));
  // what it is made of, and how much sun gets there
  if (part.normal && !part.uv) {
    const kind = new Uint16Array(part.corners), open = new Uint8Array(part.corners);
    for (let i = 0; i < part.corners; i++) {
      kind[i] = kindAt(part, i);
      open[i] = part.normal[i * 4 + 3] * 2;
    }
    geometry.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    geometry.setAttribute('open', new THREE.BufferAttribute(open, 1, true));
  }
  if (part.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2, true));
  if (part.bones) {
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(part.bones, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4, true));
  }
  geometry.setIndex(new THREE.BufferAttribute(part.index, 1));
  return part.geometry = geometry;
}

/** All parts of a model with one material. */
export async function standing(name, material) {
  const model = await loadModel(name), group = new THREE.Group();
  for (const part of model.parts) {
    const mesh = new THREE.Mesh(geometryOf(part), material);
    mesh.userData.part = part;
    group.add(mesh);
  }
  return group;
}

/** One mesh from several parts of a model, each with a colour and a place of its own: [name, colour, matrix]. */
export function compose(model, list, material) {
  const points = [], normals = [], colors = [], kinds = [], index = [], v = new THREE.Vector3(), turn = new THREE.Matrix3(), tint = new THREE.Color();
  for (const [name, color = '#ffffff', matrix = new THREE.Matrix4()] of list) {
    const part = model.parts.find(p => p.name === name), k = part.scale / 32767, first = points.length / 3;
    turn.getNormalMatrix(matrix);
    tint.set(color);
    const strength = [tint.r, tint.g, tint.b].map(Math.sqrt);
    // a thing that lies on its side has its grain lying too
    const ways = WAYS.map(way => wayOf(v.fromArray(way).applyMatrix3(turn).normalize().toArray()) * 16);
    for (let i = 0; i < part.corners; i++) {
      const kind = kindAt(part, i);
      kinds.push(kind - (kind & 240) + (KINDS[kind & 15].grain ? ways[kind >> 4 & 15] : 0));
      v.fromArray(part.position, i * 4).multiplyScalar(k).applyMatrix4(matrix);
      points.push(v.x, v.y, v.z);
      v.fromArray(part.normal, i * 4).applyMatrix3(turn).normalize();
      normals.push(v.x, v.y, v.z);
      for (let a = 0; a < 3; a++) colors.push(part.color[i * 4 + a] / 255 * strength[a]);
    }
    for (const i of part.index) index.push(i + first);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('kind', new THREE.Uint16BufferAttribute(kinds, 1));
  geometry.setIndex(index);
  return new THREE.Mesh(geometry, material);
}

export const put = (x = 0, y = 0, z = 0, turn = 0, size = 1, roll = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, roll, 'YXZ')), new THREE.Vector3().setScalar(size));

const loader = new THREE.TextureLoader();
export async function picture(name, { color = false, repeat = false, smooth = 4, mips = true, flip = false } = {}) {
  const texture = await loader.loadAsync(new URL(`./assets/${name}`, import.meta.url).href);
  texture.flipY = flip;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = smooth;
  if (!mips) { texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter; }
  return texture;
}

/**
 * A lighter copy of a geometry: corners that lie together in a cell become one, and triangles that vanish are left out. Made while loading,
 * so that it costs no file. Corners meet in the same place on both sides of a seam, so nothing gapes.
 */
export function thin(geometry, cell) {
  const { position, color, normal, uv, kind, open, skinIndex, skinWeight } = geometry.attributes, from = geometry.index.array, count = position.count;
  // pieces of the picture on the skin stay apart
  const piece = new Int32Array(count).map((_, i) => i), top = i => { while (piece[i] !== i) i = piece[i] = piece[piece[i]]; return i; };
  if (uv) for (let i = 0; i < from.length; i += 3) { const a = top(from[i]); piece[top(from[i + 1])] = a; piece[top(from[i + 2])] = a; }
  const cells = new Map(), corners = new Map(), kindsSeen = new Map(), P = position.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const cellOf = new Int32Array(count), sums = [];
  for (let i = 0; i < count; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], key = (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    let id = cells.get(key);
    if (id === undefined) { cells.set(key, id = sums.length); sums.push([0, 0, 0, 0, i]); }
    const s = sums[id];
    s[0] += x; s[1] += y; s[2] += z; s[3]++;
    cellOf[i] = id;
  }
  const made = [], index = [];
  // corners of two materials do not melt together
  const kindNumber = k => kindsSeen.get(k) ?? kindsSeen.set(k, kindsSeen.size).size - 1;
  const corner = (i, side) => {
    const id = cellOf[i], key = id * 8 + side + (uv ? top(i) * 2097152 * 8 : kind ? kindNumber(kind.getX(i)) * 2097152 * 8 : 0);
    let at = corners.get(key);
    if (at === undefined) { corners.set(key, at = made.length); made.push({ id, first: i, n: 0, o: 0, c: [0, 0, 0], m: [0, 0, 0], u: [0, 0] }); }
    const q = made[at];
    q.n++;
    q.c[0] += color.getX(i); q.c[1] += color.getY(i); q.c[2] += color.getZ(i);
    if (normal) { q.m[0] += normal.getX(i); q.m[1] += normal.getY(i); q.m[2] += normal.getZ(i); }
    if (open) q.o += open.getX(i);
    if (uv) { q.u[0] += uv.getX(i); q.u[1] += uv.getY(i); }
    return at;
  };
  for (let i = 0; i < from.length; i += 3) {
    const [i0, i1, i2] = [from[i], from[i + 1], from[i + 2]];
    if (cellOf[i0] === cellOf[i1] || cellOf[i1] === cellOf[i2] || cellOf[i0] === cellOf[i2]) continue;
    let side = 0;
    if (!uv) {
      // walls and roofs keep their own light at a corner
      a.fromArray(P, i0 * 3); b.fromArray(P, i1 * 3).sub(a); c.fromArray(P, i2 * 3).sub(a);
      b.cross(c);
      const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z);
      side = y >= x && y >= z ? (b.y > 0 ? 0 : 1) : x > z ? (b.x > 0 ? 2 : 3) : b.z > 0 ? 4 : 5;
    }
    index.push(corner(i0, side), corner(i1, side), corner(i2, side));
  }
  const light = new THREE.BufferGeometry(), all = (size, value) => new Float32Array(made.length * size).map((_, i) => value(made[Math.floor(i / size)], i % size));
  light.setAttribute('position', new THREE.BufferAttribute(all(3, (q, k) => sums[q.id][k] / sums[q.id][3]), 3));
  light.setAttribute('color', new THREE.BufferAttribute(all(3, (q, k) => q.c[k] / q.n), 3));
  if (normal) light.setAttribute('normal', new THREE.BufferAttribute(all(3, (q, k) => q.m[k] / (Math.hypot(...q.m) || 1)), 3));
  if (uv) light.setAttribute('uv', new THREE.BufferAttribute(all(2, (q, k) => q.u[k] / q.n), 2));
  if (kind) light.setAttribute('kind', new THREE.BufferAttribute(new Uint16Array(all(1, q => kind.getX(q.first))), 1));
  if (open) light.setAttribute('open', new THREE.BufferAttribute(all(1, q => q.o / q.n), 1));
  // all corners in one place follow the same bones, else the skin opens where two pieces of its picture meet
  if (skinIndex) {
    light.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(all(4, (q, k) => skinIndex.array[sums[q.id][4] * 4 + k])), 4));
    light.setAttribute('skinWeight', new THREE.BufferAttribute(all(4, (q, k) => skinWeight.array[sums[q.id][4] * 4 + k] / 255), 4));
  }
  light.setIndex(index);
  return light;
}

const lightCopies = new Map();
/** The light copy of a part, made once for each size of cell. */
export function thinOf(part, cell) {
  const key = part.name + cell, own = lightCopies.get(part) ?? lightCopies.set(part, new Map()).get(part);
  if (!own.has(key)) own.set(key, thin(geometryOf(part), cell));
  return own.get(key);
}
