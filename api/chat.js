import dotenv from "dotenv";
import { BadRequest, validateBody } from "./_lib/validate.js";
import { UpstreamError, callModel, tavilySearch } from "./_lib/upstream.js";
import { buildMessages } from "./_lib/prompts.js";
import { createReplyStream } from "./_lib/replyStream.js";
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
const STATUS_BY_CODE = { busy: 503, timeout: 504, config: 500, upstream: 502, empty: 502 };

async function runToolCall(call, index, stats) {
  if (call.function?.name !== "web_search" || index >= MAX_SEARCHES) return "Search unavailable right now.";
  try {
    const { query } = JSON.parse(call.function.arguments);
    if (typeof query !== "string" || !query.trim()) return "Search unavailable right now.";
    stats.searches++;
    return await tavilySearch(query.slice(0, 400));
  } catch (err) {
    stats.search_error = err instanceof UpstreamError ? err.reason : "bad_arguments";
    return "Search unavailable right now.";
  }
}

// Groq rejects its own output with this code when the model writes a malformed tool call.
const isToolFailure = (err) => err instanceof UpstreamError && err.reason === "tool_use_failed";

// Records token use and call count for the log line. `stats` never holds any text.
async function trackedCall(stats, failed, send, messages, options) {
  stats.model_calls++;
  const stream = createReplyStream(send);
  const reply = await callModel(messages, { ...options, failed, onText: stream.push });
  if (failed.size) stats.fallback_reason = [...failed.values()].join(",");
  stats.model = reply.model;
  stats.prompt_tokens += reply.usage?.prompt_tokens || 0;
  stats.completion_tokens += reply.usage?.completion_tokens || 0;
  stats.total_tokens += reply.usage?.total_tokens || 0;
  return { reply, result: stream.end(reply.finishReason === "length") };
}

async function generateReply(input, stats, send) {
  const messages = buildMessages(input);
  const failed = new Map();
  let searchResults = "";
  let result = { text: "" };

  try {
    const first = await trackedCall(stats, failed, send, messages, { tools: input.mode === "chat" && !input.nudge ? tools : undefined });
    const { content, toolCalls } = first.reply;

    if (toolCalls.length) {
      send({ status: "search" });
      const results = await Promise.all(toolCalls.map((call, i) => runToolCall(call, i, stats)));
      searchResults = results.join("\n\n");

      // Second call: no tools included at all, so the model
      // structurally cannot attempt another tool call here.
      const second = await trackedCall(stats, failed, send, [
        ...messages,
        { role: "assistant", content, tool_calls: toolCalls.map(({ index: _, ...call }) => call) },
        ...toolCalls.map((call, i) => ({ role: "tool", tool_call_id: call.id, content: results[i] })),
      ]);
      result = second.result;
    } else {
      result = first.result;
    }
  } catch (err) {
    if (!isToolFailure(err) || err.partial) throw err;
  }
  if (result.text) return result;

  // Empty reply or failed tool call: one more try as a plain prompt with more room.
  const plain = searchResults
    ? [...messages, { role: "system", content: `Live search results, for reference only:\n${searchResults}` }]
    : messages;
  ({ result } = await trackedCall(stats, failed, send, plain, { maxTokens: 2000 }));
  if (!result.text) throw new UpstreamError("empty", "empty_reply");
  return result;
}

// Answers with one JSON object per line: the events of createReplyStream, then
// { done: true, text, speech, memory }. A failure before the first event is a normal JSON error with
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
  if (input.nudge) stats.nudge = true;

  try {
    const { text, speech, memory } = await generateReply(input, stats, send);
    // `model` lets a deploy be checked without opening the logs.
    send({ done: true, text, speech, memory, model: [stats.model, stats.fallback_reason].filter(Boolean).join("; ") });
    return finish(200, {});
  } catch (err) {
    const known = err instanceof UpstreamError;
    const code = known ? err.code : "internal";
    const body = { error: "Ultron could not answer", code };
    return finish(STATUS_BY_CODE[code] || 500, body, known ? err.reason : err.name);
  }
}
