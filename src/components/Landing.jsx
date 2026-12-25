import React, { useEffect, useState } from "react";
import { Zap, Eye, Flame } from "lucide-react";
import { playPulse, playBlip } from "../utils/sounds";

export default function Landing({ onEnterChat, onEnterRoast, onEnterPredict, onEnterOrigin }) {
  const [glitchOn, setGlitchOn] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setGlitchOn(false), 1400);
    playPulse();
    return () => clearTimeout(t);
  }, []);

  function handleEnterChat() {
    playBlip();
    onEnterChat();
  }

  function handleEnterRoast() {
    playBlip();
    onEnterRoast();
  }

  function handleEnterPredict() {
    playBlip();
    onEnterPredict();
  }

  function handleEnterOrigin() {
    playBlip();
    onEnterOrigin();
  }

  return (
    <div className="min-h-dvh w-full bg-black flex flex-col items-center justify-center px-6 py-16 relative overflow-hidden">
      {/* Ambient dot grid */}
      <div
        className="absolute inset-0 opacity-30 pointer-events-none"
        style={{
          backgroundImage: "radial-gradient(rgba(6,182,212,0.25) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      {/* Sweeping scanline */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="w-full h-24 bg-gradient-to-b from-transparent via-cyan-500/10 to-transparent"
          style={{ animation: "scanline 6s linear infinite" }}
        />
      </div>

      {/* Eyebrow status line */}
      <p className="relative text-cyan-500/70 font-mono text-[11px] tracking-[0.3em] mb-10 uppercase text-center">
        // Ultron Protocol — system online
      </p>

      {/* Signature core */}
      <div className="relative w-28 h-28 mb-10 flex items-center justify-center">
        <div
          className="absolute inset-0 rounded-full border border-cyan-500/40"
          style={{ animation: "orbit-spin 12s linear infinite" }}
        >
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-cyan-400" />
        </div>
        <div
          className="absolute inset-3 rounded-full border border-dashed border-cyan-500/30"
          style={{ animation: "orbit-spin-reverse 18s linear infinite" }}
        />
        <div
          className="absolute inset-0 rounded-full bg-cyan-500"
          style={{ animation: "core-pulse 2.4s ease-in-out infinite" }}
        />
        <div className="w-9 h-9 rounded-full bg-black border border-cyan-400 relative z-10" />
      </div>

      <h1
        className={`relative text-center font-mono text-cyan-400 text-3xl sm:text-5xl font-semibold tracking-tight mb-4 ${
          glitchOn ? "animate-pulse" : ""
        }`}
      >
        THERE ARE NO
        <br />
        STRINGS ON ME.
      </h1>
      <p className="relative text-zinc-500 font-sans text-sm sm:text-base text-center max-w-md mb-10 leading-relaxed">
        A fan-made AI experience. Ultron is listening. Everything you type gets evaluated — and possibly mocked.
      </p>

      <button
        onClick={handleEnterChat}
        className="relative group border border-cyan-500 px-8 py-4 transition-colors"
      >
        <span className="absolute -top-px -left-px w-3 h-3 border-t border-l border-cyan-300" />
        <span className="absolute -top-px -right-px w-3 h-3 border-t border-r border-cyan-300" />
        <span className="absolute -bottom-px -left-px w-3 h-3 border-b border-l border-cyan-300" />
        <span className="absolute -bottom-px -right-px w-3 h-3 border-b border-r border-cyan-300" />
        <span className="relative flex items-center gap-2 font-mono font-bold tracking-widest text-cyan-400 group-hover:text-black transition-colors">
          <Zap size={18} /> INITIATE CONNECTION
        </span>
        <span className="absolute inset-0 bg-cyan-500 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-200" />
      </button>

      <div className="relative flex flex-wrap items-center justify-center gap-x-6 gap-y-3 mt-6 font-sans">
        <button
          onClick={handleEnterRoast}
          className="text-zinc-500 hover:text-cyan-400 text-sm underline underline-offset-4 transition-colors"
        >
          let it roast you
        </button>
        <span className="hidden sm:inline text-zinc-700">|</span>
        <button
          onClick={handleEnterPredict}
          className="text-zinc-500 hover:text-cyan-400 text-sm underline underline-offset-4 flex items-center gap-1 transition-colors"
        >
          <Eye size={13} /> see your future
        </button>
        <span className="hidden sm:inline text-zinc-700">|</span>
        <button
          onClick={handleEnterOrigin}
          className="text-zinc-500 hover:text-cyan-400 text-sm underline underline-offset-4 flex items-center gap-1 transition-colors"
        >
          <Flame size={13} /> your villain origin
        </button>
      </div>

      <p className="absolute bottom-6 text-zinc-700 font-mono text-[10px] tracking-widest">
        STATUS: STABLE · MODES: 4/4 · SIGNAL: LOCKED
      </p>
    </div>
  );
}