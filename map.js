import { activeFork } from './footprints.js?v=28';
import { stars } from './climb.js';
import { edge, cottages, roads, places, ornaments, mice, home, garden, gardenMouse, cheese, houseTasks, errands, errandTarget, frozenLake, lakeEdge, villageFirs, lampPosts } from './village.js?v=28';
import { pines } from './forest.js';

const TAU = Math.PI * 2;
/** Metres that the snow picture covers, and how many metres one sees across the small round map. */
const LAND = 96.8, ROUND = 46;

function frame(canvas) {
  const { width, height } = canvas;
  const scale = Math.min(width, height) / (edge * 2 + 8);
  return { width, height, scale, point: (x, z) => [width / 2 + x * scale, height / 2 + z * scale] };
}

/** The village from above: the same snow, with its paths and long shadows, that one walks on. */
const PIXELS = 1152, land = document.createElement('canvas');
let drawn = false;
export const mapReady = new Promise(ready => {
  const snow = new Image();
  snow.onload = () => { paintLand(snow); ready(); };
  snow.onerror = () => { paintLand(null); ready(); };
  snow.src = new URL('./assets/snow.jpg', import.meta.url).href;
});

function fir(ctx, x, y, r, snowy = true) {
  ctx.fillStyle = '#1c2c5a40';
  ctx.beginPath();
  ctx.ellipse(x + r * .9, y + r * .55, r * 1.25, r * .7, .5, 0, TAU);
  ctx.fill();
  for (const [size, color] of [[1, '#1f473c'], [.74, '#2f6350'], [.46, snowy ? '#dfe9f6' : '#4b8a68']]) {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + size * 2, d = r * size * (i % 2 ? .68 : 1);
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function house(ctx, k, { x, z, w, d, turn, roof, id }) {
  ctx.save();
  ctx.translate((x + LAND / 2) * k, (z + LAND / 2) * k);
  const W = (w + 1.4) * k, D = (d + 1.4) * k, front = Math.abs(turn) > 1 ? -1 : 1;
  ctx.fillStyle = '#17234d55';
  ctx.fillRect(-W / 2 + k * 1.1, -D / 2 + k * .9, W, D);
  // lamplight in front of the open door
  const glow = ctx.createRadialGradient(0, front * D / 2, 0, 0, front * D / 2, 4.5 * k);
  glow.addColorStop(0, '#ffc766d0');
  glow.addColorStop(1, '#ffc76600');
  ctx.fillStyle = glow;
  ctx.fillRect(-5 * k, front * D / 2 - 5 * k, 10 * k, 10 * k);
  const own = id === 'marley';
  for (const side of [-1, 1]) {
    ctx.fillStyle = own ? (side < 0 ? '#d4574c' : '#ab3a3a') : side < 0 ? '#7e87a0' : '#5d667f';
    ctx.fillRect(side < 0 ? -W / 2 : 0, -D / 2, W / 2, D);
    // snow lies on the roof and lets its edge show
    ctx.fillStyle = side < 0 ? '#fffaf2' : '#c9d5ec';
    ctx.fillRect(side < 0 ? -W / 2 + k * .9 : 0, -D / 2 + k * .7, W / 2 - k * .9, D - k * 1.4);
  }
  ctx.strokeStyle = '#8fa0c6';
  ctx.lineWidth = k * .28;
  ctx.beginPath();
  ctx.moveTo(0, -D / 2);
  ctx.lineTo(0, D / 2);
  ctx.stroke();
  ctx.fillStyle = '#8b5647';
  ctx.fillRect(front * w * .255 * k - k * .7, -front * k * .9 - k * .7, k * 1.4, k * 1.4);
  ctx.strokeStyle = '#2b3558';
  ctx.lineWidth = k * .32;
  ctx.strokeRect(-W / 2, -D / 2, W, D);
  ctx.restore();
}

function paintLand(snow) {
  land.width = land.height = PIXELS;
  const ctx = land.getContext('2d'), k = PIXELS / LAND, at = v => (v + LAND / 2) * k;
  ctx.fillStyle = '#dfe6f5';
  ctx.fillRect(0, 0, PIXELS, PIXELS);
  if (snow) ctx.drawImage(snow, 0, 0, PIXELS, PIXELS);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [wide, color] of [[3.1, '#8d7f9a66'], [2.2, '#f3d9b0d8']]) {
    ctx.lineWidth = wide * k;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const road of roads) road.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](at(x), at(z)));
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 64; i++) {
    const shore = lakeEdge(i / 64 * TAU);
    ctx[i ? 'lineTo' : 'moveTo'](at(shore.x), at(shore.z));
  }
  ctx.closePath();
  const ice = ctx.createLinearGradient(at(-7), at(0), at(10), at(14));
  ice.addColorStop(0, '#a9dcf2');
  ice.addColorStop(1, '#5fa3d6');
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.lineWidth = k * .8;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.lineWidth = k * .22;
  ctx.strokeStyle = '#ffffffb0';
  for (const [x, z, r, a] of [[0, 6, 2.6, .4], [3, 8.4, 2.1, 2.6], [1.6, 4.4, 1.5, 4.4]]) {
    ctx.beginPath();
    ctx.arc(at(x), at(z), r * k, a, a + 2.5);
    ctx.stroke();
  }
  for (const [x, z] of lampPosts) {
    const glow = ctx.createRadialGradient(at(x), at(z), 0, at(x), at(z), 2.3 * k);
    glow.addColorStop(0, '#ffe9a8');
    glow.addColorStop(.2, '#ffc868c0');
    glow.addColorStop(1, '#ffc86800');
    ctx.fillStyle = glow;
    ctx.fillRect(at(x) - 3 * k, at(z) - 3 * k, 6 * k, 6 * k);
  }
  for (const c of cottages) house(ctx, k, c);
  for (const [x, , z, size] of pines) if (Math.max(Math.abs(x), Math.abs(z)) < LAND / 2) fir(ctx, at(x), at(z), Math.min(2.2, 1.5 * size / (size > 3 ? 8 : 1)) * k);
  villageFirs.forEach((tree, i) => {
    fir(ctx, at(tree.x), at(tree.z), tree.height * .27 * k, i > 0);
    if (i) return;
    ['#ff5a4e', '#ffd35c', '#5cb8ff', '#ff5a4e', '#ffd35c', '#fff'].forEach((color, n) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(at(tree.x) + Math.cos(n * 1.05) * 1.5 * k, at(tree.z) + Math.sin(n * 1.05) * 1.5 * k, .36 * k, 0, TAU);
      ctx.fill();
    });
    star(ctx, at(tree.x), at(tree.z), 1.1 * k, '#ffd24d');
  });
  drawn = true;
}

