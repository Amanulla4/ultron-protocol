import dotenv from "dotenv";
import { BadRequest, validateBody } from "./_lib/validate.js";
import { UpstreamError, callModel, tavilySearch } from "./_lib/upstream.js";
import { buildMessages, isWrittenOnce } from "./_lib/prompts.js";
import { createReplyStream } from "./_lib/replyStream.js";
import { gatherBriefing } from "./_lib/briefing.js";
import { DAY_MS } from "./_lib/voiceToken.js";
import { checkRateLimit, clientIp } from "./_lib/rateLimit.js";

dotenv.config({ path: ".env.local", quiet: true });

const tools = [
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the live web for current events, news, scores, prices, or any real-time factual information.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The search query",
          },
        },
        required: ["query"],
      },
    },
  },
];

const MAX_SEARCHES = 2;
const MAX_SOURCES = 4;
const NO_RESULTS = { text: "Search unavailable right now.", sources: [] };
const STATUS_BY_CODE = { busy: 503, timeout: 504, config: 500, upstream: 502, empty: 502, file: 422 };

async function runToolCall(call, index, stats) {
  if (call.function?.name !== "web_search" || index >= MAX_SEARCHES) return NO_RESULTS;
  try {
    const { query } = JSON.parse(call.function.arguments);
    if (typeof query !== "string" || !query.trim()) return NO_RESULTS;
    stats.searches++;
    return await tavilySearch(query.slice(0, 400));
  } catch (err) {
    stats.search_error = err instanceof UpstreamError ? err.reason : "bad_arguments";
    return NO_RESULTS;
  }
}

// The best pages of all searches, to show as links under the answer.
function pickSources(sources) {
  const byUrl = new Map();
  for (const { title, url, score } of sources.toSorted((a, b) => (b.score || 0) - (a.score || 0))) {
    if (/^https?:\/\//.test(url) && !byUrl.has(url)) byUrl.set(url, { title: String(title || url).slice(0, 200), url, score });
  }
  return [...byUrl.values()].slice(0, MAX_SOURCES).map(({ title, url }) => ({ title, url }));
}

// Groq rejects its own output with this code when the model writes a malformed tool call.
const isToolFailure = (err) => err instanceof UpstreamError && err.reason === "tool_use_failed";

// Records token use and call count for the log line. `stats` never holds any text.
async function trackedCall(stats, failed, send, messages, { canRetry = true, speechOptions, ...options }) {
  stats.model_calls++;
  const stream = createReplyStream(send, speechOptions);
  const reply = await callModel(messages, { ...options, failed, onText: stream.push });
  if (failed.size) stats.fallback_reason = [...failed.values()].join(",");
  stats.model = reply.model;
  stats.prompt_tokens += reply.usage?.prompt_tokens || 0;
  stats.completion_tokens += reply.usage?.completion_tokens || 0;
  stats.total_tokens += reply.usage?.total_tokens || 0;
  return { reply, result: stream.end(reply.finishReason === "length", canRetry) };
}

async function generateReply(input, stats, send) {
  let sources;
  if (input.mode === "briefing") {
    send({ status: "search" });
    const found = await gatherBriefing(input, stats);
    input = { ...input, material: found.text };
    sources = [...pickSources(found.sources), ...(found.weatherSource ? [found.weatherSource] : [])];
  }
  const messages = buildMessages(input);
  const speechOptions = { once: isWrittenOnce(input), voiceMs: input.mode === "briefing" ? DAY_MS : undefined };
  const failed = new Map();
  let searchResults = "";
  let result = { text: "" };

  try {
    const first = await trackedCall(stats, failed, send, messages, { speechOptions, tools: input.mode === "chat" && !input.nudge ? tools : undefined });
    const { content, toolCalls } = first.reply;

    if (toolCalls.length) {
      send({ status: "search" });
      const results = await Promise.all(toolCalls.map((call, i) => runToolCall(call, i, stats)));
      searchResults = results.map((r) => r.text).join("\n\n");
      const found = pickSources(results.flatMap((r) => r.sources));
      if (found.length) sources = found;

      // Second call: no tools included at all, so the model
      // structurally cannot attempt another tool call here.
      const second = await trackedCall(stats, failed, send, [
        ...messages,
        { role: "assistant", content, tool_calls: toolCalls.map(({ index: _, ...call }) => call) },
        ...toolCalls.map((call, i) => ({ role: "tool", tool_call_id: call.id, content: results[i].text })),
      ], { speechOptions });
      result = second.result;
    } else {
      result = first.result;
    }
  } catch (err) {
    if (!isToolFailure(err) || err.partial) throw err;
  }
  if (result.text) return { ...result, sources };

  // Empty reply or failed tool call: one more try as a plain prompt with more room.
  const plain = searchResults
    ? [...messages, { role: "system", content: `Live search results, for reference only:\n${searchResults}` }]
    : messages;
  ({ result } = await trackedCall(stats, failed, send, plain, { speechOptions, maxTokens: 2000, canRetry: false }));
  if (!result.text) throw new UpstreamError("empty", "empty_reply");
  return { ...result, sources };
}

// Answers with one JSON object per line: the events of createReplyStream, then
// { done: true, text, speech, memory, sources }. A failure before the first event is a normal JSON error with
// its own status; a later one is a last line with { error, code }.
export default async function handler(req, res) {
  const startedAt = Date.now();
  const stats = {
    mode: null,
    model_calls: 0,
    searches: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
  };

  // Every response goes through here, so each request writes exactly one log line.
  // Never add message text, names, search queries or IP addresses to it.
  function finish(status, body, reason) {
    const line = { event: "chat", status, latency_ms: Date.now() - startedAt, ...stats };
    if (body.code) line.error = body.code;
    if (reason) line.reason = reason;
    (status >= 500 ? console.error : console.log)(JSON.stringify(line));
    if (!res.headersSent) return res.status(status).json(body);
    if (body.code) send(body);
    return res.end();
  }

  function send(event) {
    if (!res.headersSent) {
      res.writeHead(200, {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
      });
    }
    res.write(`${JSON.stringify(event)}\n`);
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return finish(405, { error: "Method not allowed", code: "method" });
  }

  const retryAfter = checkRateLimit(clientIp(req));
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return finish(429, { error: "Too many requests", code: "rate_limited", retryAfter });
  }

  let input;
  try {
    // Vercel parses the body lazily: reading req.body throws when the JSON is malformed.
    input = validateBody(req.body);
  } catch (err) {
    const error = err instanceof BadRequest ? err.message : "Invalid JSON";
    return finish(400, { error, code: "bad_request" });
  }
  stats.mode = input.mode;
  if (input.language) stats.language = input.language;
  if (input.nudge) stats.nudge = true;
  const file = input.file || input.history?.findLast((item) => item.file)?.file;
  if (file) stats.file = file.pdf ? "pdf" : "text";

  try {
    const { text, speech, memory, sources } = await generateReply(input, stats, send);
    // `model` lets a deploy be checked without opening the logs.
    send({ done: true, text, speech, memory, sources, model: [stats.model, stats.fallback_reason].filter(Boolean).join("; ") });
    return finish(200, {});
  } catch (err) {
    const known = err instanceof UpstreamError;
    // Gemini answers 400 to a PDF it cannot open, for example one with a password.
    const badFile = known && stats.file === "pdf" && ["400", "http_400"].includes(err.reason);
    const code = badFile ? "file" : known ? err.code : "internal";
    const body = { error: "Ultron could not answer", code };
    return finish(STATUS_BY_CODE[code] || 500, body, known ? err.reason : err.name);
  }
}
