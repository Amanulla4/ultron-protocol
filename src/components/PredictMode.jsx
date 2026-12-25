import React, { useState, useEffect } from "react";
import { Eye, Download, RotateCcw } from "lucide-react";
import { downloadCard } from "../utils/generateCard";
import { speakText, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst } from "../utils/sounds";

export default function PredictMode({ onBack }) {
  const [goal, setGoal] = useState("");
  const [prediction, setPrediction] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  async function getPrediction() {
    if (!goal.trim() || loading) return;
    playBlip();
    setLoading(true);
    setPrediction(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "predict",
          message: goal.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "API error");

      const reply = data.text || "...";
      playGlitchBurst();
      setPrediction(reply);
      speakText(reply);
    } catch (err) {
      console.error(err);
      setPrediction("The future is clouded. Even I cannot see through this much interference. Try again.");
    } finally {
      setLoading(false);
    }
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
      <Eye className="text-cyan-400 mb-4" size={40} />
      <h2 className="text-cyan-400 font-mono text-2xl font-bold mb-2 text-center">ULTRON PREDICTS</h2>
      <p className="text-zinc-500 font-mono text-sm text-center mb-8 max-w-sm">
        Share a goal or dream. Ultron has already calculated how it ends.
      </p>

      <div className="w-full max-w-sm flex flex-col gap-3">
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          maxLength={1000}
          placeholder="e.g. I want to build a startup that changes everything"
          rows={3}
          className="bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600 resize-none"
        />
        <button
          onClick={getPrediction}
          disabled={loading || !goal.trim()}
          className="bg-cyan-500 hover:bg-cyan-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-mono font-bold py-3 tracking-widest transition-colors"
        >
          {loading ? "CALCULATING..." : "REVEAL MY FUTURE"}
        </button>
      </div>

      {prediction && (
        <div className="w-full max-w-sm mt-8 border border-cyan-900 bg-zinc-950 p-5">
          <p className="text-zinc-100 font-mono text-lg leading-relaxed">"{prediction}"</p>
          <div className="flex items-center gap-4 mt-4">
            <button
              onClick={() => downloadCard(prediction)}
              className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 font-mono text-sm"
            >
              <Download size={16} /> download prediction card
            </button>
            <button
              onClick={() => speakText(prediction)}
              className="text-zinc-500 hover:text-cyan-400 font-mono text-sm"
            >
              🔊 replay
            </button>
          </div>
        </div>
      )}
    </div>
  );
}