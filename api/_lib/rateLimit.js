// Per-IP fixed-window limit held in memory. Each serverless instance keeps its own
// counts, so this stops casual abuse; the Vercel Firewall rule in the README is the
// limit that is shared between instances.
const WINDOWS = [
  { ms: 60_000, max: 15 },
  { ms: 3_600_000, max: 120 },
];
const MAX_TRACKED = 5000;

const hits = new Map();

export function clientIp(req) {
  // Vercel sets these itself and overwrites whatever the client sent.
  const forwarded = req.headers?.["x-real-ip"] || req.headers?.["x-forwarded-for"] || "";
  return String(forwarded).split(",")[0].trim() || "unknown";
}

// Returns 0 when the request is allowed, otherwise the seconds to wait.
export function checkRateLimit(ip, now = Date.now()) {
  let counters = hits.get(ip);
  if (!counters) {
    // Drop the oldest entry so the map cannot grow without bound.
    if (hits.size >= MAX_TRACKED) hits.delete(hits.keys().next().value);
    counters = WINDOWS.map(() => ({ start: now, count: 0 }));
    hits.set(ip, counters);
  }

  let waitMs = 0;
  counters.forEach((c, i) => {
    if (now - c.start >= WINDOWS[i].ms) {
      c.start = now;
      c.count = 0;
    }
    if (c.count >= WINDOWS[i].max) waitMs = Math.max(waitMs, c.start + WINDOWS[i].ms - now);
  });
  if (waitMs > 0) return Math.ceil(waitMs / 1000);

  counters.forEach((c) => c.count++);
  return 0;
}

export function resetRateLimit() {
  hits.clear();
}
