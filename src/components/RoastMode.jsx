import React, { useState } from "react";
import { Skull, RotateCcw } from "lucide-react";
import { useUltronReply } from "../utils/useUltronReply";
import CardActions from "./CardActions";
import ErrorNote from "./ErrorNote";
import { reveal } from "../utils/reveal";
import { playBlip } from "../utils/sounds";

export default function RoastMode({ onBack }) {
  const [roastName, setRoastName] = useState("");
  const [roastFact, setRoastFact] = useState("");
  const { reply: roastResult, speech, error, loading, ask } = useUltronReply();

  function getRoast() {
    if (!roastName.trim() || loading) return;
    playBlip();
    ask({ mode: "roast", name: roastName.trim(), fact: roastFact.trim() });
  }

  return (
    <div className="min-h-dvh w-full bg-black flex flex-col items-center px-6 py-10">
      <button
        onClick={() => {
          playBlip();
          onBack();
        }}
        className="self-start -ml-2 p-2 text-zinc-500 hover:text-cyan-400 font-mono text-sm mb-6 flex items-center gap-1"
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
          aria-label="your name"
          className="bg-zinc-950 border border-zinc-800 focus:border-cyan-500 outline-none text-zinc-200 font-mono text-base px-4 py-3 placeholder-zinc-600"
        />
        <input
          value={roastFact}
          onChange={(e) => setRoastFact(e.target.value)}
          maxLength={300}
          placeholder="a fact about you (optional)"
          aria-label="a fact about you (optional)"
          onKeyDown={(e) => e.key === "Enter" && getRoast()}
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

      {error && (
        <div ref={reveal} className="w-full max-w-sm mt-8">
          <ErrorNote message={error} onRetry={getRoast} />
        </div>
      )}

      {roastResult && (
        <div ref={reveal} className="w-full max-w-sm mt-8 border border-cyan-900 bg-zinc-950 p-5">
          <p className="text-zinc-100 font-mono text-lg leading-relaxed break-words">"{roastResult}"</p>
          <CardActions text={roastResult} speech={speech} kind="roast" />
        </div>
      )}
    </div>
  );
}