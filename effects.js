// The costly effects, each with a switch of its own, and what works the switches: a device that cannot keep up loses first the effects,
// one after the other, then the far distances, and last a part of the picture's sharpness. When it has time to spare it gets them back.

/** `on`: switched on. `value`: how much of it shows, 0 to 1; at 0 it costs nothing. */
const effect = () => ({ on: true, value: 1 });
export const effects = {
  mirror: effect(),    // the village in the ice: draws it a second time
  corners: effect(),   // soft shade where things meet
  materials: effect(), // relief, highlights and reflections on every surface
  beams: effect(),     // the low sun's rays
  rooms: effect(),     // rooms behind lit windows
  glow: effect(),      // light around lamps and glints
  finish: effect()     // smooth edges and the balance of colours; without it the village goes straight to the screen
};
/** What goes first when the device is too slow. The finish carries mirror, corners, beams and glow, so it goes last. */
export const ORDER = ['mirror', 'corners', 'materials', 'beams', 'rooms', 'glow', 'finish'];
const FADE = .6, FRAMES = 45, WINDOW = 1.6;

/** Lets a switched effect come and go softly, so that nothing jumps. */
export function fadeEffects(dt) {
  for (const e of Object.values(effects)) e.value = e.on ? Math.min(1, e.value + dt / FADE) : Math.max(0, e.value - dt / FADE);
}

/**
 * `without`: effects that this device never gets. `range`: how far detail reaches, between `least` and `most`.
 * `slow` and `fast`: seconds for a frame above which something goes, and below which something may come back.
 */
export function makeAdjuster({ range, least, most, slow, fast, without = [] }) {
  for (const name of ORDER) Object.assign(effects[name], without.includes(name) ? { on: false, value: 0 } : { on: true, value: 1 });
  let open = ORDER.filter(name => !without.includes(name));
  // a step up that made it slow is not tried again
  const refused = new Set();
  let samples = [], spent = 0, rest = 1, quick = 0, undo = null;
  const self = { scale: 1, refused, frame, wear };

  function down() {
    if (undo) { undo(); undo = null; return; }
    const next = open.find(name => effects[name].on);
    if (next) effects[next].on = false;
    else if (range.value > least) range.value = Math.max(least, range.value * .78);
    else self.scale = Math.max(.68, self.scale * .88);
  }
  function up() {
    const before = range.value, back = open.findLast(name => !effects[name].on && !refused.has(name));
    if (self.scale < 1) self.scale = Math.min(1, self.scale + .06);
    else if (before < most) {
      range.value = Math.min(most, before * 1.2);
      undo = () => { range.value = most = before; };
    } else if (back) {
      effects[back].on = true;
      undo = () => { effects[back].on = false; refused.add(back); };
    } else return false;
    return true;
  }
  /**
   * Other limits for a while, as in a headset, which has less time for a frame and cannot do the finish. Gives back what ends it.
   * `off`: effects that start switched off there and may come on when there is time.
   */
  function wear(limits) {
    const before = { least, most, slow, fast, open, reach: range.value, scale: self.scale, on: ORDER.filter(name => effects[name].on), refused: [...refused] };
    const begin = (on, value) => {
      for (const name of ORDER) Object.assign(effects[name], { on: on.includes(name), value: Number(on.includes(name)) });
      range.value = value;
      samples = [];
      spent = quick = 0;
      rest = 1.5;
      undo = null;
    };
    ({ least, most, slow, fast } = limits);
    open = open.filter(name => !limits.without.includes(name));
    self.scale = 1;
    begin(open.filter(name => before.on.includes(name) && !limits.off.includes(name)), Math.max(least, Math.min(most, range.value)));
    return () => {
      ({ least, most, slow, fast, open } = before);
      self.scale = before.scale;
      refused.clear();
      before.refused.forEach(name => refused.add(name));
      begin(before.on, before.reach);
    };
  }
  /** Call it with the time since the last frame. */
  function frame(interval) {
    // a hidden page draws nothing for a while: that says nothing about the device
    if (!(interval > 0) || interval > 1) return;
    // the first moments after a start or a change are not a fair test
    if (rest > 0) { rest -= interval; return; }
    samples.push(interval);
    spent += interval;
    if (samples.length < FRAMES && (spent < WINDOW || samples.length < 8)) return;
    // single hitches do not count
    samples.sort((a, b) => a - b);
    const kept = samples.slice(0, Math.ceil(samples.length * .93)), average = kept.reduce((a, b) => a + b, 0) / kept.length;
    samples = [];
    spent = 0;
    let changed = false;
    if (average > slow) {
      // far too slow: do not make the player wait for every single step
      const steps = undo ? 1 : average > slow * 2.2 ? 3 : average > slow * 1.4 ? 2 : 1;
      for (let i = 0; i < steps; i++) down();
      changed = true;
      quick = 0;
    } else if (average < fast) {
      // the last step up is good
      if (++quick === 1) undo = null;
      if (quick >= 3) { changed = up(); quick = 0; }
    } else quick = 0;
    if (changed) rest = FADE + .1;
  }
  return self;
}
