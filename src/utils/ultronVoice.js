// The room and the machine around his voice in each mode. The speakers themselves are chosen in
// api/_lib/upstream.js. `speed` below 1 is slower and deeper. `bass` and `treble` are in dB.
// `metal` is how much of the machine is heard. `echo` is the room: seconds between two echoes,
// how much of each one comes back, and how loud they are. `pitch` and `rate` are for the
// browser's own voice, which has no effects.
const MODES = {
  // Relaxed, close to the phone, a little over one semitone deeper than the service makes it.
  chat: { speed: 0.93, bass: 5, treble: 0, metal: 1, pitch: 0.7, rate: 0.95 },
  // Quick and dry, right in your ear.
  roast: { speed: 0.95, bass: 4, treble: 2, metal: 0.6, pitch: 0.9, rate: 1.1 },
  // An announcer in a hall, with more of the machine.
  battle: { speed: 0.93, bass: 5, treble: 2, metal: 2, echo: [0.17, 0.3, 0.17], pitch: 0.8, rate: 1.05 },
  // A newsreader: clear, awake, no room around him.
  briefing: { speed: 0.94, bass: 4, treble: 1, metal: 0.6, pitch: 0.8, rate: 1 },
  // An oracle: slowest, deepest, in a large empty room.
  predict: { speed: 0.88, bass: 6, treble: -2, metal: 1.5, echo: [0.31, 0.4, 0.15], pitch: 0.4, rate: 0.8 },
  // Someone telling an old story by the fire.
  origin: { speed: 0.93, bass: 5, treble: -4, metal: 0.3, echo: [0.06, 0.3, 0.2], pitch: 0.55, rate: 0.88 },
};

export const voiceOf = (mode) => MODES[mode] || MODES.chat;

// Ultron in human form: a deep voice with only a trace of the machine in it.
// `sound` is one of the modes above. Returns the node to play the voice into, and a function that takes it all down.
export function createUltronVoice(ctx, sound, output = ctx.destination) {
  const source = ctx.createGain();

  const mix = ctx.createDynamicsCompressor(); // keeps the added layers from clipping
  const layer = (level, ...nodes) => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    [source, ...nodes, gain, mix].reduce((from, to) => (from.connect(to), to));
  };

  layer(0.9);

  // Very short echoes feeding back on themselves hint at a metal shell.
  for (const [time, level] of [[0.009, 0.07], [0.017, 0.04]]) {
    const delay = ctx.createDelay(0.1);
    delay.delayTime.value = time;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.2;
    delay.connect(feedback).connect(delay);
    layer(level * sound.metal, delay);
  }

  // Slow ring modulation adds the electronic edge. Kept low so words stay clear.
  const ring = ctx.createGain();
  ring.gain.value = 0;
  const oscillator = ctx.createOscillator();
  oscillator.frequency.value = 55;
  oscillator.connect(ring.gain);
  oscillator.start();
  layer(0.03 * sound.metal, ring);

  if (sound.echo) {
    const [time, back, level] = sound.echo;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = time;
    const feedback = ctx.createGain();
    feedback.gain.value = back;
    const dull = ctx.createBiquadFilter(); // walls swallow the high tones
    dull.type = "lowpass";
    dull.frequency.value = 2200;
    delay.connect(dull).connect(feedback).connect(delay);
    layer(level, delay, dull);
  }

  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 180;
  bass.gain.value = sound.bass;
  const treble = ctx.createBiquadFilter();
  treble.type = "highshelf";
  treble.frequency.value = 3000;
  treble.gain.value = sound.treble;
  const volume = ctx.createGain();
  volume.gain.value = 1.4;
  mix.connect(bass).connect(treble).connect(volume).connect(output);

  return {
    input: source,
    tailMs: sound.echo ? 1500 : 300, // how long it rings on after the last word
    close() {
      oscillator.stop();
      volume.disconnect();
    },
  };
}
