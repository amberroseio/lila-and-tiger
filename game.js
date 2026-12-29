import { places, ornaments, mice, dogs, home, cheese, garden, gardenMouse, cottageAt, cottagePoint, cottageSpace, floorAt, landingHeightAt, roomAt, walkable, cottageStairs, onStairway, upstairs, stairStepAllowance, houseTasks, cottageResidents, snowbanks, errands, errandTarget, frozenLake, villageFirs, isLakeIce } from './village.js?v=28';
import { activeFork, createTrackForks, makeTrackStamp } from './footprints.js?v=28';
import { drawMap, mapReady, mapTargets, pickTarget } from './map.js?v=28';
import { courses, createRun, runnerTurn, runnerJump, jumpHeight, sampleCourse, sampleSegment, advanceRun } from './runner-course.js?v=13';
import { playSound, prepareSounds, soundEnabled, toggleSound } from './game-sound.js?v=14';
import { headsetHere } from './headset-here.js';
import { steerOnIce } from './ice-motion.js?v=28';
import { advanceClimb, board, climbDown, edgeAhead, faceAhead, grab, isAloft, keepOut, leapAhead, leapTo, letGo, makeTrail, mayStep, offPerch, scramble, starCount, stars } from './climb.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), body = $('panel-body'), stage = $('stage'), scene = $('scene');
const coarse = matchMedia('(pointer: coarse)');
const touchDevice = () => coarse.matches || (navigator.maxTouchPoints > 0 && /Silk\//i.test(navigator.userAgent));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const keys = new Set();
const thumbstick = { pointer: null, side: 0, front: 0 };
const joystick = $('movement-stick');
const chaseRange = 2.6;
const runnerEntrances = [
  ...mice.map(mouse => ({ ...mouse, radius: 2.6, mouse: true })),
  { ...gardenMouse, radius: 3.2, mouse: true },
  ...dogs.map((dog, index) => ({ ...dog, id: 'dog-' + index, radius: 6.8 }))
];
const params = new URLSearchParams(location.search);
const previewChoice = params.get('runner');
const runnerPreview = previewChoice === 'mouse' ? 'garden-mouse' : previewChoice === 'dog' ? 'dog-1' : null;
const storage = 'lila-and-tiger-christmas-v1';
const maxBond = 5;
const lowBond = 1;
const digGoal = 24;
const cleanupSeconds = 10;
const heartInterval = 300;
const savedSets = ['invited', 'collected', 'scared', 'mischief', 'stopped', 'houseDone', 'snowRescued', 'ownerWarnings', 'stars'];
const actor = (x, z) => ({ x, z, y: floorAt(x, z), facing: 0, moving: false, steps: 0, grounded: true, jumpVelocity: 0, vx: 0, vz: 0, skidding: false, shookTree: false, climb: null, leap: null, up: null, ahead: null, held: false, aloft: false });
const state = {
  player: actor(0, 21), kitten: actor(1.45, 22), yaw: .12, pitch: .12,
  invited: new Set(), collected: new Set(), scared: new Set(), mischief: new Set(), stopped: new Set(), houseDone: new Set(), snowRescued: new Set(), ownerWarnings: new Set(), stars: new Set(),
  runnerMode: null, run: null, groom: null, cleanupWarning: null, houseEscort: null, snowHide: null, trackedErrand: null, errands: {}, snowyTiger: false, bond: 3, calmUntil: 0, treeSnow: null, digSnow: null, heartTime: 0, mischiefLevel: 0, stillTime: 0,
  gardenEntered: false, gardenMouseChased: false, gardenMouseActor: actor(gardenMouse.x, gardenMouse.z), called: false, cheeseSaved: false, finished: false, chase: null,
  mouseActors: mice.map(m => ({ ...actor(m.x, m.z), bolting: false })),
  dogActors: dogs.map(d => actor(d.x, d.z)),
  residentActors: Object.fromEntries(cottageResidents.map(resident => [
    resident.cottage.id, { ...actor(resident.x, resident.z), facing: resident.facing }
  ]))
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const trail = [];
let world, playing = false, openPanel, selected, toastTimer, drag;
let portrait, portraitFocus, portraitTime = 0;
let frameRequest = null;
let lastFrame = null, elapsed = 0, hudTime = 1, mapTime = 0, action;
let previousMap;
let lastGroom = -20;
let visitedIce = false;
let tigerBlockedTime = 0;
let tigerPounce = null;
let nextTigerPounce = 0;
let exitedChase;
let lastRoom, houseBannerUntil = 0;
const lilRibbon = houseTasks.find(task => task.decoration === 'ribbon');

function resume() {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || '{}');
    for (const name of savedSets) {
      if (Array.isArray(data[name])) state[name] = new Set(data[name]);
    }
    for (const errand of errands) {
      const phase = data.errands?.[errand.id];
      if (phase === 1 || phase === 2) state.errands[errand.id] = phase;
    }
    state.trackedErrand = errands.find(errand => errand.id === data.trackedErrand && state.errands[errand.id] === 1)?.id ??
      errands.find(errand => state.errands[errand.id] === 1)?.id ?? null;
    if (Number.isFinite(data.heartTime)) state.heartTime = Math.min(heartInterval, Math.max(0, data.heartTime));
    if (Number.isFinite(data.bond) && (data.bondRules || data.bond > 0)) state.bond = Math.min(maxBond, Math.max(0, Math.floor(data.bond)));
    state.gardenEntered = data.gardenEntered === true || data.mazeEntered === true;
    for (const name of ['gardenMouseChased', 'called', 'cheeseSaved', 'finished']) state[name] = data[name] === true;
  } catch {
    // Saving is optional when storage is unavailable.
  }
}

function save() {
  if (runnerPreview) return;
  try {
    localStorage.setItem(storage, JSON.stringify({
      ...Object.fromEntries(savedSets.map(name => [name, [...state[name]]])),
      bond: state.bond, bondRules: true, heartTime: state.heartTime, errands: state.errands, trackedErrand: state.trackedErrand,
      gardenEntered: state.gardenEntered, gardenMouseChased: state.gardenMouseChased, called: state.called, cheeseSaved: state.cheeseSaved, finished: state.finished
    }));
  } catch {
    // The current game can continue without persistent storage.
  }
}

function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function notify(type, title, copy) {
  $('toast-type').textContent = type;
  $('toast-title').textContent = title;
  $('toast-copy').textContent = copy;
  $('toast').classList.toggle('mission-complete', type === 'Mission complete');
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4400);
}

function completeMission(title, copy) {
  notify('Mission complete', title, copy);
  const sparkles = $('mission-sparkles');
  sparkles.replaceChildren(...Array.from({length: 7}, (_, i) => {
    const star = make('i', i % 3 ? '✦' : '✧');
    star.style.setProperty('--angle', i * 51 + 'deg');
    star.style.setProperty('--delay', (i % 3) * 52 + 'ms');
    return star;
  }));
}

function nextTarget() {
  if (state.houseEscort) return state.houseEscort.door;
  if (state.cleanupWarning) return state.cleanupWarning.mess;
  if (state.snowHide) return activeFork(state.snowHide) ?? { ...state.snowHide.bank, name: 'Tiger’s snowbank' };
  if (state.chase) {
    const kitten = state.kitten;
    const cottage = roomAt(kitten);
    return { ...kitten, cottage, upstairs: upstairs(cottage, kitten.y), name: 'Tiger' };
  }
  if (state.finished) return null;
  if (state.called) return state.cheeseSaved ? home : cheese;
  const neighbor = places.find(p => !state.invited.has(p.id));
  if (!neighbor) return mice.find(m => !state.scared.has(m.id)) ?? home;
  if (neighbor.id !== 'snowdrop') return neighbor;
  if (!state.gardenEntered) return garden;
  if (!state.gardenMouseChased) return { ...state.gardenMouseActor, id: gardenMouse.id, name: gardenMouse.name };
  return ornaments.find(o => !state.collected.has(o.id)) ?? neighbor;
}

function currentTarget() {
  if (state.run || runnerPreview) return null;
  if (selected && !mapTargets(state).some(mark => mark.id === selected.id && !state.invited.has(mark.id))) selected = null;
  if (state.chase || state.snowHide || state.houseEscort || state.cleanupWarning) return nextTarget();
  if (selected?.errand) return errandTarget(errands.find(item => item.id === selected.errand), state.errands[selected.errand]) || nextTarget();
  if (selected?.id === gardenMouse.id) return { ...state.gardenMouseActor, id: gardenMouse.id, name: gardenMouse.name };
  if (!selected && state.trackedErrand) {
    const errand = errands.find(item => item.id === state.trackedErrand);
    const delivery = errandTarget(errand, state.errands[errand.id]);
    if (delivery) return delivery;
  }
  const room = roomAt(state.player);
  const high = upstairs(room, state.player.y);
  if (!selected && room) {
    const mess = houseTasks.find(task => task.cottage === room && task.upstairs === high &&
      !state.houseDone.has(task.id) && state.mischief.has(task.id));
    if (mess) return mess;
    if (high && !state.houseDone.has(lilRibbon.id) && room === lilRibbon.cottage) return lilRibbon;
  }
  return selected || nextTarget();
}

function progress(force = true) {
  const target = currentTarget();
  const { x, z } = state.player;
  if (!force && previousMap && Math.hypot(x - previousMap.x, z - previousMap.z) < .075 &&
      Math.abs(state.yaw - previousMap.yaw) < .010 && target?.id === previousMap.target &&
      state.invited.size === previousMap.invited && state.scared.size === previousMap.scared &&
      state.collected.size === previousMap.collected) return;
  if (!previousMap || state.invited.size !== previousMap.invited) {
    $('progress-count').textContent = state.invited.size + ' / ' + places.length;
    document.querySelectorAll('.progress-dots i').forEach((dot, index) => dot.classList.toggle('found', index < state.invited.size));
  }
  drawMap($('mini-map'), state, target);
  previousMap = { x, z, yaw: state.yaw, target: target?.id, invited: state.invited.size,
    scared: state.scared.size, collected: state.collected.size };
}

mapReady.then(() => {
  // the picture is often there before the game starts, and the first map was drawn without it
  progress();
  if (body.querySelector('.field-map')) populateMap();
});

function setTarget(mark) {
  selected = mark;
  populateMap();
  body.querySelector('[data-target="' + mark.id + '"]')?.focus();
  progress();
}

function populateMap() {
  const canvas = make('canvas', '', 'field-map');
  canvas.height = Math.max(180, Math.min(460, Math.round(innerHeight * .48)));
  canvas.width = Math.max(245, Math.min(720, Math.round(innerWidth - 74), Math.round(canvas.height * 1.62)));
  canvas.setAttribute('aria-label', 'Map of Lantern Hollow, showing Home, Frozen Lake, the houses, and Snowdrop’s Garden');
  canvas.addEventListener('click', event => {
    const mark = pickTarget(canvas, event, state);
    if (mark) setTarget(mark);
  });
  const buttons = make('div', '', 'landmark-list');
  for (const mark of mapTargets(state)) {
    const button = make('button', mark.place ? mark.name + ' · ' + mark.place : mark.name, 'landmark');
    button.dataset.target = mark.id;
    button.setAttribute('aria-pressed', String(currentTarget()?.id === mark.id));
    button.classList.toggle('active', currentTarget()?.id === mark.id);
    button.addEventListener('click', () => setTarget(mark));
    buttons.append(button);
  }
  const key = make('ul', '', 'map-key');
  for (const [color, text] of [['home', 'Home · Marley’s house'], ['friend', 'Friends and tasks'], ['active', 'Your waypoint'], ['player', 'Lila']]) {
    const item = make('li');
    item.append(make('i', '◆', color), document.createTextNode(text));
    key.append(item);
  }
  const active = currentTarget();
  body.replaceChildren(canvas, key, make('p', active ? 'Waypoint · ' + active.name + (active.upstairs ? ' · Upstairs' : '') : 'Select a destination on the map.', 'panel-note'),
    buttons);
  drawMap(canvas, state, currentTarget(), true);
}

