import { LANGUAGES } from "./languages.js";
import { getSettings } from "./settings.js";

export const canListen = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

// Listens for one sentence. `onResult` gets it once it is complete and `onInterim` the
// words heard so far. `onEnd` always comes last, with or without a result.
export function createRecognizer({ onResult, onInterim, onEnd, onError }) {
  if (!canListen()) return null;

  const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
  recognition.lang = LANGUAGES[getSettings().language]?.mic || "en-IN"; // en-IN handles Hinglish speech reasonably well
  recognition.continuous = false;
  recognition.interimResults = Boolean(onInterim);
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const results = [...event.results];
    const words = results.map((r) => r[0].transcript).join(" ");
    if (results.at(-1).isFinal) onResult(words);
    else onInterim?.(words);
  };
  recognition.onend = () => onEnd?.();
  recognition.onerror = (event) => onError?.(event.error);
  return recognition;
}
