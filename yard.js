import { cheese, cottages, floorAt, isLakeIce, pathDistance, snowbanks } from './village.js?v=25';
import { courses } from './runner-course.js?v=13';
import { noise } from './noise.js';

// What stands about in the snow. The game places it from here, and art/ground.mjs lays its shadow from the same list.
const HALF = Math.PI / 2;
/** Each stands where the sun falls on it from another side, so each turn has a model of its own. */
export const yardThings = [
  { model: 'snowman', x: 6.2, z: 26.6, turn: .4 }, { model: 'snowman_2', x: -16.2, z: 3.6, turn: 1.2 },
  { model: 'sledge', x: -15.4, z: 22.9, turn: .9 }, { model: 'sledge_2', x: 15.2, z: -9.0, turn: 2.2 },
  { model: 'woodpile', x: -15.6, z: -5.2, turn: HALF }, { model: 'woodpile', x: 6.65, z: 35.2, turn: HALF }, { model: 'woodpile', x: 31.2, z: -14.5, turn: HALF }
];
export const tableAt = { model: 'table', x: cheese.x, z: cheese.z, turn: 0 };

export function nearChasePath(x, z, width) {
  return Object.values(courses).some(course => course.segments.some(segment => {
    const dx = x - segment.x, dz = z - segment.z;
    const along = -Math.sin(segment.yaw) * dx - Math.cos(segment.yaw) * dz;
    const across = Math.cos(segment.yaw) * dx - Math.sin(segment.yaw) * dz;
    return along > -.85 && along < segment.length + .85 && Math.abs(across) < width;
  }));
}

/** The stones round the garden. `kind`: which of the two rocks. */
export const stones = [];
for (let i = 0; i < 134; i++) {
  const ring = i / 133 * Math.PI * 4, radius = 5 + noise(i, 31) * 13, x = Math.cos(ring) * radius, z = -25 + Math.sin(ring) * radius * .53;
  if (nearChasePath(x, z, 1.68) || isLakeIce(x, z) || cottages.some(c => Math.abs(x - c.x) < c.w / 2 + .6 && Math.abs(z - c.z) < c.d / 2 + .6) || snowbanks.some(b => Math.hypot(x - b.x, z - b.z) < 2.4)) continue;
  const size = (pathDistance(x, z) > 1.4 ? .30 : .10) + noise(i, 42) * .20;
  stones.push({ x, y: floorAt(x, z) - .04, z, size, turn: noise(i, 3) * 1.4 - .7, kind: i % 2 });
}
