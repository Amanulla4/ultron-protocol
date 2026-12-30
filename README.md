# Ultron Protocol

A fan-made, Marvel-themed AI chatbot that answers in Hinglish, in character as Ultron.

Live: https://ultron-protocol.vercel.app

| Mode | URL | What it does |
| --- | --- | --- |
| Chat | `/chat` | Conversation with live web search, photos, voice input and output, and a hands-free call |
| Roast Me | `/roast` | A short roast from your name and an optional fact |
| Roast Battle | `/battle` | Roasts two friends from a name or photo each, and names the loser |
| Daily Briefing | `/briefing` | Today's weather, three news stories and what he remembers about your day |
| Ultron Predicts | `/predict` | A dramatic prediction about your goal |
| Villain Origin | `/origin` | An origin story from four answers |

The site can be installed on a phone's home screen (`public/manifest.webmanifest`).

Small talk gets a short spoken reply. When someone asks for steps, a comparison, code, a draft
or an explanation, Ultron says a line or two and then writes a full answer in Markdown, which is
shown but not spoken (`src/utils/markdown.js` splits the two). On a call he only talks. Answers can be copied,
stopped or asked for again, and the last message can be edited.

When the visitor goes quiet in the chat, Ultron speaks first, at most twice in a row
(`QUIET_MS` in `src/components/ChatScreen.jsx`). A switch in the settings turns this off.

The settings button (`src/components/SettingsPanel.jsx`, saved in the browser by `src/utils/settings.js`)
holds that switch, a dark or light theme, the text size, and the reply language, which applies to every mode and to the mic. The languages are listed in
`src/utils/languages.js`.

The same panel shares or saves the whole chat as a text file (`src/utils/exportChat.js`).

Each mode has its own speaker and tone (`VOICES` in `api/_lib/upstream.js`).

