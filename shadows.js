import * as THREE from './vendor/three.module.min.js';
import { floorAt } from './village.js?v=28';
import { SUN, shadeAt, shadowMaterial } from './light.js';

// What stays in place all through the game has its shadow in the snow picture. These are for what moves, or comes and goes.
const flat = Math.hypot(SUN.x, SUN.z), here = {};

/** Tells a shadow how the ground lies where it falls. `floor`: how high it is, for one who isn't on the snow. */
export function layShadow({ uniforms: u }, x, z, much, ground = floorAt(x, z), floor = null) {
  let drop = ((floor ?? floorAt)(x - SUN.x * 1.6, z - SUN.z * 1.6) - ground) / 1.6 / flat;
  // over the edge of a roof there is nothing for it to fall on
  if (floor && (drop < -.75 || drop > .75)) { much = 0; drop = 0; }
  u.ground.value = ground;
  u.center.value.set(x, z);
  u.slope.value.set(-SUN.x / flat * drop, -SUN.z / flat * drop);
  u.much.value = much;
}

/** The shadow of a thing that stands at x, z while it is there. In the shade it has none. `moves`: lay it anew with layShadow. */
export function castShadow(mesh, x, z, moves = false) {
  const { sun } = shadeAt(x, z, here);
  if (sun < .04 && !moves) return null;
  const cast = new THREE.Mesh(mesh.geometry, shadowMaterial());
  layShadow(cast.material, x, z, sun);
  cast.frustumCulled = false;
  cast.renderOrder = 1;
  mesh.add(cast);
  return cast;
}

/** The shadows of many of one kind, each on its own piece of ground. */
export function castShadows(mesh) {
  const cast = new THREE.InstancedMesh(mesh.geometry.clone(), shadowMaterial(), mesh.count), sunny = new Float32Array(mesh.count);
  for (let i = 0; i < mesh.count; i++) sunny[i] = shadeAt(mesh.instanceMatrix.array[i * 16 + 12], mesh.instanceMatrix.array[i * 16 + 14], here).sun;
  cast.geometry.setAttribute('sunny', new THREE.InstancedBufferAttribute(sunny, 1));
  cast.instanceMatrix = mesh.instanceMatrix;
  cast.frustumCulled = false;
  cast.renderOrder = 1;
  cast.userData.watched = true;
  mesh.add(cast);
}
