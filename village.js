import { noise } from './noise.js';

export const edge = 45;
export const home = { id: 'home', name: 'Home', x: 0, z: 30.5 };
export const cottages = [
  { id: 'marley', name: 'Marley’s House', x: 0, z: 34, w: 12, d: 10, wall: '#b5a394', trim: '#4b3736', roof: '#424859', turn: Math.PI, furnishing: '#6f3f42' },
  { id: 'lil', name: 'Lilly’s House', x: -23, z: -7, w: 12, d: 10, wall: '#d0b79f', trim: '#523b34', roof: '#5d525b', turn: 0, furnishing: '#846348' },
  { id: 'scrappy', name: 'Scrappy’s House', x: 24, z: -15, w: 12, d: 10, wall: '#a8ada0', trim: '#3d4b43', roof: '#3e4856', turn: 0, furnishing: '#546e62' },
  { id: 'west', name: 'Hill Cottage', x: -25, z: -28, w: 10, d: 9, wall: '#b59b86', trim: '#4a3b36', roof: '#454a58', turn: 0, furnishing: '#7e6356' },
  { id: 'north', name: 'Ridge Cottage', x: 23, z: -33, w: 10, d: 9, wall: '#b1a1a4', trim: '#4e404e', roof: '#404b5b', turn: 0, furnishing: '#63526e' },
  { id: 'mango', name: 'Mango’s House', x: -19, z: 28, w: 12, d: 10, wall: '#c2ac89', trim: '#514036', roof: '#535155', turn: Math.PI, furnishing: '#996349' },
  { id: 'east', name: 'Garden Cottage', x: 20, z: 25, w: 12, d: 10, wall: '#c39c89', trim: '#5b3b38', roof: '#3f4d5a', turn: Math.PI, furnishing: '#806556' }
];

export const cottageResidents = cottages.filter(cottage => cottage.id !== 'marley').map((cottage, index) => ({
  cottage,
  ...cottagePoint(cottage, 2.35, cottage.d / 2 - 1.22),
  facing: cottage.turn + .45,
  sweater: ['#697f70', '#a05a5d', '#5c7691', '#aa765a', '#796287', '#67837e'][index],
  skin: ['#e0ad88', '#ac7555', '#d7a682', '#bd8768', '#edbc92', '#80573f'][index],
  hair: ['#7a4f3b', '#393239', '#514138', '#a26946', '#76695f', '#3d3031'][index]
}));

export const lampPosts = [[-2, 23], [3, 23], [-6, 15], [-11, 3], [-19, 2], [-2.7, -13], [1.1, -14.3], [-3, -20], [-10, -29], [6, -34], [10, -22], [13, 1], [20, -4], [23, -4], [4, 15.6], [16, 12]];

export const frozenLake = { id: 'frozen-lake', name: 'Frozen Lake', x: 1.5, z: 7, rx: 8.45, rz: 7.45, y: .88 };
export const villageFirs = [
  [-8, 12, 8.1], [-12, -13, 6.4], [-10, -18, 6], [-12, -23, 7.1], [-12, -34, 6.1],
  [7, -37, 7.8], [13.6, -33, 6.7], [16.4, -27, 6.3], [16, -20, 7.4], [11, -12.1, 5.6],
  [-13, 12, 5.2], [-15, 14, 7.6], [7, 14, 5.2], [10, 15.8, 6.9], [-11, 35, 7.3],
  [8.8, 35.2, 5.7], [33.5, 20, 8.6], [-33, 17, 7.6], [-34, -15, 6.1], [32.5, -25, 7.4]
].map(([x, z, height]) => ({ x, z, height }));
/** Young beeches keep their copper leaves all winter; hollies stand against the walls. */
export const villageBeeches = [[12.8, 8.8, 6.6], [-17.2, 6.9, 7.4], [5.9, -27.9, 6.2], [-28.5, 7.6, 7.8], [-19.5, 17.9, 6.0], [23.9, 16.4, 7.2], [-5.2, -34.1, 7.0], [13, 33.6, 5.6], [-29.3, -19.1, 6.8], [34.6, -10.1, 7.6]]
  .map(([x, z, height]) => ({ x, z, height }));