function populateJournal() {
  const cards = make('div', '', 'journal-grid');
  for (const friend of places) {
    const card = make('article', '', 'journal-card');
    const invited = state.invited.has(friend.id);
    const task = friend.id === 'snowdrop'
      ? 'Chase the garden mouse and find the three ornaments (' + state.collected.size + ' / 3).'
      : (state.stopped.has(friend.id) || state.houseDone.has(friend.id)) ? 'The mess is taken care of. Invite ' + friend.name + ' to supper at Marley’s house.'
      : state.mischief.has(friend.id) ? friend.task + ' and invite ' + friend.name + '.'
      : 'Meet ' + friend.name + ' and keep an eye on Tiger.';
    card.append(make('h3', friend.name + (invited ? ' ✓' : '')), make('p', friend.place, 'card-location'), make('p', invited ? friend.note : task));
    cards.append(card);
  }
  const extra = make('div', '', 'journal-grid');
  for (const task of houseTasks) {
    const card = make('article', '', 'journal-card');
    const done = state.houseDone.has(task.id);
    const copy = done ? task.praise : task === lilRibbon ? 'Look for the red ribbon on the upstairs rug by the landing.' :
      state.mischief.has(task.id) ? task.task + '.' : task.tempting;
    card.append(make('h3', task.name + (done ? ' ✓' : '')), make('p', task.cottage.name + (task.upstairs ? ' · Upstairs' : ' · Downstairs'), 'card-location'), make('p', copy));
    if (!done) {
      const locate = make('button', 'Mark on map', 'landmark');
      locate.addEventListener('click', () => { selected = task; showPanel('map'); });
      card.append(locate);
    }
    extra.append(card);
  }
  const errandCards = make('div', '', 'journal-grid');
  for (const errand of errands) {
    const phase = state.errands[errand.id];
    const mark = errandTarget(errand, phase);
    const card = make('article', '', 'journal-card');
    card.append(make('h3', errand.title + (mark ? '' : ' ✓')),
      make('p', mark ? (phase === 1 ? 'Take it to ' : 'Go to ') + mark.label : errand.done));
    if (mark && !phase && errand.delivery) card.append(make('p', 'Deliver to ' + errand.delivery.label + '.'));
    if (mark) {
      const locate = make('button', 'Mark on map', 'landmark');
      locate.addEventListener('click', () => {
        state.trackedErrand = errand.id;
        selected = mark;
        showPanel('map');
      });
      card.append(locate);
    }
    errandCards.append(card);
  }
  const snowSummary = state.snowHide ? 'Tiger went missing. Follow his pawprints to the snowbank.' :
    'Snowbank rescues · ' + state.snowRescued.size + ' / ' + snowbanks.length;
  body.replaceChildren(
    make('p', state.invited.size + ' of 4 cats invited to Christmas supper at Marley’s house. The map marks it as Home.', 'panel-note'), cards,
    make('p', 'Lost stars from the village tree · ' + state.stars.size + ' / ' + starCount + '. Look on roofs, chimneys, treetops and strings of lights.', 'panel-note'),
    make('p', 'Chase the mice away from the house · ' + state.scared.size + ' / ' + mice.length, 'panel-note'),
    make('p', state.finished ? 'Christmas supper is underway at Marley’s.' :
      state.cheeseSaved ? 'The cheese is safe. Go to Marley on the porch.' :
      state.called ? 'Marley has called you home. Catch Tiger before he gets to the cheese.' :
      'When Marley calls, take Tiger home for supper.', 'panel-note'),
    make('h3', 'Upstairs mischief'), extra, make('p', snowSummary, 'panel-note'),
    make('p', 'Lila and Tiger’s bond · ' + state.bond + ' / 5', 'panel-note'),
    make('h3', 'Village errands · ' + Object.values(state.errands).filter(phase => phase === 2).length + ' / ' + errands.length),
    errandCards
  );
}

function populateHelp() {
  const rows = [
    ['W A S D / ↑ ↓', 'Walk. On a touchscreen, drag the thumbstick to move.'],
    ['Mouse / ← →', 'Move the mouse to look around. Click the scene to look all the way round. A click then does what the button on the screen offers. Press Esc to free the mouse. You can also drag the view or turn with the arrow keys. On touchscreens, drag the scene outside the thumbstick.'],
    ['Shift / Run button', 'Sprint after Tiger or escape the dogs.'],
    ['Space / Jump button', 'Jump onto furniture such as the cottage sofas and tables.'],
    ['Climbing', 'Jump at a wall, a tree, a lamp post or a snowman to climb it. Up and down climb, left and right go round. Jump again for a quick scramble; hold back and jump to spring off. At the edge of a roof, Climb down takes you back onto the wall.'],
    ['Leaping', 'High up, look at a chimney, a treetop or a snowbank. When the mark appears, jump takes you there. The strings of lights are paths: walk onto one from a roof or a treetop.'],
    ['G / Groom Tiger', 'Get close to groom Tiger, distract him from mischief, or clean snow off him.'],
    ['E / tap action', 'Nudge Tiger away up close, tidy his messes, invite a friend, or pick up an ornament.'],
    ['In a headset', 'Left stick walks where you look, right stick turns. A jumps, climbs and leaps, B or the trigger acts, X grooms Tiger, a grip runs, Y opens the menu. In a chase, push a stick left or right at the bends.'],
    ['M / J', 'Open the village map or your journal.'],
    ['Pause / P', 'Pause the game and take a break.'],
    ['Tap a cat / F', 'Look at Lila or Tiger from the front. Press F or choose Cat faces to see them together.'],
    ['Esc', 'Close a panel.']
  ];
  const list = make('dl', '', 'help-grid');
  for (const [key, text] of rows) list.append(make('dt', key), make('dd', text));
  const replay = make('button', 'Start a new Christmas…', 'landmark');
  replay.addEventListener('click', () => showPanel('restart'));
  body.replaceChildren(list, replay);
}

function openPortrait(choice) {
  if (!playing || panel.open || state.groom) return;
  if (!portrait) {
    portraitFocus = document.activeElement;
    portraitTime = 0;
  }
  portrait = choice;
  drag = null;
  keys.clear();
  resetThumbstick();
  if (document.pointerLockElement) document.exitPointerLock();
  stage.classList.add('portrait-mode');
  $('portrait-controls').hidden = false;
  $('portrait-button').setAttribute('aria-expanded', 'true');
  for (const button of document.querySelectorAll('[data-portrait]')) {
    const active = button.dataset.portrait === choice;
    button.setAttribute('aria-pressed', String(active));
    if (active) button.focus({ preventScroll: true });
  }
}

function closePortrait(restoreFocus = true) {
  if (!portrait) return;
  portrait = null;
  $('portrait-controls').hidden = true;
  $('portrait-button').setAttribute('aria-expanded', 'false');
  stage.classList.remove('portrait-mode');
  if (restoreFocus) portraitFocus?.focus({ preventScroll: true });
  portraitFocus = null;
}

function populateTrackFork() {
  const hide = state.snowHide;
  const fork = activeFork(hide);
  if (!fork) return;
  const desc = make('p', 'Tiger leaves small, round pawprints. Which direction should Lila take?', 'panel-note');
  const sample = makeTrackStamp('cat', '#ffdda6');
  sample.className = 'track-sample';
  sample.setAttribute('aria-label', 'Tiger’s small pawprint with four round toe marks');
  sample.setAttribute('role', 'img');
  desc.prepend(sample);
  const choices = make('div', '', 'track-choices');
  const result = make('p', '', 'track-feedback');
  result.setAttribute('role', 'status');
  for (const [index, option] of fork.options.entries()) {
    const button = make('button', '', 'landmark track-choice');
    const stamp = makeTrackStamp(option.mark, '#f3e6ce');
    stamp.setAttribute('aria-hidden', 'true');
    button.append(stamp, make('span', ['← ', '↑ ', '→ '][index] + option.name));
    button.addEventListener('click', () => {
      if (activeFork(hide) !== fork) return;
      if (option.mark !== 'cat') {
        const label = { dog: 'a dog’s pawprints', bird: 'bird tracks', boot: 'boot prints' }[option.mark];
        result.textContent = 'Those are ' + label + '. Try again.';
        button.disabled = true;
        choices.querySelector('button:not(:disabled)')?.focus();
        return;
      }
      hide.forkIndex++;
      panel.close();
      const content = activeFork(hide) ? 'Follow the arrow to the next fork.' : 'Follow the last prints to the snowbank and dig Tiger out.';
      notify('Tiger’s trail', 'That’s Tiger’s pawprint!', content);
      updateHud();
      progress();
    });
    choices.append(button);
  }
  body.replaceChildren(desc, choices, result);
}

function showPanel(name) {
  closePortrait(false);
  if (panel.open && openPanel === name) { panel.close(); return; }
  keys.clear();
  resetThumbstick();
  drag = null;
  if (document.pointerLockElement) document.exitPointerLock();
  openPanel = name;
  panel.classList.toggle('pause-panel', name === 'pause');
  $('panel-title').textContent = {
    map: 'Village map', journal: 'Christmas journal', help: 'Controls', pause: 'Game paused',
    tracks: 'Which way did Tiger go?', ending: 'Home for Christmas', restart: 'Start a new Christmas?'
  }[name];
  if (name === 'map') populateMap();
  if (name === 'journal') populateJournal();
  if (name === 'help') populateHelp();
  if (name === 'tracks') populateTrackFork();
  if (name === 'pause') {
    const resumeButton = make('button', 'Keep playing', 'primary');
    const helpButton = make('button', 'Controls', 'landmark');
    resumeButton.addEventListener('click', () => panel.close());
    helpButton.addEventListener('click', () => showPanel('help'));
    body.replaceChildren(resumeButton, helpButton);
    if (worn()) for (const [label, run] of [['Village map', () => showPanel('map')], ['Christmas journal', () => showPanel('journal')], ['Leave VR', () => { panel.close(); world.worn.leave(); }]]) {
      const button = make('button', label, 'landmark');
      button.addEventListener('click', run);
      body.append(button);
    }
    if (state.run) {
      const exitButton = make('button', 'Exit chase', 'landmark');
      const skipButton = make('button', 'Skip chase', 'landmark');
      exitButton.addEventListener('click', () => { endRunner('exit'); panel.close(); });
      skipButton.addEventListener('click', () => { endRunner('skip'); panel.close(); });
      body.append(exitButton, skipButton, make('p', 'Exit to try again later. Skip to finish the task without collecting stars.', 'panel-note'));
    }
  }
  if (name === 'ending') {
    const copy = make('p', 'Marley opens the door to four new friends. The ornaments are back on the tree, the mice have left the yard, and Tiger has a cat treat of his own while Marley saves the Christmas cheese for supper.', 'ending');
    const button = make('button', 'Back to the village', 'primary');
    button.addEventListener('click', () => panel.close());
    body.replaceChildren(copy, button);
  }
  if (name === 'restart') {
    const button = make('button', 'Restart Christmas Eve', 'primary');
    button.addEventListener('click', () => {
      try { localStorage.removeItem(storage); } catch { /* Storage is optional. */ }
      location.reload();
    });
    body.replaceChildren(make('p', 'This clears your saved Christmas Eve tasks.', 'panel-note'), button);
  }
  if (!panel.open) panel.showModal();
}

function move(cat, dx, dz, padding, altitude) {
  const x = cat.x, z = cat.z;
  if (walkable(x + dx, z, padding, altitude)) cat.x += dx;
  if (walkable(cat.x, z + dz, padding, altitude)) cat.z += dz;
  const covered = distance(cat, { x, z });
  cat.moving = covered > .001;
  if (altitude === undefined) cat.y = floorAt(cat.x, cat.z);
  if (cat.moving) {
    const heading = Math.atan2(x - cat.x, z - cat.z);
    const delta = Math.atan2(Math.sin(heading - cat.facing), Math.cos(heading - cat.facing));
    cat.facing += delta * .45;
    cat.steps += covered;
  }
  return covered;
}

function approach(cat, point, speed, dt, padding = .27) {
  const gap = distance(cat, point);
  const fraction = gap > 0 ? Math.min(1, speed * dt / gap) : 0;
  const dx = (point.x - cat.x) * fraction, dz = (point.z - cat.z) * fraction;
  if (cat !== state.kitten) return move(cat, dx, dz, padding);
  const covered = move(cat, dx, dz, padding, cat.y);
  cat.y = landingHeightAt(cat.x, cat.z, cat.y, stairStepAllowance);
  return covered;
}

/** Tiger gathers speed and loses it; he doesn't switch between two paces. */
let tigerSpeed = 0;
function tigerPace(wanted, dt) {
  tigerSpeed += (wanted - tigerSpeed) * (1 - Math.exp(-dt * (wanted > tigerSpeed ? 6 : 9)));
  return tigerSpeed;
}

