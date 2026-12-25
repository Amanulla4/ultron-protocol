const GROQ_TIMEOUT_MS = 12_000;
const GEMINI_TIMEOUT_MS = 8_000;
const TAVILY_TIMEOUT_MS = 8_000;
const FISH_TIMEOUT_MS = 20_000;

// "Kabir 2": deep, dry Indian male voice, marked Licensed on fish.audio.
const DEFAULT_VOICE = "415d226c2e25440fbd46918a0db4e96c";

const GROQ = { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", timeoutMs: GROQ_TIMEOUT_MS };
const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  key: "GEMINI_API_KEY",
  timeoutMs: GEMINI_TIMEOUT_MS,
};

// Tried in order. Gemini writes the best Hinglish, and is skipped when its key is not set.
// Flash-Lite comes first because it answers in about 2 seconds; on the free tier the bigger
// Flash models often took over 8. Free limits are counted per model, so a second model of
// each provider helps when the first is busy. `extraTokens` leaves room for hidden reasoning.
const MODELS = [
  { provider: GEMINI, extraTokens: 600, params: { model: "gemini-3.5-flash-lite", reasoning_effort: "minimal" } },
  { provider: GEMINI, extraTokens: 1800, params: { model: "gemini-3.6-flash", reasoning_effort: "minimal" } },
  {
    provider: GROQ,
    extraTokens: 1800,
    params: { model: "qwen/qwen3.8-27b", reasoning_effort: "default", reasoning_format: "hidden", temperature: 0.7 },
  },
  {
    provider: GROQ,
    extraTokens: 0,
    params: { model: "openai/gpt-oss-120b", reasoning_effort: "medium", include_reasoning: false, temperature: 0.7 },
  },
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

// `failed` maps each model given up on to a short reason. Pass the same Map for a whole
// request, so its later calls do not wait for those models again.
export async function callModel(messages, { failed = new Map(), ...options } = {}) {
  const models = MODELS.filter(
    ({ provider, params }, i) =>
      i === MODELS.length - 1 || (!failed.has(params.model) && (provider !== GEMINI || process.env.GEMINI_API_KEY)),
  );
  for (const [i, model] of models.entries()) {
    try {
      return await requestModel(model, messages, options);
    } catch (err) {
      // A Groq timeout is not retried, to stay within the browser's own time limit.
      const canSwitch =
        model.provider === GEMINI ||
        err.code === "busy" ||
        (err.code === "upstream" && err.reason !== "tool_use_failed");
      if (!canSwitch || i === models.length - 1) throw err;
      failed.set(model.params.model, err.reason);
    }
  }
}

// Gemini has a single system instruction, so all system messages are joined into the first.
const withOneSystem = (messages) => [
  { role: "system", content: messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n") },
  ...messages.filter((m) => m.role !== "system"),
];

// Gemini needs the `extra_content` it attached to its tool calls sent back to it. Other
// providers do not know that field.
const withoutExtras = (message) =>
  message.tool_calls
    ? { ...message, tool_calls: message.tool_calls.map(({ id, type, function: fn }) => ({ id, type, function: fn })) }
    : message;

async function requestModel({ provider, params, extraTokens }, messages, { tools, maxTokens = 1200 } = {}) {
  const key = process.env[provider.key];
  if (!key) throw new UpstreamError("config", "missing_groq_key");

  const body = {
    ...params,
    max_completion_tokens: maxTokens + extraTokens,
    messages: provider === GEMINI ? withOneSystem(messages) : messages.map(withoutExtras),
  };
  if (tools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const { ok, status, data } = await post(provider.url, {
    headers: { Authorization: `Bearer ${key}` },
    body,
    timeoutMs: provider.timeoutMs,
  });
  if (!ok) {
    // Error bodies can quote the prompt, so only the short code is kept.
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
