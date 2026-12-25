import dotenv from "dotenv";
import { UpstreamError, fishSpeech } from "./_lib/upstream.js";
import { isValidVoiceToken } from "./_lib/voiceToken.js";
import { splitSpeech } from "./_lib/splitSpeech.js";
import { checkRateLimit, clientIp } from "./_lib/rateLimit.js";

// One reply takes up to 4 requests, so this allows more than the chat endpoint.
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
  let part;
  try {
    ({ speech, token, part } = req.body || {}); // reading req.body throws on malformed JSON
  } catch {
    return fail(400, "bad_request");
  }
  if (!isValidVoiceToken(speech, token)) return fail(403, "bad_token");
  const words = Number.isInteger(part) ? splitSpeech(speech)[part] : undefined;
  if (!words) return fail(400, "bad_request");

  try {
    const audio = await fishSpeech(words);
    log(200, { characters: words.length });
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (err) {
    const known = err instanceof UpstreamError;
    return fail(502, known ? err.code : "internal", known ? err.reason : err.name);
  }
}
