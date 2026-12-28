import { edge, cottages, roads, places, ornaments, mice, home, garden, gardenMouse, cheese } from './village.js?v=5';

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
  ctx.fillStyle = '#182c3a';
  ctx.fillRect(0, 0, width, height);
  const [left, top] = point(-edge, -edge);
  ctx.fillStyle = '#344e5d';
  ctx.fillRect(left, top, 2 * edge * scale, 2 * edge * scale);
  ctx.strokeStyle = '#c2baa6';
  ctx.lineWidth = 2.2 * scale;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const road of roads) {
    ctx.beginPath();
    road.forEach(([x, z], i) => ctx[i ? 'lineTo' : 'moveTo'](...point(x, z)));
    ctx.stroke();
  }
  ctx.strokeStyle = '#ad9683';
  ctx.lineWidth = 1;
  for (const { id, x, z, w, d } of cottages) {
    const [px, py] = point(x - w / 2, z - d / 2);
    ctx.fillStyle = id === 'marley' ? '#996d4c' : '#6b5050';
    ctx.fillRect(px, py, w * scale, d * scale);
    ctx.strokeRect(px, py, w * scale, d * scale);
  }
  backgrounds.set(key, image);
  return image;
}

export function mapTargets(state) {
  return [home, garden, ...places, ...ornaments.filter(o => state.gardenEntered && !state.collected.has(o.id)),
    ...mice.filter(m => !state.scared.has(m.id)),
    ...(state.gardenEntered && !state.gardenMouseChased && !state.finished ? [gardenMouse] : []),
    ...(state.called && !state.cheeseSaved ? [cheese] : [])];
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
  const { width, point } = frame(canvas);
  ctx.drawImage(backdrop(canvas), 0, 0);
  for (const mark of mapTargets(state)) {
    const [x, y] = point(mark.x, mark.z);
    const r = detailed ? 5 : 4;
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
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
    }
    ctx.restore();
    const named = !mark.id.startsWith('ornament') && !mark.id.startsWith('mouse') && mark.id !== 'garden-mouse';
    if ((detailed && named) || mark.id === 'home' || mark.id === 'garden') {
      ctx.font = (detailed ? '600 14px' : '700 15px') + ' system-ui';
      label(ctx, mark.id === 'garden' && !detailed ? 'GARDEN' : mark.id === 'home' ? 'HOME' : mark.name, x + (detailed ? 13 : 9), y + 5);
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
  if (detailed) label(ctx, 'N ↑', width - 46, 24);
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