const climbTrail = makeTrail();
let climbHint = null, airTime = 0;
/** While she has to catch, dig or flee she stays on the ground. */
const freeToClimb = () => !(state.run || state.runnerMode || state.chase || state.snowHide || state.houseEscort || state.cleanupWarning || state.groom || runnerPreview);
const wayOf = cat => [-Math.sin(cat.facing), -Math.cos(cat.facing)];

/** What a jump would do right now: climb, leap or let herself down. */
function climbChoice() {
  const { player } = state;
  if (!freeToClimb() || player.leap || roomAt(player)) return null;
  const target = leapAhead(player, state.yaw);
  if (player.climb && !player.climb.perched && player.climb.face.kind !== 'rope') return target && { kind: 'leap', target, at: target };
  if (!player.climb && player.grounded) {
    const face = faceAhead(player, ...wayOf(player)) ?? faceAhead(player, -Math.sin(state.yaw), -Math.cos(state.yaw), .8);
    if (face) return { kind: 'climb', face, at: { x: player.x, y: player.y + .75, z: player.z } };
  }
  return target && { kind: 'leap', target, at: target };
}

function touchedDown(what) {
  const { player } = state;
  if (what === 'held') { player.shookTree = false; shakeNearbyTree(); }
  if (what !== 'bank') return;
  notify('Lila', 'A perfect landing', 'Deep snow is soft, however high you leap from.');
  state.kitten.onTrail = false;
  climbTrail.clear();
}

/** One moment of climbing. False when she is on her feet, on the ground or on a roof. */
function advanceOnHigh(front, side, dt) {
  const { player } = state;
  if (!player.climb && !player.leap) return false;
  const before = player.climb;
  touchedDown(advanceClimb(player, { front, side, yaw: state.yaw, run: player.running }, dt));
  if (player.climb && !player.climb.perched && player.climb.face.kind !== 'rope' && !(elapsed - (state.lookedAt ?? -9) < 1.4)) {
    // the view comes round behind her, and goes with her round a trunk
    const off = Math.atan2(Math.sin(player.facing - state.yaw), Math.cos(player.facing - state.yaw));
    state.yaw += off * (1 - Math.exp(-dt * (before === player.climb ? 4 : 7)));
  }
  return true;
}

function collectStars() {
  const { player } = state;
  const star = stars.find(item => !state.stars.has(item.id) && Math.hypot(item.x - player.x, item.y - player.y - .5, item.z - player.z) < 1.15);
  if (!star) return;
  state.stars.add(star.id);
  save();
  const count = state.stars.size;
  if (count === starCount) {
    state.bond = maxBond;
    completeMission('The village tree shines again!', 'You found all ' + starCount + ' stars. Go and look at the tree by the lake.');
  } else notify('Lost stars', 'Star found · ' + count + ' / ' + starCount, count === 1 ? 'The wind blew the stars off the village tree. This one is back in its place.' : 'It shines on the village tree again.');
}

function advanceLila(dt) {
  const { player } = state;
  const turning = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
  state.yaw += turning * dt * 3.05;
  const front = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + thumbstick.front;
  const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + thumbstick.side;
  player.running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const scale = (player.running ? 8.3 : 4.25) / Math.max(1, Math.hypot(front, side));
  if (advanceOnHigh(front, side, dt)) {
    player.aloft = isAloft(player);
    return;
  }
  const previousY = player.y;
  const priorRoom = roomAt(player);
  const wasOnStairs = onStairway(priorRoom, player.x, player.z);
  const nextY = player.grounded ? previousY : previousY + player.jumpVelocity * dt - 7.2 * dt * dt;
  const x = player.x, z = player.z;
  const sin = Math.sin(state.yaw), cos = Math.cos(state.yaw);
  steerOnIce(player, (side * cos - front * sin) * scale, (-side * sin - front * cos) * scale, !player.aloft && isLakeIce(x, z), dt);
  if (!mayStep(player, x + player.vx * dt * 3, z, player.running)) player.vx = 0;
  if (!mayStep(player, x, z + player.vz * dt * 3, player.running)) player.vz = 0;
  move(player, player.vx * dt, player.vz * dt, .34, Math.max(previousY, nextY));
  keepOut(player, x, z);
  const wish = Math.hypot(player.vx, player.vz);
  airTime = player.grounded ? 0 : airTime + dt;
  if (freeToClimb() && wish > 1.5) {
    // claws catch what she flies against, and a string of lights is a path
    const face = airTime > .10 && !roomAt(player) && faceAhead(player, player.vx / wish, player.vz / wish, .55);
    if (face) { grab(player, face); return; }
    if (player.grounded && player.aloft && board(player, player.vx / wish, player.vz / wish)) return;
  }
  if (player.moving || turning) state.restYaw = state.yaw;
  if (player.x === x) player.vx = 0;
  if (player.z === z) player.vz = 0;
  const room = roomAt(player);
  const onStairs = onStairway(room, player.x, player.z);
  const allowance = player.grounded ? stairStepAllowance : 0;
  const ground = landingHeightAt(player.x, player.z, Math.max(previousY, nextY), allowance);
  if (player.grounded) {
    if (previousY - ground > (wasOnStairs || onStairs || player.aloft ? stairStepAllowance : .11)) player.grounded = false;
    else player.y = ground;
  } else if (player.jumpVelocity <= 0 && nextY <= ground) {
    player.y = ground;
    player.grounded = true;
    player.jumpVelocity = 0;
  } else {
    player.y = nextY;
    player.jumpVelocity -= 14.4 * dt;
  }
  if (!player.moving && turning) player.facing += Math.atan2(Math.sin(state.yaw - player.facing), Math.cos(state.yaw - player.facing)) * Math.min(1, dt * 15);
  player.aloft = isAloft(player);
  if (!visitedIce && !player.aloft && isLakeIce(player.x, player.z)) {
    visitedIce = true;
    notify('Frozen Lake', 'You’re on ice!', 'Let go to glide, or steer against the slide to slow down.');
  }
  if (!player.grounded) shakeNearbyTree();
  if (player.aloft) return;
  const lastStep = trail[trail.length - 1];
  if (player.grounded && (!lastStep || distance(lastStep, player) > .36 || Math.abs(lastStep.y - player.y) > .28)) {
    trail.push({ x: player.x, y: player.y, z: player.z });
    if (trail.length > 64) trail.shift();
  }
}

function jump() {
  if (!playing || panel.open || portrait || state.groom) return;
  if (state.run) return runnerJump(state.run);
  const choice = climbChoice(), on = state.player.climb;
  if (choice?.kind === 'climb') return grab(state.player, choice.face);
  if (choice?.kind === 'leap') return leapTo(state.player, choice.target);
  if (on) {
    const back = keys.has('KeyS') || keys.has('ArrowDown') || thumbstick.front < -.4;
    if (on.perched || on.face.kind === 'rope') letGo(state.player, 3.6);
    else if (back) letGo(state.player, 4.2);
    else scramble(state.player);
    return;
  }
  if (!state.player.grounded) return;
  state.player.grounded = false;
  state.player.jumpVelocity = 6.65;
  state.player.shookTree = false;
  shakeNearbyTree();
}

function shakeNearbyTree() {
  const { player, treeSnow } = state;
  if (player.shookTree || (treeSnow && elapsed - treeSnow.start < .55)) return;
  const tree = villageFirs.find(fir => distance(player, fir) < (player.climb ? 2.6 : 1.64));
  if (!tree || roomAt(player)) return;
  player.shookTree = true;
  state.treeSnow = { tree, start: elapsed };
}

function startChase(point) {
  landTigerPounce();
  const focus = point.id === cheese.id ? { x: point.x + .45, z: point.z + .50 } :
    point.decoration || point.icePrank ? point : { x: point.x - .84, z: point.z + .39 };
  state.chase = { point, focus, time: 0, stoppedTime: 0, limit: state.bond <= lowBond || state.mischiefLevel >= 60 ? 2.35 : 3.8 };
  trail.length = 0;
}

function finishChase(stopped) {
  const { point } = state.chase;
  state.chase = null;
  state.kitten.sniff = false;
  state.kitten.skidding = false;
  trail.length = 0;
  if (!stopped && !state.mischief.has(point.id)) {
    state.bond = Math.max(0, state.bond - 1);
    state.mischiefLevel = Math.min(100, state.mischiefLevel + 24);
  }
  (stopped ? state.stopped : state.mischief).add(point.id);
  if (point.id === 'cheese' && stopped) state.cheeseSaved = true;
  if (point.decoration && stopped) state.houseDone.add(point.id);
  save();
  if (stopped) notify('Tiger', point.id === cheese.id ? 'Christmas cheese saved' : point.icePrank ? 'You steadied Tiger!' : 'Caught in time',
    point.id === cheese.id ? 'Marley has a cat treat waiting for Tiger.' : point.icePrank ?
      'The snowball rolls away and Tiger tags along again.' : 'Tiger backs away. Time to meet your neighbor.');
  else {
    notify('Tiger', point.id === 'cheese' ? 'A tiny nibble' : 'Look what Tiger did', point.mishap ?? 'Put the cover over the Christmas cheese for Marley.');
    const resident = cottageResidents.find(person => person.cottage === point.cottage);
    if (resident && roomAt(state.player) === point.cottage) warnAboutMess(resident, point);
  }
}

function warnAboutMess(resident, mess) {
  state.cleanupWarning = { resident, mess: { ...mess, houseMess: true, upstairs: Boolean(mess.upstairs) }, deadline: elapsed + cleanupSeconds };
  notify('The neighbor noticed', 'Tidy up quickly!', 'Fix Tiger’s mess before the countdown ends.');
}

function advanceCleanupWarning() {
  const warning = state.cleanupWarning;
  if (!warning) return;
  if (roomAt(state.player) !== warning.resident.cottage) {
    state.cleanupWarning = null;
  } else if (elapsed >= warning.deadline) {
    state.cleanupWarning = null;
    startHouseEscort(warning.resident, warning.mess);
  }
}

function startHouseEscort(resident, mess) {
  landTigerPounce();
  const cottage = resident.cottage;
  state.ownerWarnings.add(mess.id);
  save();
  state.houseEscort = {
    resident, elapsed: 0, door: { ...cottagePoint(cottage, 0, cottage.d / 2 + 1.15), name: 'Front door' }
  };
  notify('The neighbor noticed', 'Out you go, cats!', (mess.mishap ?? 'Tiger made a mess.') + ' Head for the front door.');
}

function advanceHouseEscort(dt) {
  const { houseEscort, player, kitten } = state;
  if (!houseEscort) return;
  const { resident, door } = houseEscort;
  const { cottage } = resident;
  const person = state.residentActors[cottage.id];
  houseEscort.elapsed += dt;
  const inside = roomAt(player) === cottage;
  if (inside && houseEscort.elapsed < .65) return;
  if (inside) {
    const playerHigh = upstairs(cottage, player.y);
    const personHigh = upstairs(cottage, person.y);
    const stair = cottageStairs(cottage);
    const onStairs = onStairway(cottage, person.x, person.z);
    const climb = playerHigh !== personHigh || onStairs;
    if (climb || distance(player, person) > 1.03 || Math.abs(player.y - person.y) > .64) {
      let target = player;
      if (climb) {
        const local = cottageSpace(cottage, person.x, person.z);
        const aligned = onStairs || Math.abs(local.x - stair.x) < .31;
        const z = playerHigh ? (aligned ? stair.top - .35 : stair.bottom + .50) :
          (aligned ? stair.bottom + .48 : stair.top - .35);
        target = cottagePoint(cottage, stair.x, z);
      }
      const gap = distance(person, target);
      const speed = Math.min(5.7 * dt / Math.max(gap, .01), 1);
      const moves = move(person, (target.x - person.x) * speed, (target.z - person.z) * speed, .26, person.y);
      person.y = landingHeightAt(person.x, person.z, person.y, stairStepAllowance);
      if (!moves && !climb) {
        // Step around a table or sofa before cutting toward Lila again.
        const offsets = [1, -1];
        for (const sign of offsets) {
          const x = person.x - (target.z - person.z) * sign * speed;
          const z = person.z + (target.x - person.x) * sign * speed;
          if (!walkable(x, z, .30, person.y) || !move(person, x - person.x, z - person.z, .26, person.y)) continue;
          break;
        }
      }
      return;
    }
  }
  if (inside) {
    Object.assign(player, actor(door.x, door.z), { facing: cottage.turn + Math.PI });
    state.yaw = player.facing;
  }
  Object.assign(kitten, actor(door.x + .62, door.z + (cottage.turn ? -.28 : .28)), { facing: player.facing });
  Object.assign(person, actor(resident.x, resident.z), { facing: resident.facing });
  state.houseEscort = null;
  state.calmUntil = elapsed + 5;
  trail.length = 0;
  notify('Back outside', inside ? 'The neighbor shooed both cats out' : 'You made it outside', 'Tiger can come back when things have calmed down.');
}

