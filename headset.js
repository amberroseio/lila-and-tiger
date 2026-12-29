import * as THREE from './vendor/three.module.min.js';

// The village in a headset. One stands behind Lila and looks about freely; only the player's own head and stick ever turn the view.
// The page is not to be seen in there, so its missions, messages, map and menus are read from it and drawn on boards.
const { min, max, abs, hypot, sin, cos, atan2, exp, PI } = Math;
const $ = id => document.getElementById(id), wrap = a => atan2(sin(a), cos(a));
const TURN = PI / 6, INK = '#fff4dc', SOFT = '#cbd7de', GOLD = '#ffd28a', DARK = 'rgba(20,33,42,.92)', FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

/** A board with a drawing on it. `draw` gets a cleared canvas, and only when `sign` differs from the last time. */
function makeBoard(parent, wide, high, metres) {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high }), ctx = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(metres, metres * high / wide), new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  mesh.renderOrder = 1000;
  mesh.frustumCulled = false;
  mesh.visible = false;
  parent.add(mesh);
  let last = null;
  return {
    mesh,
    show(sign, draw) {
      mesh.visible = Boolean(sign);
      if (!sign || sign === last) return;
      last = sign;
      ctx.clearRect(0, 0, wide, high);
      draw(ctx, wide, high);
      map.needsUpdate = true;
    }
  };
}
function plate(ctx, x, y, w, h, fill = DARK, line = 'rgba(255,225,166,.35)', round = 26) {
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, w - 4, h - 4, round);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = line;
  ctx.stroke();
}
/** Writes text in lines no longer than `room` and gives back where the next line would stand. */
function write(ctx, text, x, y, room, size, { color = INK, weight = 500, align = 'left', lines = 99, dry = false } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  let line = '', count = 0;
  const put = () => { if (line && count++ < lines) { if (!dry) ctx.fillText(line, x, y); y += size * 1.28; } line = ''; };
  for (const word of text.trim().split(/\s+/)) {
    if (line && ctx.measureText(line + ' ' + word).width > room) put();
    line = line ? line + ' ' + word : word;
  }
  put();
  return y;
}
const seen = id => { const e = $(id); return e.hidden ? null : e; };
const text = e => e?.textContent.trim() ?? '';

