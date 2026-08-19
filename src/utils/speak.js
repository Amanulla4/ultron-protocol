let voicesCache = null;

function getVoices() {
  return new Promise((resolve) => {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) {
      resolve(voices);
      return;
    }
    window.speechSynthesis.onvoiceschanged = () => {
      resolve(window.speechSynthesis.getVoices());
    };
  });
}

function pickUltronVoice(voices) {
  // Prefer Indian English voices first — they handle Hinglish (Roman-script Hindi) more naturally
  const indianVoice = voices.find((v) => v.lang === "en-IN");
  if (indianVoice) return indianVoice;

  const preferred = [
    "Google UK English Male",
    "Microsoft David",
    "Microsoft Mark",
    "Daniel",
    "Alex",
  ];
  for (const name of preferred) {
    const match = voices.find((v) => v.name.includes(name));
    if (match) return match;
  }
  const anyMale = voices.find((v) => /male/i.test(v.name) && v.lang.startsWith("en"));
  if (anyMale) return anyMale;
  return voices.find((v) => v.lang.startsWith("en")) || voices[0];
}

export async function speakText(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();

  if (!voicesCache) {
    voicesCache = await getVoices();
  }

  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickUltronVoice(voicesCache);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = "en-IN";
  }

  utterance.pitch = 0.55;
  utterance.rate = 0.9;
  utterance.volume = 1;

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}