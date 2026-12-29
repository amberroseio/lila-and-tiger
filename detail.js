import * as THREE from './vendor/three.module.min.js';
import { thin } from './models.js';

// Levels of detail for every model. A lighter copy melts together all corners that share a cell; it takes over as soon as such a cell
// is only a few pixels wide on the screen, so the change is hard to see on any screen and at any size of the thing.
/**
 * How far one sees detail: every distance at which something gets lighter or is left out goes with it. The game starts with the full one
 * and lowers it by itself on a device that cannot keep up.
 */
export const range = { value: 1 };

const CELLS = [.03, .06, .12, .26, .5];
const copies = new WeakMap(), nothing = new THREE.BufferGeometry();
nothing.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
nothing.setAttribute('color', new THREE.Float32BufferAttribute([], 3));
nothing.setIndex([]);

/** [{ geometry, cell }], from the full one to the lightest. Copies that would save little are left out. */
export function levelsOf(geometry, cells = CELLS) {
  const key = cells.join(), own = copies.get(geometry) ?? copies.set(geometry, new Map()).get(geometry);
  if (own.has(key)) return own.get(key);
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  const levels = [{ geometry, cell: 0 }];
  for (const cell of cells) {
    if (cell > geometry.boundingSphere.radius * .4 || levels[levels.length - 1].geometry.index.count < 120) break;
    const light = thin(geometry, cell);
    if (!light.index.count || light.index.count > levels[levels.length - 1].geometry.index.count * .8) continue;
    if (geometry.attributes.skinIndex) light.boundingSphere = geometry.boundingSphere;
    levels.push({ geometry: light, cell });
  }
  own.set(key, levels);
  return levels;
}

export function makeDetail() {
  const things = [], crowds = [], finest = 1.5, eye = new THREE.Vector3(), ahead = new THREE.Vector3(), scale = new THREE.Vector3(), way = new THREE.Vector3();
  let focal = 700, turnOf = 0, pixels = finest;

  /** One thing that stands or moves by itself. `least`: the finest level that this device draws. */
  function watch(mesh, { cells = CELLS, least = 0 } = {}) {
    const levels = levelsOf(mesh.geometry, cells);
    mesh.userData.level = Math.min(least, levels.length - 1);
    mesh.userData.watched = true;
    mesh.geometry = levels[mesh.userData.level].geometry;
    things.push({ mesh, levels, least: mesh.userData.level, box: null, r: levels[0].geometry.boundingSphere.radius, center: levels[0].geometry.boundingSphere.center });
  }

  function look(thing) {
    const { mesh, levels, least, r, center } = thing;
    if (!mesh.visible) return;
    let away;
    if (r > 4) {
      // one walks along a big thing: what counts is its nearest wall
      if (!thing.box) {
        levels[0].geometry.computeBoundingBox();
        thing.box = levels[0].geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      }
      away = thing.box.distanceToPoint(eye);
      thing.size = 1;
    } else {
      thing.size = scale.setFromMatrixColumn(mesh.matrixWorld, 0).length();
      away = way.copy(center).applyMatrix4(mesh.matrixWorld).distanceTo(eye) - r * thing.size;
    }
    const dot = Math.max(.3, away) / focal / Math.max(.001, thing.size), was = mesh.userData.level;
    let level = least;
    // to go back to a finer one it must come a little nearer than where it left it
    while (level + 1 < levels.length && levels[level + 1].cell < dot * pixels * (level + 1 <= was ? 1.12 : 1)) level++;
    const gone = r < 4 && 2 * r < dot * 1.4;
    if (level !== was || gone !== thing.gone) {
      mesh.userData.level = level;
      thing.gone = gone;
      mesh.geometry = gone ? nothing : levels[level].geometry;
    }
  }

  /**
   * Many of one kind in as few calls as there are levels. `items`: { matrix, color?, x, y, z, size }; `levels`: { geometry, cell } or
   * { geometry, from } with metres. Each one is drawn at its own level, and those behind the camera not at all.
   */
  function crowd(parent, items, levels, material, { r = 1 } = {}) {
    const meshes = levels.map(({ geometry }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      if (items[0].color) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.watched = true;
      parent.add(mesh);
      return mesh;
    });
    crowds.push({ items, levels, meshes, r, parent, x: 1e9, z: 0, turn: 0, focal: 0, at: new Int8Array(items.length) });
  }

  function gather(c, camera) {
    if (!c.parent.visible) return;
    const swung = Math.abs(Math.atan2(Math.sin(turnOf - c.turn), Math.cos(turnOf - c.turn)));
    if (Math.hypot(eye.x - c.x, eye.z - c.z) < .8 && swung < .10 && c.focal === focal && c.range === range.value) return;
    Object.assign(c, { x: eye.x, z: eye.z, turn: turnOf, focal, range: range.value });
    const wide = Math.atan(Math.hypot(1, camera.aspect) / camera.projectionMatrix.elements[5]) + .22;
    for (const mesh of c.meshes) mesh.count = 0;
    c.items.forEach((item, i) => {
      way.set(item.x, item.y ?? 0, item.z).sub(eye);
      const away = way.length(), r = c.r * item.size;
      if (away > r * 2 && Math.acos(Math.min(1, Math.max(-1, way.dot(ahead) / away))) > wide + Math.asin(Math.min(1, r / away))) return;
      const dot = away / focal / item.size;
      let level = 0;
      for (let k = 1; k < c.levels.length; k++) {
        const { from, cell } = c.levels[k], back = k <= c.at[i] ? .92 : 1;
        if (from !== undefined ? away > from * range.value * back : cell < dot * pixels / back) level = k;
      }
      c.at[i] = level;
      const mesh = c.meshes[level], n = mesh.count++;
      item.matrix.toArray(mesh.instanceMatrix.array, n * 16);
      item.color?.toArray(mesh.instanceColor.array, n * 3);
    });
    for (const mesh of c.meshes) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  let turn = 0;
  return {
    watch, crowd,
    /** Every model in the scene that nobody looks after yet. */
    watchAll(scene, isInside) {
      const found = [];
      scene.traverse(mesh => {
        const g = mesh.isMesh && !mesh.isInstancedMesh && !mesh.userData.watched && mesh.geometry;
        if (g && g.index && g.attributes.color && g.index.count > 180) found.push(mesh);
      });
      // no room is so long that one could tell more than two lighter copies apart
      for (const mesh of found) watch(mesh, { cells: mesh.isSkinnedMesh ? [.026, .042, .07] : isInside(mesh.material) ? [.03, .06] : CELLS });
    },
    update(camera, tall) {
      pixels = finest / range.value;
      camera.getWorldPosition(eye);
      camera.getWorldDirection(ahead);
      turnOf = Math.atan2(ahead.x, ahead.z);
      focal = tall / 2 * camera.projectionMatrix.elements[5];
      // a third of them each time: nobody sees a level come two frames late
      turn = (turn + 1) % 3;
      for (let i = turn; i < things.length; i += 3) look(things[i]);
      for (const c of crowds) gather(c, camera);
    },
    /** The finest level, for a close look at an animal. */
    finest(mesh) {
      const thing = things.find(t => t.mesh === mesh);
      if (thing) Object.assign(mesh, { geometry: thing.levels[0].geometry }).userData.level = 0;
    }
  };
}
