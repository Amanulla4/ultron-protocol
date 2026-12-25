import { getCtx } from "./sounds.js";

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

let playing = null;
const audioCache = new Map();

// Plays through the AudioContext the click sounds already unlocked, because phones block
// a new <audio> element that starts after a network request.
async function playServerVoice(speech, voice, id) {
  let audio = audioCache.get(voice);
  if (!audio) {
    const res = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speech, voice }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`voice ${res.status}`);
    audio = await getCtx().decodeAudioData(await res.arrayBuffer());
    if (audioCache.size >= 5) audioCache.delete(audioCache.keys().next().value);
    audioCache.set(voice, audio);
  }
  if (id !== current) return;
  const ctx = getCtx();
  playing = ctx.createBufferSource();
  playing.buffer = audio;
  playing.connect(ctx.destination);
  playing.start();
}

// Takes the answer from askUltron. Uses the server voice when there is one, and the
// browser's own voice when there is not or it fails.
export async function speakText({ text, speech, voice }) {
  stopSpeaking();
  const id = current;
  if (speech && voice) {
    try {
      await playServerVoice(speech, voice, id);
      return;
    } catch {
      if (id !== current) return;
    }
  }
  await speakInBrowser(text, speech, id);
}

// `speech` is the reply in Devanagari, which only a Hindi voice can read.
async function speakInBrowser(text, speech, id) {
  if (!("speechSynthesis" in window) || !text) return;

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
  playing?.stop();
  playing = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
