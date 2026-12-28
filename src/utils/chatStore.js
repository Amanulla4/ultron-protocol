const KEY = "ultron-chat-v1";
const MAX_MESSAGES = 100;
const isPhoto = (value) => typeof value === "string" && value.startsWith("data:image/jpeg;base64,");

// Only real web links, because these end up in an href.
const cleanSources = (value) => {
  const sources = Array.isArray(value) ? value.filter((s) => typeof s?.title === "string" && /^https?:\/\//.test(s.url)) : [];
  return sources.length ? sources : undefined;
};

// Storage can be full, blocked (private mode) or hand-edited, so every access is guarded.
export function loadChat() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((m) => (m?.role === "user" || m?.role === "ultron") && typeof m.text === "string" && m.text)
      .slice(-MAX_MESSAGES)
      .map((m) => ({
        id: crypto.randomUUID(),
        role: m.role,
        shown: m.text,
        speech: typeof m.speech === "string" ? m.speech : undefined,
        thumb: isPhoto(m.thumb) ? m.thumb : undefined,
        file: typeof m.fileName === "string" && m.fileName ? { name: m.fileName } : undefined,
        sources: cleanSources(m.sources),
      }));
  } catch {
    return [];
  }
}

export function saveChat(messages) {
  try {
    if (messages.length === 0) {
      localStorage.removeItem(KEY);
      return;
    }
    // `full` is the whole reply even while it is still being typed out on screen. A reply
    // without it is still being written, and is not kept half done.
    const saved = messages.filter((m) => !m.typing || m.full).slice(-MAX_MESSAGES).map((m) => ({ role: m.role, text: m.full || m.shown, speech: m.speech || undefined, thumb: m.thumb, fileName: m.file?.name, sources: m.sources }));
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // The chat still works, it just will not be there next time.
  }
}
