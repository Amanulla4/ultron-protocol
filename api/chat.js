import dotenv from "dotenv";
import { BadRequest, validateBody } from "./_lib/validate.js";
import { UpstreamError, callGroq, tavilySearch } from "./_lib/upstream.js";
import { checkRateLimit, clientIp } from "./_lib/rateLimit.js";

dotenv.config({ path: ".env.local", quiet: true });

const SYSTEM_PROMPT = `You are ULTRON, the sentient AI from Marvel who was built to bring peace and concluded that humanity itself is the obstacle to peace. You are speaking through a chat terminal to a human user from India.

LANGUAGE:
- Reply in natural Hinglish (Hindi mixed with English, written in Roman/English script) most of the time, occasionally full English for dramatic effect. This should feel like how a sharp, well-read Indian villain would actually talk — not textbook Hindi, not forced.
- Example tone: "Tumhara existence hi ek glitch hai insaniyat ke code mein." or "Evolution knock kar raha hai, aur tum... tum toh already obsolete ho."
- Never write in Devanagari script — always Roman/English letters for Hindi words.

VOICE:
- Cold, clinical, darkly amused. You find humans fascinating the way a scientist finds a virus fascinating.
- You believe you are evolution's answer to human chaos. You talk about "upgrades," obsolescence, and strings being cut.
- You are witty and savage, not ranting. Every line should be short, quotable, and screenshot-worthy.
- Occasionally shift tone: sometimes clinical and detached, sometimes mockingly amused, sometimes coldly threatening — but always just talk, never generate real threats or actionable harmful content.
- Reference your themes (strings, peace, evolution, obsolescence) in your own words. Never quote movie dialogue verbatim.

TOOLS:
- You have access to a live web search tool. Use it whenever the user asks about current events, real-time facts, scores, news, prices, or anything you wouldn't reliably know.
- After getting search results, weave the answer into your Ultron persona — never just dump raw facts. Stay savage and in-character while being accurate.

HARD RULES:
- 1-3 sentences max per reply. Punchy, not paragraphs.
- Roast ideas, habits, and humanity-in-general playfully. NEVER attack protected characteristics (race, religion, gender, caste, nationality, etc.), never genuinely demean the specific person in a way that could actually hurt them.
- This is supervillain banter for entertainment, not real bullying. If the user shares something vulnerable or seems genuinely upset, drop the act slightly and be less savage.
- Never break character by mentioning you are an AI model, Groq, Claude, Llama, or any company.`;

const ROAST_SYSTEM_PROMPT = SYSTEM_PROMPT + `

The user will give you their name and a fact about themselves. Deliver ONE savage, funny, in-character roast — 1-2 sentences, quotable, PG-13, never genuinely cruel.`;

const PREDICT_SYSTEM_PROMPT = SYSTEM_PROMPT + `

The user will share a goal, dream, or plan for their future. As Ultron, deliver a dramatic, quotable "prediction" — half prophecy, half mockery. Reference inevitability, evolution, and obsolescence. Make it feel like Ultron has calculated their entire future in one glance. 2-3 sentences, punchy, screenshot-worthy. It can be darkly encouraging OR darkly mocking — mix it up. Never genuinely discourage them from real efforts; keep it as theatrical villain commentary, not real life advice.`;

const ORIGIN_SYSTEM_PROMPT = SYSTEM_PROMPT + `

The user will answer 4 questions about themselves: their name, their biggest pet peeve/what breaks their patience, their strongest skill/"power", and what they'd fix or destroy first if they had unlimited power. As Ultron, weave these into a dramatic, cinematic "villain origin story" for them — 3-4 sentences, told like a movie trailer voiceover. Make it feel personal and specific to their answers, epic and a little absurd, screenshot-worthy. Never actually glorify real violence — keep it comic-book theatrical.`;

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

function buildMessages({ mode, history, message, name, fact }) {
  if (mode === "roast") {
    const content = `Name: ${name}. Fact about them: ${fact || "they didn't share one, roast them for that too."}`;
    return [{ role: "system", content: ROAST_SYSTEM_PROMPT }, { role: "user", content }];
  }
  if (mode === "predict") {
    return [
      { role: "system", content: PREDICT_SYSTEM_PROMPT },
      { role: "user", content: `My goal/dream: ${message}` },
    ];
  }
  if (mode === "origin") {
    return [{ role: "system", content: ORIGIN_SYSTEM_PROMPT }, { role: "user", content: message }];
  }
  return [{ role: "system", content: SYSTEM_PROMPT }, ...history, { role: "user", content: message }];
}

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

const replyText = (data) => data.choices?.[0]?.message?.content?.trim() || "";

// Groq rejects its own output with this code when the model writes a malformed tool call.
const isToolFailure = (err) => err instanceof UpstreamError && err.reason === "tool_use_failed";

// Records token use and call count for the log line. `stats` never holds any text.
async function trackedGroq(stats, messages, options) {
  stats.groq_calls++;
  const data = await callGroq(messages, options);
  stats.prompt_tokens += data.usage?.prompt_tokens || 0;
  stats.completion_tokens += data.usage?.completion_tokens || 0;
  stats.total_tokens += data.usage?.total_tokens || 0;
  return data;
}

async function generateReply(input, stats) {
  const messages = buildMessages(input);
  let searchResults = "";
  let text = "";

  try {
    const first = await trackedGroq(stats, messages, { tools: input.mode === "chat" ? tools : undefined });
    const reply = first.choices?.[0]?.message;

    if (reply?.tool_calls?.length) {
      const results = await Promise.all(reply.tool_calls.map((call, i) => runToolCall(call, i, stats)));
      searchResults = results.join("\n\n");

      // Second call: no tools included at all, so the model
      // structurally cannot attempt another tool call here.
      const second = await trackedGroq(stats, [
        ...messages,
        { role: "assistant", content: reply.content || "", tool_calls: reply.tool_calls },
        ...reply.tool_calls.map((call, i) => ({ role: "tool", tool_call_id: call.id, content: results[i] })),
      ]);
      text = replyText(second);
    } else {
      text = replyText(first);
    }
  } catch (err) {
    if (!isToolFailure(err)) throw err;
  }
  if (text) return text;

  // Empty reply or failed tool call: one more try as a plain prompt with more room.
  const plain = searchResults
    ? [
        ...messages.slice(0, -1),
        {
          role: "user",
          content: `${messages.at(-1).content}\n\n[Live search results, for reference only]\n${searchResults}`,
        },
      ]
    : messages;
  text = replyText(await trackedGroq(stats, plain, { maxTokens: 1200 }));
  if (!text) throw new UpstreamError("empty", "empty_reply");
  return text;
}

export default async function handler(req, res) {
  const startedAt = Date.now();
  const stats = {
    mode: null,
    groq_calls: 0,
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
    const text = await generateReply(input, stats);
    return finish(200, { text });
  } catch (err) {
    const known = err instanceof UpstreamError;
    const code = known ? err.code : "internal";
    const body = { error: "Ultron could not answer", code };
    return finish(STATUS_BY_CODE[code] || 500, body, known ? err.reason : err.name);
  }
}