The briefing is made when asked for (`api/_lib/briefing.js`): one Tavily news search, one more if the
visitor gave a topic, and the weather from [Open-Meteo](https://open-meteo.com), which needs no key but
is free only for non-commercial sites. The browser keeps it for the day.

Results can be shared or downloaded as an image card. Chat history is stored only in the
visitor's browser, and the delete button in the chat header clears it. So is what Ultron
remembers about the visitor (name and facts from the chat), which the notebook button shows
and deletes. Both are sent along with each chat message, because the server keeps nothing. A PDF or
text file can be given in the chat too. It is held only until the page closes; after that just its
name is left.

## Stack

- React 19, Vite and Tailwind CSS 4
- Two Vercel serverless functions: `api/chat.js` for replies and `api/speak.js` for the voice
- [Gemini](https://ai.google.dev/gemini-api/docs) running `gemini-3.5-flash-lite`, then `gemini-3.6-flash`, when `GEMINI_API_KEY` is set. On its free tier, Google may use the messages to improve its products
- [Groq](https://console.groq.com/docs/models) running `qwen/qwen3.8-27b`, then `openai/gpt-oss-120b`, when Gemini is not set up or fails
- [Tavily](https://tavily.com) for web search in chat mode
- [Fish Audio](https://docs.fish.audio) `s2.1-pro-free` for the voice, optional. It is free under fair-use
  limits and meant for testing, so the app falls back to the browser's voice when it fails

## Run it locally

You need Node.js 22, a Groq API key and a Tavily API key.

```bash
npm ci
cp .env.example .env.local   # then fill in both keys
npx vercel dev               # frontend and /api/chat together
```

`npm run dev` starts only the frontend, so requests to `/api/chat` fail there.

| Command | Purpose |
| --- | --- |
| `npm run build` | Production build |
| `npm run lint` | Lint with oxlint |
| `npm test` | API handler and chat storage tests, with Groq and Tavily mocked |

## Deploy

Import the repository in Vercel and set `GROQ_API_KEY`, `TAVILY_API_KEY` and optionally `GEMINI_API_KEY`, `FISH_API_KEY` and `FISH_VOICE_ID` under
**Settings → Environment Variables**. With the repository connected under
**Settings → Git**, each push to `main` deploys. `vercel.json` makes the mode URLs
work on refresh, so a new page needs an entry there and in `src/utils/useRoute.js`.

## Rate limiting

The function allows each IP address 15 requests a minute and 120 an hour
(`api/_lib/rateLimit.js`). Those counts live in the memory of one serverless instance, so
add a Vercel Firewall rule as the shared limit. The Hobby plan includes one:

1. **Firewall → Configure → New Rule**
2. If **Request Path** equals `/api/chat`
3. Then **Rate Limit**, Fixed Window, 60 seconds, 15 requests, key **IP**, action **429**
4. Save, review the changes and publish

## API

`POST /api/chat` with JSON:

| `mode` | Fields (maximum characters) |
| --- | --- |
| `chat` | `message` (4000), `history`: a list of `{ role, content, speech?, image?, file? }`, `memory`: `{ name, facts }`, `image`, `file`, `call: true` for a spoken reply without a written part |
| `chat` with `nudge: true` | `history` and `memory` only. Ultron speaks first |
| `roast` | `name` (60), `fact` (300, optional) |
| `battle` | `players`: a list of two `{ name, fact, image }`, each with a `name` or an `image` |
| `briefing` | `city` (60, optional), `topic` (100, optional), `memory` |
| `predict`, `origin` | `message` (1000) |

Every mode also takes `language`, one of the ids in `src/utils/languages.js`. Without it, or with
`auto`, the reply follows the language of the message.

Only the last 20 history items are used. Each `role` must be `user` or `assistant`, and
each `content` can have up to 6000 characters. An `image` is a JPEG as a base64 data URL, and
only one earlier message can carry one. A `file` is `{ name, pdf }` with a PDF of up to 3 MB as a
base64 data URL, or `{ name, text }` with up to 200,000 characters, with the same rule. Only Gemini
reads PDFs, so they need `GEMINI_API_KEY`.

Success is a stream with one JSON object per line (`application/x-ndjson`):

- `{ "say", "token" }`: the next part to speak, written for a Hindi voice. `POST /api/speak`
  with `{ "speech": say, "token": token }` streams it back as raw 16-bit mono samples at
  32 kHz. `token` is `null` when no voice is set up.
- `{ "status": "search" }`: a web search has started.
- `{ "text" }`: everything to show so far, with Markdown in the written part.
- `{ "done": true, "text", "speech", "memory", "sources", "model" }`: the finished answer. In chat,
  `memory` can hold a new `name` and new `facts` to remember, otherwise it is `null`.
  `sources` lists the web pages a search found as `{ title, url }`, and is left out without a search.

The voice parts come first, so Ultron can start talking before the answer is finished.
A failure after the first line is sent as a last line with `error` and `code`. Any earlier
failure is a normal JSON response with these errors:

| Status | `code` | Meaning |
| --- | --- | --- |
| 400 | `bad_request` | Invalid input |
| 405 | `method` | Not a POST request |
| 422 | `file` | The PDF could not be opened |
| 429 | `rate_limited` | Too many requests from this IP address |
| 500 | `config`, `internal` | Missing API key, or an unexpected error |
| 502 | `upstream`, `empty` | Groq failed, or returned no text twice |
| 503 | `busy` | Groq's own rate limit was reached |
| 504 | `timeout` | Groq did not start answering within 12 seconds |

## Logs

Each request that reaches the handler writes one JSON line, visible under **Logs** in Vercel:

```json
{"event":"chat","status":200,"latency_ms":1840,"mode":"chat","model_calls":2,"searches":1,"prompt_tokens":1510,"completion_tokens":96,"total_tokens":1606}
```

`fallback_reason` appears when a model failed and the next one was asked instead.

Failures add `error` and `reason`. Message text, names, search queries and IP addresses
are never logged.

The Hobby plan keeps these lines for only an hour. To see which modes are used over time, Vercel Web
Analytics counts the views of each page (**Analytics** in Vercel). The script is in `index.html`,
sets no cookies and is free up to 50,000 views a month.

## Disclaimer

This is an unofficial fan project, not affiliated with or endorsed by Marvel or Disney.