export const hollies = [[-7, 29, 1], [7, 33, 1.2], [-3.6, 40, 1], [-16, -8, 1.1], [-26, -13, 1.25], [-20, -1, .85], [-27.2, -1, 1], [17, -13.5, 1.2], [31, -16, 1], [19.8, -21, 1.1], [-19, -28.4, 1], [-27.5, -33.5, 1.2],
  [17, -33.9, 1.1], [24.5, -38.5, 1], [-12, 32, 1], [-26, 28.5, 1.2], [27, 24, 1.1], [18.2, 31, .9], [23, 19, 1]].map(([x, z, size]) => ({ x, z, size }));

function shoreline(angle) {
  return 1 + .055 * Math.cos(angle * 3 + .9) + .038 * Math.sin(angle * 5);
}

export function lakeEdge(angle) {
  const radius = shoreline(angle);
  return {
    x: frozenLake.x + Math.cos(angle) * frozenLake.rx * radius,
    z: frozenLake.z + Math.sin(angle) * frozenLake.rz * radius
  };
}

/** 1 at the shore, more on land. */
export function lakeDistance(x, z) {
  const dx = (x - frozenLake.x) / frozenLake.rx, dz = (z - frozenLake.z) / frozenLake.rz;
  const distance = Math.hypot(dx, dz);
  return distance > 1.35 ? distance : distance / shoreline(Math.atan2(dz, dx));
}

export function isLakeIce(x, z) {
  return lakeDistance(x, z) <= 1;
}

export const doorwayWidth = 2.65;
export const wallHeight = 3.8;
export const upperWallHeight = 3.25;
export const stairStepAllowance = .53;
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
    { id: 'table', x: c.w / 2 - 3.37, z: -.70, w: 2.36, d: 2.06, top: 1.20 },
    { id: 'cabinet', x: c.w / 2 - 1.86, z: -c.d / 2 + .72, w: 2.14, d: .94 }
  ];
}

export function cottageStairs(c) {
  const x = c.w / 2 - 1.17;
  const w = 1.87;
  return { x, w, left: x - w / 2, right: x + w / 2, top: -2.08, bottom: c.d / 2 - 1.15 };
}

export function upperFloorPanels(c) {
  const stair = cottageStairs(c);
  const left = -c.w / 2, right = c.w / 2, back = -c.d / 2, front = c.d / 2;
  return [
    { x: (left + stair.left) / 2, z: 0, w: stair.left - left, d: c.d },
    { x: (stair.right + right) / 2, z: 0, w: right - stair.right, d: c.d },
    { x: stair.x, z: (back + stair.top) / 2, w: stair.w, d: stair.top - back },
    { x: stair.x, z: (stair.bottom + front) / 2, w: stair.w, d: front - stair.bottom }
  ];
}

export function upperFurniture(c) {
  return [
    { id: 'bed', x: -c.w / 2 + 1.67, z: -c.d / 2 + 1.60, w: 2.15, d: 2.65, top: .73 },
    { id: 'wardrobe', x: .04, z: -c.d / 2 + .64, w: 1.63, d: .94 },
    { id: 'chest', x: -c.w / 2 + 1.13, z: c.d / 2 - 1.25, w: 1.75, d: .97, top: .76 },
    { id: 'seat', x: .62, z: c.d / 2 - .72, w: 1.90, d: .89, top: .70 }
  ];
}

function stairsHeight(stair, z) {
  return wallHeight * Math.max(0, Math.min(1, (stair.bottom - z) / (stair.bottom - stair.top)));
}

function insideBox(box, x, z, margin = 0) {
  return Math.abs(x - box.x) <= box.w / 2 + margin && Math.abs(z - box.z) <= box.d / 2 + margin;
}

export function upstairs(c, y) {
  return Boolean(c && y >= cottageFloor(c) + wallHeight - .062);
}

export function onStairway(c, x, z) {
  if (!c) return false;
  const local = cottageSpace(c, x, z), stair = cottageStairs(c);
  return Math.abs(local.x - stair.x) <= stair.w / 2 &&
    local.z >= stair.top && local.z <= stair.bottom;
}