function star(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) ctx[i ? 'lineTo' : 'moveTo'](x + Math.sin(i / 10 * TAU) * r * (i % 2 ? .45 : 1), y - Math.cos(i / 10 * TAU) * r * (i % 2 ? .45 : 1));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function spread(ctx, scale, point) {
  if (!drawn) {
    ctx.fillStyle = '#dfe6f5';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return;
  }
  const [x, y] = point(-LAND / 2, -LAND / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(land, x, y, LAND * scale, LAND * scale);
}

/** A small gold star for each one that still lies on a roof or a tree. */
function lostStars(ctx, state, point, r, inside = () => true) {
  ctx.save();
  ctx.fillStyle = '#ffd76a';
  ctx.strokeStyle = '#4a3310';
  ctx.lineWidth = r * .16;
  for (const star of stars) {
    if (state.stars.has(star.id)) continue;
    const [x, y] = point(star.x, star.z);
    if (!inside(x, y)) continue;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, far = r * (i % 2 ? .27 : .62);
      ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

export function mapTargets(state) {
  const marked = errandTarget(errands.find(errand => errand.id === state.trackedErrand), state.errands[state.trackedErrand]);
  return [home, garden, frozenLake, ...places, ...ornaments.filter(o => state.gardenEntered && !state.collected.has(o.id)),
    ...mice.filter(m => !state.scared.has(m.id)),
    ...(state.gardenEntered && !state.gardenMouseChased && !state.finished ? [gardenMouse] : []),
    ...(state.called && !state.cheeseSaved ? [cheese] : []),
    ...houseTasks.filter(task => !state.houseDone.has(task.id)), ...(state.snowHide ? [activeFork(state.snowHide) ?? state.snowHide.bank] : []), ...(marked ? [marked] : [])];
}

// Tiger on the run has no id
const kindOf = mark => !mark.id ? 'cat' : mark.id === home.id ? 'home' : mark.id === frozenLake.id ? 'lake' : mark.id === garden.id ? 'garden' :
  mark.id.startsWith('ornament') ? 'bauble' : mark.id.startsWith('mouse') || mark.id === gardenMouse.id ? 'mouse' : places.some(p => p.id === mark.id) ? 'cat' : 'task';

/** A small picture for each kind of place, on a round button that stands out from the snow. */
function icon(ctx, mark, x, y, r, { active, invited }) {
  const kind = kindOf(mark);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  if (active) {
    ctx.fillStyle = '#ffd76a80';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.75, 0, TAU);
    ctx.fill();
  }
  if (kind === 'bauble' || kind === 'mouse' || kind === 'task' && !active) r *= .72;
  ctx.shadowColor = '#101a3c90';
  ctx.shadowBlur = r * .5;
  ctx.shadowOffsetY = r * .16;
  ctx.fillStyle = { home: '#b8323a', lake: '#3f86c0', garden: '#3f7a5b', bauble: '#c9303c', mouse: '#7d6f69', task: '#e0a03c', cat: invited ? '#3f7a5b' : '#26375f' }[kind];
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = r * (active ? .30 : .18);
  ctx.strokeStyle = active ? '#ffe28a' : '#fff8ea';
  ctx.stroke();
  ctx.fillStyle = '#fff8ea';
  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = r * .16;
  ctx.lineCap = 'round';
  const line = (...points) => { ctx.beginPath(); points.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](a * r, b * r)); };
  if (kind === 'home') {
    line([-.62, -.02], [0, -.6], [.62, -.02], [.42, -.02], [.42, .5], [-.42, .5], [-.42, -.02]);
    ctx.fill();
    ctx.fillStyle = '#b8323a';
    ctx.fillRect(-.13 * r, .08 * r, .26 * r, .42 * r);
  } else if (kind === 'lake' || kind === 'garden') {
    // a flake of snow for the ice, a flower for the garden
    for (let i = 0; i < (kind === 'lake' ? 3 : 5); i++) {
      ctx.save();
      ctx.rotate(i * (kind === 'lake' ? Math.PI / 3 : TAU / 5));
      if (kind === 'lake') { line([0, -.58], [0, .58]); ctx.stroke(); }
      else { ctx.beginPath(); ctx.ellipse(0, -.34 * r, .19 * r, .28 * r, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  } else if (kind === 'cat') {
    ctx.fillStyle = mark.id === 'snowdrop' ? '#fff8ea' : mark.id === 'pepper' || !mark.id ? '#a98058' : mark.id === 'fig' ? '#b9b4b4' : '#eb9a4c';
    line([-.56, -.60], [-.12, -.36], [.12, -.36], [.56, -.60], [.56, .12], [.28, .48], [-.28, .48], [-.56, .12]);
    ctx.fill();
    ctx.fillStyle = '#1c2540';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .25 * r, .02 * r, .10 * r, 0, TAU); ctx.fill(); }
    line([-.09, .22], [.09, .22], [0, .33]);
    ctx.fill();
  } else if (kind === 'mouse') {
    for (const [a, b, c] of [[-.36, -.30, .26], [.36, -.30, .26], [0, .14, .42]]) { ctx.beginPath(); ctx.arc(a * r, b * r, c * r, 0, TAU); ctx.fill(); }
  } else if (kind === 'task') star(ctx, 0, 0, r * .66, '#fff8ea');
  else { ctx.beginPath(); ctx.arc(-.3 * r, -.3 * r, .2 * r, 0, TAU); ctx.fill(); }
  ctx.restore();
}

/** Lila: a black arrow with a red hat's colour round it, and the way she looks as a beam of light. */
function lila(ctx, x, y, yaw, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-yaw);
  const beam = ctx.createRadialGradient(0, 0, r, 0, 0, r * 4.6);
  beam.addColorStop(0, '#fff3b8c0');
  beam.addColorStop(1, '#fff3b800');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r * 4.6, -Math.PI / 2 - .5, -Math.PI / 2 + .5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.35);
  ctx.lineTo(r, r);
  ctx.lineTo(0, r * .5);
  ctx.lineTo(-r, r);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * .85;
  ctx.strokeStyle = '#fff8ea';
  ctx.stroke();
  ctx.lineWidth = r * .34;
  ctx.strokeStyle = '#c62f38';
  ctx.fillStyle = '#c62f38';
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/** The round map in the corner: north is up, Lila is in the middle, and the place to go to waits at the rim until it comes into view. */
function drawRound(canvas, state, active) {
  const ctx = canvas.getContext('2d'), size = canvas.width, half = size / 2, scale = size / ROUND, r = size * .043;
  const { x, z } = state.player, point = (px, pz) => [half + (px - x) * scale, half + (pz - z) * scale];
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, half, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#c3cfe6';
  ctx.fillRect(0, 0, size, size);
  spread(ctx, scale, point);
  for (const mark of mapTargets(state)) {
    if (mark.id === active?.id || mark.decoration) continue;
    const [px, py] = point(mark.x, mark.z);
    if (Math.hypot(px - half, py - half) < half - r * 1.5) icon(ctx, mark, px, py, r, { invited: state.invited.has(mark.id) });
  }
  lostStars(ctx, state, point, r, (x, y) => Math.hypot(x - half, y - half) < half - r);
  const shade = ctx.createRadialGradient(half, half, half * .72, half, half, half);
  shade.addColorStop(0, '#14204a00');
  shade.addColorStop(1, '#14204a8c');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, size, size);
  lila(ctx, half, half, state.yaw, r * .95);
  if (active) {
    const [px, py] = point(active.x, active.z), dx = px - half, dy = py - half, far = Math.hypot(dx, dy), rim = half - r * 2.5, k = far > rim ? rim / far : 1;
    if (far > rim) {
      ctx.save();
      ctx.translate(half + dx / far * (half - r * .95), half + dy / far * (half - r * .95));
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(r * .75, 0);
      ctx.lineTo(-r * .35, -r * .75);
      ctx.lineTo(-r * .35, r * .75);
      ctx.closePath();
      ctx.fillStyle = '#ffe28a';
      ctx.fill();
      ctx.restore();
    }
    icon(ctx, active, half + dx * k, half + dy * k, r * 1.25, { active: true, invited: state.invited.has(active.id) });
  }
  ctx.restore();
}

