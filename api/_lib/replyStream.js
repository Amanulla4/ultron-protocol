import { withoutMarks } from "../../src/utils/markdown.js";
import { parseReply } from "./prompts.js";
import { createVoiceToken } from "./voiceToken.js";

// Each part is voiced by its own request. The first is short so the voice starts early, and
// later ones are long, because every new part starts its melody afresh and Fish Audio allows
// 5 requests at a time.
const PART_SIZES = [30, 180, 280];
const MAX_PART = 400;
const SENTENCE_END = /[.!?।]+["”'’)]*(?=\s)|[。！？]+["”'’)]*/g;

// Takes the next part off the front of `pending`, or returns null if none is complete yet.
// `last` means nothing more will be added to it.
function takePart(pending, size, last) {
  for (const match of pending.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length;
    if (end >= size) return end;
  }
  if (last) return pending.trim() ? pending.length : null;
  if (pending.length <= MAX_PART) return null;
  return pending.lastIndexOf(" ", MAX_PART) + 1 || MAX_PART;
}

// Turns the model's raw output into events while it is still being written:
//   { say, token }  the next part of the spoken version, ready for /api/speak
//   { text }        everything to show so far, with Markdown in the written part
// `once` is passed on to parseReply. `mode` decides who speaks the parts.
export function createReplyStream(send, { once = false, mode } = {}) {
  let raw = "";
  let spoken = 0;
  let parts = 0;
  let shown = "";
  let sent = false;

  function emit(event) {
    sent = true;
    send(event);
  }

  function update(last) {
    const reply = parseReply(raw, !last, once);
    const { source, talkDone } = reply;
    for (;;) {
      const pending = source.slice(spoken);
      const length = takePart(pending, PART_SIZES[Math.min(parts, PART_SIZES.length - 1)], last || talkDone);
      if (!length) break;
      const say = withoutMarks(pending.slice(0, length));
      spoken += length;
      if (!say) continue;
      parts++;
      emit({ say, token: createVoiceToken(say, mode) });
    }
    if (reply.text !== shown) {
      shown = reply.text;
      if (!last) emit({ text: shown });
    }
    return reply;
  }

  return {
    push(piece) {
      raw += piece;
      update(false);
    },
    // Returns the finished reply. A reply that was cut off before the Roman part counts as
    // empty, so it can be retried, but only while the browser has received nothing.
    // Now and then the model also just stops in the middle of its first Hindi sentence, which
    // counts too when there is still a try left (`canRetry`).
    end(cutOff, canRetry = false) {
      if (!sent && !parseReply(raw).split && (cutOff || (canRetry && /[\u0900-\u097F,]$/.test(raw.trim())))) return { text: "", speech: null, memory: null };
      const { text, speech, memory } = update(true);
      return { text, speech, memory };
    },
  };
}
