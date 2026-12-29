// On snow she gathers speed in a step or two and stops as fast. Ice retains momentum between steps.
export function steerOnIce(actor, targetX, targetZ, onIce, dt) {
  if (!onIce) {
    const stopping = Math.hypot(targetX, targetZ) < .05, blend = 1 - Math.exp(-(stopping ? 15 : 11) * dt);
    actor.vx += (targetX - actor.vx) * blend;
    actor.vz += (targetZ - actor.vz) * blend;
    if (stopping && Math.hypot(actor.vx, actor.vz) < .15) actor.vx = actor.vz = 0;
    actor.skidding = false;
    return;
  }
  const steering = Math.hypot(targetX, targetZ) > .05;
  const braking = actor.vx * targetX + actor.vz * targetZ < 0;
  const grip = !actor.grounded ? .28 : !steering ? 1.16 : braking ? 3.45 : 2.65;
  const blend = 1 - Math.exp(-grip * dt);
  actor.vx += (targetX - actor.vx) * blend;
  actor.vz += (targetZ - actor.vz) * blend;
  const speed = Math.hypot(actor.vx, actor.vz);
  if (!steering && speed < .075) actor.vx = actor.vz = 0;
  actor.skidding = actor.grounded && speed > .50 &&
    (!steering || Math.hypot(targetX - actor.vx, targetZ - actor.vz) > .88);
}
