// Longer than the server's own worst case (3 Groq calls + 1 search = 44s).
const TIMEOUT_MS = 50_000;

const ERROR_TEXT = {
  rate_limited: "Itni jaldi kya hai, insaan? Bahut saare requests. Thodi der ruk kar try karo.",
  bad_request: "Ye input process nahi ho sakta. Thoda chhota ya alag likh kar try karo.",
  busy: "Ultron abhi overloaded hai. Ek minute baad try karo.",
  timeout: "Response mein bahut time lag gaya. Dobara try karo.",
  offline: "Connection toot gaya. Apna internet check karo aur dobara try karo.",
  empty: "Ultron ne chup rehna choose kiya. Dobara try karo.",
};
const DEFAULT_ERROR = "Signal lost. Server mein gadbad hai, thodi der baad try karo.";

function fail(code, retryAfter) {
  let message = ERROR_TEXT[code] || DEFAULT_ERROR;
  if (code === "rate_limited" && retryAfter > 0) {
    const wait = retryAfter < 60 ? `${retryAfter} second` : `${Math.ceil(retryAfter / 60)} minute`;
    message = `Itni jaldi kya hai, insaan? ${wait} ruk kar try karo.`;
  }
  return new Error(message);
}

// Resolves with { text, speech, voice }: what to show, the same words written for a
// Hindi voice, and a token that lets /api/speak read them out. The last two can be null. Rejects with an Error whose message is ready to show the user.
export async function askUltron(payload) {
  let res;
  let data;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await res.json();
  } catch (err) {
    if (err.name === "TimeoutError") throw fail("timeout");
    if (res) throw fail(res.status === 429 ? "rate_limited" : "server"); // answered, but not with JSON
    throw fail("offline");
  }
  // The Vercel Firewall sends its own 429 body, without our error code.
  if (!res.ok) throw fail(res.status === 429 ? "rate_limited" : data?.code, data?.retryAfter);
  if (!data?.text) throw fail("empty");
  return { text: data.text, speech: data.speech || null, voice: data.voice || null };
}
