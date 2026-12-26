export const MODES = ["chat", "roast", "predict", "origin"];

export const LIMITS = {
  message: 1000,
  name: 60,
  fact: 300,
  historyItems: 20,
  historyContent: 2000,
  image: 2_000_000, // characters of base64, far above what the app sends
  memoryFacts: 25,
  memoryFact: 120,
};

const ALLOWED_ROLES = new Set(["user", "assistant"]);

export class BadRequest extends Error {}

function text(value, field, { max, required = true }) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new BadRequest(`${field} is required`);
    return "";
  }
  if (typeof value !== "string") throw new BadRequest(`${field} must be text`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new BadRequest(`${field} is required`);
  if (trimmed.length > max) throw new BadRequest(`${field} is too long (max ${max} characters)`);
  return trimmed;
}

// Only pictures sent inline. A normal link would make the AI service fetch it for the sender.
function photo(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string" || value.length > LIMITS.image || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)) {
    throw new BadRequest("image is not valid");
  }
  return value;
}

function cleanHistory(history) {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history)) throw new BadRequest("history must be a list");

  if (history.filter((item) => item?.image).length > 1) throw new BadRequest("only one earlier image is allowed");

  // Only these fields are copied, so extra fields (tool_calls etc.) never reach the model.
  return history.slice(-LIMITS.historyItems).map((item) => {
    if (!item || !ALLOWED_ROLES.has(item.role)) {
      throw new BadRequest("history can only contain user and assistant messages");
    }
    const clean = {
      role: item.role,
      content: text(item.content, "history content", { max: LIMITS.historyContent }),
    };
    if (item.role === "assistant" && item.speech) {
      clean.speech = text(item.speech, "history speech", { max: LIMITS.historyContent });
    }
    if (item.role === "user" && item.image) clean.image = photo(item.image);
    return clean;
  });
}

function cleanMemory(memory) {
  if (memory === undefined || memory === null) return { name: "", facts: [] };
  if (typeof memory !== "object" || !Array.isArray(memory.facts ?? [])) throw new BadRequest("memory is not valid");
  return {
    name: text(memory.name, "memory name", { max: LIMITS.name, required: false }),
    facts: (memory.facts ?? [])
      .slice(-LIMITS.memoryFacts)
      .map((fact) => text(fact, "memory fact", { max: LIMITS.memoryFact })),
  };
}

// Returns only the fields the given mode uses. Throws BadRequest on anything invalid.
export function validateBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BadRequest("request body must be a JSON object");
  }
  if (!MODES.includes(body.mode)) throw new BadRequest("unknown mode");

  if (body.mode === "roast") {
    return {
      mode: body.mode,
      name: text(body.name, "name", { max: LIMITS.name }),
      fact: text(body.fact, "fact", { max: LIMITS.fact, required: false }),
    };
  }

  const clean = { mode: body.mode, message: text(body.message, "message", { max: LIMITS.message }) };
  if (body.mode === "chat") {
    clean.history = cleanHistory(body.history);
    clean.memory = cleanMemory(body.memory);
    clean.image = photo(body.image);
  }
  return clean;
}
