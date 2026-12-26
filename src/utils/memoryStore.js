const KEY = "ultron-memory-v1";

// Same limits as api/_lib/validate.js
export const MAX_FACTS = 25;
const FACT_CHARS = 120;
const NAME_CHARS = 60;

// What Ultron remembers about this person: { name, facts }. It lives only in this browser.
export function loadMemory() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const facts = Array.isArray(saved?.facts) ? saved.facts.filter((f) => typeof f === "string" && f) : [];
    return { name: typeof saved?.name === "string" ? saved.name : "", facts: facts.slice(-MAX_FACTS) };
  } catch {
    return { name: "", facts: [] };
  }
}

export function saveMemory({ name, facts }) {
  try {
    if (!name && !facts.length) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ name, facts }));
  } catch {
    // Storage is full or blocked. He will forget when the page closes.
  }
}

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Adds what the last reply taught him. When full, the oldest fact goes first.
export function addToMemory(memory, { name, facts = [] }) {
  const next = { name: name?.slice(0, NAME_CHARS) || memory.name, facts: [...memory.facts] };
  for (const fact of facts) {
    const known = next.facts.findIndex((f) => plain(f) === plain(fact));
    if (known >= 0) next.facts.splice(known, 1);
    next.facts.push(fact.slice(0, FACT_CHARS));
  }
  next.facts = next.facts.slice(-MAX_FACTS);
  return next;
}
