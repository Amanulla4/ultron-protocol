import React, { useState, useEffect } from "react";
import { Skull, Download, RotateCcw } from "lucide-react";
import { downloadCard } from "../utils/generateCard";
import { speakText, stopSpeaking } from "../utils/speak";
import { playBlip, playGlitchBurst } from "../utils/sounds";

export default function RoastMode({ onBack }) {
  const [roastName, setRoastName] = useState("");
  const [roastFact, setRoastFact] = useState("");
  const [roastResult, setRoastResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  async function getRoast() {
    if (!roastName.trim() || loading) return;
    playBlip();
    setLoading(true);
    setRoastResult(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "roast",
          name: roastName.trim(),
          fact: roastFact.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "API error");

      const reply = data.text || "...";
      playGlitchBurst();
      setRoastResult(reply);
      speakText(reply);
    } catch (err) {
      console.error(err);
      setRoastResult("Even I need a moment to process this level of chaos. Try again.");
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
      <Skull className="text-cyan-400 mb-4" size={40} />
      <h2 className="text-cyan-400 font-mono text-2xl font-bold mb-2 text-center">ROAST ME MODE</h2>
      <p className="text-zinc-500 font-mono text-sm text-center mb-8 max-w-sm">
        Tell Ultron who you are. He will find your obsolescence quickly.
      </p>

      <div className="w-full max-w-sm flex flex-col gap-3">
        <input
          value={roastName}
          onChange={(e) => setRoastName(e.target.value)}
          maxLength={60}
          placeholder="your name"
          className="bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600"
        />
        <input
          value={roastFact}
          onChange={(e) => setRoastFact(e.target.value)}
          maxLength={300}
          placeholder="a fact about you (optional)"
          className="bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600"
        />
        <button
          onClick={getRoast}
          disabled={loading || !roastName.trim()}
          className="bg-cyan-500 hover:bg-cyan-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-mono font-bold py-3 tracking-widest transition-colors"
        >
          {loading ? "PROCESSING..." : "SUBMIT FOR JUDGMENT"}
        </button>
      </div>

      {roastResult && (
        <div className="w-full max-w-sm mt-8 border border-cyan-900 bg-zinc-950 p-5">
          <p className="text-zinc-100 font-mono text-lg leading-relaxed">"{roastResult}"</p>
          <div className="flex items-center gap-4 mt-4">
            <button
              onClick={() => downloadCard(roastResult)}
              className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 font-mono text-sm"
            >
              <Download size={16} /> download roast card
            </button>
            <button
              onClick={() => speakText(roastResult)}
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