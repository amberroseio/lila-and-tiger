import * as THREE from './vendor/three.module.min.js';
import { frozenLake } from './village.js?v=27';
import { screenTarget } from './post.js';

// What the ice mirrors: the village once more, seen from under the ice, half as fine as the picture itself.
const HIGH = frozenLake.y + .05;
export const mirrored = { map: { value: null }, way: { value: new THREE.Matrix4() }, on: { value: 0 } };

export function makeMirror(renderer) {
  const target = screenTarget(0), below = new THREE.PerspectiveCamera(), ahead = new THREE.Vector3(), goal = new THREE.Vector3(), drawn = new THREE.Vector2();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), frustum = new THREE.Frustum(), all = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(frozenLake.x, frozenLake.y, frozenLake.z), Math.max(frozenLake.rx, frozenLake.rz) * 1.08);
  mirrored.map.value = target.texture;
  return {
    /** `much`: how clear the mirror is, 0 for none. `hidden`: things that the ice does not show, or that lie on it. */
    render(scene, camera, much, hidden) {
      mirrored.on.value = 0;
      if (!much) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const away = camera.position.distanceTo(ball.center);
      mirrored.on.value = camera.position.y > HIGH + .1 && frustum.intersectsSphere(ball) ? much * (1 - THREE.MathUtils.smoothstep(away, 34, 48)) : 0;
      if (!mirrored.on.value) return;
      renderer.getDrawingBufferSize(drawn);
      const wide = Math.round(drawn.x / 2), high = Math.round(drawn.y / 2);
      if (target.width !== wide || target.height !== high) target.setSize(wide, high);
      camera.getWorldDirection(ahead);
      below.position.set(camera.position.x, 2 * HIGH - camera.position.y, camera.position.z);
      goal.set(ahead.x, -ahead.y, ahead.z).add(below.position);
      // its head points down, so that nothing changes hands
      below.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      below.up.y *= -1;
      below.lookAt(goal);
      below.near = camera.near; below.far = camera.far;
      below.updateMatrixWorld();
      below.projectionMatrix.copy(camera.projectionMatrix);
      mirrored.way.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
      // the front of what it sees is the ice itself: what lies under it stays out
      plane.set(goal.set(0, 1, 0), -HIGH - .01).applyMatrix4(below.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = below.projectionMatrix, e = p.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      below.projectionMatrixInverse.copy(p).invert();
      const shown = hidden.filter(thing => thing.visible);
      for (const thing of shown) thing.visible = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, below);
      renderer.setRenderTarget(null);
      for (const thing of shown) thing.visible = true;
    }
  };
}
