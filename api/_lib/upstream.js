const GROQ_TIMEOUT_MS = 12_000;
const GEMINI_TIMEOUT_MS = 8_000;
const PDF_TIMEOUT_MS = 25_000; // it reads the whole file before the first word
const STREAM_TIMEOUT_MS = 25_000; // for the rest of a reply once its first words are here
const TAVILY_TIMEOUT_MS = 8_000;
const WEATHER_TIMEOUT_MS = 4_000;
const FISH_TIMEOUT_MS = 20_000;

// The newer `s3-pro-free` made people wait 8 to 13 seconds for the first sound; this one
// starts within a second. Check the spelling when changing it: Fish Audio serves unknown
// names with its paid model.
const VOICE_MODEL = "s2.1-pro-free";

// Raw 16-bit mono samples, which the browser can play while the rest is still coming.
// The same rate is set in src/utils/pcm.js.
const VOICE_SAMPLE_RATE = 32_000;

// Who speaks in which mode, and in what tone. Fish Audio reads the words in brackets as a
// direction and does not say them. All speakers were made from a description
// (`"source": "voice_design"` in https://api.fish.audio/model/<id>), so none is a copy of a real
// person. Keep it that way, and avoid the ones made for assistants or customer support: they
// sound like a phone menu.
const VOICES = {
  chat: { id: "415d226c2e25440fbd46918a0db4e96c", tone: "[relaxed, talking to an old friend]" }, // "Kabir 2"
  roast: { id: "f62f9a93674e4f1bb29ff246bb69270e", tone: "[teasing a friend, amused]" }, // "Laksh dev."
  battle: { id: "8e9b6158696349248c7c3d6e051bcc8d", tone: "[excited, enjoying it]" }, // "Ajit"
  briefing: { id: "493039e922604f8c9c76721040d68cec", tone: "[casual, telling a friend the news]" }, // "fact"
  predict: { id: "dff65acc18f64339996dfc30144bf176", tone: "[low voice, slow and knowing]" }, // "Kry"
  origin: { id: "a6644803d47e498bbfea0c11e62074d5", tone: "[telling a story to a friend, warm]" }, // "Anish test"
};

const GROQ = { url: "https://api.groq.com/openai/v1/chat/completions", key: "GROQ_API_KEY", timeoutMs: GROQ_TIMEOUT_MS };
const GEMINI = {
  url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  key: "GEMINI_API_KEY",
  timeoutMs: GEMINI_TIMEOUT_MS,
};

// Tried in order. Gemini writes the best Hinglish, and is skipped when its key is not set.
// Flash-Lite comes first because it answers in about 2 seconds; on the free tier the bigger
// Flash models often took over 8. Free limits are counted per model, so a second model of
// each provider helps when the first is busy. `extraTokens` leaves room for hidden reasoning and,
// on Gemini, for long written answers (Groq counts it against its small limits). `textOnly`
// marks a model that cannot see photos. Only Gemini can read a PDF.
const MODELS = [
  { provider: GEMINI, extraTokens: 2800, params: { model: "gemini-3.5-flash-lite", reasoning_effort: "minimal" } },
  { provider: GEMINI, extraTokens: 4000, params: { model: "gemini-3.6-flash", reasoning_effort: "minimal" } },
  {
    provider: GROQ,
    extraTokens: 1800,
    params: { model: "qwen/qwen3.8-27b", reasoning_effort: "default", reasoning_format: "hidden", temperature: 0.7 },
  },
  {
    provider: GROQ,
    extraTokens: 0,
    textOnly: true,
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

const isTimeout = (err) => err.name === "TimeoutError" || err.name === "AbortError";
const networkError = (err) =>
  isTimeout(err) ? new UpstreamError("timeout", "timeout") : new UpstreamError("upstream", "network");

function request(url, { headers, body, signal }) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });
}

// An error page from a proxy may not be JSON.
const readJson = (res) =>
  res.json().catch((err) => {
    if (isTimeout(err)) throw err;
    return null;
  });

// Yields the JSON of each server-sent event.
async function* readEvents(stream) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of stream) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (data && data !== "[DONE]") yield JSON.parse(data);
    }
  }
}

