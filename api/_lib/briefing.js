import { UpstreamError, cityWeather, tavilySearch } from "./upstream.js";

const RESULT_CHARS = 600;

// Without these, a search for headlines mostly finds small sites that copy them.
const NEWSPAPERS = ["thehindu.com", "indianexpress.com", "hindustantimes.com", "ndtv.com", "livemint.com", "bbc.com", "reuters.com"];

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
    return tavilySearch(query, { topic: "news", chars: RESULT_CHARS, articles: true, ...options });
  };

  const [weather, headlines, special] = await Promise.all([
    city ? attempt("weather", cityWeather(city)) : undefined,
    attempt("search", news("India biggest news today: government, economy, court, weather, sports", { time_range: "day", max_results: 12, include_domains: NEWSPAPERS })),
    topic ? attempt("search", news(`${topic} latest news`, { time_range: "week", max_results: 5 })) : undefined,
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
    // Without their scores, so these stay in this order.
    sources: [...(headlines?.sources || []).slice(0, special?.sources.length ? 3 : 4), ...(special?.sources || []).slice(0, 1)].map(
      ({ title, url }) => ({ title, url }),
    ),
    weatherSource: weather?.source,
  };
}
