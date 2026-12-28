import { edge, cottages, roads, hedgeCells, cellSize, places, ornaments, mice, home, mazeGate, cheese } from './village.js';

const backgrounds = new Map();
const span = edge * 2 + 8;
function frame(canvas) {
  const { width, height } = canvas;
  const scale = Math.min(width, height) / span;
  return { width, height, scale, point: (x, z) => [width / 2 + x * scale, height / 2 + z * scale] };
}

function backdrop(canvas) {
  const { width, height, scale, point } = frame(canvas);
  const key = width + 'x' + height;
  if (backgrounds.has(key)) return backgrounds.get(key);
  const image = document.createElement('canvas');
  Object.assign(image, { width, height });
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#203444';
  ctx.fillRect(0, 0, width, height);
  const [left, top] = point(-edge, -edge);
  ctx.fillStyle = '#405b70';
  ctx.fillRect(left, top, 2 * edge * scale, 2 * edge * scale);
  for (const road of roads) {
    ctx.strokeStyle = '#b1bab9';
    ctx.lineWidth = 3.2 * scale;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    road.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...point(x, z)));
    ctx.stroke();
  }
  ctx.fillStyle = '#694d58';
  for (const { x, z, w, d } of cottages) ctx.fillRect(...point(x - w / 2, z - d / 2), w * scale, d * scale);
  ctx.fillStyle = '#203f45';
  for (const { x, z } of hedgeCells) ctx.fillRect(...point(x - cellSize / 2, z - cellSize / 2), cellSize * scale + .5, cellSize * scale + .5);
  backgrounds.set(key, image);
  return image;
}

export function mapTargets(state) {
  return [...places, ...ornaments.filter(o => state.mazeEntered && !state.collected.has(o.id)),
    ...mice.filter(m => !state.scared.has(m.id)), ...(state.mazeEntered ? [] : [mazeGate]),
    state.called && !state.cheeseSaved ? cheese : home];
}

export function drawMap(canvas, state, active, detailed = false) {
  const ctx = canvas.getContext('2d');
  const { width, point } = frame(canvas);
  ctx.drawImage(backdrop(canvas), 0, 0);
  ctx.font = '600 14px system-ui';
  for (const mark of mapTargets(state)) {
    const [x, y] = point(mark.x, mark.z);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    const r = detailed ? 5 : 4;
    ctx.fillStyle = state.invited.has(mark.id) ? '#f3c17c' : '#1c2935';
    ctx.strokeStyle = active?.id === mark.id ? '#fff2ad' : '#dfaf88';
    ctx.lineWidth = active?.id === mark.id ? 3 : 1.5;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    if (detailed && !mark.id.startsWith('ornament') && !mark.id.startsWith('mouse') && mark.id !== 'maze') {
      ctx.fillStyle = '#fff2db';
      ctx.strokeStyle = '#263747';
      ctx.lineWidth = 4;
      ctx.strokeText(mark.name, x + 11, y + 5);
      ctx.fillText(mark.name, x + 11, y + 5);
    }
  }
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
    ctx.fillStyle = '#fff2db';
    ctx.fillText('N ↑', width - 46, 24);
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
