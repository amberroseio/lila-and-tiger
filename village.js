import { noise } from './noise.js';

export const edge = 45;
export const home = { id: 'home', name: 'Home', x: 0, z: 30.5 };
export const cottages = [
  { id: 'marley', name: 'Marley’s House', x: 0, z: 34, w: 12, d: 10, wall: '#b5a394', trim: '#4b3736', roof: '#424859', turn: Math.PI, furnishing: '#6f3f42' },
  { id: 'lil', name: 'Lil’s House', x: -23, z: -7, w: 12, d: 10, wall: '#d0b79f', trim: '#523b34', roof: '#5d525b', turn: 0, furnishing: '#846348' },
  { id: 'scrappy', name: 'Scrappy’s House', x: 24, z: -15, w: 12, d: 10, wall: '#a8ada0', trim: '#3d4b43', roof: '#3e4856', turn: 0, furnishing: '#546e62' },
  { id: 'west', name: 'Hill Cottage', x: -25, z: -28, w: 10, d: 9, wall: '#b59b86', trim: '#4a3b36', roof: '#454a58', turn: 0, furnishing: '#7e6356' },
  { id: 'north', name: 'Ridge Cottage', x: 23, z: -33, w: 10, d: 9, wall: '#b1a1a4', trim: '#4e404e', roof: '#404b5b', turn: 0, furnishing: '#63526e' },
  { id: 'mango', name: 'Mango’s House', x: -19, z: 28, w: 12, d: 10, wall: '#c2ac89', trim: '#514036', roof: '#535155', turn: Math.PI, furnishing: '#996349' },
  { id: 'east', name: 'Garden Cottage', x: 20, z: 25, w: 12, d: 10, wall: '#c39c89', trim: '#5b3b38', roof: '#3f4d5a', turn: Math.PI, furnishing: '#806556' }
];

export const doorwayWidth = 2.65;
export const wallHeight = 3.8;
export const wallDepth = .34;
export const doorwayHeight = 2.85;

export function cottageSpace(cottage, x, z) {
  const direction = cottage.turn ? -1 : 1;
  return { x: (x - cottage.x) * direction, z: (z - cottage.z) * direction };
}

export function cottagePoint(cottage, x, z) {
  const direction = cottage.turn ? -1 : 1;
  return { x: cottage.x + x * direction, z: cottage.z + z * direction };
}

export function cottageAt(x, z) {
  return cottages.find(c => Math.abs(x - c.x) < c.w / 2 && Math.abs(z - c.z) < c.d / 2);
}

export function cottageWalls(c) {
  const frontWidth = (c.w - doorwayWidth) / 2;
  const frontX = (c.w + doorwayWidth) / 4;
  return [
    { x: -c.w / 2, z: 0, w: wallDepth, d: c.d },
    { x: c.w / 2, z: 0, w: wallDepth, d: c.d },
    { x: 0, z: -c.d / 2, w: c.w + wallDepth, d: wallDepth },
    { x: -frontX, z: c.d / 2, w: frontWidth, d: wallDepth },
    { x: frontX, z: c.d / 2, w: frontWidth, d: wallDepth }
  ];
}

export function cottageFurniture(c) {
  return [
    { id: 'fireplace', x: 0, z: -c.d / 2 + .60, w: 2.8, d: 1.10 },
    { id: 'bench', x: -c.w / 2 + 1.02, z: -.4, w: 1.30, d: 3.20, top: .875 },
    { id: 'table', x: c.w / 2 - 2.48, z: -.70, w: 2.36, d: 2.06, top: 1.20 },
    { id: 'cabinet', x: c.w / 2 - 1.86, z: -c.d / 2 + .72, w: 2.14, d: .94 }
  ];
}

function sibling(cottageId, details) {
  const cottage = cottages.find(c => c.id === cottageId);
  return { ...cottagePoint(cottage, .48, 1.55), cottage, place: cottage.name, ...details };
}

// Keep the original task IDs so existing Christmas Eve saves still open.
export const places = [
  sibling('mango', { id: 'moss', name: 'Mango', coat: '#bb7648', bib: '#edcfad', stripe: '#873f28', eyes: '#a2a263',
    note: 'Mango, one of Tiger’s siblings, is bringing a ribbon for the Christmas tree.',
    task: 'Set the plant upright', tempting: 'Tiger is after Mango’s poinsettia!', mishap: 'Tiger knocked Mango’s plant over.', color: '#c63548' }),
  sibling('lil', { id: 'fig', name: 'Lil', coat: '#7b797e', bib: '#e3d8cf', stripe: '#4a4952', eyes: '#8dad8a',
    note: 'Tiger’s sibling Lil saved a little parcel for him.',
    task: 'Stack the parcels', tempting: 'Tiger is eyeing Lil’s parcels!', mishap: 'Tiger knocked Lil’s parcels across the floor.', color: '#c57e4b' }),
  { id: 'snowdrop', name: 'Snowdrop', place: 'Snowdrop’s Garden', x: 3.6, z: -31, coat: '#ddd9d4', bib: '#fff7ef',
    eyes: '#8ba7b5', note: 'Snowdrop helped Lila hang the rescued ornaments.' },
  sibling('scrappy', { id: 'pepper', name: 'Scrappy', coat: '#4d403c', bib: '#b79a80', stripe: '#393133', eyes: '#ae9b61',
    note: 'Tiger’s sibling Scrappy is ready to come over for supper.',
    task: 'Ask Scrappy to fix the lights', tempting: 'Tiger is after Scrappy’s unplugged light cord!',
    mishap: 'Tiger got to the cord. Scrappy can swap it out.', color: '#ffc270' })
];

