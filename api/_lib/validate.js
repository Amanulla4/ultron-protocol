import { LANGUAGES } from "../../src/utils/languages.js";

export const MODES = ["chat", "roast", "predict", "origin", "battle", "briefing"];

export const LIMITS = {
  message: 1000,
  chatMessage: 4000, // room for pasted code or text
  name: 60,
  fact: 300,
  city: 60,
  topic: 100,
  historyItems: 20,
  historyContent: 6000,
  image: 2_000_000, // characters of base64, far above what the app sends
  fileName: 120,
  fileText: 200_000,
  filePdf: 4_050_000, // characters of base64, about 3 MB. Vercel refuses requests over 4.5 MB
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

// A PDF comes as a data URL in `pdf`, any other file as its `text`.
function file(value) {
  if (value === undefined || value === null) return undefined;
  const clean = { name: text(value.name, "file name", { max: LIMITS.fileName }).replace(/\s+/g, " ") };
  if (value.pdf === undefined) return { ...clean, text: text(value.text, "file text", { max: LIMITS.fileText }) };
  if (typeof value.pdf !== "string" || value.pdf.length > LIMITS.filePdf || !/^data:application\/pdf;base64,[A-Za-z0-9+/]+=*$/.test(value.pdf)) {
    throw new BadRequest("file is not valid");
  }
  return { ...clean, pdf: value.pdf };
}

function cleanHistory(history) {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history)) throw new BadRequest("history must be a list");

  if (history.filter((item) => item?.image).length > 1) throw new BadRequest("only one earlier image is allowed");
  if (history.filter((item) => item?.file).length > 1) throw new BadRequest("only one earlier file is allowed");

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
    if (item.role === "user" && item.file) clean.file = file(item.file);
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

// The two people in a roast battle. Each needs a name or a photo, so there is something to go on.
function cleanPlayers(players) {
  if (!Array.isArray(players) || players.length !== 2) throw new BadRequest("players must be a list of two");
  return players.map((player) => {
    const clean = {
      name: text(player?.name, "name", { max: LIMITS.name, required: false }),
      fact: text(player?.fact, "fact", { max: LIMITS.fact, required: false }),
      image: photo(player?.image),
    };
    if (!clean.name && !clean.image) throw new BadRequest("each player needs a name or an image");
    return clean;
  });
}

// Undefined when the reply should follow the language of the message.
function cleanLanguage(value) {
  if (value === undefined || value === null || value === "auto") return undefined;
  if (typeof value !== "string" || !Object.hasOwn(LANGUAGES, value)) throw new BadRequest("unknown language");
  return value;
}

// Returns only the fields the given mode uses. Throws BadRequest on anything invalid.
export function validateBody(body) {
  const clean = cleanFields(body);
  const language = cleanLanguage(body.language);
  return language ? { ...clean, language } : clean;
}

function cleanFields(body) {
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

  if (body.mode === "battle") return { mode: body.mode, players: cleanPlayers(body.players) };

  if (body.mode === "briefing") {
    return {
      mode: body.mode,
      city: text(body.city, "city", { max: LIMITS.city, required: false }),
      topic: text(body.topic, "topic", { max: LIMITS.topic, required: false }),
      memory: cleanMemory(body.memory),
    };
  }

  // With `nudge` there is no message: the user has gone quiet and Ultron speaks first.
  const nudge = body.mode === "chat" && body.nudge === true;
  const clean = { mode: body.mode, message: nudge ? "" : text(body.message, "message", { max: body.mode === "chat" ? LIMITS.chatMessage : LIMITS.message }) };
  if (body.mode === "chat") {
    clean.history = cleanHistory(body.history);
    clean.memory = cleanMemory(body.memory);
    if (nudge) clean.nudge = true;
    else {
      clean.image = photo(body.image);
      clean.file = file(body.file);
    }
    if (body.call === true) clean.call = true;
  }
  return clean;
}
