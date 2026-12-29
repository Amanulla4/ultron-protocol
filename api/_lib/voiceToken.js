import { createHmac, timingSafeEqual } from "node:crypto";

const VALID_MS = 30 * 60_000;
export const DAY_MS = 24 * 3_600_000; // for a briefing, which can be heard again all day
const MAX_CHARS = 800;

function sign(speech, expires) {
  return createHmac("sha256", process.env.FISH_API_KEY).update(`${expires}\n${speech}`).digest("base64url");
}

// /api/speak uses up our voice quota, so it only accepts text that carries a token from
// /api/chat. Without this anyone could use the endpoint as a free voice service.
export function createVoiceToken(speech, now = Date.now(), validMs = VALID_MS) {
  if (!process.env.FISH_API_KEY || !speech || speech.length > MAX_CHARS) return null;
  const expires = now + validMs;
  return `${expires}.${sign(speech, expires)}`;
}

export function isValidVoiceToken(speech, token, now = Date.now()) {
  if (!process.env.FISH_API_KEY || typeof speech !== "string" || typeof token !== "string") return false;
  const [expires, signature] = token.split(".");
  if (!signature || !(Number(expires) > now)) return false;
  const expected = Buffer.from(sign(speech, expires));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