// Tool calls can arrive in pieces. Gemini may also give several calls the same index, so a
// new id always starts a new call.
function addToolCalls(calls, deltas) {
  for (const { index = 0, id, type, function: fn = {}, ...extras } of deltas) {
    let call = calls.findLast((c) => c.index === index);
    if (!call || (id && call.id !== id)) {
      call = { index, id, type: type || "function", function: { name: "", arguments: "" }, ...extras };
      calls.push(call);
    }
    call.function.name += fn.name || "";
    call.function.arguments += fn.arguments || "";
  }
}

// `failed` maps each model given up on to a short reason. Pass the same Map for a whole
// request, so its later calls do not wait for those models again.
export async function callModel(messages, { failed = new Map(), ...options } = {}) {
  const media = messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((part) => part.image_url);
  const hasPdf = media.some((part) => part.image_url.url.startsWith("data:application/pdf"));
  const able = MODELS.filter((model) => (hasPdf ? model.provider === GEMINI : !(media.length && model.textOnly)));
  const models = able.filter(
    ({ provider, params }, i) =>
      i === able.length - 1 || (!failed.has(params.model) && (provider !== GEMINI || process.env.GEMINI_API_KEY)),
  );
  for (const [i, model] of models.entries()) {
    try {
      return await requestModel(model, messages, { ...options, timeoutMs: hasPdf ? PDF_TIMEOUT_MS : model.provider.timeoutMs });
    } catch (err) {
      // Part of the reply may already be on the user's screen, so nobody else can take over.
      if (err.partial) throw err;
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

// Resolves with the finished message, after passing its words to `onText` as they come.
async function requestModel({ provider, params, extraTokens }, messages, { tools, maxTokens = 1200, onText, timeoutMs }) {
  const key = process.env[provider.key];
  if (!key) throw new UpstreamError("config", `missing_${provider.key}`);

  const body = {
    ...params,
    stream: true,
    stream_options: { include_usage: true },
    max_completion_tokens: maxTokens + extraTokens,
    messages: provider === GEMINI ? withOneSystem(messages) : messages.map(withoutExtras),
  };
  if (tools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), timeoutMs);
  const reply = { model: params.model, content: "", toolCalls: [], finishReason: null, usage: null };
  let started = false;
  try {
    const res = await request(provider.url, {
      headers: { Authorization: `Bearer ${key}` },
      body,
      signal: controller.signal,
    });
    if (!res.ok) {
      // Error bodies can quote the prompt, so only the short code is kept.
      const data = await readJson(res);
      const error = (Array.isArray(data) ? data[0] : data)?.error;
      throw new UpstreamError(res.status === 429 ? "busy" : "upstream", String(error?.code || `http_${res.status}`));
    }
    for await (const event of readEvents(res.body)) {
      if (event.error) throw new UpstreamError("upstream", String(event.error.code || "stream_error"));
      if (event.usage) reply.usage = event.usage;
      const choice = event.choices?.[0];
      if (choice?.finish_reason) reply.finishReason = choice.finish_reason;
      const { content, tool_calls: toolCalls } = choice?.delta || {};
      if (!content && !toolCalls) continue;
      if (!started) {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
      }
      if (toolCalls) addToolCalls(reply.toolCalls, toolCalls);
      if (content) {
        reply.content += content;
        onText?.(content);
      }
    }
    return reply;
  } catch (err) {
    const known = err instanceof UpstreamError ? err : networkError(err);
    known.partial = Boolean(reply.content);
    throw known;
  } finally {
    clearTimeout(timer);
  }
}

// News sites end the address of an article in its headline or a long number.
const isArticle = (url) => /[^/]{20,}\/?$/.test(url.replace(/^https?:\/\/[^/]+/, "").replace(/[?#].*$/, ""));

// Resolves with the results as `text` for the model and the pages they came from as `sources`.
// `chars` cuts each result short, and `articles` drops home and topic pages, which only list
// headlines, unless nothing else was found. Anything else in the options goes to Tavily.
export async function tavilySearch(query, { chars, articles, ...options } = {}) {
  if (!process.env.TAVILY_API_KEY) throw new UpstreamError("config", "missing_tavily_key");

  let res;
  let data;
  try {
    res = await request("https://api.tavily.com/search", {
      body: { api_key: process.env.TAVILY_API_KEY, query, max_results: 4, ...options },
      signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
    });
    data = await readJson(res);
  } catch (err) {
    throw networkError(err);
  }
  if (!res.ok || !data) throw new UpstreamError("upstream", `http_${res.status}`);

  const all = data.results || [];
  const own = articles ? all.filter((r) => isArticle(r.url)) : all;
  const results = own.length ? own : all;
  return {
    text: results.map((r) => `${r.title}${r.published_date ? ` (${r.published_date})` : ""}: ${chars ? String(r.content).slice(0, chars) : r.content}`).join("\n\n") || "No results found.",
    sources: results.map(({ title, url, score }) => ({ title, url, score })),
  };
}

// The weather codes of the WMO, as far as Open-Meteo uses them: the first line at or above the code.
const WEATHER = [
  [1, "clear"],
  [2, "partly cloudy"],
  [3, "overcast"],
  [48, "fog"],
  [57, "drizzle"],
  [67, "rain"],
  [77, "snow"],
  [82, "rain showers"],
  [86, "snow showers"],
  [99, "thunderstorm"],
];
const sky = (code) => WEATHER.find(([max]) => code <= max)?.[1] || "unknown";

async function getJson(url, params, signal) {
  const res = await fetch(`${url}?${new URLSearchParams(params)}`, { signal });
  if (!res.ok) throw new UpstreamError("upstream", `http_${res.status}`);
  return res.json();
}

// Today's weather from Open-Meteo, which is free without a key for non-commercial sites as long
// as it is named as the source.
export async function cityWeather(city) {
  const signal = AbortSignal.timeout(WEATHER_TIMEOUT_MS);
  try {
    const { results } = await getJson("https://geocoding-api.open-meteo.com/v1/search", { name: city, count: 1, language: "en" }, signal);
    const place = results?.[0];
    if (!place) return { text: "No city with this name was found." };
    const { current, daily } = await getJson(
      "https://api.open-meteo.com/v1/forecast",
      {
        latitude: place.latitude,
        longitude: place.longitude,
        current: "temperature_2m,weather_code",
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        timezone: "auto",
        forecast_days: 1,
      },
      signal,
    );
    return {
      text: `${[place.name, place.admin1, place.country].filter(Boolean).join(", ")}. Now ${Math.round(current.temperature_2m)}°C, ${sky(current.weather_code)}. Today ${Math.round(daily.temperature_2m_min[0])} to ${Math.round(daily.temperature_2m_max[0])}°C, ${sky(daily.weather_code[0])}, chance of rain ${daily.precipitation_probability_max[0] ?? "unknown"}%.`,
      source: { title: "Mausam: Open-Meteo", url: "https://open-meteo.com/" },
    };
  } catch (err) {
    throw err instanceof UpstreamError ? err : networkError(err);
  }
}

// Yields the spoken text as raw samples, as fast as Fish Audio makes them.
export async function* fishSpeech(text, mode) {
  const { id, tone } = VOICES[mode] || VOICES.chat;
  const usual = process.env.FISH_VOICE_ID || VOICES.chat.id;
  const voice = id === VOICES.chat.id ? usual : id;
  const signal = AbortSignal.timeout(FISH_TIMEOUT_MS);
  const ask = (reference_id) =>
    request("https://api.fish.audio/v1/tts", {
      headers: { Authorization: `Bearer ${process.env.FISH_API_KEY}`, model: VOICE_MODEL },
      body: { text: `${tone} ${text}`, reference_id, format: "pcm", sample_rate: VOICE_SAMPLE_RATE, latency: "normal", temperature: 0.85 },
      signal,
    });
  try {
    let res = await ask(voice);
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      res = await ask(voice);
    }
    // The people who made these voices can delete them. Then the usual one takes over.
    if ([400, 404].includes(res.status) && voice !== usual) res = await ask(usual);
    if (!res.ok) throw new UpstreamError(res.status === 429 ? "busy" : "upstream", `http_${res.status}`);
    yield* res.body;
  } catch (err) {
    throw err instanceof UpstreamError ? err : networkError(err);
  }
}
