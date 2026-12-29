// What things are made of. art/light.mjs writes the number of its kind to every corner, art/matter.mjs draws the relief, the tone and the
// roughness of each kind, and matter.js lets the light fall on them. The names and numbers here serve all three.
//   scale: tiles in a metre   bump: how deep the relief looks   tone: how much of the grain's own light and dark shows
//   rough: 0 a mirror, 1 chalk   vary: how much the picture changes that   shine: what it sends back head on   metal: 1 for bare metal
//   sheen: soft light of loose threads at the edge   grain: its fibres run along the piece
export const KINDS = [
  { name: 'none' },
  { name: 'snow', scale: .80, bump: .55, tone: .30, rough: .62, vary: .35, shine: .030, sheen: .10 },
  { name: 'wood', scale: 1.15, bump: .85, tone: .95, rough: .66, vary: .40, shine: .040, grain: true },
  { name: 'stone', scale: 1.10, bump: .80, tone: .70, rough: .78, vary: .30, shine: .040 },
  { name: 'plaster', scale: .55, bump: .22, tone: .32, rough: .88, vary: .15, shine: .035 },
  { name: 'clay', scale: 2.2, bump: .70, tone: .60, rough: .80, vary: .25, shine: .040 },
  { name: 'bark', scale: 1.3, bump: 1.2, tone: 1.0, rough: .92, vary: .15, shine: .030, grain: true },
  { name: 'cloth', scale: 5.0, bump: .60, tone: .45, rough: .90, vary: .15, shine: .030, sheen: .55 },
  { name: 'iron', scale: 3.0, bump: .55, tone: .55, rough: .48, vary: .50, shine: .22 },
  { name: 'brass', scale: 2.4, bump: .22, tone: .30, rough: .26, vary: .50, shine: .80, metal: 1 },
  { name: 'glass', scale: 1.0, bump: .10, tone: .10, rough: .10, vary: .60, shine: .050 },
  { name: 'leaves', scale: 3.4, bump: .80, tone: .80, rough: .55, vary: .40, shine: .040, sheen: .12 },
  { name: 'paint', scale: 1.4, bump: .40, tone: .35, rough: .36, vary: .60, shine: .045, grain: true },
  { name: 'straw', scale: 3.0, bump: .80, tone: .80, rough: .60, vary: .35, shine: .045, sheen: .25, grain: true },
  { name: 'wax', scale: 4.0, bump: .28, tone: .25, rough: .46, vary: .35, shine: .040, sheen: .08 },
  { name: 'paper', scale: 2.6, bump: .20, tone: .25, rough: .52, vary: .40, shine: .042 }
];
const NAMES = [
  ['none', /lamps|embers|flame|^face$/], ['snow', /snow/], ['brass', /brass|gold|bell|cloche/], ['paint', /paint/], ['wood', /wood|spool/], ['stone', /stone/], ['plaster', /plaster/],
  ['clay', /brick|pot$|soil/], ['bark', /bark|cones/], ['iron', /iron|hand_lantern/], ['glass', /ice|window|glass|china|ball|berries|light_set/], ['leaves', /needles|leaves|pine|plant|poinsettia/],
  ['straw', /straw|hair|basket/], ['wax', /wax|cheese|rind|skin|^hand|boot/], ['paper', /paper|gift|parcel|card/], ['cloth', /cloth|ribbon|sweater|skirt|sock|stocking|cushion|yarn|thread|sleeve|cream|things/]
];
export function kindOf(name) {
  const found = NAMES.find(([, how]) => how.test(name));
  if (!found) throw new Error(`matter-kinds.js: what is "${name}" made of?`);
  return KINDS.findIndex(k => k.name === found[0]);
}

const turned = (list, a, b) => list.map(d => { const v = [0, 0, 0]; v[a] = Math.cos(d * Math.PI / 180); v[b] = Math.sin(d * Math.PI / 180); return v; });
/** The ways along which a grain can run, as numbers from 0. The first one, straight up, is also that of all things without a grain. */
export const WAYS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], ...turned([30, 45, 60, 120, 135, 150], 0, 1), ...turned([30, 45, 60, 120, 135, 150], 2, 1), [Math.SQRT1_2, 0, Math.SQRT1_2]];
/** What has no grain has its number free for something else: this one gives light, and behind this one lies a room with a lamp. */
export const SHINES = 1, WINDOW = 2;
export function wayOf(v) {
  let best = 0, most = -1;
  WAYS.forEach((w, i) => { const d = Math.abs(w[0] * v[0] + w[1] * v[1] + w[2] * v[2]); if (d > most + 1e-4) { most = d; best = i; } });
  return best;
}
