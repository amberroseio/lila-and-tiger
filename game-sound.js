const soundSetting = 'lila-and-tiger-sound';
let enabled = true;
try {
  enabled = localStorage.getItem(soundSetting) !== 'off';
} catch { /* Sound can still be toggled for this visit. */ }

let context, output;
const clips = new Map();

export function soundEnabled() { return enabled; }

export function toggleSound() {
  enabled = !enabled;
  try { localStorage.setItem(soundSetting, enabled ? 'on' : 'off'); } catch { /* Optional storage. */ }
  if (output) output.gain.value = enabled ? 1 : 0;
  if (enabled) prepareSounds();
}

export function prepareSounds() {
  if (!enabled) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.connect(context.destination);
      for (const name of ['tiger-purr', 'tiger-mew']) {
        const clip = fetch(new URL('./sounds/' + name + '.wav', import.meta.url))
          .then(response => response.ok ? response.arrayBuffer() : null)
          .then(bytes => bytes ? context.decodeAudioData(bytes) : null)
          .catch(() => null);
        clips.set(name, clip);
      }
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  } catch { /* The game still works on browsers without audio. */ }
}

export function playSound(name, { gain = 1, pan = 0 } = {}) {
  if (!enabled || !context || !clips.has(name)) return;
  const requested = performance.now();
  const ready = context.state === 'running' ? Promise.resolve() : context.resume();
  void Promise.all([clips.get(name), ready]).then(([buffer]) => {
    if (!enabled || context.state !== 'running' || !buffer || performance.now() - requested > 800) return;
    const source = context.createBufferSource();
    const level = context.createGain();
    source.buffer = buffer;
    level.gain.value = gain;
    source.connect(level);
    if (context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = pan;
      level.connect(stereo).connect(output);
    } else {
      level.connect(output);
    }
    source.start();
  }).catch(() => {});
}
