import { activeFork } from './footprints.js?v=21';
import { edge, cottages, roads, places, ornaments, mice, home, garden, gardenMouse, cheese, houseTasks, errands, errandTarget, frozenLake, lakeEdge } from './village.js?v=15';

const backgrounds = new Map();
function frame(canvas) {
  const { width, height } = canvas;
  const scale = Math.min(width, height) / (edge * 2 + 8);
  return { width, height, scale, point: (x, z) => [width / 2 + x * scale, height / 2 + z * scale] };
}

function backdrop(canvas) {
  const { width, height, scale, point } = frame(canvas);
  const key = width + 'x' + height;
  if (backgrounds.has(key)) return backgrounds.get(key);
  const image = document.createElement('canvas');
  Object.assign(image, { width, height });
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#192d36';
  ctx.fillRect(0, 0, width, height);
  const [left, top] = point(-edge, -edge);
  const paper = ctx.createLinearGradient(left, top, left + 2 * edge * scale, top + 2 * edge * scale);
  paper.addColorStop(0, '#345452');
  paper.addColorStop(.62, '#2b4649');
  paper.addColorStop(1, '#38545a');
  ctx.fillStyle = paper;
  ctx.fillRect(left, top, 2 * edge * scale, 2 * edge * scale);
  ctx.strokeStyle = '#c5c5a4';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, 2 * edge * scale, 2 * edge * scale);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, 2 * edge * scale, 2 * edge * scale);
  ctx.clip();
  for (const [gx, gz, count, rx, rz] of [[-25,-30,5,23,16], [24,-31,6,19,15],[-32,23,4,15,21],[35,21,5,18,24]]) {
    const [cx, cy] = point(gx,gz);
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * scale * (1 - i * .11), rz * scale * (1 - i * .11), .39, 0, Math.PI * 2);
      ctx.strokeStyle = '#9cae965c';
      ctx.lineWidth = .72;
      ctx.stroke();
    }
  }
  const [gx, gz] = point(1, -26);
  ctx.fillStyle = '#8aa68b35';
  ctx.beginPath();
  ctx.ellipse(gx, gz, 14 * scale, 12 * scale, .08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  for (let i = 0; i < 48; i++) {
    const shore = lakeEdge(i * Math.PI / 24);
    ctx[i ? 'lineTo' : 'moveTo'](...point(shore.x, shore.z));
  }
  ctx.closePath();
  ctx.fillStyle = '#799fc2';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#cbdfed';
  ctx.stroke();
  ctx.strokeStyle = '#d9c69e';
  ctx.lineWidth = 1.55 * scale;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const road of roads) {
    ctx.beginPath();
    road.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...point(x, z)));
    ctx.lineWidth = 2.28 * scale;
    ctx.strokeStyle = '#2b3532';
    ctx.stroke();
    ctx.lineWidth = 1.55 * scale;
    ctx.strokeStyle = '#d9c69e';
    ctx.stroke();
  }
  ctx.strokeStyle = '#d5aa89';
  ctx.lineWidth = 1;
  for (const { id, x, z, w, d } of cottages) {
    const [px, py] = point(x - w / 2, z - d / 2);
    ctx.fillStyle = id === 'marley' ? '#b87547' : '#875e52';
    ctx.fillRect(px, py, w * scale, d * scale);
    ctx.strokeRect(px, py, w * scale, d * scale);
  }
  backgrounds.set(key, image);
  return image;
}

export function mapTargets(state) {
  const marked = errandTarget(errands.find(errand => errand.id === state.trackedErrand), state.errands[state.trackedErrand]);
  return [home, garden, frozenLake, ...places, ...ornaments.filter(o => state.gardenEntered && !state.collected.has(o.id)),
    ...mice.filter(m => !state.scared.has(m.id)),
    ...(state.gardenEntered && !state.gardenMouseChased && !state.finished ? [gardenMouse] : []),
    ...(state.called && !state.cheeseSaved ? [cheese] : []),
    ...houseTasks.filter(task => !state.houseDone.has(task.id)), ...(state.snowHide ? [activeFork(state.snowHide) ?? state.snowHide.bank] : []), ...(marked ? [marked] : [])];
}