function landTigerPounce() {
  if (!tigerPounce) return;
  const { kitten } = state;
  kitten.y = landingHeightAt(kitten.x, kitten.z, tigerPounce.floor);
  kitten.grounded = true;
  kitten.moving = false;
  tigerPounce = null;
}

function startTigerPounce(room) {
  const { kitten, player } = state;
  const heading = Math.atan2(player.x - kitten.x, player.z - kitten.z);
  for (const offset of [1.2, -1.2, 0]) {
    const angle = heading + offset;
    const dx = 1.05 * Math.sin(angle);
    const dz = 1.05 * Math.cos(angle);
    const clear = [.25, .5, .75, 1].every(f => {
      const x = kitten.x + dx * f, z = kitten.z + dz * f;
      return distance(player, { x, z }) >= .68 &&
        cottageAt(x, z) === room && walkable(x, z, .27, kitten.y) &&
        Math.abs(landingHeightAt(x, z, kitten.y) - kitten.y) < .08;
    });
    if (!clear) continue;
    tigerPounce = { x: kitten.x, z: kitten.z, dx, dz, floor: kitten.y, age: 0 };
    kitten.facing = angle;
    kitten.settled = false;
    tigerBlockedTime = tigerSpeed = 0;
    return;
  }
}

function advanceTigerPounce(dt) {
  const { kitten } = state;
  const hop = tigerPounce;
  hop.age += dt;
  const progress = Math.min(1, hop.age / .48);
  kitten.x = hop.x + hop.dx * progress;
  kitten.z = hop.z + hop.dz * progress;
  kitten.y = hop.floor + Math.sin(progress * Math.PI) * .42;
  kitten.grounded = false;
  kitten.moving = true;
  if (progress === 1) landTigerPounce();
}

/** While Lila is up somewhere Tiger climbs after her. True as long as that decides where he goes. */
function followUp(dt) {
  const { kitten, player } = state;
  climbTrail.note(player, kitten);
  if (!climbTrail.busy) return false;
  if (kitten.onTrail) return climbTrail.follow(kitten, player, dt);
  const start = climbTrail.start, gap = Math.hypot(start.x - kitten.x, start.y - kitten.y, start.z - kitten.z);
  if (!player.aloft && player.grounded) {
    // she is down again before he set out
    climbTrail.clear();
    return false;
  }
  tigerBlockedTime = approach(kitten, start, tigerPace(6.5, dt), dt) < dt * .4 ? tigerBlockedTime + dt : 0;
  if (gap < .7 || tigerBlockedTime > 1.2) {
    kitten.onTrail = true;
    tigerBlockedTime = 0;
    trail.length = 0;
  }
  return true;
}

function advanceTiger(dt) {
  const { kitten, player, chase } = state;
  kitten.sniff = false;
  if (!state.snowHide && !chase && !tigerPounce && followUp(dt)) return;
  const hide = state.snowHide;
  if (hide) {
    tigerBlockedTime = 0;
    if (!hide.hidden) {
      hide.time += dt;
      approach(kitten, hide.bank, 8.1, dt, .16);
      kitten.y += Math.sin(Math.min(1, hide.time / .70) * Math.PI) * .74;
      if (distance(kitten, hide.bank) < .50 || hide.time >= (hide.lowBond ? 2.75 : .90)) {
        hide.hidden = true;
        kitten.moving = false;
        notify('Hide and seek', 'Where did Tiger go?', 'Follow his little pawprints and dig him out of the snow.');
      }
    }
    if (hide.scoops && elapsed - hide.lastDig > 1.85 && elapsed >= (hide.nextDrift ?? 0)) {
      hide.scoops--;
      hide.nextDrift = elapsed + .58;
    }
    if (hide.hidden && elapsed >= (hide.mewAt ?? 0)) {
      hide.mewAt = elapsed + 3.1;
      const dx = hide.bank.x - player.x, dz = hide.bank.z - player.z;
      const gap = Math.hypot(dx, dz);
      const pan = Math.max(-1, Math.min(1, (dx * Math.cos(state.yaw) - dz * Math.sin(state.yaw)) / Math.max(1, gap)));
      if (gap < 25) playSound('tiger-mew', { gain: .62 * (1 - gap / 29), pan });
    }
    return;
  }
  if (chase) {
    tigerBlockedTime = 0;
    const onIce = chase.point.icePrank && isLakeIce(kitten.x, kitten.z);
    const covered = approach(kitten, chase.focus, onIce ? 8.15 : 6.05, dt, .19);
    kitten.skidding = Boolean(onIce && covered > dt);
    chase.stoppedTime = covered < .008 ? chase.stoppedTime + dt : 0;
    if (distance(kitten, chase.focus) < .55 || chase.stoppedTime > .75) {
      kitten.sniff = true;
      chase.time += dt;
    }
    if (chase.time >= chase.limit) finishChase(false);
    return;
  }
  const playerRoom = roomAt(player);
  const kittenRoom = roomAt(kitten);
  const sameFloor = upstairs(kittenRoom, kitten.y) === upstairs(playerRoom, player.y);
  const gap = distance(kitten, player);
  if (!tigerPounce && state.mischiefLevel > 75 && elapsed >= nextTigerPounce &&
      elapsed >= state.calmUntil && !state.houseEscort && !state.cleanupWarning &&
      player.grounded && kitten.grounded &&
      kittenRoom === playerRoom && sameFloor && gap >= .68 && gap < 2.7 &&
      Math.abs(kitten.y - player.y) < .4) {
    startTigerPounce(kittenRoom);
    nextTigerPounce = elapsed + (tigerPounce ? 1.4 : .35);
  }
  if (tigerPounce) {
    advanceTigerPounce(dt);
    return;
  }
  const lastStep = trail[trail.length - 1];
  const target = player.grounded ? player : lastStep;
  if (target && player.grounded && !player.moving && gap < 2.7 && kittenRoom === playerRoom &&
      sameFloor && Math.abs(kitten.y - player.y) < .6) {
    // Give Tiger a visible spot next to Lila when they stop.
    // Looking around must not send him round her: the spot stays where it was when she stopped.
    const angle = state.restYaw ?? state.yaw;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const side = (kitten.x - player.x) * cos - (kitten.z - player.z) * sin < 0 ? -1 : 1;
    const x = player.x + 1.12 * side * cos + .58 * sin;
    const z = player.z - 1.12 * side * sin + .58 * cos;
    if (cottageAt(x, z) === playerRoom && [.35, .7, 1].every(f =>
      walkable(kitten.x + (x - kitten.x) * f, kitten.z + (z - kitten.z) * f, .27, kitten.y))) {
      kitten.moving = false;
      const left = distance(kitten, { x, z });
      // He slows down before the spot, and once there he stays until it is clearly somewhere else.
      if (left > (kitten.settled ? .5 : .12)) {
        kitten.settled = false;
        approach(kitten, { x, z }, tigerPace(Math.min(4.2, .5 + left * 3.2), dt), dt);
      } else {
        kitten.settled = true;
        tigerSpeed = 0;
      }
      tigerBlockedTime = 0;
      return;
    }
  }
  if (!target || (gap < 1.36 && kittenRoom === playerRoom && sameFloor &&
      Math.abs(kitten.y - target.y) < 1.32)) {
    kitten.moving = false;
    tigerBlockedTime = 0;
    tigerSpeed *= Math.exp(-dt * 8);
    return;
  }
  kitten.settled = false;
  const direct = sameFloor && Math.abs(kitten.y - target.y) < .52 && gap < 4.4 &&
    [.125, .25, .375, .5, .625, .75, .875, 1].every(f =>
      walkable(kitten.x + (target.x - kitten.x) * f, kitten.z + (target.z - kitten.z) * f, .27, kitten.y));
  if (direct && trail.length > 9) trail.splice(0, trail.length - 9);
  if (!direct) {
    for (let i = trail.length - 1; i >= 0; i--) {
      const point = trail[i];
      if (distance(kitten, point) >= .52 || Math.abs(kitten.y - point.y) >= .59) continue;
      trail.splice(0, Math.min(trail.length - 1, i + 1));
      break;
    }
  }
  const speed = tigerPace(Math.min(9.5, 3.2 + Math.max(0, gap - 1.3) * 2.6), dt);
  const pace = direct ? Math.min(speed, Math.max(0, distance(kitten, target) - 1.3) / dt) : speed;
  const covered = approach(kitten, direct ? target : trail[0] ?? target, pace, dt);
  tigerBlockedTime = covered < dt * .48 ? tigerBlockedTime + dt : 0;
  if (!player.grounded || (tigerBlockedTime < .85 && gap < 8)) return;

  // A recent step is safe to rejoin after a doorway, staircase or sharp turn.
  const safe = point => roomAt(point) === playerRoom &&
    upstairs(playerRoom, point.y) === upstairs(playerRoom, player.y) &&
    Math.abs(point.y - player.y) < 1.25 && walkable(point.x, point.z, .27, point.y);
  let regroup;
  for (let i = trail.length - 1; i >= 0; i--) {
    const point = trail[i], near = distance(player, point);
    if (near < 1.4 || near >= 3 || !safe(point)) continue;
    regroup = point;
    break;
  }
  if (!regroup) {
    for (const offset of [-1.2, 1.2]) {
      const x = player.x + Math.cos(player.facing) * offset;
      const z = player.z - Math.sin(player.facing) * offset;
      const point = { x, z, y: landingHeightAt(x, z, player.y) };
      if (!safe(point)) continue;
      regroup = point;
      break;
    }
  }
  if (regroup || safe(player)) {
    const point = regroup ?? player;
    Object.assign(kitten, { x: point.x, y: point.y, z: point.z, facing: player.facing, moving: false });
    trail.length = 0;
    tigerBlockedTime = 0;
  }
}

function startRunner(id) {
  landTigerPounce();
  const course = courses[id];
  state.run = createRun(course);
  state.run.returnTo = { player: { ...state.player }, kitten: { ...state.kitten }, yaw: state.yaw, pitch: state.pitch };
  state.runnerMode = id.startsWith('dog-') ? 'dog' : 'mouse';
  const start = course.segments[0];
  Object.assign(state.player, actor(start.x, start.z), { facing: start.yaw });
  state.yaw = start.yaw;
  state.pitch = .12;
  trail.length = 0;
  tigerBlockedTime = 0;
  $('toast').hidden = true;
  drag = null;
  resetThumbstick();
  if (document.pointerLockElement === scene) document.exitPointerLock();
}

function putRunnerActor(character, point, height, moving, dt) {
  character.steps += distance(character, point);
  Object.assign(character, point, { y: floorAt(point.x, point.z) + height, moving, running: moving });
  if (character === state.player) {
    const angle = point.facing - state.yaw;
    state.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 13);
  }
}

function advanceRunner(dt) {
  const { run, player, kitten, runnerMode } = state;
  const previousIndex = run.index, previousDistance = run.distance;
  advanceRun(run, dt);
  const { course, index, distance: along } = run;
  const moving = !run.retry && !run.done && (index !== previousIndex || along > previousDistance);
  const segment = course.segments[index];
  const journey = segment.offset + along;
  putRunnerActor(player, { ...sampleSegment(segment, along), facing: segment.yaw }, jumpHeight(run), moving, dt);
  const follower = sampleCourse(course, journey - 1.05);
  follower.x += Math.cos(follower.facing) * .68;
  follower.z -= Math.sin(follower.facing) * .68;
  putRunnerActor(kitten, follower, jumpHeight(run) * .72, moving, dt);
  const yardIndex = mice.findIndex(mouse => mouse.id === course.id);
  const dogIndex = runnerMode === 'dog' ? Number(course.id.slice(-1)) : -1;
  const animal = dogIndex >= 0 ? state.dogActors[dogIndex] :
    yardIndex >= 0 ? state.mouseActors[yardIndex] : state.gardenMouseActor;
  const opponent = sampleCourse(course, journey + (dogIndex >= 0 ? -3.2 : 3.4));
  if (dogIndex >= 0 && journey < 3.2) Object.assign(opponent, sampleSegment(course.segments[0], journey - 3.2));
  putRunnerActor(animal, opponent, 0, moving, dt);
  if (run.done) endRunner('finish');
}

