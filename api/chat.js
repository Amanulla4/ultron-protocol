import dotenv from "dotenv";
import { BadRequest, validateBody } from "./_lib/validate.js";
import { UpstreamError, callModel, tavilySearch } from "./_lib/upstream.js";
import { buildMessages, parseReply } from "./_lib/prompts.js";
import { createVoiceToken } from "./_lib/voiceToken.js";
import { splitSpeech } from "./_lib/splitSpeech.js";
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

function readReply(data) {
  const choice = data.choices?.[0];
  const result = parseReply(choice?.message?.content);
  // Cut off before the Roman part: treat as empty so it is retried with more room.
  if (choice?.finish_reason === "length" && !result.split) return { text: "", speech: null };
  return result;
}

// Groq rejects its own output with this code when the model writes a malformed tool call.
const isToolFailure = (err) => err instanceof UpstreamError && err.reason === "tool_use_failed";

// Records token use and call count for the log line. `stats` never holds any text.
async function trackedCall(stats, failed, messages, options) {
  stats.model_calls++;
  const data = await callModel(messages, { ...options, failed });
  if (failed.size) stats.fallback_reason = [...failed.values()].join(",");
  if (data.model) stats.model = data.model;
  stats.prompt_tokens += data.usage?.prompt_tokens || 0;
  stats.completion_tokens += data.usage?.completion_tokens || 0;
  stats.total_tokens += data.usage?.total_tokens || 0;
  return data;
}

async function generateReply(input, stats) {
  const messages = buildMessages(input);
  const failed = new Map();
  let searchResults = "";
  let result = { text: "", speech: null };

  try {
    const first = await trackedCall(stats, failed, messages, { tools: input.mode === "chat" ? tools : undefined });
    const reply = first.choices?.[0]?.message;

    if (reply?.tool_calls?.length) {
      const results = await Promise.all(reply.tool_calls.map((call, i) => runToolCall(call, i, stats)));
      searchResults = results.join("\n\n");

      // Second call: no tools included at all, so the model
      // structurally cannot attempt another tool call here.
      const second = await trackedCall(stats, failed, [
        ...messages,
        { role: "assistant", content: reply.content || "", tool_calls: reply.tool_calls },
        ...reply.tool_calls.map((call, i) => ({ role: "tool", tool_call_id: call.id, content: results[i] })),
      ]);
      result = readReply(second);
    } else {
      result = readReply(first);
    }
  } catch (err) {
    if (!isToolFailure(err)) throw err;
  }
  if (result.text) return result;

  // Empty reply or failed tool call: one more try as a plain prompt with more room.
  const plain = searchResults
    ? [...messages, { role: "system", content: `Live search results, for reference only:\n${searchResults}` }]
    : messages;
  result = readReply(await trackedCall(stats, failed, plain, { maxTokens: 2000 }));
  if (!result.text) throw new UpstreamError("empty", "empty_reply");
  return result;
}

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
    return res.status(status).json(body);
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

  try {
    const { text, speech } = await generateReply(input, stats);
    const token = createVoiceToken(speech);
    const voice = token ? { token, parts: splitSpeech(speech).length } : null;
    // Lets a deploy be checked without opening the logs.
    res.setHeader("X-Ultron-Model", [stats.model, stats.fallback_reason].filter(Boolean).join("; ") || "unknown");
    return finish(200, { text, speech, voice });
  } catch (err) {
    const known = err instanceof UpstreamError;
    const code = known ? err.code : "internal";
    const body = { error: "Ultron could not answer", code };
    return finish(STATUS_BY_CODE[code] || 500, body, known ? err.reason : err.name);
  }
}
