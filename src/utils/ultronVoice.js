// Turns an ordinary voice into a machine one: lower and slower, with a metallic ring and
// some weight. `ctx` can be a live or an offline AudioContext. Returns the source to start.
export function createUltronVoice(ctx, buffer) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = 0.93; // a little over one semitone deeper

  const mix = ctx.createDynamicsCompressor(); // keeps the added layers from clipping
  const layer = (level, ...nodes) => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    [source, ...nodes, gain, mix].reduce((from, to) => (from.connect(to), to));
  };

  layer(0.9);

  // Very short echoes feeding back on themselves sound like a metal shell.
  for (const [time, level] of [[0.009, 0.2], [0.017, 0.12]]) {
    const delay = ctx.createDelay(0.1);
    delay.delayTime.value = time;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    delay.connect(feedback).connect(delay);
    layer(level, delay);
  }

  // Slow ring modulation adds the electronic edge. Kept low so words stay clear.
  const ring = ctx.createGain();
  ring.gain.value = 0;
  const oscillator = ctx.createOscillator();
  oscillator.frequency.value = 55;
  oscillator.connect(ring.gain);
  oscillator.start();
  layer(0.12, ring);

  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 180;
  bass.gain.value = 5;
  const volume = ctx.createGain();
  volume.gain.value = 1.4;
  mix.connect(bass).connect(volume).connect(ctx.destination);

  source.addEventListener("ended", () => {
    oscillator.stop();
    // Let the metallic tail ring out before the nodes are dropped.
    setTimeout(() => volume.disconnect(), 300);
  });
  return source;
}
