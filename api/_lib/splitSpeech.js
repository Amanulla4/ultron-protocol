const FIRST_PART = 30; // short, so the voice starts as soon as possible
const MIN_PART = 90;
const MAX_PARTS = 4; // Fish Audio allows 5 requests at a time

// Splits a reply at sentence ends. The parts are voiced in parallel, so the first one can
// start playing long before the whole reply would be ready.
export function splitSpeech(speech) {
  const target = Math.max(MIN_PART, Math.ceil(speech.length / MAX_PARTS));
  const parts = [];
  let part = "";
  for (const sentence of speech.match(/[^.!?।。！？]+[.!?।。！？]*["”'’)]*\s*|[.!?।。！？]+\s*/g) || []) {
    part += sentence;
    if (part.length >= (parts.length ? target : FIRST_PART)) {
      parts.push(part.trim());
      part = "";
    }
  }
  if (part.trim()) {
    // A very short ending sounds better attached to the part before it.
    if (parts.length && (part.length < 25 || parts.length >= MAX_PARTS)) parts[parts.length - 1] += ` ${part.trim()}`;
    else parts.push(part.trim());
  }
  return parts;
}
