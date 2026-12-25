import { afterEach, beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/speak.js";
import { createVoiceToken, isValidVoiceToken } from "../api/_lib/voiceToken.js";
import { resetRateLimit } from "../api/_lib/rateLimit.js";

const SPEECH = "अरे, क्या हुआ?";
const real = { fetch: globalThis.fetch, log: console.log, error: console.error };
let logs;
let calls;
let upstream;

beforeEach(() => {
  process.env.FISH_API_KEY = "test-fish";
  resetRateLimit();
  logs = [];
  calls = [];
  upstream = { status: 200, audio: "mp3" };
  console.log = console.error = (line) => logs.push(line);
  globalThis.fetch = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return { ok: upstream.status < 400, status: upstream.status, arrayBuffer: async () => new TextEncoder().encode(upstream.audio).buffer };
  };
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.log = real.log;
  console.error = real.error;
  delete process.env.FISH_API_KEY;
});

async function send(body, method = "POST") {
  const res = { headers: {} };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = res.send = (data) => ((res.body = data), res);
  res.setHeader = (key, value) => (res.headers[key] = value);
  await handler({ method, body, headers: {} }, res);
  return res;
}

it("returns audio for text signed by the chat API", async () => {
  const res = await send({ speech: SPEECH, voice: createVoiceToken(SPEECH) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Content-Type"], "audio/mpeg");
  assert.equal(res.body.toString(), "mp3");
  assert.equal(calls[0].body.text, SPEECH);
  assert.equal(calls[0].headers.model, "s3-pro-free");
  assert.equal(logs.length, 1);
  assert.doesNotMatch(logs[0], /क्या/);
});

it("refuses unsigned, altered or expired text without calling Fish Audio", async () => {
  const voice = createVoiceToken(SPEECH);
  const old = createVoiceToken(SPEECH, Date.now() - 3_600_000);
  const [expires, signature] = old.split(".");
  const extended = `${Number(expires) + 7_200_000}.${signature}`;
  for (const body of [undefined, {}, { speech: SPEECH }, { speech: "और", voice }, { speech: SPEECH, voice: old }, { speech: SPEECH, voice: extended }, { speech: SPEECH, voice: "x" }]) {
    assert.equal((await send(body)).statusCode, 403);
  }
  assert.equal((await send(undefined, "GET")).statusCode, 405);
  assert.equal(calls.length, 0);
});

it("reports failure when quota runs out or no audio comes back", async () => {
  const voice = createVoiceToken(SPEECH);
  upstream = { status: 402, audio: "{}" };
  assert.equal((await send({ speech: SPEECH, voice })).statusCode, 502);
  assert.match(logs[0], /http_402/);
  upstream = { status: 200, audio: "" };
  assert.equal((await send({ speech: SPEECH, voice })).statusCode, 502);
});

it("issues no token without a key or for very long text", () => {
  assert.equal(createVoiceToken("क".repeat(801)), null);
  delete process.env.FISH_API_KEY;
  assert.equal(createVoiceToken(SPEECH), null);
  assert.equal(isValidVoiceToken(SPEECH, "1.x"), false);
});