function endRunner(result) {
  const { run, player, kitten, runnerMode } = state;
  if (!run) return;
  const { course, returnTo } = run;
  const entrance = runnerEntrances.find(item => item.id === course.id);
  const exiting = result === 'exit', skipped = result === 'skip';
  if (result !== 'finish') {
    Object.assign(player, returnTo.player, { vx: 0, vz: 0 });
    Object.assign(kitten, returnTo.kitten);
    state.yaw = returnTo.yaw;
    state.pitch = returnTo.pitch;
    exitedChase = entrance;
  }
  if (!exiting && course.id === gardenMouse.id) state.gardenMouseChased = true;
  if (!exiting && course.id.startsWith('mouse-')) state.scared.add(course.id);
  if (course.id === gardenMouse.id) Object.assign(state.gardenMouseActor, actor(entrance.x, entrance.z));
  const dogIndex = runnerMode === 'dog' ? Number(course.id.slice(-1)) : -1;
  if (dogIndex >= 0) Object.assign(state.dogActors[dogIndex], actor(entrance.x, entrance.z));
  const mouseIndex = mice.findIndex(mouse => mouse.id === course.id);
  if (mouseIndex >= 0) Object.assign(state.mouseActors[mouseIndex], actor(entrance.x, entrance.z));
  state.run = null;
  state.runnerMode = null;
  player.running = false;
  kitten.running = false;
  trail.length = 0;
  if (!exiting) save();
  if (exiting) return notify('Chase ended', 'Back to exploring', 'You can come back to try the chase again.');
  if (skipped) return notify('Chase skipped', 'Back to exploring',
    course.id === gardenMouse.id && !runnerPreview ? 'Find the three ornaments for Snowdrop.' : 'Lila and Tiger are ready to explore.');
  completeMission(runnerMode === 'dog' ? 'You outran the dog!' : 'Mouse chased away!',
    'You picked up ' + run.collected + ' of ' + course.starCount + ' snow stars' +
    (course.id === gardenMouse.id && !runnerPreview ? '. Find the three ornaments for Snowdrop.' : '.'));
}

function advanceAnimals() {
  if (runnerPreview || state.snowHide || state.chase || state.houseEscort || state.player.aloft || !state.player.grounded || state.kitten.onTrail || roomAt(state.player)) return;
  if (exitedChase && distance(state.player, exitedChase) > exitedChase.radius + 1.1) exitedChase = null;
  const entrance = runnerEntrances.find(item => {
    if (item === exitedChase || distance(state.player, item) >= item.radius) return false;
    if (!item.mouse) return true;
    if (state.finished) return false;
    if (item.id === gardenMouse.id) return state.gardenEntered && !state.gardenMouseChased;
    return !state.scared.has(item.id);
  });
  if (entrance) startRunner(entrance.id);
}

function tasks() {
  if (runnerPreview) return;
  collectStars();
  if (state.player.aloft || state.kitten.onTrail) return;
  if (!state.gardenEntered && distance(state.player, garden) < 3.6) {
    state.gardenEntered = true;
    if (selected?.id === garden.id) selected = null;
    save();
    notify('Snowdrop’s Garden', 'A mouse on the trail', 'Go near the mouse to start the run.');
  }
  if (state.chase || state.snowHide || state.runnerMode || state.houseEscort || state.cleanupWarning) return;
  const { player, kitten } = state;
  const room = roomAt(player);
  if (elapsed >= state.calmUntil && !state.stopped.has('ice-skid') && !state.mischief.has('ice-skid') &&
      isLakeIce(player.x, player.z) && isLakeIce(kitten.x, kitten.z) &&
      distance(player, kitten) < 3.2 && distance(player, frozenLake) < 4.8) {
    const opposite = player.x < frozenLake.x ? 1 : -1;
    startChase({
      id: 'ice-skid', icePrank: true, x: frozenLake.x + opposite * 4.0, z: frozenLake.z - 2.2,
      tempting: 'Tiger is skidding after a snowball!',
      mishap: 'Tiger spun round and scattered snow across the ice.'
    });
    notify('Frozen Lake', 'Catch Tiger on the ice!', 'Skid after him and tap Steady Tiger when you’re close.');
    return;
  }
  if (elapsed >= state.calmUntil && !room && !roomAt(kitten) && distance(player, kitten) < 4.0) {
    const low = state.bond === 0;
    const snowbank = low ?
      [...snowbanks].sort((a, b) => distance(kitten, a) - distance(kitten, b)).find(bank => distance(kitten, bank) < 13) :
      snowbanks.find(bank => !state.snowRescued.has(bank.id) && distance(player, bank) < 3.75 && distance(kitten, bank) < 4.5);
    if (snowbank) {
      landTigerPounce();
      const from = { x: kitten.x, z: kitten.z };
      state.snowHide = { bank: snowbank, lowBond: low, from, forks: createTrackForks(snowbank, from),
        forkIndex: 0, time: 0, hidden: false, scoops: 0 };
      trail.length = 0;
      if (low) notify('Tiger ran off', 'Find Tiger', 'Follow his meows and pawprints.');
      else notify('Tiger', 'Watch this!', 'Tiger makes a running leap for the snowbank.');
      return;
    }
  }
  const resident = room && cottageResidents.find(person => person.cottage === room);
  const spilled = resident && [...houseTasks, ...places].find(task => task.cottage === room && state.mischief.has(task.id) &&
    !state.houseDone.has(task.id) && !state.invited.has(task.id) && !state.ownerWarnings.has(task.id));
  if (spilled) {
    warnAboutMess(resident, spilled);
    return;
  }
  const high = upstairs(room, player.y);
  const curious = state.bond <= lowBond || state.mischiefLevel >= 60;
  const houseMischief = elapsed >= state.calmUntil && room && roomAt(kitten) === room &&
    upstairs(room, kitten.y) === high && houseTasks.find(p => p.cottage === room && p.upstairs === high &&
      !state.houseDone.has(p.id) && !state.mischief.has(p.id) && distance(player, p) < (p.upstairs ? 3.1 : 1.75) + (curious ? 1.15 : 0) &&
      (p.upstairs || distance(kitten, p) < (curious ? 2.8 : 2)));
  if (houseMischief) {
    startChase(houseMischief);
    return;
  }
  if (state.finished) return;
  if (!state.called && state.invited.size === places.length && state.scared.size === mice.length) {
    state.called = true;
    selected = null;
    save();
    notify('Marley calls', 'Lila! Tiger! Time to come home!', 'Head to the porch together. Tiger has the Christmas cheese in his sights.');
  }
  if (state.called && !state.cheeseSaved && !state.stopped.has(cheese.id) && !state.mischief.has(cheese.id) && distance(state.player, cheese) < 9) {
    startChase(cheese);
    return;
  }
  if (state.called || elapsed < state.calmUntil) return;
  const target = places.find(p => p.task && !state.stopped.has(p.id) && !state.mischief.has(p.id) &&
    !state.invited.has(p.id) && room === p.cottage && !upstairs(room, player.y) &&
    roomAt(kitten) === p.cottage && !upstairs(room, kitten.y) && distance(player, p) < 6);
  if (target) startChase(target);
}

function getAction() {
  if (state.run || state.groom || state.houseEscort) return null;
  if (runnerPreview) return { label: 'Run again', run: () => {
    Object.assign(state.gardenMouseActor, actor(gardenMouse.x, gardenMouse.z));
    state.gardenMouseChased = false;
    startRunner(runnerPreview);
  } };
  const { player, kitten, snowHide } = state;
  if (player.leap) return null;
  if (player.climb?.perched) return { label: 'Climb down', run: () => offPerch(player, state.yaw) };
  if (player.climb) return { label: 'Let go', run: () => letGo(player) };
  if (player.aloft) {
    const edge = edgeAhead(player, ...wayOf(player));
    return edge && { label: 'Climb down', run: () => climbDown(player, edge) };
  }
  const fork = activeFork(snowHide);
  if (fork) return snowHide.hidden && distance(player, fork) < 1.72 ?
    { label: 'Check footprints', run: () => showPanel('tracks') } : null;
  if (snowHide?.hidden && distance(player, snowHide.bank) < 2.05) {
    return { label: 'Dig!', run() {
      if (elapsed - (snowHide.lastDig ?? -1) < .065) return;
      snowHide.lastDig = elapsed;
      snowHide.scoops++;
      snowHide.startedDig ??= elapsed;
      snowHide.taps = [...(snowHide.taps ?? []).filter(t => elapsed - t < 1), elapsed];
      snowHide.peakRate = Math.max(snowHide.peakRate ?? 0, snowHide.taps.length);
      player.facing = Math.atan2(player.x - snowHide.bank.x, player.z - snowHide.bank.z);
      const puff = { start: elapsed, x: player.x, y: player.y, z: player.z, facing: player.facing };
      state.digSnow = { ...puff, puffs: [...(state.digSnow?.puffs ?? []).filter(item => elapsed - item.start < .65), puff].slice(-6) };
      if (snowHide.scoops < digGoal) return;
      const { bank, from } = snowHide;
      const length = Math.max(.01, Math.hypot(from.x - bank.x, from.z - bank.z));
      Object.assign(kitten, actor(bank.x + (from.x - bank.x) / length * .71, bank.z + (from.z - bank.z) / length * .71));
      state.snowRescued.add(bank.id);
      state.snowyTiger = true;
      if (snowHide.lowBond) state.bond = Math.max(1, state.bond);
      state.calmUntil = elapsed + 8;
      state.snowHide = null;
      save();
      completeMission('Tiger is safe!', 'You dug him out in ' + Math.max(1, Math.round(elapsed - snowHide.startedDig)) +
        ' seconds. Best speed ' + snowHide.peakRate + ' taps per second!');
    } };
  }
  if (state.chase) {
    return distance(player, kitten) <= chaseRange && Math.abs(player.y - kitten.y) < 1.05 ? { label: state.chase.point.icePrank ? 'Steady Tiger' : 'Nudge Tiger', run: () => finishChase(true) } : null;
  }
  const room = roomAt(player);
  const warning = state.cleanupWarning;
  if (warning) {
    const { mess } = warning;
    if (room !== mess.cottage || upstairs(room, player.y) !== mess.upstairs || distance(player, mess) >= 2.25) return null;
    return { label: mess.task, run() {
      state.houseDone.add(mess.id);
      state.cleanupWarning = null;
      save();
      completeMission('All tidy!', mess.praise ?? 'The neighbor sees the mess is fixed and lets you stay.');
    } };
  }
  const cleanup = room && houseTasks.find(p => p.cottage === room && p.upstairs === upstairs(room, player.y) &&
    (p === lilRibbon || state.mischief.has(p.id)) &&
    !state.houseDone.has(p.id) && distance(player, p) < 2.25);
  if (cleanup) return { label: cleanup === lilRibbon && !state.mischief.has(cleanup.id) ? 'Put away Lilly’s ribbon' : cleanup.task, run() {
    state.houseDone.add(cleanup.id);
    save();
    completeMission('All tidy!', cleanup.praise);
  } };
  if (state.snowHide) return null;
  if (state.finished) return villageErrandAction() || groomingAction();
  const ornament = ornaments.find(o => state.gardenEntered && !state.collected.has(o.id) && distance(state.player, o) < 1.65);
  if (ornament) return { label: 'Pick up ' + ornament.name.toLowerCase(), run: () => {
    state.collected.add(ornament.id);
    save();
    notify('Snowdrop’s Garden', ornament.name + ' found', state.collected.size + ' / 3 ornaments found.');
  } };
  if (state.called && distance(state.player, cheese) < 1.92 && !state.cheeseSaved && state.mischief.has(cheese.id)) {
    return { label: 'Cover the Christmas cheese', run: () => {
      state.cheeseSaved = true;
      save();
      notify('Porch', 'Cheese covered', 'Come over to Marley to start supper.');
    } };
  }
  if (state.called && state.cheeseSaved && distance(state.player, home) < 2.0 && !upstairs(room, player.y)) {
    return { label: 'Join Marley for supper', run: () => { state.finished = true; save(); showPanel('ending'); } };
  }
  const parentHouse = room;
  const friend = places.find(p => !state.invited.has(p.id) && (!p.cottage || parentHouse === p.cottage && !upstairs(room, player.y)) && distance(state.player, p) < 2.5 &&
    (p.id === 'snowdrop' || state.stopped.has(p.id) || state.mischief.has(p.id)));
  if (!friend) return villageErrandAction() || groomingAction();
  if (friend.id === 'snowdrop' && (!state.gardenMouseChased || state.collected.size < ornaments.length)) {
    return { label: 'Talk to Snowdrop', run: () => notify('Snowdrop', 'Can you help in the garden?', 'Chase away the mouse and find all three ornaments before we go home.') };
  }
  return {
    label: state.mischief.has(friend.id) && !state.houseDone.has(friend.id) ? friend.task : 'Invite ' + friend.name + ' to Marley’s',
    run() {
      state.invited.add(friend.id);
      save();
      completeMission(friend.name + ' is coming to Marley’s', 'Christmas supper is at Home. ' + friend.note);
    }
  };
}

