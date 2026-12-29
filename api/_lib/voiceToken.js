import { createHmac, timingSafeEqual } from "node:crypto";

const VALID_MS = 30 * 60_000;
const BRIEFING_MS = 24 * 3_600_000; // can be heard again all day
const MAX_CHARS = 800;

function sign(speech, expires, mode) {
  return createHmac("sha256", process.env.FISH_API_KEY).update(`${expires}.${mode}\n${speech}`).digest("base64url");
}

// /api/speak uses up our voice quota, so it only accepts text that carries a token from
// /api/chat. Without this anyone could use the endpoint as a free voice service. The token
// also says which mode the text is from, because each mode has its own speaker.
export function createVoiceToken(speech, mode = "chat", now = Date.now()) {
  if (!process.env.FISH_API_KEY || !speech || speech.length > MAX_CHARS) return null;
  const expires = now + (mode === "briefing" ? BRIEFING_MS : VALID_MS);
  return `${expires}.${mode}.${sign(speech, expires, mode)}`;
}

// The mode the text is from, or null when the token is not ours or has expired.
export function readVoiceToken(speech, token, now = Date.now()) {
  if (!process.env.FISH_API_KEY || typeof speech !== "string" || typeof token !== "string") return null;
  const [expires, mode, signature] = token.split(".");
  if (!signature || !(Number(expires) > now)) return null;
  const expected = Buffer.from(sign(speech, expires, mode));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? mode : null;
}