/** `camera` is the game's own; it rides on a rig that follows Lila. */
export function makeHeadset({ renderer, scene, camera, onStart, onEnd }) {
  const rig = new THREE.Group(), boards = new THREE.Group(), marks = new THREE.Group(), eye = new THREE.PerspectiveCamera(), front = new THREE.Vector3();
  let session = null, yaw = 0, look = 0, reach = 4, height = null, blink = 0, tunnel = 0, turn = null, was = null, boardYaw = 0, placed = false, ready = 0, padless = 0;
  const down = new Set();

  // --- comfort: the edge of the view darkens in quick movement, all of it for a moment when the view turns
  const veil = new THREE.Mesh(new THREE.SphereGeometry(.5, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { tunnel: { value: 0 }, blink: { value: 0 } },
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float tunnel, blink; varying vec3 way; void main() { float away = acos(clamp(-normalize(way).z, -1.0, 1.0)), edge = mix(1.5, 0.62, tunnel); gl_FragColor = vec4(0.02, 0.03, 0.05, max(blink, smoothstep(edge - 0.16, edge + 0.10, away) * min(1.0, tunnel * 3.0))); }'
  }));
  veil.renderOrder = 900;
  veil.frustumCulled = false;

  const status = makeBoard(boards, 760, 300, .84), toast = makeBoard(boards, 900, 330, 1.12), buttons = makeBoard(boards, 640, 210, .78), cue = makeBoard(boards, 820, 230, .95), menu = makeBoard(boards, 1000, 1080, 1.25);
  const set = (board, x, y, z) => { board.mesh.position.set(x, y, z); board.mesh.lookAt(0, 0, 0); };
  set(status, -.62, -.62, -1.45); set(toast, 0, .48, -1.6); set(buttons, 0, -.74, -1.35); set(cue, 0, .30, -1.7); set(menu, 0, -.02, -1.5);
  // the page's own small map, round
  const mapCanvas = $('mini-map'), mapPicture = new THREE.CanvasTexture(mapCanvas);
  mapPicture.colorSpace = THREE.SRGBColorSpace;
  mapPicture.generateMipmaps = false;
  mapPicture.minFilter = THREE.LinearFilter;
  const map = new THREE.Mesh(new THREE.CircleGeometry(.23, 40), new THREE.MeshBasicMaterial({ map: mapPicture, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
  map.renderOrder = 1000;
  map.position.set(.66, -.58, -1.45);
  map.lookAt(0, 0, 0);
  boards.add(map);
  const way = makeBoard(marks, 420, 200, 1), hop = makeBoard(marks, 380, 130, 1);
  let mapAge = 0, boardAge = 0, choice = 0, scroll = 0, menuName = null;

  function begin(next, start) {
    session = next;
    yaw = look = start;
    height = was = turn = null;
    placed = false;
    blink = 1;
    ready = padless = 0;
    down.clear();
    scene.add(rig, marks);
    rig.add(camera, boards);
    camera.add(veil);
  }
  function finish() {
    session = null;
    scene.remove(rig, marks);
    rig.remove(camera);
    camera.remove(veil);
    renderer.xr.enabled = false;
    onEnd();
  }

  function pads() {
    const out = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, pressed: new Set(), run: false, any: false };
    for (const { gamepad, handedness } of session.inputSources) {
      if (!gamepad || handedness !== 'left' && handedness !== 'right') continue;
      const { axes, buttons: b } = gamepad, stick = axes.length > 3 ? [axes[2], axes[3]] : [axes[0] ?? 0, axes[1] ?? 0], far = hypot(...stick), k = far < .16 ? 0 : min(1, (far - .16) / .78) / far;
      if (axes.length < 2) continue;
      out.any = true;
      Object.assign(out[handedness], { x: stick[0] * k, y: stick[1] * k });
      const names = handedness === 'right' ? { 0: 'act', 4: 'A', 5: 'B' } : { 4: 'X', 5: 'Y' };
      for (const [i, name] of Object.entries(names)) {
        const on = Boolean(b[i]?.pressed);
        if (on && !down.has(name)) out.pressed.add(name);
        on ? down.add(name) : down.delete(name);
      }
      if (b[1]?.pressed || handedness === 'left' && b[0]?.pressed) out.run = true;
    }
    return out;
  }

  // --- menus: whatever the page's panel holds, one thing under the other
  const panel = $('panel'), body = $('panel-body');
  const choices = () => [...body.querySelectorAll('button:not(:disabled)')];
  function drawMenu(ctx, w, h) {
    plate(ctx, 0, 0, w, h, 'rgba(18,28,36,.97)', GOLD, 36);
    write(ctx, text($('panel-title')), 48, 38, w - 96, 50, { weight: 700, lines: 1 });
    const top = 122, room = h - top - 74, focus = choices()[choice], items = [...body.querySelectorAll('h3,p,dt,dd,li,button,canvas')].filter(e => !e.parentElement.closest('button,p'));
    let y = 0, at = 0;
    const lay = dry => {
      y = 0;
      for (const e of items) {
        const Y = top + y - scroll, button = e.tagName === 'BUTTON', hide = dry || Y > h || Y < -900;
        if (e.tagName === 'CANVAS') {
          const wide = min(w - 96, 420 * e.width / e.height), high = wide * e.height / e.width;
          if (!hide) ctx.drawImage(e, (w - wide) / 2, Y, wide, high);
          y += high + 26;
        } else if (button) {
          const stamp = e.querySelector('canvas'), left = stamp ? 170 : 78, end = write(ctx, text(e), left, 0, w - left - 70, 33, { dry: true }), high = max(end + 34, stamp ? 118 : 0);
          if (e === focus) at = y;
          if (!hide) {
            plate(ctx, 44, Y, w - 88, high, e === focus ? '#f3c27c' : 'rgba(255,255,255,.07)', e === focus ? '#fff0cf' : 'rgba(255,225,166,.25)', 20);
            if (stamp) ctx.drawImage(stamp, 66, Y + 12, 88, 94);
            ctx.globalAlpha = e.disabled ? .4 : 1;
            write(ctx, text(e), left, Y + (high - end) / 2 + 4, w - left - 70, 33, { weight: 650, color: e === focus ? '#22180c' : INK });
            ctx.globalAlpha = 1;
          }
          y += high + 14;
        } else {
          const strong = /H3|DT/.test(e.tagName), size = strong ? 34 : 29;
          y = write(ctx, text(e), 48, hide ? -9999 : Y, w - 96, size, { weight: strong ? 700 : 500, color: strong ? GOLD : SOFT, dry: hide }) - (hide ? -9999 : Y) + y + (strong ? 4 : 18);
        }
      }
    };
    // how long it is decides how far it scrolls
    lay(true);
    const longest = max(0, y - room);
    if (menu.jump) { scroll = at - room * .45; menu.jump = false; }
    scroll = max(0, min(longest, scroll));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top - 6, w, room + 6);
    ctx.clip();
    lay(false);
    ctx.restore();
    write(ctx, 'Stick: choose · A: select · B: close' + (longest ? ' · Right stick: scroll' : ''), w / 2, h - 52, w - 60, 26, { align: 'center', color: SOFT });
  }

  function drawBoards(dt, { panelOpen, way: goal, jump, action, groom, running }) {
    // the boards stay where they are until one looks well away from them
    const off = wrap(look - yaw - boardYaw);
    if (abs(off) > .60 || abs(boards.drift ?? 0) > .02) { boards.drift = off; boardYaw += off * (1 - exp(-dt * 4)); }
    boards.rotation.y = boardYaw;
    boards.position.copy(camera.position);
    way.mesh.visible = hop.mesh.visible = !panelOpen;
    if (!panelOpen) placeMarks(goal, jump);
    boardAge += dt;
    if (boardAge < .09 && menuName === (panelOpen ? text($('panel-title')) : null)) return;
    boardAge = 0;
    const name = panelOpen ? text($('panel-title')) : null;
    if (name !== menuName) { menuName = name; choice = scroll = 0; menu.jump = false; }
    menu.show(panelOpen && [name, choice, scroll.toFixed(0), menu.jump, body.textContent.length, choices().length].join('|'), drawMenu);
    map.visible = !panelOpen && !running;
    if (panelOpen) { for (const b of [status, toast, buttons, cue]) b.show(null); return; }

    const hint = seen('route-hint'), title = text(hint?.querySelector('strong')), detail = text($('mission-detail')), count = seen('goal-progress-label') ? text($('goal-progress-label')) : '';
    const hearts = text($('tiger-hearts')), mischief = text($('tiger-mischief')), dig = seen('dig-progress') ? text($('dig-count')) : '';
    status.show([title, detail, count, hearts, mischief, dig].join('|'), (ctx, w, h) => {
      plate(ctx, 0, 0, w, h);
      let y = 24;
      if (title) {
        y = write(ctx, title, 34, y, w - 68, 42, { weight: 700, lines: 2 });
        y = write(ctx, [detail, dig || count].filter(Boolean).join(' · '), 34, y + 4, w - 68, 29, { color: GOLD, lines: 2 });
      }
      write(ctx, `Tiger ${hearts}`, 34, h - 56, w - 260, 30, { color: '#ffc4c4', lines: 1 });
      write(ctx, 'Mischief ' + mischief, w - 34, h - 56, 240, 28, { color: SOFT, align: 'right', lines: 1 });
    });
    const note = padless > 2.5 ? ['Controllers', 'Pick up the controllers', 'The game needs their sticks and buttons.'] : seen('toast') ? ['toast-type', 'toast-title', 'toast-copy'].map(id => text($(id))) : null;
    toast.show(note?.join('|'), (ctx, w, h) => {
      plate(ctx, 0, 0, w, h, DARK, GOLD);
      write(ctx, note[0].toUpperCase(), w / 2, 24, w - 80, 23, { align: 'center', color: GOLD, weight: 700 });
      const y = write(ctx, note[1], w / 2, 60, w - 80, 44, { align: 'center', weight: 700, lines: 2 });
      write(ctx, note[2], w / 2, y + 6, w - 90, 34, { align: 'center', color: SOFT, lines: 4 });
    });
    const run = seen('runner-cue');
    cue.show(run && text(run), (ctx, w, h) => {
      plate(ctx, 0, 0, w, h, 'rgba(20,33,42,.82)');
      write(ctx, text(run.querySelector('strong')), w / 2, 36, w - 60, 68, { align: 'center', weight: 750, lines: 1 });
      write(ctx, text(run.querySelector('span')), w / 2, 138, w - 60, 38, { align: 'center', color: GOLD, lines: 1 });
    });
    const offers = [action && ['B', action], jump && ['A', jump.text], groom && ['X', groom]].filter(Boolean);
    buttons.show(offers.map(o => o.join(':')).join('|'), (ctx, w) => {
      offers.slice(0, 3).forEach(([key, label], i) => {
        const y = i * 70;
        ctx.font = `650 32px ${FONT}`;
        const long = min(w, ctx.measureText(label).width + 110), x = (w - long) / 2;
        plate(ctx, x, y, long, 66, i ? DARK : '#f3c27c', '#ffe1a6', 32);
        ctx.beginPath();
        ctx.arc(x + 36, y + 33, 22, 0, PI * 2);
        ctx.fillStyle = i ? GOLD : '#22180c';
        ctx.fill();
        write(ctx, key, x + 36, y + 18, 40, 28, { align: 'center', weight: 800, color: i ? '#22180c' : INK });
        write(ctx, label, x + 72, y + 16, w, 32, { weight: 650, color: i ? INK : '#22180c', lines: 1 });
      });
    });
    mapAge += .1;
    if (mapAge > .3) { mapAge = 0; mapPicture.needsUpdate = true; }
  }
  function placeMarks(goal, jump) {
    for (const [board, spot, lift] of [[way, goal, 2.0], [hop, jump?.at, 1.55]]) {
      if (!spot) { board.show(null); continue; }
      const { mesh } = board, far = hypot(spot.x - eye.position.x, spot.z - eye.position.z), size = max(.9, far * .21);
      mesh.position.set(spot.x, spot.y + lift, spot.z);
      mesh.scale.setScalar(size);
      mesh.quaternion.setFromAxisAngle(front.set(0, 1, 0), atan2(eye.position.x - spot.x, eye.position.z - spot.z));
    }
    if (goal) way.show(goal.name + '|' + goal.meters, (ctx, w, h) => {
      write(ctx, goal.name, w / 2, 8, w - 10, 44, { align: 'center', weight: 750, lines: 1 });
      write(ctx, goal.meters + ' m', w / 2, 62, w, 36, { align: 'center', color: GOLD, lines: 1 });
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 38, 120); ctx.lineTo(w / 2 + 38, 120); ctx.lineTo(w / 2, h - 12);
      ctx.fill();
    });
    if (jump) hop.show(jump.text, (ctx, w) => {
      plate(ctx, 60, 0, w - 120, 84, DARK, '#ffe1a6', 40);
      write(ctx, 'A   ' + jump.text, w / 2, 20, w, 40, { align: 'center', weight: 700 });
      ctx.fillStyle = '#ffe1a6';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 20, 88); ctx.lineTo(w / 2 + 20, 88); ctx.lineTo(w / 2, 118);
      ctx.fill();
    });
  }

  return {
    get on() { return Boolean(session); },
    get yaw() { return yaw; },
    /** Where the player looks: that way is ahead for Lila too. */
    get look() { return look; },
    get rate() { return session?.frameRate || 72; },
    eye,
    async enter(start) {
      if (session) return;
      const next = await navigator.xr.requestSession('immersive-vr');
      try {
        renderer.xr.enabled = true;
        renderer.xr.setReferenceSpaceType('local');
        begin(next, start);
        await renderer.xr.setSession(next);
        // after the engine has tidied up its own side
        next.addEventListener('end', finish, { once: true });
        onStart();
      } catch (error) {
        await next.end().catch(() => {});
        finish();
        throw error;
      }
    },
    leave() { return session?.end(); },
    /** What the hands do. A turn of the right stick turns the view by a step. */
    read(dt, { menu: open, running }) {
      const pad = pads();
      padless = pad.any ? 0 : padless + dt;
      pad.flick = 0;
      const sticks = running ? [pad.left.x, pad.right.x] : [pad.right.x], push = sticks.reduce((a, b) => abs(b) > abs(a) ? b : a, 0);
      if (abs(push) < .35) turn = null;
      else if (abs(push) > .65 && turn === null) { turn = push; pad.flick = Math.sign(push); }
      if (pad.flick && !open && !running) { yaw -= pad.flick * TURN; look -= pad.flick * TURN; blink = 1; }
      if (open) {
        const step = pad.left.y || pad.left.x;
        if (abs(step) < .3) menu.held = 0;
        else if ((menu.held = (menu.held ?? 0) - dt) <= 0) { menu.held = menu.again ? .16 : .38; menu.again = true; choice = max(0, min(choices().length - 1, choice + Math.sign(step))); menu.jump = true; }
        if (abs(step) < .3) menu.again = false;
        scroll = max(0, scroll + pad.right.y * dt * 900);
        if (pad.pressed.has('A') || pad.pressed.has('act')) { const at = choices()[choice]; choice = 0; at?.click(); choice = min(choice, max(0, choices().length - 1)); }
      }
      return pad;
    },
    /** Faces along a chase; each bend is a step, not a swing. */
    face(to) {
      if (abs(wrap(to - yaw)) < .05) return;
      yaw = to;
      blink = 1;
    },
    /** Puts the player `distance` behind Lila. `at`: where she is; `level`: how high the eyes go. */
    place({ x, z, distance, level, aloft, grounded, dt, open }) {
      const far = was ? hypot(x - was.x, z - was.z) : 99;
      if (far > 2.5) { blink = 1; height = level; reach = distance; }
      reach += (distance - reach) * (1 - exp(-dt * (distance < reach ? 7 : 1.6)));
      // a hop does not lift the player with her
      if (grounded || aloft || abs(level - height) > 1.7) height += (level - height) * (1 - exp(-dt * 3.2));
      const speed = was && dt && far < 2.5 ? hypot(x - was.x, z - was.z, (height - was.height) * 1.5) / dt : 0;
      was = { x, z, height };
      const hurry = open ? 0 : max(0, min(1, (speed - 4.8) / 5));
      tunnel += (hurry - tunnel) * (1 - exp(-dt * 5));
      blink = max(0, blink - (dt || .014) / .22);
      veil.material.uniforms.tunnel.value = tunnel < .02 ? 0 : tunnel;
      veil.material.uniforms.blink.value = min(1, blink * 1.6);
      veil.visible = tunnel >= .02 || blink > 0;
      rig.position.set(x + sin(yaw) * reach, height, z + cos(yaw) * reach);
      rig.rotation.y = yaw;
      rig.updateMatrixWorld(true);
      renderer.xr.updateCamera(camera);
      // the rest of the game asks this one where the eyes are
      eye.position.setFromMatrixPosition(camera.matrixWorld);
      eye.quaternion.setFromRotationMatrix(camera.matrixWorld);
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      eye.aspect = eye.projectionMatrix.elements[5] / eye.projectionMatrix.elements[0];
      eye.updateMatrixWorld(true);
      eye.getWorldDirection(front);
      if (hypot(front.x, front.z) > .3) look = atan2(-front.x, -front.z);
      if (!placed) { placed = true; boardYaw = wrap(look - yaw); }
    },
    get tall() { return renderer.xr.getCamera().cameras[0]?.viewport.w || 1600; },
    draw: drawBoards
  };
}
