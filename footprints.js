import { cottageAt, isLakeIce, walkable } from './village.js?v=22';

const directions = ['Left', 'Straight', 'Right'];
const angles = [.75, 0, -.75];
const others = ['boot', 'dog', 'bird'];

export function createTrackForks(bank, from) {
  const arrival = Math.atan2(from.x - bank.x, from.z - bank.z);
  const forks = [7.0, 5.05, 3.20].flatMap((radius, index) => {
    const offset = (index === 1 ? 1 : -1) * .28;
    for (const turn of [offset, 0, .50, -.50, 1.0, -1.0, 1.6, -1.6, Math.PI]) {
      const x = bank.x + Math.sin(arrival + turn) * radius;
      const z = bank.z + Math.cos(arrival + turn) * radius;
      if (!walkable(x, z, .55) || cottageAt(x, z) || isLakeIce(x, z)) continue;
      return [{ x, z, id: 'footprint-fork-' + index, name: 'Footprint fork' }];
    }
    return [];
  });
  const seed = [...bank.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return forks.map((fork, index) => {
    const next = forks[index + 1] ?? bank;
    const direction = Math.atan2(next.x - fork.x, next.z - fork.z);
    const correct = (seed + index * 2) % 3;
    let distractor = index;
    return { ...fork, options: directions.map((name, choice) => ({
      name, mark: choice === correct ? 'cat' : others[distractor++ % others.length],
      angle: direction - angles[correct] + angles[choice]
    })) };
  });
}

export function activeFork(hide) {
  return hide?.forks?.[hide.forkIndex];
}

export function makeTrackStamp(mark, ink = '#536d86') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ctx.strokeStyle = ink;
  const pad = (x, y, w, h) => {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  if (mark === 'boot') {
    ctx.beginPath();
    for (const [x, y, w, h, r] of [[18,7,28,30,8], [20,44,24,13,3]]) {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x+w,y,x+w,y+h,r);
      ctx.arcTo(x+w,y+h,x,y+h,r);
      ctx.arcTo(x,y+h,x,y,r);
      ctx.arcTo(x,y,x+w,y,r);
      ctx.closePath();
    }
    ctx.fill();
    for (const y of [16, 25, 32]) ctx.clearRect(18, y, 28, 2);
  } else if (mark === 'bird') {
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of [[14, 20], [32, 8], [50, 20], [32, 56]]) {
      ctx.moveTo(32, 35);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (mark === 'dog') {
    ctx.beginPath();
    ctx.moveTo(32, 26);
    ctx.bezierCurveTo(22, 26, 11, 47, 20, 53);
    ctx.quadraticCurveTo(31, 59, 44, 53);
    ctx.bezierCurveTo(53, 47, 44, 27, 32, 26);
    ctx.fill();
    for (const [x, y] of [[14, 25], [25, 15], [39, 15], [50, 25]]) pad(x, y, 5.4, 8.4);
  } else {
    pad(32, 41, 13, 10);
    for (const [x, y] of [[16, 28], [25, 20], [39, 20], [48, 28]]) pad(x, y, 4.8, 5.0);
  }
  return canvas;
}
