// Same rate as VOICE_SAMPLE_RATE in api/_lib/upstream.js
export const VOICE_SAMPLE_RATE = 32_000;

// Joins network chunks into 16-bit samples. A chunk can end in the middle of a sample.
export function createSampleReader() {
  let odd = null;
  return (bytes) => {
    if (odd !== null) {
      const joined = new Uint8Array(bytes.length + 1);
      joined[0] = odd;
      joined.set(bytes, 1);
      bytes = joined;
    }
    odd = bytes.length % 2 ? bytes[bytes.length - 1] : null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length - (bytes.length % 2));
    return Float32Array.from({ length: view.byteLength / 2 }, (_, i) => view.getInt16(i * 2, true) / 32768);
  };
}

// Changes the sample rate of a sound that arrives in pieces. The browser would do it for
// each piece alone, which leaves a small click at every join. `step` is how far to move in
// the input for each output sample.
export function createResampler(step) {
  let held = new Float32Array(1); // starts with one silent sample, the left neighbour of the first
  let position = 1;
  return (samples) => {
    const input = new Float32Array(held.length + samples.length);
    input.set(held);
    input.set(samples, held.length);

    const output = [];
    // Each output sample is a curve through the two samples on either side of it.
    for (; Math.floor(position) + 2 < input.length; position += step) {
      const i = Math.floor(position);
      const t = position - i;
      const [a, b, c, d] = [input[i - 1], input[i], input[i + 1], input[i + 2]];
      output.push(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
    }
    const keepFrom = Math.min(Math.floor(position) - 1, input.length);
    held = input.slice(keepFrom);
    position -= keepFrom;
    return Float32Array.from(output);
  };
}
