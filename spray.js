import { floorAt, lakeDistance, lampPosts, snowbanks, villageBeeches } from './village.js?v=27';
import { shadeAt } from './light.js';
import { makePuffs } from './landscape.js';
import { gustAt } from './wind.js';

// Loose snow that flies when a cat goes through a heap of it: clods that fall back, and powder that hangs in the air and drifts off.
const between = (a, b) => a + Math.random() * (b - a), here = {};

export function makeSpray(scene, lowPower) {
  const flying = makePuffs(scene, lowPower ? 340 : 800), heights = new Map(), cats = [], thick = lowPower ? .55 : 1;
  let wasHidden = false;

  /** How high loose snow lies there, in metres. */
  function heapAt(x, z) {
    for (const bank of snowbanks) {
      const r = Math.hypot((x - bank.x) / 1.95, (z - bank.z) / 1.55);
      if (r < 1) return .95 * (1 - r ** 2.2) * (heights.get(bank.id) ?? 1);
    }
    const shore = lakeDistance(x, z);
    if (shore > .99 && shore < 1.10) return .26;
    for (const [lx, lz] of lampPosts) if (Math.hypot(x - lx, z - lz) < .55) return .20;
    for (const tree of villageBeeches) if (Math.hypot(x - tree.x, z - tree.z) < 1.0) return .18;
    return 0;
  }

  /** `way`: where the cat goes, one metre long. It pushes the snow up and to both sides, as the bow of a boat does. */
  function fling(x, y, z, way, speed, deep, size) {
    const side = Math.random() < .5 ? -1 : 1, out = side * between(.3, .9 + speed * .30), on = speed * between(.10, .60), up = between(1.2, 2.2 + speed * .50) * (.7 + Math.min(.5, deep));
    const ahead = between(-.1, .45) * size, aside = side * between(.05, .24) * size, clod = Math.random() < .70;
    const { sun } = shadeAt(x, z, here), k = clod ? between(.80, 1.04) : 1, gust = gustAt(x, z);
    flying.puff(x + way.x * ahead - way.z * aside, y + deep * between(.80, 1.08) + .03, z + way.z * ahead + way.x * aside, {
      vx: way.x * on - way.z * out + gust * .9, vy: up, vz: way.z * on + way.x * out + gust * .5,
      color: [Math.min(1, (.80 + .20 * sun) * k), Math.min(1, (.87 + .08 * sun) * k), Math.min(1, (1 - .08 * sun) * k)],
      ...(clod ? { fall: 8.5, size: (.03 + .11 * Math.random() ** 2.4) * (.6 + .4 * size), life: between(.7, 1.2), alpha: 5 } : { fall: between(1.2, 2.6), size: between(.18, .40), grow: between(.5, 1.1), life: between(.8, 1.6), alpha: .55 })
    });
  }

  function burst(x, y, z, many, speed, deep, size) {
    for (let i = 0; i < many * thick; i++) {
      const a = Math.random() * Math.PI * 2;
      fling(x, y, z, { x: Math.sin(a), z: Math.cos(a) }, speed, deep, size);
    }
  }

  return {
    tall: flying.tall, heights,
    /** `hide`: Tiger's leap into a snowbank, while there is one. */
    move(actors, dt, hide) {
      actors.forEach((cat, i) => {
        const was = cats[i] ??= { x: cat.x, y: cat.y, z: cat.z, deep: 0, due: 0, left: 0, down: true }, dx = cat.x - was.x, dz = cat.z - was.z, far = Math.hypot(dx, dz), speed = far / dt;
        const ground = floorAt(cat.x, cat.z), above = cat.y - ground, heap = heapAt(cat.x, cat.z), deep = Math.max(0, heap - Math.max(0, above)), size = i ? .7 : 1.1;
        // a jump of the story is no walk
        if (far < 1.2) {
          const way = far > .0005 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 };
          if (deep > .04 && was.y - cat.y > .02 && !was.deep) burst(cat.x, ground, cat.z, 34 * (.4 + deep), 3.2, deep, size);
          else if (deep > .04 && !was.deep && speed > 2.2) for (let n = 0; n < 26 * thick * (.3 + deep); n++) fling(cat.x, ground, cat.z, way, speed * 1.15, deep, size);
          if (deep > .04 && speed > .25) {
            was.due += far * (16 + speed * 11) * (.35 + Math.min(1, deep * 1.3)) * thick;
            was.left = .7;
          } else if (was.left > 0) {
            // what stayed in the fur falls off
            was.left -= dt;
            was.due += dt * 14 * was.left * thick;
          }
          for (; was.due >= 1; was.due--) fling(cat.x, ground, cat.z, way, deep > .04 ? speed : .6, Math.max(.3, deep), size);
        } else was.left = was.due = 0;
        Object.assign(was, { x: cat.x, y: cat.y, z: cat.z, deep: deep > .04 ? deep : 0 });
      });
      const hidden = Boolean(hide?.hidden);
      if (hidden && !wasHidden) burst(hide.bank.x, floorAt(hide.bank.x, hide.bank.z), hide.bank.z, 90, 5, .9, 1);
      wasHidden = hidden;
      flying.move(dt);
    }
  };
}
