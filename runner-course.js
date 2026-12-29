const layouts = [
  ['garden-mouse', [[-1,-17.5],[-7.4,-18.7],[-7.4,-29],[2.6,-34],[10.6,-29],[10.6,-22]], [.49,.58,null,.55,null]],
  ['mouse-1', [[-5,24],[-11,24],[-11,30],[-8,32]], [.52,null,null]],
  ['mouse-2', [[7,22],[13,22],[13,29],[9,32]], [.53,null,null]],
  ['dog-0', [[-32,-4],[-27,2],[-17,2],[-12,8]], [.52,null,.58]],
  ['dog-1', [[32,10],[27,7],[19,9],[15,16]], [.53,null,.60]]
];

const angleBetween = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const courses = Object.fromEntries(layouts.map(([id, points, hurdles]) => {
  let total = 0;
  const segments = points.slice(1).map(([x, z], i) => {
    const [startX, startZ] = points[i];
    const length = Math.hypot(x - startX, z - startZ);
    const segment = {
      x: startX, z: startZ, endX: x, endZ: z, length, offset: total,
      yaw: Math.atan2(startX - x, startZ - z),
      hurdle: hurdles[i] == null ? null : length * hurdles[i],
      stars: Array.from({length: Math.floor(length / 1.9)}, (_, j) => 1.15 + j * 1.9)
    };
    total += length;
    return segment;
  });
  segments.forEach((segment, i) => {
    if (segments[i + 1]) segment.turn = Math.sign(angleBetween(segment.yaw, segments[i + 1].yaw));
  });
  return [id, { id, segments, total, starCount: segments.reduce((sum, segment) => sum + segment.stars.length, 0) }];
}));

export function sampleSegment(segment, distance) {
  return { x: segment.x - Math.sin(segment.yaw) * distance, z: segment.z - Math.cos(segment.yaw) * distance };
}

export function sampleCourse(course, distance) {
  const d = Math.max(0, Math.min(course.total, distance));
  const segment = course.segments.find(item => d < item.offset + item.length) ?? course.segments[course.segments.length - 1];
  return { ...sampleSegment(segment, d - segment.offset), facing: segment.yaw };
}

export function createRun(course) {
  return { course, index: 0, distance: 0, age: 0, turn: 0, collected: 0, reached: 0, jumpTime: null, retry: 0, missed: '', done: false };
}

export function runnerTurn(run, direction) {
  const segment = run.course.segments[run.index];
  if (!run.retry && run.age >= 1 && segment.length - run.distance <= 5.2 && direction === segment.turn) run.turn = direction;
}

export function runnerJump(run) {
  if (!run.retry && run.age >= .65 && run.jumpTime === null) run.jumpTime = 0;
}

export function jumpHeight(run) {
  return run.jumpTime === null ? 0 : Math.max(0, 6.7 * run.jumpTime - 7.2 * run.jumpTime ** 2);
}

export function advanceRun(run, dt) {
  run.age += dt;
  if (run.age < 1 || run.done) return;
  const segment = run.course.segments[run.index];
  if (run.retry > 0) {
    run.retry = Math.max(0, run.retry - dt);
    if (run.retry === 0) {
      run.distance = 0;
      run.turn = 0;
      run.jumpTime = null;
    }
    return;
  }
  if (run.jumpTime !== null) {
    run.jumpTime += dt;
    if (jumpHeight(run) === 0) run.jumpTime = null;
  }
  const previous = run.distance;
  run.distance = Math.min(segment.length, run.distance + dt * 5.8);
  if (segment.hurdle !== null && previous < segment.hurdle && run.distance >= segment.hurdle && jumpHeight(run) < .52) {
    run.distance = segment.hurdle - .45;
    run.retry = .95;
    run.missed = 'Missed the jump';
    return;
  }
  const reached = segment.offset + run.distance;
  for (const star of segment.stars) {
    if (segment.offset + star > run.reached && segment.offset + star <= reached) run.collected++;
  }
  run.reached = Math.max(run.reached, reached);
  if (run.distance < segment.length) return;
  if (segment.turn && !run.turn) {
    run.retry = .95;
    run.missed = 'Missed the turn';
  } else if (run.index + 1 === run.course.segments.length) {
    run.done = true;
  } else {
    run.index++;
    run.distance = 0;
    run.turn = 0;
  }
}
