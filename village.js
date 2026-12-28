import { noise } from './noise.js';

export const edge = 42;
export const home = { id: 'home', name: 'Home Porch', x: 0, z: 26 };
export const places = [
  { id: 'moss', name: 'Moss', place: 'Christmas Tree', x: -5, z: 12, coat: '#718393', bib: '#d3dde0', note: 'Moss has been counting lights on the Christmas tree.' },
  { id: 'fig', name: 'Fig', place: 'Baker’s Lane', x: -23, z: 1, coat: '#695249', bib: '#b78259', note: 'Fig promises to bring the ribbon from the bakery box.' },
  { id: 'snowdrop', name: 'Snowdrop', place: 'North Lookout', x: -1, z: -24, coat: '#ece6db', bib: '#fff6ee', note: 'Snowdrop spotted the first star over the ridge.' },
  { id: 'pepper', name: 'Pepper', place: 'Lantern Garden', x: 22, z: -5, coat: '#3f3b4d', bib: '#a597a9', note: 'Pepper was keeping the garden lantern company.' }
];

export const cottages = [
  { x: 1, z: 33, w: 8, d: 7, wall: '#673f39', roof: '#354654', turn: Math.PI },
  { x: -22, z: -6, w: 8, d: 7, wall: '#725847', roof: '#43495d', turn: 0 },
  { x: 24, z: -15, w: 7, d: 6, wall: '#536151', roof: '#364453', turn: 0 },
  { x: -23, z: -27, w: 6, d: 5, wall: '#6f5548', roof: '#344651', turn: 0 },
  { x: 23, z: -29, w: 7, d: 7, wall: '#59546a', roof: '#394854', turn: 0 },
  { x: -18, z: 26, w: 7, d: 6, wall: '#5d5243', roof: '#414452', turn: Math.PI },
  { x: 19, z: 23, w: 8, d: 6, wall: '#755749', roof: '#3f4d5a', turn: Math.PI }
];

export const roads = [
  [[0, 31], [0, 22], [-5, 12], [-9, 2], [-6, -11], [-1, -24], [2, -32]],
  [[-30, 3], [-23, 1], [-9, 2], [5, 3], [13, 0], [22, -5], [29, -10]],
  [[-26, 25], [-17, 21], [0, 22], [12, 17], [21, 12], [22, -5]]
];

export const christmas = {
  sky: '#8398be', fog: '#9caecb', snow: '#bbd1e4', path: '#95a7bb',
  ambient: '#c2d7ff', sun: '#ffcfaa', needles: '#254e4d', snowfall: true
};

export function floorAt(x, z) {
  return noise(x * .045, z * .045) * 1.65 + noise(x * .15, z * .15) * .24
    + Math.max(0, -z - 12) * .055;
}

export function pathDistance(x, z) {
  let closest = Infinity;
  for (const road of roads) {
    for (let i = 1; i < road.length; i++) {
      const [ax, az] = road[i - 1];
      const dx = road[i][0] - ax, dz = road[i][1] - az;
      const along = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      closest = Math.min(closest, Math.hypot(x - ax - dx * along, z - az - dz * along));
    }
  }
  return closest;
}

export function canWalk(x, z, padding = .34) {
  return Math.abs(x) < edge && Math.abs(z) < edge &&
    cottages.every(c => Math.abs(x - c.x) > c.w / 2 + padding || Math.abs(z - c.z) > c.d / 2 + padding) &&
    Math.hypot(x + 8, z - 12) > .8 + padding;
}

const layout = [
  '###########',
  '#...#.....#',
  '#.#.#.###.#',
  '#.#...#...#',
  '#.#####.#.#',
  '#.....#.#.#',
  '###.#.#.#.#',
  '#...#...#.#',
  '#####.#####'
];
export const cellSize = 2.8;
export function mazeCell(column, row) {
  return { x: (column - 5) * cellSize, z: -36 + row * cellSize };
}
export const hedgeCells = layout.flatMap((row, y) => [...row].flatMap((cell, x) => cell === '#' ? [mazeCell(x, y)] : []));
export const ornaments = [[9, 7], [1, 1], [9, 1]].map(([x, z], index) => ({
  ...mazeCell(x, z), id: 'ornament-' + index, name: ['Red ornament', 'Gold ornament', 'Blue ornament'][index],
  color: ['#e5505a', '#ffcd66', '#81cff4'][index]
}));
export const cheese = { id: 'cheese', name: 'Christmas cheese', x: 2.6, z: 27.5 };
Object.assign(places[2], mazeCell(5, 1), { place: 'Christmas Maze', note: 'Snowdrop helped Lila hang the rescued ornaments.' });
Object.assign(places[0], { task: 'Set the plant upright', tempting: 'Tiger is after the poinsettia!', mishap: 'Tiger knocked the porch plant over.', color: '#c63548' });
Object.assign(places[1], { task: 'Stack the parcels', tempting: 'Tiger is eyeing the bakery parcels!', mishap: 'Tiger knocked the bakery’s parcels into the snow.', color: '#c57e4b' });
Object.assign(places[3], { task: 'Ask Pepper to fix the lights', tempting: 'Tiger is after the unplugged light cord!', mishap: 'Tiger got to the cord. Pepper can swap it out.', color: '#ffc270' });
export function walkable(x, z, padding = .34) {
  return canWalk(x, z, padding) && hedgeCells.every(wall =>
    Math.abs(x - wall.x) > cellSize / 2 + padding || Math.abs(z - wall.z) > cellSize / 2 + padding
  );
}

export const mice = [
  { id: 'mouse-1', name: 'Yard mouse', x: -5, z: 26, exitX: -11, exitZ: 29 },
  { id: 'mouse-2', name: 'Porch mouse', x: 7, z: 24, exitX: 12, exitZ: 29 }
];
export const dogs = [
  { x: -32, z: -4 },
  { x: 32, z: 10 }
];
export const mazeGate = { id: 'maze', name: 'Christmas Maze', ...mazeCell(5, 8) };
