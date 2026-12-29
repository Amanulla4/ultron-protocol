import { getSettings } from "./settings.js";

// Longer than the server normally needs, even for a long written answer after a search.
const TIMEOUT_MS = 70_000;

const ERROR_TEXT = {
  rate_limited: "Itni jaldi kya hai, insaan? Bahut saare requests. Thodi der ruk kar try karo.",
  bad_request: "Ye input process nahi ho sakta. Thoda chhota ya alag likh kar try karo.",
  busy: "Ultron abhi overloaded hai. Ek minute baad try karo.",
  timeout: "Response mein bahut time lag gaya. Dobara try karo.",
  offline: "Connection toot gaya. Apna internet check karo aur dobara try karo.",
  file: "Ye PDF khul nahi rahi. Shayad us par password hai ya file kharab hai. Doosri file bhejo.",
  empty: "Ultron ne chup rehna choose kiya. Dobara try karo.",
};
const DEFAULT_ERROR = "Signal lost. Server mein gadbad hai, thodi der baad try karo.";

function fail(code, retryAfter) {
  let message = ERROR_TEXT[code] || DEFAULT_ERROR;
  if (code === "rate_limited" && retryAfter > 0) {
    const wait = retryAfter < 60 ? `${retryAfter} second` : `${Math.ceil(retryAfter / 60)} minute`;
    message = `Itni jaldi kya hai, insaan? ${wait} ruk kar try karo.`;
  }
  return Object.assign(new Error(message), { ready: true, code });
}

// The answer comes as one JSON object per line, see api/chat.js.
async function* readLines(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) if (line) yield JSON.parse(line);
    if (done) return;
  }
}

// While the answer is being written, `onText` gets everything to show so far and `onSpeech`
// gets each part to speak as { say, token }, and `onSearch` is called when he looks something
// up on the web. `signal` stops it. Resolves with { text, speech, memory, sources, parts }:
// what to show, the same words written for a Hindi voice (can be null), what to remember
// about the user (can be null), the web pages he used as { title, url } (if any), and all parts to speak.
// Rejects with an Error whose message is ready to show the user.
export async function askUltron(payload, { onText, onSpeech, onSearch, signal } = {}) {
  let res;
  const parts = [];
  // Not AbortSignal.any, which older iPhones do not have.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("", "TimeoutError")), TIMEOUT_MS);
  signal?.addEventListener("abort", () => controller.abort(), { once: true });
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, language: getSettings().language }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      // The Vercel Firewall sends its own 429 body, without our error code.
      throw fail(res.status === 429 ? "rate_limited" : data?.code || "server", data?.retryAfter);
    }
    for await (const event of readLines(res.body)) {
      if (event.code) throw fail(event.code);
      if (event.say) {
        parts.push(event);
        onSpeech?.(event);
      } else if (event.done) {
        if (!event.text) throw fail("empty");
        return { text: event.text, speech: event.speech || null, memory: event.memory || null, sources: event.sources, parts };
      } else if (event.status === "search") {
        onSearch?.();
      } else if (event.text) {
        onText?.(event.text);
      }
    }
  } catch (err) {
    if (err.ready) throw err;
    if (err.name === "TimeoutError") throw fail("timeout");
    if (err instanceof SyntaxError) throw fail("server"); // answered, but not by our API
    throw fail("offline");
  } finally {
    clearTimeout(timer);
  }
  throw fail("server"); // the answer stopped before its last line
}
