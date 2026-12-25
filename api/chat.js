import dotenv from "dotenv";
import { BadRequest, validateBody } from "./_lib/validate.js";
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

async function tavilySearch(query) {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query,
      max_results: 4,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));

  const results = (data.results || [])
    .map((r) => `${r.title}: ${r.content}`)
    .join("\n\n");
  return results || "No results found.";
}

async function callGroq(messages, includeTools) {
  const body = {
    model: "openai/gpt-oss-120b",
    max_tokens: 600,
    reasoning_effort: "high",
    messages,
  };
  if (includeTools) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json();
  if (!response.ok) {
    console.error("Groq API error:", data);
    throw new Error(JSON.stringify(data));
  }
  return data;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const retryAfter = checkRateLimit(clientIp(req));
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).json({ error: "Too many requests", code: "rate_limited", retryAfter });
  }

  let input;
  try {
    // Vercel parses the body lazily: reading req.body throws when the JSON is malformed.
    input = validateBody(req.body);
  } catch (err) {
    const error = err instanceof BadRequest ? err.message : "Invalid JSON";
    return res.status(400).json({ error, code: "bad_request" });
  }
  const { mode, history, message, name, fact } = input;

  try {
    let system = SYSTEM_PROMPT;
    let userTurns = [];
    let useTools = false;

    if (mode === "roast") {
      system = ROAST_SYSTEM_PROMPT;
      userTurns = [
        {
          role: "user",
          content: `Name: ${name}. Fact about them: ${fact || "they didn't share one, roast them for that too."}`,
        },
      ];
    } else if (mode === "predict") {
      system = PREDICT_SYSTEM_PROMPT;
      userTurns = [
        {
          role: "user",
          content: `My goal/dream: ${message}`,
        },
      ];
    } else if (mode === "origin") {
      system = ORIGIN_SYSTEM_PROMPT;
      userTurns = [
        {
          role: "user",
          content: message,
        },
      ];
    } else {
      useTools = true;
      userTurns = [...history, { role: "user", content: message }];
    }

    let groqMessages = [{ role: "system", content: system }, ...userTurns];

    let data = await callGroq(groqMessages, useTools);
    let choice = data.choices?.[0];

    // Handle tool calls (only relevant for chat mode)
    if (choice?.message?.tool_calls?.length) {
      const toolCalls = choice.message.tool_calls;
      groqMessages.push(choice.message);

      for (const call of toolCalls) {
        if (call.function.name === "web_search") {
          const args = JSON.parse(call.function.arguments);
          let toolResult;
          try {
            toolResult = await tavilySearch(args.query);
          } catch (e) {
            toolResult = "Search unavailable right now.";
          }
          groqMessages.push({
            role: "tool",
            tool_call_id: call.id,
            content: toolResult,
          });
        }
      }

      // Second call: no tools included at all, so the model
      // structurally cannot attempt another tool call here.
      data = await callGroq(groqMessages, false);
      choice = data.choices?.[0];
    }

    const text = choice?.message?.content?.trim() || "...";
    return res.status(200).json({ text });
  } catch (err) {
    console.error("Server error:", err);
    return res.status(500).json({ error: "Something went wrong" });
  }
}