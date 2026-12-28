import { places, ornaments, mice, dogs, home, cheese, mazeGate, floorAt, walkable } from './village.js';
import { drawMap, mapTargets, pickTarget } from './map.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), body = $('panel-body'), stage = $('stage'), scene = $('scene');
const coarse = matchMedia('(pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const keys = new Set();
const chaseRange = 2.6;
const storage = 'lila-and-tiger-christmas-v1';
const actor = (x, z) => ({ x, z, y: floorAt(x, z), facing: 0, moving: false, steps: 0 });
const state = {
  player: actor(0, 21), kitten: actor(1.45, 22), yaw: .12, pitch: .12,
  invited: new Set(), collected: new Set(), scared: new Set(), mischief: new Set(), stopped: new Set(),
  mazeEntered: false, called: false, cheeseSaved: false, finished: false, chase: null,
  mouseActors: mice.map(m => ({ ...actor(m.x, m.z), bolting: false })),
  dogActors: dogs.map(d => actor(d.x, d.z))
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const trail = [];
let world, playing = false, openPanel, selected, toastTimer, drag;
let lastFrame = 0, elapsed = 0, mapTime = 0, action, dogWarningUntil = 0;

function resume() {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || '{}');
    for (const name of ['invited', 'collected', 'scared', 'mischief', 'stopped']) {
      if (Array.isArray(data[name])) state[name] = new Set(data[name]);
    }
    for (const name of ['mazeEntered', 'called', 'cheeseSaved', 'finished']) state[name] = data[name] === true;
  } catch {
    // Saving is optional when storage is unavailable.
  }
}