function villageErrandAction() {
  const { player } = state;
  if (state.runnerMode || state.snowHide) return null;
  const tracked = errands.find(errand => errand.id === state.trackedErrand);
  const options = tracked ? [tracked, ...errands.filter(errand => errand !== tracked)] : errands;
  for (const errand of options) {
    const phase = state.errands[errand.id], spot = errandTarget(errand, phase);
    if (!spot || distance(player, spot) > 1.12 || Math.abs(player.y - spot.y) > .34 ||
      spot.cottage && roomAt(player) !== spot.cottage) continue;
    const delivering = phase === 1;
    return { label: delivering ? errand.deliveryAction : errand.action, run() {
      const next = delivering || !errand.delivery ? 2 : 1;
      state.errands[errand.id] = next;
      if (next === 1) {
        state.trackedErrand = errand.id;
        selected = errandTarget(errand, next);
        notify('New objective', errand.deliveryAction, 'Head to ' + (errand.delivery.cottage?.name ?? errand.delivery.label) + '.');
      } else {
        if (selected?.errand === errand.id) selected = null;
        if (state.trackedErrand === errand.id) state.trackedErrand = null;
        completeMission(errand.id === 'card' ? 'Card delivered to Marley!' : errand.title, errand.done);
      }
      save();
    } };
  }
  return null;
}

function groomingAction() {
  const { player, kitten } = state;
  if (state.groom || state.snowHide || state.runnerMode || state.houseEscort || !player.grounded || player.aloft || kitten.onTrail ||
      roomAt(player) !== roomAt(kitten) || distance(player, kitten) > 2.10 ||
      Math.abs(player.y - kitten.y) > .42 || elapsed - lastGroom < 4.5) return null;
  return { label: state.snowyTiger ? 'Clean the snow off Tiger' : 'Groom Tiger', grooming: true, run: groomTiger };
}

function groomTiger() {
  if (!playing || panel.open || portrait || !groomingAction()) return;
  landTigerPounce();
  const snow = state.snowyTiger;
  const interrupted = Boolean(state.chase);
  if (interrupted) finishChase(true);
  if (!interrupted) state.calmUntil = elapsed + 12;
  state.snowyTiger = false;
  state.bond = Math.min(maxBond, state.bond + 1);
  state.mischiefLevel = Math.max(0, state.mischiefLevel - 55);
  state.stillTime = 0;
  lastGroom = elapsed;
  save();
  const { player, kitten } = state;
  const heading = Math.atan2(player.x - kitten.x, player.z - kitten.z);
  const sin = Math.sin(heading), cos = Math.cos(heading);
  const x = player.x - sin * 1.10, z = player.z - cos * 1.10;
  const y = landingHeightAt(x, z, player.y);
  const room = roomAt(player);
  const approach = Math.abs(y - player.y) < .28 && cottageAt(x, z) === room &&
    [.33, .66, 1].every(f => walkable(kitten.x + (x - kitten.x) * f, kitten.z + (z - kitten.z) * f, .24, kitten.y));
  const sideYaw = [heading + Math.PI / 2, heading - Math.PI / 2].find(angle =>
    [.85, 1.6, 2.3].every(d => walkable(player.x + Math.sin(angle) * d, player.z + Math.cos(angle) * d, .13, player.y + 1)));
  state.groom = {
    age: 0, snow, interrupted, heading, yaw: sideYaw ?? state.yaw,
    lilaFacing: player.facing, tigerFrom: { ...kitten }, tigerTo: approach ? { x, y, z } : kitten
  };
  player.vx = player.vz = 0;
  player.moving = player.skidding = false;
  kitten.sniff = false;
  resetThumbstick();
  prepareSounds();
  playSound('tiger-purr', { gain: .73 });
  $('toast').hidden = true;
}

function advanceGroom(dt) {
  const { groom, player, kitten } = state;
  groom.age += dt;
  const t = Math.min(1, groom.age / .39);
  const blend = t * t * (3 - 2 * t);
  const turnToward = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * blend;
  player.facing = turnToward(groom.lilaFacing, groom.heading);
  kitten.facing = turnToward(groom.tigerFrom.facing, groom.heading + Math.PI * .72);
  for (const axis of ['x', 'y', 'z']) kitten[axis] = groom.tigerFrom[axis] + (groom.tigerTo[axis] - groom.tigerFrom[axis]) * blend;
  kitten.moving = false;
  if (groom.age < 2.66) return;
  state.groom = null;
  trail.length = 0;
  notify('Lila and Tiger', groom.snow ? 'All clean, Tiger' : 'Tiger settles down',
    groom.interrupted ? 'Lila gives Tiger a wash. He forgets what he was about to do.' :
      'Tiger purrs and stays close to Lila a little longer.');
}

function interact() {
  if (!playing || panel.open) return;
  getAction()?.run();
  progress();
}

function goalCopy(target, destination, meters) {
  const fork = activeFork(state.snowHide);
  if (state.snowHide?.hidden && fork) return ['Follow Tiger’s prints',
    distance(state.player, fork) < 1.72 ? 'Check the tracks and choose left, straight, or right.' : 'Go to the next footprint fork.'];
  if (state.snowHide?.hidden) return distance(state.player, state.snowHide.bank) < 2.05 ?
    ['Dig Tiger out', touchDevice() ? 'Tap Dig quickly to clear the snow.' : 'Tap E repeatedly to clear the snow.'] :
    ['Find Tiger', 'Follow his meows or the pawprints to the snowbank.'];
  if (state.cleanupWarning) return [state.cleanupWarning.mess.task, 'Fix the mess before the neighbor chases you out.'];
  if (state.houseEscort) return ['Get outside', 'Follow the arrow to the front door.'];
  if (state.chase) return state.chase.point.icePrank ?
    ['Catch Tiger on the ice', 'Get close and steady him before he spins out.'] :
    ['Catch Tiger', state.chase.point.tempting || 'Keep him away from the Christmas cheese.'];
  if (state.run) return [state.runnerMode === 'dog' ? 'Outrun the dog' : 'Chase the mouse',
    'Snow stars ' + state.run.collected + ' / ' + state.run.course.starCount];
  if (!destination) return null;
  const distanceLabel = meters + ' m';
  const upstairsRoute = destination.name.startsWith('Upstairs ·');
  const downstairsRoute = destination.name.startsWith('Downstairs ·');
  if (target.errand) {
    const errand = errands.find(item => item.id === target.errand);
    const delivery = state.errands[target.errand] === 1;
    const title = delivery ? errand.deliveryAction : errand.action;
    const room = roomAt(state.player);
    if (downstairsRoute) return [title, 'Take the stairs down first.'];
    if (upstairsRoute) return [title, 'Take the stairs up. ' + target.label + '.'];
    if (delivery && errand.id === 'card') {
      if (room !== target.cottage) return [title, 'Go to Marley’s house. She’s in the downstairs sitting room.'];
      if (distance(state.player, target) < 1.12) return [title, touchDevice() ? 'Tap the gold action button.' : 'Press E to hand Marley the card.'];
      return [title, 'Walk up to Marley in the sitting room.'];
    }
    return [title, target.label + ' · ' + distanceLabel];
  }
  if (upstairsRoute) return [target.name, 'Take the stairs up · ' + distanceLabel];
  if (downstairsRoute) return [target.name, 'Take the stairs down · ' + distanceLabel];
  if (target.id === home.id) return ['Go home to Marley', 'Christmas supper · ' + distanceLabel];
  if (target.id === cheese.id) return ['Protect the Christmas cheese', 'Find Tiger on Marley’s porch · ' + distanceLabel];
  if (target.id === garden.id) return ['Head to Snowdrop’s Garden', 'Follow the arrow · ' + distanceLabel];
  if (target.id === gardenMouse.id) return ['Find the garden mouse', 'Follow the arrow · ' + distanceLabel];
  if (target.id.startsWith('ornament-')) return ['Find ornaments for Snowdrop', target.name + ' · ' + distanceLabel];
  if (target.id.startsWith('mouse-')) return ['Chase away the ' + target.name.toLowerCase(), distanceLabel];
  if (target.id === frozenLake.id) return ['Glide on Frozen Lake', 'Let go to skid · ' + distanceLabel];
  if (target.id === lilRibbon.id) return ['Find Lilly’s ribbon', 'On the upstairs rug · ' + distanceLabel];
  if (target.id === 'mango-yarn') return state.mischief.has(target.id) ?
    ['Wind up the loose yarn', 'Follow the thread to the basket · ' + distanceLabel] :
    ['Find the ball of yarn', 'In Mango’s basket upstairs · ' + distanceLabel];
  if (target.decoration) return [state.mischief.has(target.id) ? target.task : 'Find the ' + target.name.toLowerCase(), distanceLabel];
  return [places.includes(target) ? 'Invite ' + target.name + ' to supper' : 'Visit ' + target.name, (target.place || destination.name) + ' · ' + distanceLabel];
}

function goalProgress(target) {
  if (state.cleanupWarning) return [Math.max(0, Math.ceil(state.cleanupWarning.deadline - elapsed)), cleanupSeconds, 'Seconds left'];
  if (state.snowHide?.hidden && activeFork(state.snowHide)) return [state.snowHide.forkIndex, state.snowHide.forks.length, 'Trail forks solved'];
  if (state.snowHide?.hidden && distance(state.player, state.snowHide.bank) < 2.05) return null;
  if (target?.errand && errands.find(errand => errand.id === target.errand)?.delivery) {
    return [state.errands[target.errand] ?? 0, 2, 'Steps complete'];
  }
  if (target?.id?.startsWith('ornament-')) return [state.collected.size, ornaments.length, 'Ornaments found'];
  if (target?.id?.startsWith('mouse-')) return [state.scared.size, mice.length, 'Yard mice chased away'];
  if (places.includes(target)) return [state.invited.size, places.length, 'Neighbors invited'];
  return null;
}

function updateRunnerCue() {
  const cue = $('runner-cue');
  const run = state.run;
  cue.hidden = !run;
  stage.classList.toggle('runner-active', Boolean(run));
  $('chase-menu').hidden = !run;
  if (!run) return;
  const segment = run.course.segments[run.index];
  const remaining = segment.length - run.distance;
  const toLog = segment.hurdle === null ? Infinity : segment.hurdle - run.distance;
  let title = 'Follow the trail', instruction = '';
  if (run.age < 1) {
    title = 'Ready, Lila?';
    instruction = 'She runs on her own';
  } else if (run.retry) {
    title = run.missed;
    instruction = 'Try this stretch again';
  } else if (toLog > 0 && toLog < 3.35 && run.jumpTime === null) {
    title = run.logWait ? 'Jump now!' : 'Jump!';
    instruction = worn() ? 'Press A' : touchDevice() ? 'Tap Jump' : 'Press Space';
  } else if (segment.turn && remaining < 5.6 && (segment.hurdle === null || toLog <= 0)) {
    const left = segment.turn > 0;
    title = run.turn ? 'Turn ready' : left ? '← Turn left' : 'Turn right →';
    instruction = run.turn ? '' : worn() ? 'Push a stick ' + (left ? 'left' : 'right') : touchDevice() ? 'Tap the ' + (left ? 'left' : 'right') + ' arrow' :
      'Press ' + (left ? '←' : '→');
  }
  const heading = cue.querySelector('strong'), detail = cue.querySelector('span');
  if (heading.textContent !== title) heading.textContent = title;
  if (detail.textContent !== instruction) detail.textContent = instruction;
}

