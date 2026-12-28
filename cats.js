import * as THREE from 'three';

const sphere = new THREE.SphereGeometry(1, 14, 9);
const cone = new THREE.ConeGeometry(1, 1, 8);
const materials = new Map();
export function shape(group, geometry, color, x, y, z, sx, sy, sz) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .91 }));
  const mesh = new THREE.Mesh(geometry, materials.get(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function oval(parent, color, x, y, z, sx, sy, sz) {
  return shape(parent, sphere, color, x, y, z, sx, sy, sz);
}

export function makeCat(scene, { coat, bib, collar, stripe, size = 1, tuxedo = false, santa = false, eyes = "#d6be6f" }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(size);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.58, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#132a45', opacity: .24, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  shadow.scale.set(.68, 1, 1.4);
  shadow.position.y = .025;
  root.add(shadow);
  scene.add(root);

  oval(body, coat, 0, .59, .11, .32, .30, .61);
  oval(body, coat, 0, .68, -.34, .29, .35, .28);
  oval(body, bib, 0, .58, -.50, .21, .32, .15);
  const head = new THREE.Group();
  head.position.set(0, .96, -.53);
  body.add(head);
  if (collar) oval(body, collar, 0, .817, -.45, .253, .066, .24);
  oval(head, coat, 0, 0, 0, .33, .28, .30);
  for (const side of [-1, 1]) {
    const ear = shape(head, cone, coat, side * .21, .26, .032, .117, .31, .085);
    ear.rotation.z = side * -.24;
    const inner = shape(head, cone, '#b67978', side * .213, .266, -.025, .071, .21, .034);
    inner.rotation.z = ear.rotation.z;
    oval(head, bib, side * .088, -.095, -.25, .128, .082, .099);
    oval(head, eyes, side * .145, .046, -.259, .067, .062, .025);
    oval(head, '#211823', side * .145, .048, -.281, .023, .052, .012);
    for (const line of [-1, 0, 1]) {
      const whisker = oval(head, tuxedo ? '#d7d6dc' : '#f0e2cd', side * .24, -.10 + line * .029, -.272, .122, .006, .007);
      whisker.rotation.z = side * line * .14;
    }
  }
  if (tuxedo) oval(head, bib, 0, -.016, -.289, .057, .101, .046);
  oval(head, tuxedo ? '#c9898b' : '#a96156', 0, -.057, -.339, .052, .034, .02);
  if (stripe) {
    for (const side of [-1, 1]) {
      for (const z of [-.24, .015, .27, .49]) {
        const marking = oval(body, stripe, side * .265, .717, z, .053, .138, .043);
        marking.rotation.z = side * -.31;
      }
      oval(head, stripe, side * .086, .21, -.165, .033, .07, .05);
    }
  }
  if (santa) {
    const hat = new THREE.Group();
    hat.position.set(0, .30, .03);
    hat.rotation.z = -.26;
    head.add(hat);
    oval(hat, '#fff2e6', 0, 0, 0, .27, .080, .207);
    const cap = shape(hat, cone, '#b51e42', .04, .141, 0, .23, .29, .184);
    cap.rotation.z = -.25;
    oval(hat, '#fff5ea', .105, .292, .002, .072, .076, .068);
  }
  const legs = [];
  for (const z of [-.34, .43]) {
    for (const x of [-.224, .224]) {
      const hip = new THREE.Group();
      hip.position.set(x, .44, z);
      body.add(hip);
      oval(hip, coat, 0, -.18, 0, .104, .23, .112);
      oval(hip, bib, 0, -.37, -.031, .11, .071, .14);
      legs.push(hip);
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, .65, .58);
  body.add(tail);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(), new THREE.Vector3(0, .26, .21),
    new THREE.Vector3(.013, .62, .27), new THREE.Vector3(.091, .86, .20),
    new THREE.Vector3(.213, .89, .12)
  ]);
  shape(tail, new THREE.TubeGeometry(curve, 14, .057, 8), coat, 0, 0, 0, 1, 1, 1);
  for (const point of stripe ? [.43, .64, .82, .98] : tuxedo ? [.97] : []) {
    const p = curve.getPointAt(point);
    oval(tail, stripe || bib, p.x, p.y, p.z, .059, .066, .059);
  }
  root.traverse(child => { child.castShadow = false; });
  return {
    root,
    pose(actor, time, moving, reduced) {
      root.position.set(actor.x, actor.y, actor.z);
      root.rotation.y = actor.facing;
      const beat = actor.steps * 6;
      const amount = moving ? .55 : 0;
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(beat + ([0, 3].includes(i) ? 0 : Math.PI)) * amount; });
      body.position.y = moving && !reduced ? Math.abs(Math.sin(beat)) * .052 : 0;
      tail.rotation.z = Math.sin(time * (moving ? 4 : 1.7)) * (reduced ? .07 : .22);
      head.rotation.x = actor.sniff ? .35 : Math.sin(time * 1.5) * .04;
      head.rotation.y = moving ? 0 : Math.sin(time * 1.1) * .12;
    }
  };
}
