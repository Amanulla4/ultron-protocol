const GROQ_TIMEOUT_MS = 12_000;
const TAVILY_TIMEOUT_MS = 8_000;

// `code` is what the browser receives; `reason` is a short upstream error code, safe to log.
export class UpstreamError extends Error {
  constructor(code, reason) {
    super(`${code}: ${reason}`);
    this.code = code;
    this.reason = reason;
  }
}

async function postJson(url, { headers, body, timeoutMs }) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    // An error page from a proxy may not be JSON.
    const data = await res.json().catch((err) => {
      if (err.name === "TimeoutError" || err.name === "AbortError") throw err;
      return null;
    });
    return { ok: res.ok && data !== null, status: res.status, data };
  } catch (err) {
    const timedOut = err.name === "TimeoutError" || err.name === "AbortError";
    throw new UpstreamError(timedOut ? "timeout" : "upstream", timedOut ? "timeout" : "network");
  }
}

// openai/gpt-oss-120b spends part of max_completion_tokens on hidden reasoning, so high
// effort can use up the budget before any visible text is written. 900 leaves room for the
// reply and its spoken version.
export async function callGroq(messages, { tools, maxTokens = 900 } = {}) {
  if (!process.env.GROQ_API_KEY) throw new UpstreamError("config", "missing_groq_key");

  const body = {
    model: "openai/gpt-oss-120b",
    max_completion_tokens: maxTokens,
    reasoning_effort: "low",
    include_reasoning: false,
    temperature: 0.8,
    messages,
  };
  if (tools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const { ok, status, data } = await postJson("https://api.groq.com/openai/v1/chat/completions", {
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

  const { ok, status, data } = await postJson("https://api.tavily.com/search", {
    body: { api_key: process.env.TAVILY_API_KEY, query, max_results: 4 },
    timeoutMs: TAVILY_TIMEOUT_MS,
  });
  if (!ok) throw new UpstreamError("upstream", `http_${status}`);

  return (data.results || []).map((r) => `${r.title}: ${r.content}`).join("\n\n") || "No results found.";
}