function nearbySearchItem(target) {
  const { player } = state;
  if (state.groom || state.run || state.houseEscort || state.snowHide) return null;
  const room = roomAt(player), high = upstairs(room, player.y);
  const near = point => point && distance(player, point) < 2.95 &&
    (point.cottage ?? undefined) === room && Math.abs(player.y - (point.y ?? floorAt(point.x, point.z))) < 1.30;
  if (target && (target.decoration || target.houseMess || target.errand || target.id === cheese.id || target.id?.startsWith('ornament-')) && near(target)) return target;
  if (state.chase?.point.decoration && near(state.chase.point)) return state.chase.point;
  if (room) {
    const task = houseTasks.find(item => item.cottage === room && item.upstairs === high && near(item) &&
      !state.houseDone.has(item.id) && (item.upstairs || state.mischief.has(item.id)));
    if (task) return task;
  }
  if (!room && state.gardenEntered) {
    const ornament = ornaments.find(item => !state.collected.has(item.id) && near(item));
    if (ornament) return ornament;
  }
  return errands.map(errand => errandTarget(errand, state.errands[errand.id])).find(near);
}

function updateTigerStats() {
  const { bond } = state;
  const hearts = $('tiger-hearts');
  const value = '♥'.repeat(bond) + '♡'.repeat(maxBond - bond);
  if (hearts.textContent !== value) {
    hearts.textContent = value;
    hearts.setAttribute('aria-label', 'Tiger’s hearts ' + bond + ' of ' + maxBond);
  }
  const mood = $('tiger-mood');
  const text = bond === 0 ? 'Might run off' : bond <= lowBond ? 'Extra cheeky' : 'Tiger';
  if (mood.textContent !== text) mood.textContent = text;
  const score = $('tiger-mischief');
  const number = Math.round(state.mischiefLevel);
  if (score.textContent !== number + '%') score.textContent = number + '%';
  $('tiger-mischief-meter').value = number;
}

function advanceMood(dt) {
  state.heartTime += dt;
  if (state.heartTime >= heartInterval) {
    state.heartTime -= heartInterval;
    state.bond = Math.max(0, state.bond - 1);
    save();
  }
  if (state.player.moving || state.groom || state.run || state.houseEscort || state.snowHide || elapsed < state.calmUntil) {
    state.stillTime = 0;
    state.mischiefLevel = Math.max(0, state.mischiefLevel - dt * 11);
    return;
  }
  if (state.chase) return;
  state.stillTime += dt;
  if (state.stillTime > 2.8) state.mischiefLevel = Math.min(100, state.mischiefLevel + dt * 11);
}

function updateDigProgress() {
  const hide = state.snowHide;
  const box = $('dig-progress');
  box.hidden = !hide?.hidden || Boolean(activeFork(hide)) || distance(state.player, hide.bank) >= 2.05;
  if (box.hidden) return;
  const progress = $('dig-meter');
  const total = $('dig-count'), speed = $('dig-rate');
  const rate = (hide.taps ?? []).filter(t => elapsed - t < 1).length;
  if (progress.max !== digGoal) progress.max = digGoal;
  if (progress.value !== hide.scoops) progress.value = hide.scoops;
  const count = hide.scoops + ' / ' + digGoal + ' scoops';
  if (total.textContent !== count) total.textContent = count;
  const pace = rate + (rate === 1 ? ' tap/sec' : ' taps/sec');
  if (speed.textContent !== pace) speed.textContent = pace;
}

function updateHud() {
  const { player, chase } = state;
  updateTigerStats();
  updateDigProgress();
  stage.classList.toggle('grooming-active', Boolean(state.groom));
  const heading = (Math.round(-state.yaw * 180 / Math.PI) % 360 + 360) % 360;
  $('compass-label').textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8] + ' ' + String(heading).padStart(3, '0') + '°';
  const nearest = [...places, home].find(point => distance(player, point) < 7);
  const inside = roomAt(player);
  const houseBanner = $('house-banner');
  if (inside && inside !== lastRoom) {
    if (houseBanner.textContent !== inside.name || elapsed > houseBannerUntil) houseBannerUntil = elapsed + 2.55;
    houseBanner.textContent = inside.name;
  }
  lastRoom = inside;
  houseBanner.hidden = !inside || elapsed >= houseBannerUntil;
  const inGarden = player.z < -12 && Math.abs(player.x) < 15;
  $('location-label').textContent = (player.aloft ? 'Up high · ' + Math.round(player.y - floorAt(player.x, player.z)) + ' m' : inside ? inside.name + (upstairs(inside, player.y) ? ' · Upstairs' : '') : null) ?? (isLakeIce(player.x, player.z) ? frozenLake.name : inGarden ? 'Snowdrop’s Garden' : nearest?.place || nearest?.name || 'Lantern Hollow');
  const target = currentTarget();
  const house = target?.id === home.id ? cottageAt(home.x, home.z) : target?.cottage;
  let destination = state.run ? null : target;
  const wantsUpstairs = house === inside && Boolean(target?.upstairs);
  const onStairs = onStairway(inside, player.x, player.z);
  const aboveGround = upstairs(inside, player.y);
  if (target && inside && !wantsUpstairs && (aboveGround || onStairs)) {
    const stair = cottageStairs(inside);
    const z = onStairs ? stair.bottom + .24 : stair.top - .37;
    const point = cottagePoint(inside, stair.x, z);
    destination = { ...target, ...point, y: landingHeightAt(point.x, point.z, player.y), name: 'Downstairs · ' + target.name };
  } else if (house && house !== inside) {
    destination = { ...target, ...cottagePoint(house, 0, house.d / 2 + .65), y: undefined };
  } else if (inside && wantsUpstairs && !aboveGround) {
    const stair = cottageStairs(inside);
    const z = onStairs ? stair.top - .20 : stair.bottom - .20;
    const point = cottagePoint(inside, stair.x, z);
    destination = { ...target, ...point, y: landingHeightAt(point.x, point.z, z < stair.top ? target.y : player.y, stairStepAllowance), name: 'Upstairs · ' + target.name };
  }
  const point = destination && world.project(destination);
  marks.way = state.runnerMode === 'dog' ? null : destination;
  const hint = $('route-hint');
  const meters = destination ? Math.round(distance(destination, player)) : 0;
  const copy = goalCopy(target, destination, meters);
  hint.hidden = !copy;
  if (copy) {
    const title = hint.querySelector('strong'), detail = $('mission-detail');
    if (title.textContent !== copy[0]) title.textContent = copy[0];
    if (detail.textContent !== copy[1]) detail.textContent = copy[1];
  }
  const meter = $('goal-progress');
  const run = state.run;
  const count = run ? [Math.floor(run.reached), Math.ceil(run.course.total), 'Chase progress'] :
    goalProgress(target);
  meter.hidden = !count;
  const progressLabel = $('goal-progress-label');
  progressLabel.hidden = !count || Boolean(run);
  if (count) {
    const [value, max, label] = count;
    const text = label === 'Seconds left' ? value + ' seconds left' : value + ' / ' + max + ' ' + label.toLowerCase();
    if (progressLabel.textContent !== text) progressLabel.textContent = text;
    if (meter.max !== max) meter.max = max;
    if (meter.value !== value) meter.value = value;
    if (meter.getAttribute('aria-label') !== label) meter.setAttribute('aria-label', label);
  }
  const edge = $('edge-arrow');
  edge.hidden = !destination || Boolean(point) || state.runnerMode === 'dog';
  const headingArrow = hint.querySelector('i');
  headingArrow.hidden = !destination || state.runnerMode === 'dog';
  if (!headingArrow.hidden) {
    const bearing = Math.atan2(player.x - destination.x, player.z - destination.z);
    const angle = state.yaw - bearing;
    headingArrow.style.transform = 'rotate(' + angle + 'rad)';
    if (!edge.hidden) {
      const side = Math.sin(angle), vertical = -Math.cos(angle);
      const scale = 1 / Math.max(Math.abs(side), Math.abs(vertical));
      const across = 50 + side * scale * 42, down = 48 + vertical * scale * 24;
      edge.style.left = across + '%';
      // the round map has the lower right corner
      edge.style.top = (across > 70 ? Math.min(down, 55) : down) + '%';
      edge.style.transform = 'translate(-50%, -50%) rotate(' + angle + 'rad)';
    }
  }
  const waypoint = $('waypoint');
  waypoint.hidden = !point || state.runnerMode === 'dog';
  if (!waypoint.hidden) {
    waypoint.style.left = point.x + '%';
    waypoint.style.top = point.y + '%';
    const name = waypoint.querySelector('strong'), distanceText = waypoint.querySelector('small');
    if (name.textContent !== destination.name) name.textContent = destination.name;
    if (distanceText.textContent !== meters + ' m') distanceText.textContent = meters + ' m';
  }
  const item = nearbySearchItem(target);
  world.setSearchHighlight(item);
  const itemPosition = item && world.project(item, item.upstairs ? .55 : .65);
  const label = $('item-highlight');
  label.hidden = !itemPosition || (point && item === target && !waypoint.hidden);
  if (!label.hidden) {
    label.textContent = item.name;
    label.style.left = itemPosition.x + '%';
    label.style.top = itemPosition.y + '%';
  }
  const urgent = Boolean(chase || state.runnerMode || state.snowHide?.hidden || state.houseEscort || state.cleanupWarning);
  hint.classList.toggle('urgent', urgent);
  updateRunnerCue();
  action = getAction();
  $('action-button').hidden = !action;
  const grooming = groomingAction();
  $('groom-button').hidden = !grooming || !action || Boolean(action.grooming);
  if (grooming) $('groom-button').querySelector('span').textContent = grooming.label;
  if (action) $('action-button').querySelector('span').textContent = action.label;
}

/** Marks the place a jump would take her to. */
function showClimbHint() {
  const marker = $('climb-marker'), choice = climbChoice(), spot = choice && world.project(choice.at, choice.kind === 'climb' ? .5 : .35);
  marks.jump = choice && { at: choice.at, text: choice.kind === 'climb' ? 'Climb' : choice.target.faith ? 'Dive' : 'Leap' };
  marker.hidden = !spot;
  const text = !choice ? 'Jump' : choice.kind === 'climb' ? 'Climb' : choice.target.faith ? 'Dive' : 'Leap';
  if (climbHint !== text) {
    climbHint = text;
    $('touch-jump').textContent = text;
    marker.querySelector('span').textContent = text;
  }
  if (spot) {
    marker.style.left = spot.x + '%';
    marker.style.top = spot.y + '%';
  }
  if (choice && (spot || worn()) && choice.kind === 'climb' && !state.climbTold) {
    state.climbTold = true;
    notify('Lila', 'Cats climb everything', worn() ? 'Press A at a wall, a tree or a lamp post. Push the stick up to go higher.' : touchDevice() ? 'Tap Climb at a wall, a tree or a lamp post. Push the stick up to go higher.' :
      'Press Space at a wall, a tree or a lamp post. W and S go up and down, A and D sideways.');
  }
}

const worn = () => Boolean(world?.worn.on);
let canWear = false, marks = {};
/** Reads the hands and moves Lila with them, as the keys and the thumbstick do. */
function headsetHands(dt) {
  const pad = world.worn.read(dt, { menu: panel.open, running: Boolean(state.run) });
  if (pad.pressed.has('Y') || panel.open && pad.pressed.has('B')) return panel.open ? panel.close() : showPanel('pause');
  if (panel.open) return;
  thumbstick.side = pad.left.x;
  thumbstick.front = -pad.left.y;
  if (pad.run) keys.add('ShiftLeft'); else keys.delete('ShiftLeft');
  if (state.run) {
    world.worn.face(state.run.course.segments[state.run.index].yaw);
    if (pad.flick) runnerTurn(state.run, -pad.flick);
  } else if (!state.groom) state.yaw = world.worn.look;
  if (pad.pressed.has('A')) jump();
  if (pad.pressed.has('B') || pad.pressed.has('act')) interact();
  if (pad.pressed.has('X')) groomTiger();
}
function showHeadsetBoards(dt) {
  const offer = id => $(id).hidden ? null : $(id).querySelector('span').textContent;
  const place = marks.way, meters = place && Math.round(distance(place, state.player));
  world.worn.draw(dt, {
    panelOpen: panel.open, running: Boolean(state.run), action: offer('action-button'), groom: offer('groom-button'), jump: panel.open ? null : marks.jump,
    way: place && { x: place.x, z: place.z, y: place.y ?? floorAt(place.x, place.z), name: place.name, meters }
  });
}
/** What changes when the headset goes on or comes off. */
function headsetChanged(on) {
  if (frameRequest !== null) cancelAnimationFrame(frameRequest);
  frameRequest = lastFrame = null;
  hudTime = 1;
  marks = {};
  keys.clear();
  resetThumbstick();
  if (on) {
    closePortrait(false);
    if (panel.open) panel.close();
    if (document.pointerLockElement) document.exitPointerLock();
    notify('Lantern Hollow', 'Look about freely', 'Left stick: walk where you look. Right stick: turn. A: jump and climb. B: act. Grip: run. Y: menu.');
  }
  world.loop(on ? step : null);
  requestGameFrame();
}
async function wearHeadset() {
  const button = $('headset-button');
  button.disabled = true;
  try { await world.worn.enter(state.yaw); } catch (error) {
    console.warn(error);
    notify('VR', 'The headset did not start', 'Put it on, make sure it is awake, and try again.');
  }
  button.disabled = false;
}
async function offerHeadset() {
  canWear = await headsetHere();
  $('headset-button').hidden = !playing || !canWear;
}
offerHeadset();
navigator.xr?.addEventListener?.('devicechange', offerHeadset);
$('headset-button').addEventListener('click', wearHeadset);

