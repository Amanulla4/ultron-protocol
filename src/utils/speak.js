import { getCtx } from "./sounds.js";
import { createUltronVoice } from "./ultronVoice.js";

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

const SCRIPTS = [
  ["bn", /[\u0980-\u09FF]/],
  ["pa", /[\u0A00-\u0A7F]/],
  ["gu", /[\u0A80-\u0AFF]/],
  ["ta", /[\u0B80-\u0BFF]/],
  ["te", /[\u0C00-\u0C7F]/],
  ["kn", /[\u0C80-\u0CFF]/],
  ["ml", /[\u0D00-\u0D7F]/],
  ["ar", /[\u0600-\u06FF]/],
  ["ru", /[\u0400-\u04FF]/],
  ["ko", /[\uAC00-\uD7AF]/],
  ["ja", /[\u3040-\u30FF]/],
  ["zh", /[\u4E00-\u9FFF]/],
];

// Language code for text in another script, or null for Latin letters and Devanagari.
export function languageOf(text) {
  return SCRIPTS.find(([, script]) => script.test(text))?.[0] ?? null;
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

async function fetchPart(speech, token, part) {
  const res = await fetch("/api/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ speech, token, part }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`voice ${res.status}`);
  return getCtx().decodeAudioData(await res.arrayBuffer());
}

function loadParts(speech, { token, parts }) {
  let loading = audioCache.get(token);
  if (!loading) {
    loading = Array.from({ length: parts }, (_, i) => fetchPart(speech, token, i));
    // Each failure is handled where the part is played. A failed load is not kept.
    loading.forEach((p) => p.catch(() => audioCache.delete(token)));
    if (audioCache.size >= 5) audioCache.delete(audioCache.keys().next().value);
    audioCache.set(token, loading);
  }
  return loading;
}

let analyser = null;

// Everything he says passes through this on its way out, so the screen can draw it.
function getAnalyser(ctx) {
  if (!analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.connect(ctx.destination);
  }
  return analyser;
}

// Loudness of `count` slices of the current speech from 0 to 1, or null while silent. The
// browser's own voice cannot be measured, so it gets an even movement instead.
export function voiceLevels(count, time) {
  if (playing) {
    const wave = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(wave);
    const size = Math.floor(wave.length / count);
    return Array.from({ length: count }, (_, i) => {
      const peak = Math.max(...wave.slice(i * size, (i + 1) * size).map((v) => Math.abs(v - 128)));
      return Math.min(1, peak / 70);
    });
  }
  if (window.speechSynthesis?.speaking) {
    return Array.from({ length: count }, (_, i) => 0.35 + 0.3 * Math.sin(time / 90 + i * 1.7));
  }
  return null;
}

// Plays through the AudioContext the click sounds already unlocked, because phones block
// a new <audio> element that starts after a network request.
function playBuffer(audio) {
  const ctx = getCtx();
  return new Promise((resolve) => {
    playing = createUltronVoice(ctx, audio, getAnalyser(ctx));
    const source = playing;
    source.onended = () => {
      if (playing === source) playing = null;
      resolve();
    };
    playing.start();
  });
}

async function playServerVoice(speech, voice, id) {
  const [first, ...rest] = loadParts(speech, voice);
  const audio = await first; // a failure here falls back to the browser voice
  if (id !== current) return;
  await playBuffer(audio);
  for (const part of rest) {
    const next = await part.catch(() => null);
    if (id !== current || !next) return;
    await playBuffer(next);
  }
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
  const other = languageOf(text);
  const voice = other ? voices.find((v) => v.lang.toLowerCase().startsWith(other)) : pickVoice(voices);
  const words = speech && voice?.lang.toLowerCase().startsWith("hi") ? speech : text;

  for (const part of splitForSpeech(words)) {
    const utterance = new SpeechSynthesisUtterance(part);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || other || "en-IN";
    // Deeper than normal speech, but not so low that the words blur.
    utterance.pitch = 0.7;
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }
}

export function stopSpeaking() {
  current++;
  playing?.stop();
  playing = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
