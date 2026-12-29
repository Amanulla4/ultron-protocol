import { splitDetail, withoutMarks } from "./markdown.js";
import { getCtx } from "./sounds.js";
import { VOICE_SAMPLE_RATE, createResampler, createSampleReader } from "./pcm.js";
import { createUltronVoice, voiceOf } from "./ultronVoice.js";

let voicePromise = null;
// Aborted by the next speech and by stop, so nothing that loads late can start old speech.
let current = new AbortController();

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

// Resolves with the promise, or with undefined as soon as the speech is stopped.
const unlessStopped = (signal, promise) =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return resolve();
    signal.addEventListener("abort", () => resolve(), { once: true });
    promise.then(resolve, reject);
  });

// A list that can be read from the start while it is still being filled.
function createFeed() {
  const items = [];
  let ended = false;
  let error = null;
  let wake = () => {};
  let changed = new Promise((resolve) => (wake = resolve));
  const update = () => {
    wake();
    changed = new Promise((resolve) => (wake = resolve));
  };
  return {
    push(item) {
      items.push(item);
      update();
    },
    end(reason = null) {
      ended = true;
      error = reason;
      update();
    },
    async *read(signal) {
      for (let i = 0; ; i++) {
        while (i >= items.length && !ended && !signal.aborted) await unlessStopped(signal, changed);
        if (signal.aborted) return;
        if (i >= items.length) {
          if (error) throw error;
          return;
        }
        yield items[i];
      }
    },
  };
}

// Recent parts, so "Phir se suno" does not use up the voice quota again.
const recordings = new Map();
const MAX_RECORDINGS = 12;

async function download({ say, token }, feed) {
  const request = () =>
    fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ speech: say, token }),
      signal: AbortSignal.timeout(25_000),
    });
  let res = await request();
  // One lost part would end the whole speech, so it gets a second chance.
  if (!res.ok && res.status !== 429) res = await request();
  if (!res.ok) throw new Error(`voice ${res.status}`);
  const toSamples = createSampleReader();
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    feed.push(toSamples(value));
  }
}

function getRecording(part) {
  let feed = recordings.get(part.token);
  if (!feed) {
    feed = createFeed();
    if (recordings.size >= MAX_RECORDINGS) recordings.delete(recordings.keys().next().value);
    recordings.set(part.token, feed);
    download(part, feed).then(
      () => feed.end(),
      (err) => {
        recordings.delete(part.token);
        feed.end(err);
      }
    );
  }
  return feed;
}

let playing = false;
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

export const isSpeaking = () => playing || Boolean(window.speechSynthesis?.speaking);

const LEAD = 0.25; // seconds of sound to have ready before starting, against short stalls
const PIECE = 0.1; // smallest piece worth its own audio node

// Plays pieces of sound back to back. It uses the AudioContext the click sounds already
// unlocked, because phones block a new <audio> element that starts after a network request.
function createPlayer(signal, onStart, sound) {
  const ctx = getCtx();
  const voice = createUltronVoice(ctx, sound, getAnalyser(ctx));
  let nextTime = 0;
  let last = Promise.resolve();
  signal.addEventListener("abort", () => {
    playing = false;
    voice.close();
  });

  function play(samples) {
    if (!samples.length || signal.aborted) return;
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(voice.input);
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + LEAD;
    source.start(nextTime);
    if (!playing) onStart?.();
    nextTime += buffer.duration;
    playing = true;
    last = new Promise((resolve) => (source.onended = resolve));
  }

  return {
    async playRecording(feed) {
      const resample = createResampler((VOICE_SAMPLE_RATE * sound.speed) / ctx.sampleRate);
      let waiting = [];
      let length = 0;
      const flush = () => {
        const joined = new Float32Array(length);
        waiting.reduce((at, piece) => (joined.set(piece, at), at + piece.length), 0);
        waiting = [];
        length = 0;
        play(joined);
      };
      try {
        for await (const samples of feed.read(signal)) {
          const piece = resample(samples);
          waiting.push(piece);
          length += piece.length;
          if (length >= PIECE * ctx.sampleRate) flush();
        }
      } finally {
        flush();
      }
    },
    async finish() {
      await unlessStopped(signal, last);
      if (signal.aborted) return;
      playing = false;
      setTimeout(voice.close, voice.tailMs);
    },
  };
}

// Starts speaking a reply that is still being written. Give each part to `add` as it comes
// and the finished answer to `end` (or null if there is none). `finished` resolves when he
// has stopped talking, and `onStart` is called when he begins. `mode` picks
// the sound. The browser's own voice takes over if the server voice never starts.
export function startSpeech({ onStart, mode } = {}) {
  const sound = voiceOf(mode);
  stopSpeaking();
  const { signal } = current;
  const parts = createFeed();
  let answer = null;
  let count = 0;
  let resolveEnd;
  const ended = new Promise((resolve) => (resolveEnd = resolve));

  async function run() {
    let player = null;
    try {
      for await (const recording of parts.read(signal)) {
        if (!recording) break; // this part has no server voice
        player ??= createPlayer(signal, onStart, sound);
        await player.playRecording(recording);
      }
    } catch {
      // A part did not load. What was already said has to do, unless nothing was.
    }
    const started = playing;
    await player?.finish();
    if (started || signal.aborted) return;
    await unlessStopped(signal, ended);
    if (!signal.aborted && answer) await speakInBrowser(answer, signal, onStart, sound);
  }

  return {
    add(part) {
      if (signal.aborted) return;
      count++;
      parts.push(part.token ? getRecording(part) : null);
    },
    end(finalAnswer) {
      answer = finalAnswer;
      if (!count) parts.push(null);
      parts.end();
      resolveEnd();
    },
    finished: run(),
  };
}

// Says a finished answer from askUltron.
export function speakText(answer, mode) {
  const speech = startSpeech({ mode });
  answer.parts?.forEach(speech.add);
  speech.end(answer);
  return speech.finished;
}

// `speech` is the reply in Devanagari, which only a Hindi voice can read.
async function speakInBrowser({ text: written, speech }, signal, onStart, sound) {
  const text = withoutMarks(splitDetail(written).talk);
  if (!("speechSynthesis" in window) || !text) return;

  const voices = await (voicePromise ??= loadVoices());
  if (signal.aborted) return;
  if (!voices.length) voicePromise = null;
  const other = languageOf(text);
  const voice = other ? voices.find((v) => v.lang.toLowerCase().startsWith(other)) : pickVoice(voices);
  const words = speech && voice?.lang.toLowerCase().startsWith("hi") ? speech : text;

  onStart?.();
  const spoken = splitForSpeech(words).map((part) => {
    const utterance = new SpeechSynthesisUtterance(part);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || other || "en-IN";
    utterance.pitch = sound.pitch;
    utterance.rate = sound.rate;
    window.speechSynthesis.speak(utterance);
    return new Promise((resolve) => (utterance.onend = utterance.onerror = resolve));
  });
  await unlessStopped(signal, Promise.all(spoken));
}

export function stopSpeaking() {
  current.abort();
  current = new AbortController();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