export function hasUpperFloor(c, x, z) {
  const local = cottageSpace(c, x, z), stair = cottageStairs(c);
  return Math.abs(local.x) <= c.w / 2 && Math.abs(local.z) <= c.d / 2 &&
    (Math.abs(local.x - stair.x) > stair.w / 2 || local.z <= stair.top || local.z >= stair.bottom);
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
  sibling('lil', { id: 'fig', name: 'Lilly', coat: '#7b797e', bib: '#e3d8cf', stripe: '#4a4952', eyes: '#8dad8a',
    note: 'Tiger’s sibling Lilly saved a little parcel for him.',
    task: 'Stack the parcels', tempting: 'Tiger is eyeing Lilly’s parcels!', mishap: 'Tiger knocked Lilly’s parcels across the floor.', color: '#c57e4b' }),
  { id: 'snowdrop', name: 'Snowdrop', place: 'Snowdrop’s Garden', x: 3.6, z: -31, coat: '#ddd9d4', bib: '#fff7ef',
    eyes: '#8ba7b5', note: 'Snowdrop helped Lila hang the rescued ornaments.' },
  sibling('scrappy', { id: 'pepper', name: 'Scrappy', coat: '#4d403c', bib: '#b79a80', stripe: '#393133', eyes: '#ae9b61',
    note: 'Tiger’s sibling Scrappy is ready to come over for supper.',
    task: 'Ask Scrappy to fix the lights', tempting: 'Tiger is after Scrappy’s unplugged light cord!',
    mishap: 'Tiger got to the cord. Scrappy can swap it out.', color: '#ffc270' })
];

function upstairsTask(id, cottageId, name, decoration, task, tempting, mishap, praise) {
  const cottage = cottages.find(c => c.id === cottageId);
  return {
    id, cottage, name, decoration, task, tempting, mishap, praise,
    ...cottagePoint(cottage, -1.24, .52),
    y: cottageFloor(cottage) + wallHeight, upstairs: true
  };
}

export const houseTasks = [
  upstairsTask('mango-yarn', 'mango', 'Mango’s ball of yarn', 'yarn', 'Wind up the loose yarn',
    'Look for the ball of yarn in Mango’s basket upstairs.', 'Tiger pulled the yarn across the upstairs rug.', 'The ball of yarn is back in Mango’s basket.'),
  upstairsTask('lil-ribbon', 'lil', 'Lilly’s ribbon', 'ribbon', 'Roll up the ribbon',
    'Tiger is pulling on Lilly’s ribbon!', 'Tiger dragged the ribbon out of the gift box.', 'Lilly’s ribbon is rolled up and ready to use.'),
  upstairsTask('scrappy-cushions', 'scrappy', 'Scrappy’s cushions', 'cushions', 'Stack the cushions',
    'Tiger is pouncing on Scrappy’s cushions!', 'Tiger sent the upstairs cushions flying.', 'The cushions are back in their pile.'),
  ...cottages.map((cottage, index) => ({
    id: cottage.id + '-plant', cottage, name: 'Potted plant', decoration: 'plant', upstairs: false,
    ...cottagePoint(cottage, -2.24, cottage.d / 2 - 1.26),
    y: cottageFloor(cottage), pot: ['#c6866e', '#789e91', '#c78379', '#c29869', '#9b86aa', '#c97d64', '#75999e'][index],
    task: 'Put the plant back', tempting: 'Tiger is about to tip the plant by the front door!',
    mishap: 'Tiger knocked over the plant.', praise: 'The plant is upright again.'
  }))
];