export function drawMap(canvas, state, active, detailed = false) {
  if (!detailed) return drawRound(canvas, state, active);
  const ctx = canvas.getContext('2d');
  const { width, height, scale, point } = frame(canvas), r = Math.max(9, Math.min(13, height / 34)), labels = [];
  ctx.fillStyle = '#1c2a4c';
  ctx.fillRect(0, 0, width, height);
  spread(ctx, scale, point);
  const rank = mark => mark.id === active?.id ? 3 : { task: 0, mouse: 1, bauble: 1 }[kindOf(mark)] ?? 2;
  const marks = mapTargets(state).sort((a, b) => rank(a) - rank(b));
  for (const mark of marks) {
    const [x, y] = point(mark.x, mark.z), kind = kindOf(mark);
    icon(ctx, mark, x, y, r, { active: mark.id === active?.id, invited: state.invited.has(mark.id) });
    if (kind !== 'bauble' && kind !== 'mouse' && (!mark.decoration || mark.id === active?.id)) {
      labels.push({ text: mark.name, x, y, priority: mark.id === active?.id ? 3 : kind === 'home' ? 2 : 1 });
    }
  }
  lostStars(ctx, state, point, r);
  placeLabels(ctx, labels, point(state.player.x, state.player.z), width, height, r);
  lila(ctx, ...point(state.player.x, state.player.z), state.yaw, r * .7);
  ctx.font = '700 15px system-ui';
  ctx.fillStyle = '#fff1d3';
  ctx.fillText('N ↑', width - 38, 26);
}