export const roads = [
  [[0, 29], [0, 22], [-5, 12], [-9, 2], [0, -9], [-1, -15], [-6, -20], [-8, -25], [-5, -30], [4, -34], [11, -30], [13, -24], [10, -18], [5, -14]],
  [[-30, 3], [-23, 1], [-23, -2], [-23, 1], [-9, 2], [5, 3], [13, 0], [24, -6], [24, -10], [33, -7]],
  [[-28, 22], [-19, 23], [-15, 20], [0, 22], [12, 17], [20, 20], [21, 12], [24, -6]],
  [[-35, -13], [-25, -17], [-25, -23.5], [-25, -17], [0, -11], [17, -21], [23, -28.5]]
];

export const christmas = {
  sky: '#192b50', fog: '#6e86ab', snow: '#c1d1e3', path: '#9aaabf',
  ambient: '#b9d1ff', sun: '#ffddbf', needles: '#315951', snowfall: true
};

function terrainAt(x, z) {
  return noise(x * .045, z * .045) * 1.65 + noise(x * .15, z * .15) * .24
    + Math.max(0, -z - 12) * .055;
}

export function cottageFloor(c) {
  return terrainAt(c.x, c.z) + .05;
}

export function floorAt(x, z) {
  const terrain = terrainAt(x, z);
  for (const c of cottages) {
    const margin = Math.max(Math.abs(x - c.x) - c.w / 2, Math.abs(z - c.z) - c.d / 2);
    if (margin > 2) continue;
    const weight = Math.max(0, margin / 2);
    return cottageFloor(c) + (terrain - cottageFloor(c)) * weight;
  }
  return terrain;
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

export const ornaments = [[-6.4, -22], [-3.4, -30.6], [10.5, -24]].map(([x, z], index) => ({
  x, z, id: 'ornament-' + index, name: ['Red ornament', 'Gold ornament', 'Blue ornament'][index],
  color: ['#e5505a', '#ffcd66', '#81cff4'][index]
}));
export const garden = { id: 'garden', name: 'Snowdrop’s Garden', x: -1, z: -15 };
export const gardenRoute = [[-1, -17.5], [-5.2, -18.3], [-8.2, -22.4], [-7.8, -27.8], [-3.9, -31.8], [2.4, -34.8],
  [7.4, -33.3], [11.5, -28.8], [12.6, -23.8], [9.7, -19.6], [5.3, -16.4], [1.4, -18.5]]
  .map(([x, z]) => ({ x, z }));
export const gardenMouse = { id: 'garden-mouse', name: 'Garden mouse', ...gardenRoute[0] };
export const cheese = { id: 'cheese', name: 'Christmas cheese', x: 2.6, z: 27.5 };

const solids = cottages.map(cottage => ({ cottage, boxes: [...cottageWalls(cottage), ...cottageFurniture(cottage)] }));

export function landingHeightAt(x, z, altitude = Infinity) {
  let ground = floorAt(x, z);
  const area = solids.find(({ cottage }) => (
    Math.abs(x - cottage.x) < cottage.w / 2 && Math.abs(z - cottage.z) < cottage.d / 2
  ));
  if (!area) return ground;
  const local = cottageSpace(area.cottage, x, z);
  for (const box of area.boxes) {
    if (!box.top) continue;
    const top = cottageFloor(area.cottage) + box.top;
    if (top <= altitude + .055 && Math.abs(local.x - box.x) <= box.w / 2 + .008 &&
      Math.abs(local.z - box.z) <= box.d / 2 + .008) ground = Math.max(ground, top);
  }
  return ground;
}

export function walkable(x, z, padding = .34, altitude = -Infinity) {
  if (Math.abs(x) >= edge || Math.abs(z) >= edge || Math.hypot(x + 8, z - 12) <= .8 + padding) return false;
  for (const { cottage, boxes } of solids) {
    if (Math.abs(x - cottage.x) > cottage.w / 2 + 1 || Math.abs(z - cottage.z) > cottage.d / 2 + 1) continue;
    const local = cottageSpace(cottage, x, z);
    if (boxes.some(box => (!box.top || altitude < cottageFloor(cottage) + box.top - .035) &&
      Math.abs(local.x - box.x) < box.w / 2 + padding && Math.abs(local.z - box.z) < box.d / 2 + padding)) return false;
  }
  return true;
}

export const mice = [
  { id: 'mouse-1', name: 'Yard mouse', x: -5, z: 26, exitX: -11, exitZ: 29 },
  { id: 'mouse-2', name: 'Porch mouse', x: 7, z: 24, exitX: 12, exitZ: 29 }
];
export const dogs = [
  { x: -35, z: -4 },
  { x: 35, z: 10 }
];
