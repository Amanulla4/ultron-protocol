import dotenv from "dotenv";
import { UpstreamError, fishSpeech } from "./_lib/upstream.js";
import { readVoiceToken } from "./_lib/voiceToken.js";
import { checkRateLimit, clientIp } from "./_lib/rateLimit.js";

// One reply takes up to about 5 requests, so this allows more than the chat endpoint.
const LIMITS = [
  { ms: 60_000, max: 60 },
  { ms: 3_600_000, max: 480 },
];

dotenv.config({ path: ".env.local", quiet: true });

export default async function handler(req, res) {
  const startedAt = Date.now();

  // One log line per request. Never add the spoken text or IP address to it.
  function log(status, extra) {
    const line = { event: "speak", status, latency_ms: Date.now() - startedAt, ...extra };
    (status >= 500 ? console.error : console.log)(JSON.stringify(line));
  }
  function fail(status, code, reason) {
    log(status, { error: code, reason });
    return res.status(status).json({ error: "Voice is not available", code });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(405, "method");
  }

  const retryAfter = checkRateLimit(`speak:${clientIp(req)}`, LIMITS);
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return fail(429, "rate_limited");
  }

  let speech;
  let token;
  try {
    ({ speech, token } = req.body || {}); // reading req.body throws on malformed JSON
  } catch {
    return fail(400, "bad_request");
  }
  const mode = readVoiceToken(speech, token);
  if (!mode) return fail(403, "bad_token");

  let bytes = 0;
  let firstByte = null;
  try {
    for await (const audio of fishSpeech(speech, mode)) {
      if (!audio.length) continue;
      if (firstByte === null) {
        firstByte = Date.now() - startedAt;
        res.status(200);
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Cache-Control", "no-store, no-transform");
      }
      bytes += audio.length;
      res.write(audio);
    }
    if (firstByte === null) throw new UpstreamError("empty", "no_audio");
    log(200, { mode, characters: speech.length, first_byte_ms: firstByte, bytes });
    return res.end();
  } catch (err) {
    const known = err instanceof UpstreamError;
    const reason = known ? err.reason : err.name;
    if (firstByte === null) return fail(502, known ? err.code : "internal", reason);
    // Some of it was already sent, so the connection is broken off to show it is incomplete.
    log(502, { error: "cut_off", reason });
    return res.destroy();
  }
}