function label(ctx, text, x, y) {
  ctx.fillStyle = '#fff1d3';
  ctx.strokeStyle = '#1a2d38';
  ctx.lineWidth = 4;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

export function drawMap(canvas, state, active, detailed = false) {
  const ctx = canvas.getContext('2d');
  const { width, height, point } = frame(canvas);
  ctx.drawImage(backdrop(canvas), 0, 0);
  const labels = [];
  for (const mark of mapTargets(state)) {
    const [x, y] = point(mark.x, mark.z);
    const r = mark.id === 'home' ? (detailed ? 7 : 6) : detailed ? 5 : 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = active?.id === mark.id ? 2.8 : 1.45;
    ctx.strokeStyle = active?.id === mark.id ? '#fff0aa' : '#e1bb90';
    ctx.fillStyle = state.invited.has(mark.id) ? '#f3c17c' : '#1c2935';
    if (mark.id === 'home') {
      ctx.fillStyle = '#f2bd77';
      ctx.strokeStyle = active?.id === 'home' ? '#fff6cf' : '#533c32';
      ctx.beginPath();
      ctx.moveTo(-r * 1.5, -r * .2);
      ctx.lineTo(0, -r * 1.6);
      ctx.lineTo(r * 1.5, -r * .2);
      ctx.lineTo(r, -r * .2);
      ctx.lineTo(r, r);
      ctx.lineTo(-r, r);
      ctx.lineTo(-r, -r * .2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (mark.id === frozenLake.id) {
      ctx.fillStyle = '#d6effa';
      ctx.strokeStyle = '#384f68';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();
    const named = !mark.id.startsWith('ornament') && !mark.id.startsWith('mouse') && mark.id !== 'garden-mouse' && (!mark.decoration || mark.id === active?.id);
    if ((detailed && named) || mark.id === 'home' || mark.id === 'garden' || mark.id === frozenLake.id) {
      const text = mark.id === 'garden' ? (detailed ? 'Snowdrop’s Garden' : 'GARDEN') : mark.id === 'home' ? 'HOME' : mark.id === frozenLake.id && !detailed ? 'ICE' : mark.name;
      labels.push({ text, x, y, priority: mark.id === 'home' ? 3 : mark.id === active?.id ? 2 : 1 });
    }
  }
  placeLabels(ctx, labels, width, height, detailed);
  ctx.save();
  ctx.translate(...point(state.player.x, state.player.z));
  ctx.rotate(-state.yaw);
  ctx.fillStyle = '#f8f1e3';
  ctx.strokeStyle = '#203144';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (detailed) {
    ctx.font = '700 15px system-ui';
    label(ctx, 'N ↑', width - 49, 28);
  }
}

function placeLabels(ctx, labels, width, height, detailed) {
  const used = [];
  labels.sort((a, b) => b.priority - a.priority);
  for (const mark of labels) {
    const { text, x, y, priority } = mark;
    ctx.font = (detailed ? '650 15px' : '750 16px') + ' system-ui';
    const w = ctx.measureText(text).width + 8;
    const h = 19;
    const positions = [[x + 12,y - 9], [x + 12,y + 7], [x - w - 11,y - 9], [x - w - 10,y + 8],
      [x - w / 2,y + 14], [x - w / 2,y - 33]];
    let pos = positions.find(([left, top]) => left >= 4 && top >= 4 && left + w <= width - 5 && top + h <= height - 5 &&
      used.every(rect => rect.x + rect.w < left || rect.x > left + w || rect.y + h < top || rect.y > top + h));
    if (!pos && priority > 1) pos = positions[0];
    if (!pos) continue;
    const [px, py] = pos;
    used.push({ x:px, y:py, w });
    ctx.fillStyle = priority === 3 ? '#6e4735' : '#223840';
    ctx.fillRect(px, py, w, h);
    ctx.fillStyle = '#ffe6bb';
    ctx.fillText(text, px + 4, py + 14);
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
