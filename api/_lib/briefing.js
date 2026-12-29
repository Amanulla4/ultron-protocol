import { UpstreamError, cityWeather, tavilySearch } from "./upstream.js";

const RESULT_CHARS = 600;

// Runs the lookups for the daily briefing at the same time. One that fails is left out, so
// the rest can still be told. Resolves with the material for the model as `text` and the
// pages it came from as `sources`.
export async function gatherBriefing({ city, topic }, stats) {
  async function attempt(name, lookup) {
    try {
      return await lookup;
    } catch (err) {
      stats[`${name}_error`] = err instanceof UpstreamError ? err.reason : err.name;
      return null;
    }
  }
  const news = (query, options) => {
    stats.searches++;
    return tavilySearch(query, { topic: "news", chars: RESULT_CHARS, ...options });
  };

  const [weather, headlines, special] = await Promise.all([
    city ? attempt("weather", cityWeather(city)) : undefined,
    attempt("search", news("India top news headlines today", { time_range: "day", max_results: 7 })),
    topic ? attempt("search", news(`${topic} latest news`, { time_range: "week", max_results: 3 })) : undefined,
  ]);

  const part = (title, found) => `[${title}]\n${found?.text || "Could not be looked up right now."}`;
  return {
    text: [
      weather !== undefined && part(`WEATHER FOR ${city}`, weather),
      part("NEWS", headlines),
      special !== undefined && part(`NEWS ON THEIR TOPIC: ${topic}`, special),
    ]
      .filter(Boolean)
      .join("\n\n"),
    sources: [...(headlines?.sources || []).slice(0, 5), ...(special?.sources || [])],
    weatherSource: weather?.source,
  };
}
