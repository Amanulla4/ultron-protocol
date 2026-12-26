import { afterEach, beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/speak.js";
import { createVoiceToken, isValidVoiceToken } from "../api/_lib/voiceToken.js";
import { createReplyStream } from "../api/_lib/replyStream.js";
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
  upstream = { status: 200, audio: ["pc", "m"] };
  console.log = console.error = (line) => logs.push(line);
  globalThis.fetch = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return { ok: upstream.status < 400, status: upstream.status, body: upstream.audio.map((s) => new TextEncoder().encode(s)) };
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
  res.json = (data) => ((res.body = data), res);
  res.write = (data) => (res.body = (res.body || "") + new TextDecoder().decode(data));
  res.end = () => (res.ended = true);
  res.setHeader = (key, value) => (res.headers[key] = value);
  await handler({ method, body, headers: {} }, res);
  return res;
}

it("returns audio for text signed by the chat API", async () => {
  const res = await send({ speech: SPEECH, token: createVoiceToken(SPEECH) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers["Content-Type"], "application/octet-stream");
  assert.deepEqual([res.body, res.ended], ["pcm", true]);
  assert.equal(calls[0].body.text, SPEECH);
  assert.equal(calls[0].headers.model, "s2.1-pro-free");
  assert.equal(logs.length, 1);
  assert.doesNotMatch(logs[0], /क्या/);
});

it("refuses unsigned, altered or expired text without calling Fish Audio", async () => {
  const token = createVoiceToken(SPEECH);
  const old = createVoiceToken(SPEECH, Date.now() - 3_600_000);
  const [expires, signature] = old.split(".");
  const extended = `${Number(expires) + 7_200_000}.${signature}`;
  for (const body of [undefined, {}, { speech: SPEECH }, { speech: "और", token }, { speech: SPEECH, token: old }, { speech: SPEECH, token: extended }, { speech: SPEECH, token: "x" }]) {
    assert.equal((await send(body)).statusCode, 403);
  }
  assert.equal((await send(undefined, "GET")).statusCode, 405);
  assert.equal(calls.length, 0);
});

it("reports failure when quota runs out or no audio comes back", async () => {
  const token = createVoiceToken(SPEECH);
  upstream = { status: 402, audio: ["{}"] };
  assert.equal((await send({ speech: SPEECH, token })).statusCode, 502);
  assert.match(logs[0], /http_402/);
  upstream = { status: 200, audio: [] };
  assert.equal((await send({ speech: SPEECH, token })).statusCode, 502);
});

it("issues no token without a key or for very long text", () => {
  assert.equal(createVoiceToken("क".repeat(801)), null);
  delete process.env.FISH_API_KEY;
  assert.equal(createVoiceToken(SPEECH), null);
  assert.equal(isValidVoiceToken(SPEECH, "1.x"), false);
});

it("splits speech into parts without losing anything, however it arrives", () => {
  const squash = (s) => s.replace(/\s+/g, "");
  for (const text of [SPEECH, "क्या?! ".repeat(100), "एक लंबी बात है। ".repeat(48), "बिना रुके ".repeat(75), "...", "3.5 kilo कम करो।"]) {
    for (const size of [1, 7, 1000]) {
      const said = [];
      const stream = createReplyStream((event) => event.say && said.push(event));
      for (let i = 0; i < text.length; i += size) stream.push(text.slice(i, i + size));
      stream.end(false);
      assert.ok(said.length >= 1 && said.length <= 7, `${said.length} parts`);
      assert.ok(said.every(({ say, token }) => isValidVoiceToken(say, token)));
      assert.equal(squash(said.map((e) => e.say).join("")), squash(text));
    }
  }
});
