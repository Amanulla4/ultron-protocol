const GROQ_TIMEOUT_MS = 12_000;
const TAVILY_TIMEOUT_MS = 8_000;
const FISH_TIMEOUT_MS = 20_000;

// "Kabir 2": deep, dry Indian male voice, marked Licensed on fish.audio.
const DEFAULT_VOICE = "415d226c2e25440fbd46918a0db4e96c";

// Qwen understands and writes Hindi better, and thinking first keeps its lines sensible.
// Groq limits each model separately, so when it is busy or unavailable the second answers.
const MODELS = [
  { model: "qwen/qwen3.8-27b", reasoning_effort: "default", reasoning_format: "hidden", extraTokens: 1800 },
  { model: "openai/gpt-oss-120b", reasoning_effort: "medium", include_reasoning: false, extraTokens: 0 },
];

// `code` is what the browser receives; `reason` is a short upstream error code, safe to log.
export class UpstreamError extends Error {
  constructor(code, reason) {
    super(`${code}: ${reason}`);
    this.code = code;
    this.reason = reason;
  }
}

async function post(url, { headers, body, timeoutMs, read = (res) => res.json() }) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // An error page from a proxy may not be JSON.
    const data = await read(res).catch((err) => {
      if (err.name === "TimeoutError" || err.name === "AbortError") throw err;
      return null;
    });
    return { ok: res.ok && data !== null, status: res.status, data };
  } catch (err) {
    const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
    throw new UpstreamError(timedOut ? "timeout" : "upstream", timedOut ? "timeout" : "network");
  }
}

// Reasoning models spend part of max_completion_tokens on hidden reasoning, so high
// effort can use up the budget before any visible text is written. 1200 leaves room for the
// reply and its spoken version.
export async function callGroq(messages, options) {
  try {
    return await requestGroq(MODELS[0], messages, options);
  } catch (err) {
    // A timeout is not retried here, to stay within the browser's own time limit.
    const canSwitch = err.code === "busy" || (err.code === "upstream" && err.reason !== "tool_use_failed");
    if (!canSwitch) throw err;
    return requestGroq(MODELS[1], messages, options);
  }
}

async function requestGroq({ extraTokens, ...model }, messages, { tools, maxTokens = 1200 } = {}) {
  if (!process.env.GROQ_API_KEY) throw new UpstreamError("config", "missing_groq_key");

  const body = {
    ...model,
    max_completion_tokens: maxTokens + extraTokens,
    temperature: 0.7,
    messages,
  };
  if (tools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const { ok, status, data } = await post("https://api.groq.com/openai/v1/chat/completions", {
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body,
    timeoutMs: GROQ_TIMEOUT_MS,
  });
  if (!ok) {
    // Groq error bodies can quote the prompt, so only the short code is kept.
    const reason = data?.error?.code || `http_${status}`;
    throw new UpstreamError(status === 429 ? "busy" : "upstream", String(reason));
  }
  return data;
}

export async function tavilySearch(query) {
  if (!process.env.TAVILY_API_KEY) throw new UpstreamError("config", "missing_tavily_key");

  const { ok, status, data } = await post("https://api.tavily.com/search", {
    body: { api_key: process.env.TAVILY_API_KEY, query, max_results: 4 },
    timeoutMs: TAVILY_TIMEOUT_MS,
  });
  if (!ok) throw new UpstreamError("upstream", `http_${status}`);

  return (data.results || []).map((r) => `${r.title}: ${r.content}`).join("\n\n") || "No results found.";
}

// Returns the spoken text as an MP3 buffer.
export async function fishSpeech(text) {
  const body = {
    text,
    reference_id: process.env.FISH_VOICE_ID || DEFAULT_VOICE,
    format: "mp3",
    mp3_bitrate: 64,
    latency: "balanced",
  };

  const { ok, status, data } = await post("https://api.fish.audio/v1/tts", {
    headers: { Authorization: `Bearer ${process.env.FISH_API_KEY}`, model: "s3-pro-free" },
    body,
    timeoutMs: FISH_TIMEOUT_MS,
    read: async (res) => Buffer.from(await res.arrayBuffer()),
  });
  if (!ok) throw new UpstreamError(status === 429 ? "busy" : "upstream", `http_${status}`);
  if (!data.length) throw new UpstreamError("empty", "no_audio");
  return data;
}
