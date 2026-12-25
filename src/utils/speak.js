let voicePromise = null;
// Bumped on every speak and stop, so a voice list that loads late cannot start old speech.
let current = 0;

function loadVoices() {
  const synth = window.speechSynthesis;
  return new Promise((resolve) => {
    if (synth.getVoices().length) {
      resolve(synth.getVoices());
      return;
    }
    // Some browsers never fire voiceschanged.
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
}

const HINDI_MALE = /hemant|madhur|rishi|\bmale/i;
const INDIAN_ENGLISH_MALE = /ravi|prabhat|rishi|\bmale/i;

export function pickVoice(voices) {
  const inLang = (lang) => voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang));
  const hindi = inLang("hi");
  const indian = inLang("en-in");
  return (
    hindi.find((v) => HINDI_MALE.test(v.name)) ||
    hindi.find((v) => /natural|google/i.test(v.name)) ||
    hindi[0] ||
    indian.find((v) => INDIAN_ENGLISH_MALE.test(v.name)) ||
    indian[0] ||
    null
  );
}

// Chrome cuts its online voices off after about 15 seconds, so long text is spoken in parts.
export function splitForSpeech(text, max = 160) {
  const parts = [];
  for (const sentence of text.match(/[^.!?।]+[.!?।]*/g) || []) {
    let rest = sentence.trim();
    while (rest.length > max) {
      const space = rest.lastIndexOf(" ", max);
      const cut = space > 0 ? space : max;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
  }
  return parts;
}

// `speech` is the reply in Devanagari, which only a Hindi voice can read.
export async function speakText(text, speech) {
  if (!("speechSynthesis" in window) || !text) return;
  const id = ++current;
  window.speechSynthesis.cancel();

  const voices = await (voicePromise ??= loadVoices());
  if (id !== current) return;
  if (!voices.length) voicePromise = null;
  const voice = pickVoice(voices);
  const words = speech && voice?.lang.toLowerCase().startsWith("hi") ? speech : text;

  for (const part of splitForSpeech(words)) {
    const utterance = new SpeechSynthesisUtterance(part);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || "en-IN";
    // Close to normal speech. Much lower pitch is what made the old voice sound robotic.
    utterance.pitch = 0.9;
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }
}

export function stopSpeaking() {
  current++;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
