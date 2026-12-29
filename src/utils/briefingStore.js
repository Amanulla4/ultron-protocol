const KEY = "ultron-briefing-v1";
const EMPTY = { city: "", topic: "", answer: null };

const dayOf = (date) => date.toLocaleDateString("en-CA"); // 2026-12-29, in the user's own time zone
const word = (value) => (typeof value === "string" ? value : "");

// The city and topic stay until changed. The briefing itself counts only on its own day and
// in the language it was asked for.
export function loadBriefing(language, now = new Date()) {
  try {
    const { city, topic, answer, day, language: saved } = JSON.parse(localStorage.getItem(KEY));
    const fresh = day === dayOf(now) && saved === language && typeof answer?.text === "string" && answer.text;
    return { city: word(city), topic: word(topic), answer: fresh ? answer : null };
  } catch {
    return EMPTY;
  }
}

export function saveBriefing({ city, topic, answer, language }, now = new Date()) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ city, topic, answer, language, day: dayOf(now) }));
  } catch {
    // He will have to look it up again next time.
  }
}
