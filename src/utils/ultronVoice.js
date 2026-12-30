// How his voice is played in each mode. It is left almost as it comes, because metal, echo and
// a strong shift of pitch made it sound like a machine. Who speaks, and in what tone, is
// chosen in api/_lib/upstream.js. `speed` below 1 is slower and deeper. `pitch` and `rate` are
// for the browser's own voice.
const MODES = {
  chat: { speed: 0.97, pitch: 0.7, rate: 0.95 },
  roast: { speed: 1, pitch: 0.9, rate: 1.1 },
  battle: { speed: 1, pitch: 0.8, rate: 1.05 },
  briefing: { speed: 1, pitch: 0.8, rate: 1 },
  predict: { speed: 0.96, pitch: 0.4, rate: 0.8 },
  origin: { speed: 0.98, pitch: 0.55, rate: 0.88 },
};

export const voiceOf = (mode) => MODES[mode] || MODES.chat;

// A little warmth and volume, as if he sat close to the phone. Returns the node to play the
// voice into, and a function that takes it all down.
export function createUltronVoice(ctx, output = ctx.destination) {
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 160;
  bass.gain.value = 2;
  const volume = ctx.createGain();
  volume.gain.value = 1.3;
  const peaks = ctx.createDynamicsCompressor(); // touches only the loudest moments
  peaks.threshold.value = -5;
  peaks.ratio.value = 8;
  bass.connect(volume).connect(peaks).connect(output);

  return { input: bass, close: () => peaks.disconnect() };
}
