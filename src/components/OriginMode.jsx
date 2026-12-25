import React, { useState, useEffect } from "react";
import { Flame, Download, RotateCcw, ChevronRight } from "lucide-react";
import { downloadCard } from "../utils/generateCard";
import { speakText, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst } from "../utils/sounds";

const QUESTIONS = [
  { key: "name", label: "your name", placeholder: "e.g. Aman" },
  { key: "peeve", label: "what breaks your patience the fastest", placeholder: "e.g. slow wifi during a deadline" },
  { key: "power", label: "your strongest skill / your \"power\"", placeholder: "e.g. staying calm under pressure" },
  { key: "fix", label: "if you had unlimited power, what's the first thing you'd fix or destroy", placeholder: "e.g. traffic in my city" },
];

export default function OriginMode({ onBack }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [current, setCurrent] = useState("");
  const [story, setStory] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  function handleNext() {
    if (!current.trim()) return;
    playBlip();
    const key = QUESTIONS[step].key;
    const updated = { ...answers, [key]: current.trim() };
    setAnswers(updated);
    setCurrent("");

    if (step < QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      generateStory(updated);
    }
  }

  async function generateStory(finalAnswers) {
    setLoading(true);
    setStory(null);

    const message = `Name: ${finalAnswers.name}. Biggest pet peeve: ${finalAnswers.peeve}. Strongest skill/power: ${finalAnswers.power}. What they'd fix/destroy with unlimited power: ${finalAnswers.fix}.`;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "origin", message }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "API error");

      const reply = data.text || "...";
      playGlitchBurst();
      setStory(reply);
      speakText(reply);
    } catch (err) {
      console.error(err);
      setStory("The origin sequence glitched. Even legends have bugs. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    playBlip();
    setStep(0);
    setAnswers({});
    setCurrent("");
    setStory(null);
  }

  return (
    <div className="min-h-screen w-full bg-black flex flex-col items-center px-6 py-10">
      <button
        onClick={() => {
          playBlip();
          onBack();
        }}
        className="self-start text-zinc-500 hover:text-cyan-400 font-mono text-sm mb-8 flex items-center gap-1"
      >
        <RotateCcw size={14} /> back
      </button>
      <Flame className="text-cyan-400 mb-4" size={40} />
      <h2 className="text-cyan-400 font-mono text-2xl font-bold mb-2 text-center">VILLAIN ORIGIN</h2>
      <p className="text-zinc-500 font-mono text-sm text-center mb-8 max-w-sm">
        Answer honestly. Ultron will write the story of how you became... this.
      </p>

      {!story && (
        <div className="w-full max-w-sm flex flex-col gap-3">
          <p className="text-zinc-500 font-mono text-xs">
            {step + 1} / {QUESTIONS.length}
          </p>
          <label className="text-zinc-300 font-mono text-sm">{QUESTIONS[step].label}</label>
          <input
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleNext()}
            placeholder={QUESTIONS[step].placeholder}
            maxLength={200}
            autoFocus
            className="bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600"
          />
          <button
            onClick={handleNext}
            disabled={!current.trim() || loading}
            className="bg-cyan-500 hover:bg-cyan-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-mono font-bold py-3 tracking-widest transition-colors flex items-center justify-center gap-2"
          >
            {loading
              ? "WRITING YOUR ORIGIN..."
              : step < QUESTIONS.length - 1
              ? <>NEXT <ChevronRight size={16} /></>
              : "REVEAL MY ORIGIN"}
          </button>
        </div>
      )}

      {story && (
        <div className="w-full max-w-sm mt-4 border border-cyan-900 bg-zinc-950 p-5">
          <p className="text-zinc-100 font-mono text-lg leading-relaxed">"{story}"</p>
          <div className="flex items-center gap-4 mt-4">
            <button
              onClick={() => downloadCard(story)}
              className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 font-mono text-sm"
            >
              <Download size={16} /> download origin card
            </button>
            <button
              onClick={() => speakText(story)}
              className="text-zinc-500 hover:text-cyan-400 font-mono text-sm"
            >
              🔊 replay
            </button>
          </div>
          <button
            onClick={reset}
            className="mt-4 text-zinc-500 hover:text-cyan-400 font-mono text-xs underline underline-offset-4"
          >
            try again
          </button>
        </div>
      )}
    </div>
  );
}