export const roads = [
  [[0, 29], [0, 22], [-6, 13], [-9, 8], [-8, 1], [0, -9], [-1, -15], [-6, -20], [-8, -25], [-5, -30], [4, -34], [11, -30], [13, -24], [10, -18], [5, -14]],
  [[-30, 3], [-23, 1], [-23, -2], [-23, 1], [-8, 1], [-3, -.9], [5, -1.9], [13, 0], [24, -6], [24, -10], [33, -7]],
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
  const radius = lakeDistance(x, z);
  if (radius < 1.29) {
    const t = Math.max(0, (radius - 1.035) / .255);
    return frozenLake.y + (terrain - frozenLake.y) * t * t * (3 - 2 * t);
  }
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
export const gardenMouse = { id: 'garden-mouse', name: 'Garden mouse', x: -1, z: -17.5 };
export const cheese = { id: 'cheese', name: 'Christmas cheese', x: 2.6, z: 27.5 };

const solids = cottages.map(cottage => {
  const stair = cottageStairs(cottage);
  return {
    cottage, stair, floor: cottageFloor(cottage), ground: cottageFurniture(cottage),
    walls: cottageWalls(cottage), upper: upperFurniture(cottage),
    upperDoor: { x: 0, z: cottage.d / 2, w: doorwayWidth, d: wallDepth },
    rails: [
      { x: stair.left - .065, z: (stair.top + stair.bottom) / 2, w: .14, d: stair.bottom - stair.top },
      { x: stair.x, z: stair.bottom + .064, w: stair.w, d: .14 }
    ]
  };
});

// climb.js knows the roofs and everything else one can stand on.
let topAt = () => -Infinity;
export function raiseGround(tops) { topAt = tops; }
/** The room a cat is in: none for one on the roof. */
export function roomAt({ x, y, z }) {
  const cottage = cottageAt(x, z);
  return cottage && y > cottageFloor(cottage) + wallHeight + upperWallHeight - .15 ? undefined : cottage;
}

export function landingHeightAt(x, z, altitude = Infinity, stairStep = 0) {
  let ground = floorAt(x, z);
  if (altitude < Infinity) {
    // from the ground one jumps onto things; only once on top does a step lead further up
    const top = topAt(x, z, altitude + (altitude > ground + .3 ? Math.max(.055, stairStep) : .055));
    if (top > ground && !roomAt({ x, y: altitude, z })) return top;
  }
  const area = solids.find(({ cottage }) => (
    Math.abs(x - cottage.x) <= cottage.w / 2 && Math.abs(z - cottage.z) <= cottage.d / 2
  ));
  if (!area) return ground;
  const { cottage, stair, floor } = area;
  const local = cottageSpace(cottage, x, z);
  const deck = floor + wallHeight;
  if (deck <= altitude + stairStep + .055 && hasUpperFloor(cottage, x, z)) ground = deck;
  if (onStairway(cottage, x, z)) {
    const tread = floor + stairsHeight(stair, local.z);
    if (tread <= altitude + stairStep + .055) ground = Math.max(ground, tread);
  }
  for (const [boxes, base] of [[area.ground, floor], [area.upper, deck]]) {
    for (const box of boxes) {
      if (!box.top) continue;
      const top = base + box.top;
      if (top <= altitude + .055 && insideBox(box, local.x, local.z, .008)) ground = Math.max(ground, top);
    }
  }
  return ground;
}

export function walkable(x, z, padding = .34, altitude = -Infinity) {
  if (Math.abs(x) >= edge || Math.abs(z) >= edge || (altitude < 8 && Math.hypot(x + 8, z - 12) <= .8 + padding)) return false;
  for (const area of solids) {
    const { cottage, stair, floor } = area;
    if (Math.abs(x - cottage.x) > cottage.w / 2 + 1 || Math.abs(z - cottage.z) > cottage.d / 2 + 1) continue;
    // over the roof there are no walls
    if (altitude > floor + wallHeight + upperWallHeight - .15) continue;
    const { x: lx, z: lz } = cottageSpace(cottage, x, z);
    if (area.walls.some(box => insideBox(box, lx, lz, padding))) return false;
    const relative = altitude - floor;
    if (relative > wallHeight - .29 && insideBox(area.upperDoor, lx, lz, padding)) return false;
    if (relative >= wallHeight - .095 && relative < wallHeight + 1.02 &&
      area.rails.some(box => insideBox(box, lx, lz, padding))) return false;
    const withinStairs = Math.abs(lx - stair.x) <= stair.w / 2 + padding && lz >= stair.top - padding && lz <= stair.bottom;
    if (withinStairs && stairsHeight(stair, lz) > Math.max(0, relative) + stairStepAllowance) return false;
    const furniture = relative >= wallHeight - .065 ? area.upper : area.ground;
    const height = relative >= wallHeight - .065 ? relative - wallHeight : relative;
    if (furniture.some(box => (!box.top || height < box.top - .035) && insideBox(box, lx, lz, padding))) return false;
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

export const snowbanks = [
  { id: 'west-snow', name: 'Snowbank by Mango’s lane', x: -12.9, z: 17 },
  { id: 'garden-snow', name: 'Snowbank by the garden', x: 5.8, z: -9.7 },
  { id: 'east-snow', name: 'Snowbank by the lanterns', x: 11.7, z: 21.4 }
];

function houseSpot(houseId, x, z, level, label) {
  const cottage = cottages.find(c => c.id === houseId);
  return { ...cottagePoint(cottage, x, z), y: cottageFloor(cottage) + level, cottage, upstairs: level >= wallHeight, label };
}

function outdoorSpot(x, z, label) {
  return { x, z, y: floorAt(x, z), label };
}

export const errands = [
  {
    id: 'hearth', title: 'Warm paws', action: 'Warm Lila’s paws',
    pickup: houseSpot('marley', .05, -2.60, 0, 'Marley’s fireplace'),
    done: 'Lila settles by the fire until her paws are warm.'
  },
  {
    id: 'card', title: 'Lilly’s Christmas card', item: 'card', action: 'Pick up Lilly’s card',
    pickup: houseSpot('lil', -4.98, -.40, .875, 'On Lilly’s sofa'),
    delivery: houseSpot('marley', -.70, 1.40, 0, 'Marley’s sitting room'),
    deliveryAction: 'Give the card to Marley', done: 'Marley smiles and opens Lilly’s Christmas card.'
  },
  {
    id: 'spool', title: 'A spool for Mango', item: 'spool', action: 'Pick up Mango’s spool',
    pickup: houseSpot('mango', .20, 2.07, wallHeight, 'Upstairs at Mango’s'),
    delivery: houseSpot('mango', -.94, -.24, 0, 'Downstairs at Mango’s'),
    deliveryAction: 'Return Mango’s spool', done: 'Mango has the thread back for wrapping presents.'
  },
  {
    id: 'stocking', title: 'Scrappy’s stocking', item: 'stocking', action: 'Pick up the stocking',
    pickup: houseSpot('scrappy', -1.94, -1.07, wallHeight, 'Upstairs at Scrappy’s'),
    delivery: houseSpot('scrappy', -1.93, -2.83, 0, 'By Scrappy’s fireplace'),
    deliveryAction: 'Put the stocking by the fire', done: 'Scrappy’s stocking is ready to hang by the fire.'
  },
  {
    id: 'lantern', title: 'A light for the garden', item: 'lantern', action: 'Pick up the spare lantern',
    pickup: houseSpot('west', .58, .46, wallHeight, 'Upstairs at Hill Cottage'),
    delivery: outdoorSpot(-2.65, -15.46, 'At the garden gate'),
    deliveryAction: 'Set down the lantern', done: 'A spare lantern lights the entrance to Snowdrop’s Garden.'
  },
  {
    id: 'bell', title: 'Ring the Christmas bell', item: 'bell', action: 'Pick up the little bell',
    pickup: houseSpot('north', -1.85, 1.69, wallHeight, 'Upstairs at Ridge Cottage'),
    delivery: outdoorSpot(-6.42, 11.74, 'Beside the village Christmas tree'),
    deliveryAction: 'Hang the bell by the tree', done: 'The Christmas tree has its little bell again.'
  },
  {
    id: 'pinecones', title: 'Pinecones for the window', item: 'pinecones', action: 'Gather the pinecones',
    pickup: outdoorSpot(9.27, -28.16, 'At the far end of Snowdrop’s Garden'),
    delivery: houseSpot('east', .60, 3.19, wallHeight, 'The upstairs window seat at Garden Cottage'),
    deliveryAction: 'Leave the pinecones by the window', done: 'A little pile of pinecones decorates the window seat.'
  },
  {
    id: 'lookout', title: 'The first Christmas star', action: 'Look for the first star',
    pickup: outdoorSpot(4.27, -37.13, 'Snowdrop’s lookout beyond the garden'),
    done: 'Lila spots a star above the snowy hills.'
  }
];

export function errandTarget(errand, phase) {
  if (!errand || phase === 2) return null;
  const spot = phase === 1 && errand.delivery ? errand.delivery : errand.pickup;
  return { ...spot, id: 'errand-' + errand.id, name: spot.label, errand: errand.id };
}