function save() {
  try {
    localStorage.setItem(storage, JSON.stringify({
      invited: [...state.invited], collected: [...state.collected], scared: [...state.scared],
      mischief: [...state.mischief], stopped: [...state.stopped],
      mazeEntered: state.mazeEntered, called: state.called, cheeseSaved: state.cheeseSaved, finished: state.finished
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
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4400);
}

function nextTarget() {
  if (state.finished) return null;
  if (state.chase) return { ...state.kitten, name: 'Tiger' };
  if (state.called) return state.cheeseSaved ? home : cheese;
  const neighbor = places.find(p => !state.invited.has(p.id));
  if (!neighbor) return mice.find(m => !state.scared.has(m.id)) ?? home;
  if (neighbor.id !== 'snowdrop') return neighbor;
  if (!state.mazeEntered) return mazeGate;
  return ornaments.find(o => !state.collected.has(o.id)) ?? neighbor;
}

function currentTarget() {
  if (selected && !mapTargets(state).some(mark => mark.id === selected.id && !state.invited.has(mark.id))) selected = null;
  return state.chase || state.called || state.finished ? nextTarget() : selected || nextTarget();
}

function progress() {
  $('progress-count').textContent = state.invited.size + ' / ' + places.length;
  document.querySelectorAll('.progress-dots i').forEach((dot, index) => dot.classList.toggle('found', index < state.invited.size));
  drawMap($('mini-map'), state, currentTarget());
}

function setTarget(mark) {
  selected = mark;
  populateMap();
  body.querySelector('[data-target="' + mark.id + '"]')?.focus();
  progress();
}

function populateMap() {
  const canvas = make('canvas', '', 'field-map');
  canvas.width = 720;
  canvas.height = 500;
  canvas.setAttribute('aria-label', 'Map of Lantern Hollow, showing the village and Christmas hedge maze');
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
  body.replaceChildren(canvas, make('p', 'Choose a destination to mark it in the village.', 'panel-note'), buttons);
  drawMap(canvas, state, currentTarget(), true);
}

function populateJournal() {
  const cards = make('div', '', 'journal-grid');
  for (const friend of places) {
    const card = make('article', '', 'journal-card');
    const invited = state.invited.has(friend.id);
    const task = friend.id === 'snowdrop'
      ? 'Find the three ornaments in the hedge maze (' + state.collected.size + ' / 3).'
      : state.stopped.has(friend.id) ? 'Tiger backed off. Invite ' + friend.name + ' to supper.'
      : state.mischief.has(friend.id) ? friend.task + ' and invite ' + friend.name + '.'
      : 'Meet ' + friend.name + ' and keep an eye on Tiger.';
    card.append(make('h3', friend.name + (invited ? ' ✓' : '')), make('p', friend.place, 'card-location'), make('p', invited ? friend.note : task));
    cards.append(card);
  }
  body.replaceChildren(
    make('p', state.invited.size + ' of 4 cats invited for Christmas supper.', 'panel-note'), cards,
    make('p', 'Chase the mice away from the house · ' + state.scared.size + ' / ' + mice.length, 'panel-note'),
    make('p', state.finished ? 'Christmas supper is underway at Marley’s.' :
      state.cheeseSaved ? 'The cheese is safe. Go to Marley on the porch.' :
      state.called ? 'Marley has called you home. Catch Tiger before he gets to the cheese.' :
      'When Marley calls, take Tiger home for supper.', 'panel-note')
  );
}

function populateHelp() {
  const rows = [
    ['W A S D / ↑ ↓', 'Walk. Use the on-screen arrows on a touchscreen.'],
    ['Mouse drag / ← →', 'Look around. Drag the scene on a touchscreen.'],
    ['Shift / Run button', 'Sprint after Tiger or escape the dogs.'],
    ['E / tap action', 'Nudge Tiger away up close, tidy his messes, invite a friend, or pick up an ornament.'],
    ['M / J', 'Open the village map or your journal.'],
    ['Esc', 'Close a panel.']
  ];
  const list = make('dl', '', 'help-grid');
  for (const [key, text] of rows) list.append(make('dt', key), make('dd', text));
  const replay = make('button', 'Start a new Christmas…', 'landmark');
  replay.addEventListener('click', () => showPanel('restart'));
  body.replaceChildren(list, replay);
}

function showPanel(name) {
  if (panel.open && openPanel === name) { panel.close(); return; }
  keys.clear();
  drag = null;
  openPanel = name;
  $('panel-title').textContent = {
    map: 'Village map', journal: 'Christmas journal', help: 'Controls',
    ending: 'Home for Christmas', restart: 'Start a new Christmas?'
  }[name];
  if (name === 'map') populateMap();
  if (name === 'journal') populateJournal();
  if (name === 'help') populateHelp();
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

function move(cat, dx, dz, padding) {
  const x = cat.x, z = cat.z;
  if (walkable(x + dx, z, padding)) cat.x += dx;
  if (walkable(cat.x, z + dz, padding)) cat.z += dz;
  const covered = distance(cat, { x, z });
  cat.moving = covered > .001;
  cat.y = floorAt(cat.x, cat.z);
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
  return move(cat, (point.x - cat.x) * fraction, (point.z - cat.z) * fraction, padding);
}

function advanceLila(dt) {
  const { player } = state;
  state.yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * dt * 1.95;
  const front = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  const scale = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.3 : 4.25) / (Math.hypot(front, side) || 1);
  move(player, (side * Math.cos(state.yaw) - front * Math.sin(state.yaw)) * scale,
    (-side * Math.sin(state.yaw) - front * Math.cos(state.yaw)) * scale, .34);
  if (!trail.length || distance(trail.at(-1), player) > .38) trail.push({ x: player.x, z: player.z });
}

function startChase(point) {
  state.chase = { point, focus: point.id === 'cheese' ? { x: point.x + .45, z: point.z + .50 } : { x: point.x - .84, z: point.z + .39 }, time: 0, stoppedTime: 0 };
  trail.length = 0;
}

function finishChase(stopped) {
  const { point } = state.chase;
  state.chase = null;
  state.kitten.sniff = false;
  trail.length = 0;
  (stopped ? state.stopped : state.mischief).add(point.id);
  if (point.id === 'cheese' && stopped) state.cheeseSaved = true;
  save();
  if (stopped) notify('Tiger', point.id === 'cheese' ? 'Christmas cheese saved' : 'Caught in time', point.id === 'cheese' ? 'Marley has a cat treat waiting for Tiger.' : 'Tiger backs away. Time to meet your neighbor.');
  else notify('Tiger', point.id === 'cheese' ? 'A tiny nibble' : 'Look what Tiger did', point.mishap ?? 'Put the cover over the Christmas cheese for Marley.');
}

function advanceTiger(dt) {
  const { kitten, player, chase } = state;
  kitten.sniff = false;
  if (chase) {
    const covered = approach(kitten, chase.focus, 6.05, dt, .19);
    chase.stoppedTime = covered < .008 ? chase.stoppedTime + dt : 0;
    if (distance(kitten, chase.focus) < .55 || chase.stoppedTime > .75) {
      kitten.sniff = true;
      chase.time += dt;
    }
    if (chase.time >= 3.8) finishChase(false);
    return;
  }
  if (state.finished) {
    approach(kitten, { x: 1.35, z: 26.7 }, 4, dt);
    return;
  }
  if (trail.length > 80) trail.splice(0, trail.length - 80);
  if (distance(kitten, player) < 1.24) {
    kitten.moving = false;
    trail.length = 0;
    return;
  }
  const direct = distance(kitten, player) < 4.3 && [.2, .45, .7, .9].every(f =>
    walkable(kitten.x + (player.x - kitten.x) * f, kitten.z + (player.z - kitten.z) * f, .25));
  if (direct) {
    approach(kitten, player, 4.65, dt);
    trail.length = 0;
    return;
  }
  while (trail.length > 1 && distance(kitten, trail[0]) < .47) trail.shift();
  const target = trail[0] ?? player;
  if (!approach(kitten, target, 6.6, dt) && distance(kitten, player) > 13) {
    const regroup = trail.find(point => walkable(point.x, point.z));
    if (regroup) Object.assign(kitten, regroup, { y: floorAt(regroup.x, regroup.z) });
  }
}

function advanceAnimals(dt) {
  mice.forEach((mouse, index) => {
    const cat = state.mouseActors[index];
    if (state.scared.has(mouse.id)) return;
    if (distance(state.player, cat) < 2.55) cat.bolting = true;
    if (!cat.bolting) return;
    const exit = { x: mouse.exitX, z: mouse.exitZ };
    approach(cat, exit, 4.6, dt, .12);
    if (distance(cat, exit) < .25) {
      state.scared.add(mouse.id);
      save();
      notify('Yard', 'Mouse chased away', state.scared.size + ' / ' + mice.length + ' mice have scurried out of the yard.');
    }
  });
  dogs.forEach((dog, index) => {
    const cat = state.dogActors[index];
    const inTerritory = distance(state.player, dog) < 10.5;
    const nearby = distance(state.player, cat);
    approach(cat, inTerritory ? state.player : dog, inTerritory ? 5.45 : 3.3, dt, .48);
    if (inTerritory && nearby < 7 && elapsed > dogWarningUntil) {
      dogWarningUntil = elapsed + 6;
      notify('Dog nearby', 'Run, Lila!', 'Hold Shift or the Run button to dash out of the dog’s territory.');
    }
    if (inTerritory && nearby < .85) {
      Object.assign(state.player, actor(0, 21));
      Object.assign(state.kitten, actor(1.45, 22));
      Object.assign(cat, actor(dog.x, dog.z));
      if (state.chase) state.chase = null;
      trail.length = 0;
      notify('Back home', 'That was close', 'Lila and Tiger dashed back to the porch. You can go out again.');
    }
  });
}

function tasks() {
  if (!state.mazeEntered && distance(state.player, mazeGate) < 3.6) {
    state.mazeEntered = true;
    if (selected?.id === mazeGate.id) selected = null;
    save();
    notify('Christmas maze', 'Three ornaments are missing', 'Tiger chased a ribbon into the hedges. Find the ornaments he scattered, then visit Snowdrop.');
  }
  if (state.finished || state.chase) return;
  if (!state.called && state.invited.size === places.length && state.scared.size === mice.length) {
    state.called = true;
    save();
    notify('Marley calls', 'Lila! Tiger! Time to come home!', 'Head to the porch together. Tiger has the Christmas cheese in his sights.');
  }
  if (state.called && !state.cheeseSaved && !state.stopped.has(cheese.id) && !state.mischief.has(cheese.id) && distance(state.player, cheese) < 9) {
    startChase(cheese);
    return;
  }
  if (state.called) return;
  const target = places.find(p => p.task && !state.stopped.has(p.id) && !state.mischief.has(p.id) &&
    !state.invited.has(p.id) && distance(state.player, p) < 7 && distance(state.kitten, p) < 9);
  if (target) startChase(target);
}

function getAction() {
  if (state.finished) return null;
  if (state.chase) {
    return distance(state.player, state.kitten) <= chaseRange ? { label: 'Nudge Tiger', run: () => finishChase(true) } : null;
  }
  const ornament = ornaments.find(o => state.mazeEntered && !state.collected.has(o.id) && distance(state.player, o) < 1.65);
  if (ornament) return { label: 'Pick up ' + ornament.name.toLowerCase(), run: () => {
    state.collected.add(ornament.id);
    save();
    notify('Christmas maze', ornament.name + ' found', state.collected.size + ' / 3 ornaments found.');
  } };
  if (state.called && distance(state.player, cheese) < 1.92 && !state.cheeseSaved && state.mischief.has(cheese.id)) {
    return { label: 'Cover the Christmas cheese', run: () => {
      state.cheeseSaved = true;
      save();
      notify('Porch', 'Cheese covered', 'Come over to Marley to start supper.');
    } };
  }
  if (state.called && state.cheeseSaved && distance(state.player, home) < 2.0) {
    return { label: 'Join Marley for supper', run: () => { state.finished = true; save(); showPanel('ending'); } };
  }
  const friend = places.find(p => !state.invited.has(p.id) && distance(state.player, p) < 2.5 &&
    (p.id === 'snowdrop' || state.stopped.has(p.id) || state.mischief.has(p.id)));
  if (!friend) return null;
  if (friend.id === 'snowdrop' && state.collected.size < ornaments.length) {
    return { label: 'Talk to Snowdrop', run: () => notify('Snowdrop', 'Let’s find the ornaments', 'Find all three in the hedge maze before we go home.') };
  }
  return {
    label: state.mischief.has(friend.id) ? friend.task : 'Invite ' + friend.name,
    run() {
      state.invited.add(friend.id);
      save();
      notify('New friend', friend.name + ' is coming to supper', friend.note);
    }
  };
}

function interact() {
  if (!playing || panel.open) return;
  getAction()?.run();
  progress();
}

function updateHud() {
  const { player, chase } = state;
  const heading = (Math.round(-state.yaw * 180 / Math.PI) % 360 + 360) % 360;
  $('compass-label').textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8] + ' ' + String(heading).padStart(3, '0') + '°';
  const nearest = [...places, home].find(point => distance(player, point) < 7);
  $('location-label').textContent = state.mazeEntered && player.z < -12 && Math.abs(player.x) < 16 ? 'Christmas Maze' : nearest?.place || nearest?.name || 'Lantern Hollow';
  const target = currentTarget();
  const point = target && world.project(target);
  const waypoint = $('waypoint');
  waypoint.hidden = !point;
  if (point) {
    waypoint.style.left = point.x + '%';
    waypoint.style.top = point.y + '%';
    waypoint.querySelector('strong').textContent = target.name;
    waypoint.querySelector('small').textContent = Math.round(distance(target, player)) + ' m';
  }
  $('chase').hidden = !chase;
  if (chase) {
    const alert = (chase.point.tempting || 'Tiger wants the Christmas cheese!') + '  Catch and nudge him.';
    if ($('chase').textContent !== alert) $('chase').textContent = alert;
  }
  action = getAction();
  $('action-button').hidden = !action;
  if (action) $('action-button').querySelector('span').textContent = action.label;
}

function step(now) {
  requestAnimationFrame(step);
  const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : .016;
  lastFrame = now;
  if (panel.open) return;
  elapsed += dt;
  advanceLila(dt);
  advanceTiger(dt);
  if (!state.finished) advanceAnimals(dt);
  tasks();
  world.render(state, elapsed, dt, reduced.matches);
  updateHud();
  mapTime += dt;
  if (mapTime > .13) {
    mapTime = 0;
    progress();
  }
}

async function begin() {
  const button = $('start-button');
  if (playing || button.disabled) return;
  button.disabled = true;
  $('load-error').hidden = true;
  button.firstChild.textContent = 'Loading the village ';
  try {
    const { createWorld } = await import('./world.js');
    world = createWorld(scene);
    stage.classList.add('playing');
    $('intro').hidden = true;
    for (const id of ['location', 'compass', 'mini-button']) $(id).hidden = false;
    $('touch-controls').hidden = !coarse.matches;
    playing = true;
    scene.tabIndex = -1;
    scene.focus({ preventScroll: true });
    requestAnimationFrame(step);
    if (!state.finished) notify('Christmas Eve', 'Marley is getting supper ready', 'Play outside with Tiger, invite four cats, and shoo the mice out of the yard.');
  } catch (error) {
    console.error(error);
    $('load-error').textContent = 'The village could not open. Try a browser with WebGL 2 enabled.';
    $('load-error').hidden = false;
    button.firstChild.textContent = 'Try again ';
    button.disabled = false;
  }
}

$('start-button').addEventListener('click', begin);
$('action-button').addEventListener('click', interact);
$('close-panel').addEventListener('click', () => panel.close());
for (const id of ['map', 'journal', 'help']) $(id + '-button').addEventListener('click', () => showPanel(id));
$('mini-button').addEventListener('click', () => showPanel('map'));
panel.addEventListener('close', () => { openPanel = null; });
coarse.addEventListener('change', () => { $('touch-controls').hidden = !playing || !coarse.matches; });
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (!event.repeat && event.code === 'KeyM') showPanel('map');
  if (!event.repeat && event.code === 'KeyJ') showPanel('journal');
  if (!playing || panel.open) return;
  if (!event.repeat && event.code === 'KeyE') interact();
  if (movement.has(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); drag = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });
scene.addEventListener('pointerdown', event => {
  if (!playing || panel.open || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, travel: 0 };
  scene.setPointerCapture(event.pointerId);
});
scene.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  state.yaw -= dx * .005;
  state.pitch = Math.max(-.24, Math.min(.40, state.pitch + dy * .003));
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.travel += Math.abs(dx) + Math.abs(dy);
});
scene.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  if (drag.travel < 7 && state.chase && distance(state.player, state.kitten) <= chaseRange) {
    const kitten = world.project(state.kitten, .52);
    const rect = stage.getBoundingClientRect();
    if (kitten && Math.hypot(event.clientX - rect.left - rect.width * kitten.x / 100,
      event.clientY - rect.top - rect.height * kitten.y / 100) < 64) interact();
  }
  drag = null;
});
scene.addEventListener('pointercancel', () => { drag = null; });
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

resume();
progress();
if (new URLSearchParams(location.search).get('play') === '1') begin();
