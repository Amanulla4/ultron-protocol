import dotenv from "dotenv";
import { UpstreamError, fishSpeech } from "./_lib/upstream.js";
import { isValidVoiceToken } from "./_lib/voiceToken.js";
import { checkRateLimit, clientIp } from "./_lib/rateLimit.js";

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

  const retryAfter = checkRateLimit(clientIp(req));
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return fail(429, "rate_limited");
  }

  let speech;
  let voice;
  try {
    ({ speech, voice } = req.body || {}); // reading req.body throws on malformed JSON
  } catch {
    return fail(400, "bad_request");
  }
  if (!isValidVoiceToken(speech, voice)) return fail(403, "bad_token");

  try {
    const audio = await fishSpeech(speech);
    log(200, { characters: speech.length });
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audio);
  } catch (err) {
    const known = err instanceof UpstreamError;
    return fail(502, known ? err.code : "internal", known ? err.reason : err.name);
  }
}