function placeLabels(ctx, labels, player, width, height, r) {
  // names keep off the pictures and off Lila
  const used = [...labels.map(({ x, y }) => [x, y]), player].map(([x, y]) => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 })), h = 21;
  labels.sort((a, b) => b.priority - a.priority);
  ctx.font = '650 14px system-ui';
  for (const { text, x, y, priority } of labels) {
    const w = ctx.measureText(text).width + 14, gap = r + 5;
    const positions = [[x + gap, y - h / 2], [x - w - gap, y - h / 2], [x - w / 2, y + gap], [x - w / 2, y - h - gap]];
    let pos = positions.find(([left, top]) => left >= 4 && top >= 4 && left + w <= width - 5 && top + h <= height - 5 &&
      used.every(rect => rect.x + rect.w < left || rect.x > left + w || rect.y + rect.h < top || rect.y > top + h));
    if (!pos && priority > 1) pos = positions[0];
    if (!pos) continue;
    const [px, py] = pos;
    used.push({ x: px, y: py, w, h });
    ctx.fillStyle = priority === 3 ? '#ffe28af2' : '#1a2747e0';
    ctx.beginPath();
    ctx.roundRect(px, py, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = priority === 3 ? '#2a2036' : '#fff1d3';
    ctx.fillText(text, px + 7, py + 15);
  }
}

export function pickTarget(canvas, event, state) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width;
  const z = (event.clientY - rect.top) * canvas.height / rect.height;
  const { point } = frame(canvas);
  return mapTargets(state).map(mark => {
    const [mx, mz] = point(mark.x, mark.z);
    return { mark, distance: Math.hypot(x - mx, z - mz) };
  }).sort((a, b) => a.distance - b.distance).find(item => item.distance < 18)?.mark;
}