function requestGameFrame() {
  if (playing && !worn() && !document.hidden && !panel.open && frameRequest === null) frameRequest = requestAnimationFrame(step);
}

function step(now) {
  frameRequest = null;
  if (!worn() && (document.hidden || panel.open)) {
    lastFrame = null;
    hudTime = 1;
    return;
  }
  const interval = lastFrame === null ? .016 : (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(.14, interval);
  if (worn()) {
    headsetHands(dt);
    if (panel.open) {
      // the village stands still, but the head may move
      world.render(state, elapsed, 0, reduced.matches, interval, true);
      showHeadsetBoards(dt);
      return;
    }
  }
  if (portrait) {
    portraitTime += dt;
    world.portrait(portrait, portraitTime, reduced.matches);
    requestGameFrame();
    return;
  }
  // Short steps keep collisions and jumps consistent on slower devices.
  const count = Math.max(1, Math.ceil(dt / .045));
  const tick = dt / count;
  for (let i = 0; i < count; i++) {
    elapsed += tick;
    if (state.groom) advanceGroom(tick);
    else if (state.run) advanceRunner(tick);
    else {
      advanceLila(tick);
      advanceTiger(tick);
      advanceCleanupWarning();
      advanceHouseEscort(tick);
      advanceAnimals();
      tasks();
    }
    advanceMood(tick);
  }
  world.render(state, elapsed, dt, reduced.matches, interval);
  showClimbHint();
  if (worn()) showHeadsetBoards(dt);
  hudTime += dt;
  if (hudTime >= .046) {
    hudTime = 0;
    updateHud();
  }
  mapTime += dt;
  if (mapTime > .16) {
    mapTime = 0;
    progress(false);
  }
  requestGameFrame();
}

async function begin(event) {
  mouseLook = event?.pointerType === 'mouse';
  const button = $('start-button');
  if (playing || button.disabled) return;
  button.disabled = true;
  prepareSounds();
  $('load-error').hidden = true;
  button.firstChild.textContent = 'Loading the village ';
  try {
    const { createWorld } = await import('./world.js?v=28');
    world = await createWorld(scene, undefined, { headset: canWear, onHeadset: headsetChanged });
    stage.classList.add('playing');
    $('intro').hidden = true;
    for (const id of ['location', 'compass', 'mini-button', 'portrait-button', 'tiger-stats']) $(id).hidden = false;
    playing = true;
    offerHeadset();
    syncTouchLayout();
    scene.tabIndex = -1;
    scene.focus({ preventScroll: true });
    if (runnerPreview) {
      state.gardenEntered = true;
      startRunner(runnerPreview);
    }
    requestGameFrame();
    if (mouseLook) holdMouse();
    if (!runnerPreview && !state.finished) notify('Christmas Eve', 'Marley is getting supper ready',
      touchDevice() ? 'Drag the left stick to move. Swipe the snowy scene to look around.' :
        'Use W, A, S, D to move and the mouse to look around. Click the scene to look all the way round; Esc frees the mouse.');
  } catch (error) {
    console.error(error);
    $('load-error').textContent = 'The village could not open. Check your connection and try again, or use a browser with WebGL 2.';
    $('load-error').hidden = false;
    button.firstChild.textContent = 'Try again ';
    button.disabled = false;
  }
}

$('start-button').addEventListener('click', begin);
$('action-button').addEventListener('click', interact);
$('groom-button').addEventListener('click', groomTiger);
$('touch-jump').addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  jump();
});
$('touch-jump').addEventListener('click', event => { if (!event.detail) jump(); });
$('pause-button').addEventListener('click', () => showPanel('pause'));
$('chase-menu').addEventListener('click', () => showPanel('pause'));
function syncSoundButton() {
  $('sound-button').textContent = soundEnabled() ? 'Sound on' : 'Sound off';
  $('sound-button').setAttribute('aria-pressed', String(soundEnabled()));
}
$('sound-button').addEventListener('click', () => { toggleSound(); syncSoundButton(); });
window.addEventListener('pointerdown', prepareSounds);
window.addEventListener('pointerup', prepareSounds);
window.addEventListener('keydown', prepareSounds);
syncSoundButton();
$('portrait-button').addEventListener('click', () => portrait ? closePortrait() : openPortrait('both'));
$('portrait-close').addEventListener('click', () => closePortrait());
for (const button of document.querySelectorAll('[data-portrait]')) {
  button.addEventListener('click', () => openPortrait(button.dataset.portrait));
}
$('close-panel').addEventListener('click', () => panel.close());
for (const id of ['map', 'journal', 'help']) $(id + '-button').addEventListener('click', () => showPanel(id));
$('mini-button').addEventListener('click', () => showPanel('map'));
panel.addEventListener('close', () => {
  openPanel = null;
  lastFrame = null;
  hudTime = 1;
  requestGameFrame();
  if (mouseLook) holdMouse();
});
function syncTouchLayout() {
  const touch = touchDevice();
  document.body.classList.toggle('touch-layout', touch);
  $('touch-controls').hidden = !playing || !touch;
  $('pause-button').hidden = !playing || !touch;
  if (!touch) resetThumbstick();
}
syncTouchLayout();
coarse.addEventListener('change', syncTouchLayout);
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (!event.repeat && event.code === 'KeyM') showPanel('map');
  if (!event.repeat && event.code === 'KeyJ') showPanel('journal');
  if (playing && !event.repeat && event.code === 'KeyP' && (!panel.open || openPanel === 'pause')) {
    showPanel('pause');
    return;
  }
  if (!playing || panel.open) return;
  if (!event.repeat && event.code === 'KeyF') {
    event.preventDefault();
    if (portrait) closePortrait();
    else openPortrait('both');
    return;
  }
  if (portrait) {
    if (event.code === 'Escape') closePortrait();
    return;
  }
  if (state.run && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(event.code)) {
    event.preventDefault();
    if (!event.repeat) runnerTurn(state.run, ['ArrowLeft', 'KeyA'].includes(event.code) ? 1 : -1);
    return;
  }
  if (!event.repeat && event.code === 'KeyE') interact();
  if (!event.repeat && event.code === 'KeyG') groomTiger();
  if (event.code === 'Space' && !event.target.closest?.('button')) {
    event.preventDefault();
    if (!event.repeat) jump();
  }
  if (movement.has(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('pagehide', () => { if (playing) save(); });
window.addEventListener('blur', () => { keys.clear(); resetThumbstick(); drag = null; });
document.addEventListener('visibilitychange', () => {
  lastFrame = null;
  if (document.hidden) {
    keys.clear();
    resetThumbstick();
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = null;
  } else {
    hudTime = 1;
    requestGameFrame();
  }
});
scene.addEventListener('pointerdown', event => {
  if (!playing || panel.open || portrait || state.groom || document.pointerLockElement || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
  mouseLook = event.pointerType === 'mouse';
  hover = null;
  scene.setPointerCapture(event.pointerId);
});
scene.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' && !document.pointerLockElement && !drag) {
    // Without a click the view follows the mouse too, as far as the edge of the scene.
    const from = hover;
    hover = { x: event.clientX, y: event.clientY };
    if (from && playing && !panel.open && !portrait && !state.run && !state.groom) look((hover.x - from.x) * .0040, (hover.y - from.y) * .0024);
    return;
  }
  if (drag?.id !== event.pointerId || state.run) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  look(dx * (event.pointerType === 'touch' ? .009 : .0065), dy * .003);
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.travel += Math.abs(dx) + Math.abs(dy);
});
/** Turn the view. She stays as she stands and only looks along; she turns when she walks off. */
function look(aside, down) {
  state.yaw -= aside;
  state.pitch = Math.max(-.50, Math.min(.62, state.pitch + down));
  state.lookedAt = elapsed;
}
/** Tie the mouse to the view, so that moving it looks around. A browser may refuse until the next click. */
let mouseLook = false, hover = null;
scene.addEventListener('pointerleave', () => { hover = null; });
function holdMouse() {
  if (!playing || panel.open || portrait || state.run || document.pointerLockElement || touchDevice()) return;
  try { scene.requestPointerLock?.()?.catch(() => {}); } catch { /* Dragging also works without pointer lock. */ }
}
function tapCat(x, y) {
  const cat = world.pickCat(x, y);
  if (!cat) return false;
  if (cat === 'tiger' && state.chase && distance(state.player, state.kitten) <= chaseRange) interact();
  else openPortrait(cat);
  return true;
}

scene.addEventListener('pointerup', event => {
  if (!playing || panel.open || portrait || event.button !== 0) return;
  if (document.pointerLockElement === scene) {
    // The pointer is hidden and her head is in the middle, so a click does what the button offers.
    interact();
    return;
  }
  if (drag?.id !== event.pointerId) return;
  if (state.run) {
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag = null;
    if (event.pointerType === 'mouse') return;
    if (Math.abs(dx) > 27 && Math.abs(dx) > Math.abs(dy)) runnerTurn(state.run, dx < 0 ? 1 : -1);
    else if (dy < -27) jump();
    return;
  }
  const tapped = drag.travel < 7;
  drag = null;
  if (!tapped) return;
  const rect = scene.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
  if (tapCat(x, y)) return;
  if (event.pointerType === 'mouse') holdMouse();
});
document.addEventListener('mousemove', event => {
  if (document.pointerLockElement !== scene || panel.open) return;
  // Some browsers report one wild jump now and then.
  const near = v => Math.max(-160, Math.min(160, v));
  look(near(event.movementX) * .0032, near(event.movementY) * .0021);
});
scene.addEventListener('pointercancel', () => { drag = null; });
function resetThumbstick() {
  const id = thumbstick.pointer;
  thumbstick.pointer = null;
  thumbstick.side = 0;
  thumbstick.front = 0;
  joystick.style.setProperty('--stick-x', '0px');
  joystick.style.setProperty('--stick-y', '0px');
  if (id !== null && joystick.hasPointerCapture(id)) joystick.releasePointerCapture(id);
}

function steerThumbstick(event) {
  if (thumbstick.pointer !== event.pointerId) return;
  const box = joystick.getBoundingClientRect();
  const radius = box.width * .34;
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  const length = Math.hypot(x, y);
  const distance = Math.min(1, length / radius);
  const throttle = Math.max(0, (distance - .15) / .85);
  const ux = length > 0 ? x / length : 0;
  const uy = length > 0 ? y / length : 0;
  thumbstick.side = ux * throttle;
  thumbstick.front = -uy * throttle;
  joystick.style.setProperty('--stick-x', ux * distance * radius + 'px');
  joystick.style.setProperty('--stick-y', uy * distance * radius + 'px');
}

joystick.addEventListener('pointerdown', event => {
  if (!playing || portrait || state.run || panel.open || thumbstick.pointer !== null || event.button !== 0) return;
  event.preventDefault();
  thumbstick.pointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  steerThumbstick(event);
});
joystick.addEventListener('pointermove', steerThumbstick);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  joystick.addEventListener(type, event => {
    if (thumbstick.pointer === event.pointerId) resetThumbstick();
  });
}
for (const button of document.querySelectorAll('[data-move]')) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys.add(button.dataset.move);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => keys.delete(button.dataset.move));
  }
}

for (const turn of document.querySelectorAll('[data-turn]')) {
  turn.addEventListener('click', () => {
    if (state.run) runnerTurn(state.run, Number(turn.dataset.turn));
  });
}

if (!runnerPreview) resume();
progress();
if (params.get('play') === '1') begin();
