import { it } from "node:test";
import assert from "node:assert/strict";
import { createResampler, createSampleReader } from "../src/utils/pcm.js";

it("reads samples whose bytes are split between chunks", () => {
  const read = createSampleReader();
  const bytes = new Uint8Array(new Int16Array([1000, -2000, 3000]).buffer);
  const samples = [bytes.slice(0, 1), bytes.slice(1, 4), bytes.slice(4)].flatMap((b) => [...read(b)]);
  assert.deepEqual(samples.map((s) => Math.round(s * 32768)), [1000, -2000, 3000]);
});

it("resamples the same way whether sound comes whole or in pieces", () => {
  const wave = Float32Array.from({ length: 3200 }, (_, i) => Math.sin((2 * Math.PI * 200 * i) / 32000));
  const step = 29760 / 48000;
  const whole = [...createResampler(step)(wave)];
  const resample = createResampler(step);
  const pieces = [];
  for (let i = 0; i < wave.length; i += 77) pieces.push(...resample(wave.slice(i, i + 77)));
  assert.ok(Math.abs(whole.length - 3200 / step) < 8);
  assert.equal(pieces.length, whole.length);
  whole.forEach((v, i) => {
    assert.ok(Math.abs(v - pieces[i]) < 1e-6);
    // The first curve starts from silence, so it is a little off.
    if (i > 1) assert.ok(Math.abs(v - Math.sin((2 * Math.PI * 200 * i * step) / 32000)) < 1e-3);
  });
});
