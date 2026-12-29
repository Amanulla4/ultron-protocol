import React, { useEffect, useRef, useState } from "react";
import { PhoneOff } from "lucide-react";
import Waveform from "./Waveform";
import { playPulse } from "../utils/sounds";
import { createRecognizer } from "../utils/listen";
import { stopSpeaking } from "../utils/speak";

const SILENT_TRIES = 3; // browsers stop listening after a few silent seconds
const ECHO_GAP_MS = 350; // so the mic does not catch the end of his voice

const PHASES = {
  listening: ["Sun raha hoon", ""],
  thinking: ["Soch raha hoon", ""],
  speaking: ["Bol raha hoon", "Beech mein tokna ho to tap karo"],
  paused: ["Ruka hua hoon", "Baat jaari rakhne ke liye tap karo"],
};
const MIC_ERRORS = {
  "not-allowed": "Mic ki permission nahi mili. Browser settings mein mic allow karo.",
  "service-not-allowed": "Mic ki permission nahi mili. Browser settings mein mic allow karo.",
  "audio-capture": "Mic nahi mila.",
  network: "Internet ke bina sun nahi sakta.",
};

// A hands-free talk: listen, answer out loud, listen again. `onSay(text, { onStart })` sends
// the user's words and resolves when Ultron has finished talking, with an error text if he
// could not answer. `onNudge` does the same without any words, for when the user stays silent:
// Ultron then speaks first once, and pauses if that does not help. Without it the call just pauses. `line` is what he is saying.
export default function CallScreen({ onSay, onNudge, line, onClose }) {
  const [phase, setPhase] = useState("listening");
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  // Filled in by the effect below; the buttons use it to control the running talk.
  const controls = useRef(null);
  const onSayRef = useRef(onSay);
  const onNudgeRef = useRef(onNudge);

  useEffect(() => {
    onSayRef.current = onSay;
    onNudgeRef.current = onNudge;
  }, [onSay, onNudge]);

  useEffect(() => {
    let active = true;
    let recognizer = null;
    let silent = 0;
    let nudged = false;
    let timer = null;
    let lock = null;
    let pauses = 0; // a pause while he is answering must not be undone by the answer

    function pause(message = "") {
      pauses++;
      clearTimeout(timer);
      if (recognizer) recognizer.dropped = true;
      recognizer?.abort();
      recognizer = null;
      setProblem(message);
      setPhase("paused");
    }

    function listen() {
      if (!active) return;
      setHeard("");
      setProblem("");
      setPhase("listening");
      let words = "";
      let failure = null;
      const own = createRecognizer({
        onInterim: (text) => !own.dropped && setHeard(text),
        onResult: (text) => (words = text.trim()),
        onError: (error) => (failure = error),
        onEnd: () => {
          if (!active || own.dropped) return;
          if (words) {
            silent = 0;
            nudged = false;
            answer(words.slice(0, 1000));
          } else if (MIC_ERRORS[failure]) {
            pause(MIC_ERRORS[failure]);
          } else if (++silent >= SILENT_TRIES) {
            if (nudged || !onNudgeRef.current) return pause();
            silent = 0;
            nudged = true;
            answer("");
          } else {
            timer = setTimeout(listen, 200);
          }
        },
      });
      recognizer = own;
      try {
        own.start();
      } catch {
        pause(); // some browsers want a tap before each start
      }
    }

    async function answer(words) {
      setHeard(words);
      setPhase("thinking");
      const before = pauses;
      const current = () => active && pauses === before;
      const options = { onStart: () => current() && setPhase("speaking") };
      const error = await (words ? onSayRef.current(words, options) : onNudgeRef.current(options));
      if (!current()) return;
      if (error) pause(words ? error : "");
      else timer = setTimeout(listen, ECHO_GAP_MS);
    }

    controls.current = {
      resume() {
        silent = 0;
        nudged = false;
        listen();
      },
    };

    // The phone would otherwise lock itself in the middle of the talk.
    navigator.wakeLock?.request("screen").then(
      (granted) => (active ? (lock = granted) : granted.release()),
      () => {}
    );
    const onHidden = () => {
      if (!document.hidden) return;
      stopSpeaking();
      pause();
    };
    document.addEventListener("visibilitychange", onHidden);
    playPulse();
    timer = setTimeout(listen, 500);

    return () => {
      active = false;
      clearTimeout(timer);
      recognizer?.abort();
      lock?.release();
      document.removeEventListener("visibilitychange", onHidden);
      stopSpeaking();
    };
  }, []);

  function tap() {
    if (phase === "speaking") stopSpeaking(); // the talk goes on by itself
    if (phase === "paused") controls.current.resume();
  }

  const [label, hint] = PHASES[phase];
  const words = phase === "speaking" ? line : heard;

  return (
    <div role="dialog" aria-modal="true" aria-label="Ultron se call" className="lamplit fixed inset-0 z-10 flex flex-col">
      <button
        onClick={tap}
        disabled={phase === "listening" || phase === "thinking"}
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 px-7 text-center"
      >
        <span className="font-display text-4xl text-bright">Ultron</span>
        <Waveform thinking={phase === "thinking"} listening={phase === "listening"} large />
        <span role="status" className="text-silver">
          {problem || label}
          {hint && <span className="mt-1 block text-sm text-mute">{hint}</span>}
        </span>
        <span
          className={`line-clamp-6 min-h-[8.4rem] max-w-xl font-display text-[1.375rem] leading-[1.4] ${
            phase === "speaking" ? "text-bright" : "text-mute italic"
          }`}
        >
          {words}
        </span>
      </button>
      <div className="flex justify-center pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <button
          onClick={onClose}
          autoFocus
          aria-label="Call khatam karo"
          title="Call khatam karo"
          className="grid size-16 place-items-center rounded-full bg-blood text-white transition-colors hover:bg-blood-hover"
        >
          <PhoneOff size={24} />
        </button>
      </div>
    </div>
  );
}
